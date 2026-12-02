import { z } from "zod";
import { calendarDate } from "@/lib/validation/calendar-date";

const uuid = z.string().uuid().transform((value) => value.toLowerCase());
const nonempty = z.string().trim().min(1);
const safeCount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);

const proposalSchema = z.object({
  proposedChange: nonempty,
  ownerUserId: uuid,
  budget: z.object({ currency: z.string().regex(/^[A-Z]{3}$/), amountMinorUnits: safeCount }).strict(),
  milestones: z.array(z.object({ title: nonempty, dueOn: calendarDate }).strict()).min(1),
  targetValue: z.number().finite(),
  reviewOn: calendarDate,
}).strict();

export const rsuReleasedFindingSchema = z.object({
  state: z.literal("RELEASED"),
  tenantId: uuid,
  reportReleaseId: nonempty,
  findingId: nonempty,
  affectedGroup: nonempty,
  evidenceReference: nonempty,
  methodNote: nonempty,
  validSubmissions: safeCount.min(15),
  measure: z.object({
    code: nonempty,
    version: nonempty,
    unit: nonempty,
    baselineValue: z.number().finite(),
  }).strict(),
}).strict();

const ownerSchema = z.object({ tenantId: uuid, userId: uuid, isActive: z.literal(true) }).strict();

type ActionDraft = z.infer<typeof proposalSchema> & {
  state: "DRAFT";
  tenantId: string;
  finding: z.infer<typeof rsuReleasedFindingSchema>;
};

type DraftResult =
  | { ok: true; draft: ActionDraft }
  | { ok: false; reason: "invalid_proposal" | "finding_unavailable" | "owner_unavailable" };

/** Use the finding and owner resolved by an authorized server read for this organization. */
export function prepareRsuActionDraft(input: unknown, context: {
  tenantId: string;
  releasedFinding: unknown;
  eligibleOwner: unknown;
}): DraftResult {
  const tenant = uuid.safeParse(context.tenantId);
  const finding = rsuReleasedFindingSchema.safeParse(context.releasedFinding);
  if (!tenant.success || !finding.success || finding.data.tenantId !== tenant.data) {
    return { ok: false, reason: "finding_unavailable" };
  }

  const proposal = proposalSchema.safeParse(input);
  if (!proposal.success || proposal.data.milestones.some(({ dueOn }) => dueOn > proposal.data.reviewOn)) {
    return { ok: false, reason: "invalid_proposal" };
  }

  const owner = ownerSchema.safeParse(context.eligibleOwner);
  if (!owner.success || owner.data.tenantId !== tenant.data || owner.data.userId !== proposal.data.ownerUserId) {
    return { ok: false, reason: "owner_unavailable" };
  }

  return {
    ok: true,
    draft: { ...proposal.data, state: "DRAFT", tenantId: tenant.data, finding: finding.data },
  };
}
