import { z } from "zod";
import { calendarDate } from "@/lib/validation/calendar-date";
import { rsuReleasedFindingSchema } from "./rsu-action-draft";

const uuid = z.string().uuid().transform((value) => value.toLowerCase());
const identifier = z.string().trim().min(1);
const findingReference = rsuReleasedFindingSchema.pick({ reportReleaseId: true, findingId: true });

const completedAction = z.object({
  actionId: uuid,
  tenantId: uuid,
  state: z.literal("COMPLETED"),
  baseline: findingReference,
  startedOn: calendarDate,
  completedOn: calendarDate,
  targetValue: z.number().finite(),
}).strict();

const releasedWave = z.object({
  campaignId: uuid,
  opensOn: calendarDate,
  closesOn: calendarDate,
  questionnaireVersion: identifier,
  reportPolicyVersion: identifier,
  populationCode: identifier,
  populationVersion: identifier,
  finding: rsuReleasedFindingSchema,
}).strict();

const comparisonApproval = z.object({
  reviewId: uuid,
  tenantId: uuid,
  actionId: uuid,
  state: z.literal("APPROVED"),
  baseline: findingReference,
  followUp: findingReference,
}).strict();

function sameFinding(a: z.infer<typeof findingReference>, b: z.infer<typeof findingReference>) {
  return a.reportReleaseId === b.reportReleaseId && a.findingId === b.findingId;
}

/** Compare independently collected aggregates resolved by authorized server reads. */
export function prepareRsuActionOutcome(context: {
  action: unknown;
  baselineWave: unknown;
  followUpWave: unknown;
  approvedComparison: unknown;
}) {
  const action = completedAction.safeParse(context.action);
  if (!action.success) return { ok: false, reason: "action_unavailable" } as const;

  const baseline = releasedWave.safeParse(context.baselineWave);
  const followUp = releasedWave.safeParse(context.followUpWave);
  if (!baseline.success || !followUp.success) return { ok: false, reason: "wave_unavailable" } as const;

  const plan = action.data;
  const before = baseline.data;
  const after = followUp.data;
  if (before.finding.tenantId !== plan.tenantId || after.finding.tenantId !== plan.tenantId ||
      !sameFinding(plan.baseline, before.finding)) {
    return { ok: false, reason: "wave_unavailable" } as const;
  }

  // The persisted review covers the exact action and findings for both methods and disclosure.
  const approval = comparisonApproval.safeParse(context.approvedComparison);
  if (!approval.success || approval.data.actionId !== plan.actionId || approval.data.tenantId !== plan.tenantId ||
      !sameFinding(approval.data.baseline, before.finding) || !sameFinding(approval.data.followUp, after.finding)) {
    return { ok: false, reason: "comparison_unapproved" } as const;
  }

  const beforeMeasure = before.finding.measure;
  const afterMeasure = after.finding.measure;
  const orderedWindows = before.opensOn < before.closesOn && before.closesOn <= plan.startedOn &&
    plan.startedOn <= plan.completedOn && plan.completedOn < after.opensOn && after.opensOn < after.closesOn;
  const samePopulation = before.populationCode === after.populationCode && before.populationVersion === after.populationVersion;
  const sameMethod = before.questionnaireVersion === after.questionnaireVersion &&
    before.reportPolicyVersion === after.reportPolicyVersion && beforeMeasure.code === afterMeasure.code &&
    beforeMeasure.version === afterMeasure.version && beforeMeasure.unit === afterMeasure.unit;
  const difference = afterMeasure.baselineValue - beforeMeasure.baselineValue;
  if (before.campaignId === after.campaignId || before.finding.reportReleaseId === after.finding.reportReleaseId ||
      !orderedWindows || !samePopulation || !sameMethod || !Number.isFinite(difference)) {
    return { ok: false, reason: "waves_not_comparable" } as const;
  }

  return {
    ok: true,
    outcome: {
      actionId: plan.actionId,
      comparisonReviewId: approval.data.reviewId,
      measureCode: beforeMeasure.code,
      measureVersion: beforeMeasure.version,
      unit: beforeMeasure.unit,
      baseline: {
        ...approval.data.baseline,
        campaignId: before.campaignId,
        value: beforeMeasure.baselineValue,
        validSubmissions: before.finding.validSubmissions,
      },
      followUp: {
        ...approval.data.followUp,
        campaignId: after.campaignId,
        value: afterMeasure.baselineValue,
        validSubmissions: after.finding.validSubmissions,
      },
      difference,
      targetValue: plan.targetValue,
      interpretation: "Observed difference between survey waves. Staff participation and other circumstances may vary between waves.",
    },
  } as const;
}
