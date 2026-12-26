import { z } from "zod";
import { calendarDate } from "@/lib/validation/calendar-date";
import { reportId } from "../rsu-report-data";
import { actionReference, findingCode } from "./action-data";

const reviewerRole = z.enum(["PRIVACY_LEAD", "METHODS_REVIEWER"]);
const decision = z.enum(["APPROVE", "REQUEST_CHANGES"]);
const submissionCount = z.number().int().min(15).max(Number.MAX_SAFE_INTEGER);
const submissionContext = z.object({ submissions: submissionCount,
  outsideValidBase: z.union([z.literal(0), submissionCount]) }).strict();
const aggregate = z.object({ reportReleaseId: reportId, findingId: findingCode, campaignId: reportId,
  value: z.number().finite(), validSubmissions: submissionCount, submissionContext: submissionContext.nullable().default(null) })
  .strict().refine((wave) => !wave.submissionContext ||
    wave.submissionContext.submissions - wave.validSubmissions === wave.submissionContext.outsideValidBase);
const outcome = z.object({ actionId: reportId, measureCode: findingCode, measureVersion: findingCode,
  unit: z.string().min(1), targetValue: z.number().finite(), difference: z.number().finite(), baseline: aggregate, followUp: aggregate,
  delivery: z.object({ completedOn: calendarDate, recordedMilestones: z.number().int().min(0).max(50) }).strict().nullable().default(null),
  interpretation: z.literal("Observed difference between survey waves. Staff participation and other circumstances may vary between waves."),
}).strict();

export const outcomeResult = outcome.extend({ comparisonReviewId: reportId });
export const reviewQueue = z.array(z.object({ actionId: reportId, group: z.string().min(1), measure: findingCode,
  completedAt: z.string().datetime({ offset: true }) }).strict());
export const followUpWorkspace = z.object({
  role: reviewerRole.nullable(),
  choices: z.array(z.object({ snapshotId: reportId, finding: findingCode, group: z.string().min(1), measure: findingCode, closedOn: calendarDate }).strict()),
  approved: z.array(z.object({ id: reportId, closedOn: calendarDate }).strict()),
  review: z.object({ id: reportId.nullable(), preview: outcome,
    decisions: z.array(z.object({ role: reviewerRole, decision, current: z.boolean() }).strict()) }).strict().nullable(),
}).strict();

export const windowRevision = z.number().int().min(0).max(2_147_483_647);
export const followUpWindow = z.object({
  earliestOpening: calendarDate, canPropose: z.boolean(), canDecide: z.boolean(),
  window: z.object({
    revision: windowRevision.positive(), opensOn: calendarDate, closesOn: calendarDate,
    decision: decision.nullable(), currentDecision: z.boolean(), ended: z.boolean(),
  }).strict().nullable(),
}).strict();
export const followUpWindowDates = z.object({ opensOn: calendarDate, closesOn: calendarDate })
  .refine((dates) => dates.opensOn < dates.closesOn);
export const followUpWindowDecision = z.object({ decision });

export const pairSelection = z.object({ snapshot: reportId, finding: findingCode }).strict();
export const reviewSubmission = z.object({ confirmed: z.literal("on"), decision, restart: z.literal("on").optional() });

export function followUpPath(reference: z.infer<typeof actionReference>, selection?: z.infer<typeof pairSelection>) {
  return `/reports/actions/${reference.action}/follow-up?${new URLSearchParams({ tenant: reference.tenant, ...selection })}`;
}
