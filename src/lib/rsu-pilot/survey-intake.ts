import {
  validateRsuSurveySubmission,
  type ValidatedRsuSurveySubmission,
} from "@/domain/assessment/rsu-survey-submission";
import { privateNoStoreJson } from "@/lib/http/private-response";

export type RsuIntakeWrite = {
  campaignId: string;
  attemptKey: string;
  submission: ValidatedRsuSurveySubmission;
};

type WriteOutcome =
  | "accepted"
  | "replayed"
  | "campaign_unavailable"
  | "version_mismatch"
  | "attempt_conflict";

type SurveyIntake = {
  maxBodyBytes: number;
  loadOpenCampaign: (reference: string) => Promise<{ id: string; definition: unknown } | null>;
  /** Recheck state and versions while atomically processing the answer and retry receipt. */
  writeSubmission: (write: RsuIntakeWrite) => Promise<WriteOutcome>;
};

type IntakeError =
  | "unsupported_media_type"
  | "payload_too_large"
  | "invalid_submission"
  | "campaign_unavailable"
  | "version_mismatch"
  | "attempt_conflict"
  | "intake_unavailable";

const statusByError: Record<IntakeError, number> = {
  unsupported_media_type: 415,
  payload_too_large: 413,
  invalid_submission: 400,
  campaign_unavailable: 404,
  version_mismatch: 409,
  attempt_conflict: 409,
  intake_unavailable: 503,
};
const privateHeaders = { "Referrer-Policy": "no-referrer" };

function reject(error: IntakeError) {
  return privateNoStoreJson({ error }, { status: statusByError[error], headers: privateHeaders });
}

async function readBoundedJson(request: Request, limit: number): Promise<
  { body: unknown } | { error: "payload_too_large" | "invalid_submission" }
> {
  const length = request.headers.get("content-length");
  if (length !== null) {
    if (!/^\d+$/.test(length)) return { error: "invalid_submission" };
    if (Number(length) > limit) return { error: "payload_too_large" };
  }

  const reader = request.body?.getReader();
  if (!reader) return { error: "invalid_submission" };
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let content = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) return { error: "payload_too_large" };
      content += decoder.decode(value, { stream: true });
    }
    return { body: JSON.parse(content + decoder.decode()) as unknown };
  } catch {
    return { error: "invalid_submission" };
  } finally {
    // An incomplete or invalid body must not keep being read in the background.
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** Handle the POST body for an exact shared campaign reference selected by the router. */
export async function acceptRsuSurveyRequest(request: Request, reference: string, intake: SurveyIntake) {
  if (!Number.isSafeInteger(intake.maxBodyBytes) || intake.maxBodyBytes <= 0) return reject("intake_unavailable");
  const mediaType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  const encoding = request.headers.get("content-encoding")?.trim().toLowerCase();
  if (mediaType !== "application/json" || (encoding && encoding !== "identity")) {
    return reject("unsupported_media_type");
  }

  try {
    const body = await readBoundedJson(request, intake.maxBodyBytes);
    if ("error" in body) return reject(body.error);

    const campaign = await intake.loadOpenCampaign(reference);
    if (!campaign) return reject("campaign_unavailable");
    const result = validateRsuSurveySubmission(body.body, campaign.definition);
    if (!result.ok) {
      return reject(result.reason === "invalid_questionnaire" ? "intake_unavailable" : result.reason);
    }

    const outcome = await intake.writeSubmission({
      campaignId: campaign.id,
      attemptKey: result.attemptKey,
      submission: result.submission,
    });
    switch (outcome) {
      case "accepted":
      case "replayed":
        return privateNoStoreJson({ accepted: true }, { headers: privateHeaders });
      case "campaign_unavailable":
      case "version_mismatch":
      case "attempt_conflict":
        return reject(outcome);
      default:
        return reject("intake_unavailable");
    }
  } catch {
    // Errors from storage and validation may include request or query details.
    return reject("intake_unavailable");
  }
}
