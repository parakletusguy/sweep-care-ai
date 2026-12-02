import { createHmac } from "node:crypto";
import type { RsuIntakeWrite } from "./survey-intake";

/** Derive the two receipt fields from an intake-validated, canonically ordered submission. */
export function protectRsuRetryReceipt(
  { campaignId, attemptKey, submission }: RsuIntakeWrite,
  { locatorKey, comparisonKey }: { locatorKey: Buffer; comparisonKey: Buffer },
) {
  // Distinct random 32-byte keys are provisioned by the server operator.
  if (locatorKey.length !== 32 || comparisonKey.length !== 32 || locatorKey.equals(comparisonKey)) {
    throw new Error("Invalid RSU receipt key configuration.");
  }

  const scope = [campaignId, attemptKey];
  const answers = submission.answers.map(({ itemCode, response }) => response.status === "answered"
    ? [itemCode, response.status, ...response.optionCodes]
    : [itemCode, response.status]);

  return {
    locator: createHmac("sha256", locatorKey)
      .update(JSON.stringify(["rsu-retry-locator-v1", ...scope])).digest(),
    comparison: createHmac("sha256", comparisonKey)
      .update(JSON.stringify(["rsu-retry-comparison-v1", ...scope, submission.noticeVersion, submission.questionnaireVersion, answers]))
      .digest(),
  };
}
