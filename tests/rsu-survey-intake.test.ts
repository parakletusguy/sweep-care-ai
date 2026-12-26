import { describe, expect, it, vi } from "vitest";
import { prepareRsuHostQuestionnaire } from "@/domain/assessment/rsu-host-questionnaire";
import { prepareRsuSessionFeedback } from "@/domain/scoring/rsu-session-feedback";
import { acceptRsuSurveyRequest, type RsuIntakeWrite } from "@/lib/rsu-pilot/survey-intake";
import { protectRsuRetryReceipt } from "@/lib/rsu-pilot/retry-receipt";

const reference = "shared-reference";
const campaign = {
  id: "internal-campaign",
  definition: {
    noticeVersion: "notice-2",
    questionnaireVersion: "questionnaire-3",
    items: [{ code: "item", optionCodes: ["yes", "no"], maxSelections: 1, required: true, allowedNonAnswers: [] }],
  },
};
const attemptKey = "22222222-2222-4222-a222-222222222abc";
const answers = [{ itemCode: "item", response: { status: "answered", optionCodes: ["yes"] } }];
const submission = { noticeVersion: "notice-2", questionnaireVersion: "questionnaire-3", answers };
const payload = { ...submission, consent: true, attemptKey };
const encoded = JSON.stringify(payload);

function post(body: BodyInit = encoded, headers?: HeadersInit): Request {
  const requestHeaders = new Headers({ "Content-Type": "application/json; charset=utf-8" });
  new Headers(headers).forEach((value, name) => requestHeaders.set(name, value));
  const init = { method: "POST", body, headers: requestHeaders, duplex: "half" as const };
  return new Request(`https://example.test/rsu/${reference}`, init);
}

function fixtures() {
  return {
    maxBodyBytes: 1024,
    loadOpenCampaign: vi.fn<Parameters<typeof acceptRsuSurveyRequest>[2]["loadOpenCampaign"]>().mockResolvedValue(campaign),
    writeSubmission: vi.fn<Parameters<typeof acceptRsuSurveyRequest>[2]["writeSubmission"]>().mockResolvedValue("accepted"),
  };
}

describe("RSU survey intake boundary", () => {
  it("uses the same ordered questionnaire for the preview and intake presentation", () => {
    const options = [{ code: "yes", label: "Yes" }, { code: "no", label: "No" }];
    const item = { code: "item", prompt: "Synthetic question", options };
    const input = { definition: campaign.definition, presentation: { language: "en", items: [item] } };
    expect(prepareRsuHostQuestionnaire(input)?.items[0]).toMatchObject(item);
    expect(prepareRsuHostQuestionnaire({ ...input, presentation: {
      ...input.presentation, items: [{ ...item, options: [...options].reverse() }],
    } })).toBeNull();
  });

  it("passes only the resolved campaign, retry key and canonical submission to the write operation", async () => {
    const intake = fixtures();
    intake.maxBodyBytes = new TextEncoder().encode(encoded).byteLength;
    const request = post(encoded, {
      Cookie: "synthetic-cookie=synthetic-value",
      Authorization: "Bearer synthetic-session",
      Referer: "https://example.test/identified",
    });

    const reply = await acceptRsuSurveyRequest(request, reference, intake);
    expect(intake.loadOpenCampaign).toHaveBeenCalledExactlyOnceWith(reference);
    expect(intake.writeSubmission).toHaveBeenCalledExactlyOnceWith({ campaignId: campaign.id, attemptKey, submission });
    expect(reply.status).toBe(200);
    expect(reply.headers.get("cache-control")).toBe("private, no-store, max-age=0");
    expect(reply.headers.get("referrer-policy")).toBe("no-referrer");
    expect(await reply.json()).toEqual({ accepted: true });
  });

  it.each([
    [{ "Content-Type": "text/plain" }, 415, "unsupported_media_type"],
    [{ "Content-Encoding": "gzip" }, 415, "unsupported_media_type"],
    [{ "Content-Length": "1025" }, 413, "payload_too_large"],
    [{ "Content-Length": "-1" }, 400, "invalid_submission"],
  ] as const)("rejects invalid request headers before resolving a campaign", async (headers, status, error) => {
    const intake = fixtures();
    const reply = await acceptRsuSurveyRequest(post(encoded, headers), reference, intake);
    expect(reply.status).toBe(status);
    expect(await reply.json()).toEqual({ error });
    expect(intake.loadOpenCampaign).not.toHaveBeenCalled();
    expect(intake.writeSubmission).not.toHaveBeenCalled();
  });

  it("enforces the stream's byte limit even when the header claims a smaller body", async () => {
    const intake = fixtures();
    intake.maxBodyBytes = 6;
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        controller.enqueue(encoder.encode('"é'));
        controller.enqueue(encoder.encode('éé"'));
      },
      cancel,
    });

    const reply = await acceptRsuSurveyRequest(post(stream, { "Content-Length": "1" }), reference, intake);
    expect(reply.status).toBe(413);
    expect(cancel).toHaveBeenCalledOnce();
    expect(intake.loadOpenCampaign).not.toHaveBeenCalled();
  });

  it("rejects unreadable JSON before accessing campaign state", async () => {
    const intake = fixtures();
    const malformed = ["{", new Uint8Array([34, 195, 34])];
    for (const body of malformed) {
      const reply = await acceptRsuSurveyRequest(post(body), reference, intake);
      expect(reply.status).toBe(400);
      expect(await reply.json()).toEqual({ error: "invalid_submission" });
    }
    expect(intake.loadOpenCampaign).not.toHaveBeenCalled();
  });

  it("rejects stale versions and closed or unknown campaigns before a write", async () => {
    const intake = fixtures();
    const stale = post(JSON.stringify({ ...payload, noticeVersion: "old-notice" }));
    const staleReply = await acceptRsuSurveyRequest(stale, reference, intake);
    expect(staleReply.status).toBe(409);
    expect(await staleReply.json()).toEqual({ error: "version_mismatch" });

    intake.loadOpenCampaign.mockResolvedValue(null);
    const closedReply = await acceptRsuSurveyRequest(post(), reference, intake);
    expect(closedReply.status).toBe(404);
    expect(await closedReply.json()).toEqual({ error: "campaign_unavailable" });
    expect(intake.writeSubmission).not.toHaveBeenCalled();
  });

  it("gives a same-payload replay the same acknowledgement as the first write", async () => {
    const intake = fixtures();
    intake.writeSubmission.mockResolvedValueOnce("accepted").mockResolvedValueOnce("replayed");
    const replies = await Promise.all([
      acceptRsuSurveyRequest(post(), reference, intake),
      acceptRsuSurveyRequest(post(), reference, intake),
    ]);
    for (const reply of replies) {
      expect(reply.status).toBe(200);
      expect(await reply.json()).toEqual({ accepted: true });
    }
    expect(intake.writeSubmission).toHaveBeenCalledTimes(2);
    expect(intake.writeSubmission.mock.calls[0]).toEqual(intake.writeSubmission.mock.calls[1]);
  });

  it("returns the same reviewed feedback for an accepted response and its replay without passing feedback to storage", async () => {
    const intake = fixtures();
    const reviewed = { ...campaign, definition: { ...campaign.definition, items: [
      { ...campaign.definition.items[0], allowedNonAnswers: ["prefer_not_to_answer" as const] },
      { code: "workload", optionCodes: ["low", "high"], maxSelections: 1, required: false, allowedNonAnswers: [] },
    ] } };
    const config = {
      method: "complete-sum-v1", measure: "Synthetic activity measure", multiplier: 4,
      items: [{ code: "item", options: [{ code: "yes", points: 0 }, { code: "no", points: 5 }] }],
      interpretation: "Synthetic interpretation", nextStep: "Synthetic next step",
    };
    intake.loadOpenCampaign.mockResolvedValue({ ...reviewed, sessionFeedback: prepareRsuSessionFeedback(config, reviewed.definition)?.calculate });
    const withWorkload = { ...payload, answers: [...answers, { itemCode: "workload", response: { status: "answered", optionCodes: ["high"] } }] };
    const complete = { measure: config.measure, answered: 1, total: 1, score: 0, maximum: 20,
      interpretation: config.interpretation, nextStep: config.nextStep };
    for (const outcome of ["accepted", "replayed"] as const) {
      intake.writeSubmission.mockResolvedValueOnce(outcome);
      const reply = await acceptRsuSurveyRequest(post(JSON.stringify(withWorkload)), reference, intake);
      expect(reply.headers.get("cache-control")).toBe("private, no-store, max-age=0");
      expect(await reply.json()).toEqual({ accepted: true, feedback: complete });
    }
    expect(intake.writeSubmission).toHaveBeenLastCalledWith({
      campaignId: campaign.id, attemptKey, submission: { ...submission, answers: withWorkload.answers },
    });

    const declined = { ...payload, answers: [{ itemCode: "item", response: { status: "prefer_not_to_answer" } }] };
    expect(await (await acceptRsuSurveyRequest(post(JSON.stringify(declined)), reference, intake)).json()).toEqual({
      accepted: true, feedback: { ...complete, answered: 0, score: null, interpretation: null },
    });

    intake.writeSubmission.mockResolvedValueOnce("attempt_conflict");
    expect(await (await acceptRsuSurveyRequest(post(), reference, intake)).json()).toEqual({ error: "attempt_conflict" });

    const invalidConfig = { ...config, items: [{ ...config.items[0], options: [{ code: "yes", points: 0 }, { code: "other", points: 5 }] }] };
    expect(prepareRsuSessionFeedback(invalidConfig, reviewed.definition)).toBeNull();
    intake.loadOpenCampaign.mockResolvedValue({ ...reviewed, sessionFeedback: prepareRsuSessionFeedback(invalidConfig, reviewed.definition)?.calculate });
    expect(await (await acceptRsuSurveyRequest(post(), reference, intake)).json()).toEqual({ accepted: true });
  });

  it.each([
    ["campaign_unavailable", 404],
    ["version_mismatch", 409],
    ["attempt_conflict", 409],
  ] as const)("propagates the write operation's %s result", async (outcome, status) => {
    const intake = fixtures();
    intake.writeSubmission.mockResolvedValue(outcome);
    const reply = await acceptRsuSurveyRequest(post(), reference, intake);
    expect(reply.status).toBe(status);
    expect(reply.headers.get("cache-control")).toBe("private, no-store, max-age=0");
    expect(await reply.json()).toEqual({ error: outcome });
  });

  it("keeps storage failure details out of the response", async () => {
    const intake = fixtures();
    intake.writeSubmission.mockRejectedValue(new Error("synthetic storage internals"));
    const reply = await acceptRsuSurveyRequest(post(), reference, intake);
    expect(reply.status).toBe(503);
    expect(await reply.json()).toEqual({ error: "intake_unavailable" });
  });
});

describe("RSU retry protection", () => {
  const write: RsuIntakeWrite = {
    campaignId: campaign.id, attemptKey,
    submission: { ...submission, answers: [{ itemCode: "item", response: { status: "answered", optionCodes: ["yes"] } }] },
  };
  const keys = { locatorKey: Buffer.alloc(32, 1), comparisonKey: Buffer.alloc(32, 2) };

  it("binds the locator to the campaign and the comparison to both recorded versions", () => {
    const original = protectRsuRetryReceipt(write, keys);
    expect(original.locator).toHaveLength(32);
    expect(original.comparison).toHaveLength(32);
    expect(protectRsuRetryReceipt(write, keys)).toEqual(original);
    const otherCampaign = protectRsuRetryReceipt({ ...write, campaignId: "other-campaign" }, keys);
    expect(otherCampaign.locator).not.toEqual(original.locator);
    expect(otherCampaign.comparison).not.toEqual(original.comparison);
    for (const versions of [{ noticeVersion: "notice-new" }, { questionnaireVersion: "questionnaire-new" }]) {
      const updated = protectRsuRetryReceipt({ ...write, submission: { ...write.submission, ...versions } }, keys);
      expect(updated.locator).toEqual(original.locator);
      expect(updated.comparison).not.toEqual(original.comparison);
    }
  });

  it("requires distinct 32-byte key material", () => {
    expect(() => protectRsuRetryReceipt(write, { ...keys, comparisonKey: keys.locatorKey })).toThrow("Invalid RSU receipt key configuration.");
    expect(() => protectRsuRetryReceipt(write, { ...keys, locatorKey: Buffer.alloc(31) })).toThrow("Invalid RSU receipt key configuration.");
  });
});
