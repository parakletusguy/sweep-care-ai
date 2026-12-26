import { z } from "zod";
import { calendarDate } from "@/lib/validation/calendar-date";

export const hostDraftRoles = ["ORG_ADMIN", "WELLBEING_PROFESSIONAL", "TRAINER_FACILITATOR"];
export const draftId = z.string().uuid();
export const hostScenario = z.enum(["classroom", "centre", "training", "recovery"]);
const privacyMode = z.enum(["anonymous", "identified"]);
const dateInput = z.union([z.literal(""), calendarDate]).transform((value) => value || null);
const singleLine = (min: number) => z.string().trim().min(min).max(160).regex(/^[^\x00-\x1f\x7f]+$/);

export const draftFields = z.object({
  title: singleLine(3), audience: singleLine(2), privacy: privacyMode,
  opensOn: dateInput, closesOn: dateInput,
}).refine(({ opensOn, closesOn }) => (opensOn === null && closesOn === null)
  || (opensOn !== null && closesOn !== null && opensOn < closesOn));

export const saveDraftReference = z.object({
  tenant: draftId, id: draftId, scenario: hostScenario, revision: z.number().int().min(0).max(2147483647),
}).strict();

export const draftRow = z.object({
  id: draftId, created_by: draftId, scenario: hostScenario, title: z.string(), audience_label: z.string(),
  privacy_mode: privacyMode, opens_on: calendarDate.nullable(), closes_on: calendarDate.nullable(),
  revision: z.number().int().positive(),
}).strict();

export const reviewRevision = z.string().regex(/^[1-9]\d{0,9}$/).transform(Number).pipe(z.number().int().max(2147483647));
export const reviewCopy = draftRow.omit({ id: true, created_by: true }).extend({ saved_at: z.string().datetime({ offset: true }) });
export const reviewSupport = z.object({ directoryId: draftId.nullable(), currentListings: z.number().int().nonnegative(),
  recordedAt: z.string().datetime({ offset: true }).nullable(), recordedRouteAvailable: z.boolean() }).strict();
export const approvedHostTool = z.object({ approvalId: draftId, version: z.number().int().positive(), label: z.string(),
  purpose: z.string(), limits: z.string(), seconds: z.number().int().positive(), current: z.boolean() }).strict();
export const hostReviewTools = z.object({ selected: approvedHostTool.nullable(), available: z.array(approvedHostTool) }).strict();
export const publicationDecision = z.enum(["approved", "changes_requested"]);
export const publicationNotice = z.string().trim().min(1).max(8000);
export const publicationReview = z.object({
  copy: reviewCopy, currentRevision: z.boolean(), datesReady: z.boolean(), tool: approvedHostTool.nullable(),
  supportDirectoryId: draftId.nullable(), ready: z.boolean(), canSubmit: z.boolean(), canDecide: z.boolean(),
  notice: z.string().nullable(), decision: publicationDecision.nullable(),
}).strict();
export const publicationReference = z.object({ tenant: draftId, id: draftId, revision: z.number().int().positive().max(2147483647) }).strict();
export const collectionPauseVersion = z.number().int().nonnegative().max(2147483647);
export const hostCollectionStatus = z.object({
  canPublish: z.boolean(), canClose: z.boolean(), reference: draftId.nullable(), closed: z.boolean(),
  canPause: z.boolean().default(false), canResume: z.boolean().default(false), paused: z.boolean().default(false),
  pauseVersion: collectionPauseVersion.default(0),
  rsuReviewRevision: z.number().int().positive().nullable().default(null),
  entryCode: z.string().regex(/^[a-f0-9]{20}$/).nullable(),
  rawDeleteOn: calendarDate.nullable(), rawDeletedAt: z.string().datetime({ offset: true }).nullable(),
  rawRetentionStatus: z.enum(["scheduled", "due", "verified", "needs_review"]).nullable().default(null),
}).strict();
export const hostFollowUp = z.object({
  linked: z.boolean(), blocked: z.boolean(),
  choices: z.array(z.object({
    actionId: draftId, revision: z.number().int().positive().max(2147483647), title: z.string(),
    opensOn: calendarDate, closesOn: calendarDate,
  }).strict()),
}).strict();

export function hostPublicationPath(tenant: string, id: string, revision: number) {
  return `/wellbeing-check/drafts/publication?${new URLSearchParams({ tenant, draft: id, review: String(revision) })}`;
}

export function hostDraftPath(tenant?: string, selection?: { draft: string } | { context: string }) {
  const query = new URLSearchParams({ ...(tenant && { tenant }), ...selection });
  return query.size ? `/wellbeing-check/drafts?${query}` : "/wellbeing-check/drafts";
}
