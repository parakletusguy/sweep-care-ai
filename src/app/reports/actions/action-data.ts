import { z } from "zod";
import { rsuReleasedFindingSchema } from "@/domain/programme/rsu-action-draft";
import { calendarDate } from "@/lib/validation/calendar-date";
import { reportId } from "../rsu-report-data";

const minorAmount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const nonempty = z.string().trim().min(1);
const dateTime = z.string().datetime({ offset: true });
const decision = z.enum(["APPROVE", "REQUEST_CHANGES"]);
export const findingCode = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/);
export const programmeAudience = "RSU_PROGRAMME";
export const actionStates = {
  DRAFT: "Draft", APPROVED: "Approved", CHANGES_REQUESTED: "Changes requested", ACTIVE: "In delivery", COMPLETED: "Completed",
} as const;
export const actionWorkspace = z.object({
  actions: z.array(z.object({ id: reportId, group: nonempty, proposal: nonempty,
    state: z.enum(["DRAFT", "APPROVED", "CHANGES_REQUESTED", "ACTIVE", "COMPLETED"]) }).strict()),
  findings: z.array(z.object({ snapshotId: reportId, code: findingCode, group: nonempty, measure: nonempty }).strict()),
}).strict();

export const draftContext = z.object({
  group: nonempty, measure: nonempty, unit: nonempty, baseline: z.number().finite(),
  validSubmissions: minorAmount.min(15), evidence: nonempty, method: nonempty,
  owners: z.array(z.object({ id: reportId, name: nonempty.nullable() }).strict()),
}).strict();

export const programmeOption = z.object({
  id: reportId, title: nonempty, url: z.string().url().startsWith("https://"), description: nonempty,
  responsibleRole: nonempty, requirements: nonempty, successCriterion: nonempty,
  reviewDueOn: calendarDate, current: z.boolean(),
}).strict();

export const programmeContext = draftContext.extend({ programmeOptions: z.array(programmeOption) }).strict();
export const programmeProposal = z.object({ option: reportId, partners: nonempty.max(2000), deliveryPlan: nonempty.max(4000) }).strict();

export const actionDetail = z.object({
  plan: z.object({
    actionId: reportId, proposedChange: nonempty, ownerUserId: reportId, finding: rsuReleasedFindingSchema,
    budget: z.object({ currency: z.string().regex(/^[A-Z]{3}$/), amountMinorUnits: minorAmount }).strict(),
    targetValue: z.number().finite(), reviewOn: calendarDate,
    milestones: z.array(z.object({ position: z.number().int().min(1).max(50), title: nonempty, dueOn: calendarDate }).strict()).min(1),
    sponsorDecision: z.object({ decision, note: z.string(), decidedAt: dateTime }).strict().nullable(),
  }).strict(),
  canDecide: z.boolean(), isOwner: z.boolean(), ownerName: nonempty.nullable(),
  startedAt: dateTime.nullable(), completedAt: dateTime.nullable(), spentMinorUnits: minorAmount.nullable(),
  completedMilestones: z.array(z.object({ position: z.number().int().min(1).max(50), completedAt: dateTime, note: nonempty }).strict()),
  programme: z.object({ option: programmeOption, partners: nonempty, deliveryPlan: nonempty }).strict().optional(),
}).strict();

export const actionReference = z.object({ tenant: reportId, action: reportId }).strict();
export const draftReference = z.object({ tenant: reportId, snapshot: reportId, finding: findingCode }).strict();
export const draftProposal = z.object({
  proposedChange: nonempty.max(4000), owner: reportId,
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  amount: z.string().regex(/^\d+$/).transform(Number).pipe(minorAmount),
  target: nonempty.transform(Number).pipe(z.number().finite()), reviewOn: calendarDate,
  milestones: z.array(z.object({ title: nonempty.max(300), dueOn: calendarDate }).strict()).min(1).max(50),
}).strict().refine(({ milestones, reviewOn }) => milestones.every(({ dueOn }) => dueOn <= reviewOn));

export const sponsorDecisionInput = z.object({ decision, note: z.string().trim().max(2000), confirmed: z.literal("on") })
  .refine(({ decision, note }) => decision !== "REQUEST_CHANGES" || note.length > 0);
export const deliveryInput = z.discriminatedUnion("transition", [
  z.object({ transition: z.literal("START") }),
  z.object({ transition: z.literal("COMPLETE_MILESTONE"), position: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(50)), note: nonempty.max(2000) }),
  z.object({ transition: z.literal("COMPLETE"), spent: z.string().regex(/^\d+$/).transform(Number).pipe(minorAmount) }),
]);

export function draftPath(reference: z.infer<typeof draftReference>, programme = false) {
  return `/reports/actions/new?${new URLSearchParams({ ...reference, ...(programme && { programme: "1" }) })}`;
}

export function planningAssistantPath(reference: z.infer<typeof draftReference>) {
  return `/reports/actions/planning?${new URLSearchParams(reference)}`;
}

export function detailPath(reference: z.infer<typeof actionReference>) {
  return `/reports/actions/${reference.action}?tenant=${reference.tenant}`;
}
