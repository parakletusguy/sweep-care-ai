import { z } from "zod";
import { calendarDate } from "@/lib/validation/calendar-date";
import { reportId } from "../rsu-report-data";
import { actionReference, findingCode } from "./action-data";

const reviewerRole = z.enum(["PRIVACY_LEAD", "METHODS_REVIEWER"]);
const decision = z.enum(["APPROVE", "REQUEST_CHANGES"]);
const aggregate = z.object({ reportReleaseId: reportId, findingId: findingCode, campaignId: reportId,
  value: z.number().finite(), validSubmissions: z.number().int().min(15).max(Number.MAX_SAFE_INTEGER) }).strict();
const outcome = z.object({ actionId: reportId, measureCode: findingCode, measureVersion: findingCode,
  unit: z.string().min(1), targetValue: z.number().finite(), difference: z.number().finite(), baseline: aggregate, followUp: aggregate,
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

export const pairSelection = z.object({ snapshot: reportId, finding: findingCode }).strict();
export const reviewSubmission = z.object({ confirmed: z.literal("on"), decision, restart: z.literal("on").optional() });

export function followUpPath(reference: z.infer<typeof actionReference>, selection?: z.infer<typeof pairSelection>) {
  return `/reports/actions/${reference.action}/follow-up?${new URLSearchParams({ tenant: reference.tenant, ...selection })}`;
}
