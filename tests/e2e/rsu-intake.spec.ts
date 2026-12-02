import { randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { Client } from "pg";
import { rehearseRsuRetries } from "../../scripts/rsu-retry-rehearsal.mjs";
import { protectRsuRetryReceipt } from "../../src/lib/rsu-pilot/retry-receipt";
import { acceptRsuSurveyRequest } from "../../src/lib/rsu-pilot/survey-intake";

test("anonymous intake and Postgres transaction agree on retries and preserve the answer boundary", async () => {
  await rehearseRsuRetries(process.env.E2E_DATABASE_URL ?? "", async (first: Client, second: Client) => {
    const campaignId = randomUUID();
    const tenantId = randomUUID();
    const reference = "shared-rehearsal-link";
    const keys = { locatorKey: randomBytes(32), comparisonKey: randomBytes(32) };
    const definition = {
      noticeVersion: "notice-2",
      questionnaireVersion: "questionnaire-3",
      items: [
        { code: "fixture", optionCodes: ["first", "second", "third"], maxSelections: 2,
          required: true, allowedNonAnswers: [] },
        { code: "optional", optionCodes: ["example"], maxSelections: 1,
          required: false, allowedNonAnswers: ["prefer_not_to_answer"] },
      ],
    };

    await first.query(`insert into sweep_rsu_retry_rehearsal.campaigns
      (id, tenant_id, accepts_submissions, notice_version, questionnaire_version) values ($1, $2, true, $3, $4)`,
    [campaignId, tenantId, definition.noticeVersion, definition.questionnaireVersion]);

    function intake(connection: Client): Parameters<typeof acceptRsuSurveyRequest>[2] {
      return {
        maxBodyBytes: 2048,
        async loadOpenCampaign(sharedReference) {
          if (sharedReference !== reference) return null;
          const { rows } = await connection.query<{ id: string }>(`select id from sweep_rsu_retry_rehearsal.campaigns
            where id = $1 and accepts_submissions and notice_version = $2 and questionnaire_version = $3`,
          [campaignId, definition.noticeVersion, definition.questionnaireVersion]);
          return rows[0] ? { id: rows[0].id, definition } : null;
        },
        async writeSubmission(write) {
          const { locator, comparison } = protectRsuRetryReceipt(write, keys);
          type Outcome = Awaited<ReturnType<Parameters<typeof acceptRsuSurveyRequest>[2]["writeSubmission"]>>;
          const { rows } = await connection.query<{ outcome: Outcome }>(
            "select sweep_rsu_retry_rehearsal.accept_submission($1,$2,$3,$4,$5,$6) as outcome",
            [write.campaignId, write.submission.noticeVersion, write.submission.questionnaireVersion,
              locator, comparison, JSON.stringify(write.submission.answers)],
          );
          if (!rows[0]) throw new Error("The rehearsal transaction returned no outcome.");
          return rows[0].outcome;
        },
      };
    }

    const [firstClient, secondClient] = [intake(first), intake(second)];
    const attemptKey = randomUUID();
    const optional = { itemCode: "optional", response: { status: "prefer_not_to_answer" } };
    const selected = { itemCode: "fixture", response: { status: "answered", optionCodes: ["first", "second"] } };
    const ordered = [selected, optional];
    const request = (answers = ordered, key = attemptKey, noticeVersion = definition.noticeVersion) => new Request(
      `https://example.invalid/survey/${reference}`,
      {
        method: "POST",
        headers: { "content-type": "application/json", cookie: "session=synthetic-rehearsal-cookie" },
        body: JSON.stringify({
          consent: true, attemptKey: key, noticeVersion, questionnaireVersion: definition.questionnaireVersion, answers,
        }),
      },
    );

    const reordered = [optional, { ...selected, response: { ...selected.response, optionCodes: ["second", "first"] } }];
    const replies = await Promise.all([
      acceptRsuSurveyRequest(request(), reference, firstClient),
      acceptRsuSurveyRequest(request(reordered), reference, secondClient),
    ]);
    for (const reply of replies) {
      expect(reply.status).toBe(200);
      expect(await reply.json()).toEqual({ accepted: true });
      expect(reply.headers.get("cache-control")).toContain("no-store");
    }

    const changed = [{ ...selected, response: { ...selected.response, optionCodes: ["third"] } }, optional];
    const conflicting = await acceptRsuSurveyRequest(request(changed), reference, secondClient);
    expect(conflicting.status).toBe(409);
    expect(await conflicting.json()).toEqual({ error: "attempt_conflict" });
    const stale = await acceptRsuSurveyRequest(request(ordered, attemptKey, "old"), reference, secondClient);
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: "version_mismatch" });

    const saved = await first.query("select tenant_id, payload from sweep_rsu_retry_rehearsal.answers where campaign_id = $1", [campaignId]);
    expect(saved.rows).toEqual([{ tenant_id: tenantId, payload: ordered }]);
    const newAttempt = await acceptRsuSurveyRequest(request(ordered, randomUUID()), reference, secondClient);
    expect(newAttempt.status).toBe(200);
    expect(await newAttempt.json()).toEqual({ accepted: true });
    const receipts = await first.query(`select count(*)::int as count, count(distinct locator)::int as locators,
      count(distinct comparison)::int as comparisons from sweep_rsu_retry_rehearsal.receipts where campaign_id = $1`, [campaignId]);
    expect(receipts.rows).toEqual([{ count: 2, locators: 2, comparisons: 2 }]);

    await first.query("update sweep_rsu_retry_rehearsal.campaigns set accepts_submissions = false where id = $1", [campaignId]);
    for (const key of [attemptKey, randomUUID()]) {
      const closed = await acceptRsuSurveyRequest(request(ordered, key), reference, secondClient);
      expect(closed.status).toBe(404);
      expect(await closed.json()).toEqual({ error: "campaign_unavailable" });
    }
    const final = await first.query("select count(*)::int as count from sweep_rsu_retry_rehearsal.answers where campaign_id = $1", [campaignId]);
    expect(final.rows).toEqual([{ count: 2 }]);
  });
});
