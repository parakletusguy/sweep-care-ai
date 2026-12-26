import {
  validateRsuSurveySubmission,
  type ValidatedRsuSurveySubmission,
} from "@/domain/assessment/rsu-survey-submission";
import type { RsuSessionFeedback } from "@/domain/scoring/rsu-session-feedback";
import { readBoundedText } from "@/lib/http/bounded-text";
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
  loadOpenCampaign: (reference: string) => Promise<{
    id: string;
    definition: unknown;
    sessionFeedback?: ((submission: ValidatedRsuSurveySubmission) => RsuSessionFeedback | null) | null;
  } | null>;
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
  const body = await readBoundedText(request, limit);
  if ("error" in body) return { error: body.error === "too_large" ? "payload_too_large" : "invalid_submission" };
  try {
    return { body: JSON.parse(body.text) as unknown };
  } catch {
    return { error: "invalid_submission" };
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
      case "replayed": {
        const feedback = campaign.sessionFeedback?.(result.submission);
        return privateNoStoreJson(feedback ? { accepted: true, feedback } : { accepted: true }, { headers: privateHeaders });
      }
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
