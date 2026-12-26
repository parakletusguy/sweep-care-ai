import { z } from "zod";
import { calendarDate } from "@/lib/validation/calendar-date";

export const reportId = z.string().uuid();
const code = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/);
const date = z.string().datetime({ offset: true });
const count = z.number().int().min(15).max(Number.MAX_SAFE_INTEGER);
const revision = z.number().int().positive();

const reviewRole = z.enum(["PRIVACY_LEAD", "METHODS_REVIEWER"]);
const reviewDecision = z.enum(["APPROVE", "REQUEST_CHANGES"]);

export const disclosureStatus = z.object({
  reviewRole: z.union([reviewRole, z.literal("VICE_CHANCELLOR")]).nullable(),
  privacyDecision: reviewDecision.nullable(),
  methodsDecision: reviewDecision.nullable(),
  hasDecided: z.boolean(),
}).strict();

export const disclosureDecisionInput = z.object({
  tenantId: reportId,
  snapshotId: reportId,
  role: reviewRole,
  decision: reviewDecision,
  confirmed: z.literal("on"),
});

export const sponsorStatus = z.object({
  isSponsor: z.boolean(),
  approvedAt: date.nullable(),
  hasCurrentApprovals: z.boolean(),
}).strict();

export const sponsorSignoffInput = disclosureDecisionInput.pick({ tenantId: true, snapshotId: true, confirmed: true });

export const reportIndex = z.array(z.object({
  snapshot_id: reportId,
  review_revision: revision,
  policy_version: code,
  created_at: date,
}).strict());

function reportCells<T extends z.ZodRawShape>(value: T) {
  return z.array(z.discriminatedUnion("scope", [
    z.object({ scope: z.literal("rsu"), ...value }).strict(),
    z.object({ scope: z.literal("faculty"), facultyCode: code, ...value }).strict(),
    z.object({ scope: z.literal("department"), facultyCode: code, departmentCode: code, ...value }).strict(),
    z.object({ scope: z.literal("staff-category"), staffCategory: z.enum(["academic", "non-academic"]), ...value }).strict(),
  ])).min(1);
}

const countCells = reportCells({ validSubmissions: count.nullable() });
const distribution = z.object({
  metricCode: code,
  categoryCodes: z.array(code).min(2),
  cells: reportCells({ counts: z.array(count).min(2).nullable() }),
}).strict().refine(({ cells, categoryCodes }) => cells.every((cell) => cell.counts === null || cell.counts.length === categoryCodes.length));

const aggregateSnapshot = z.object({
  snapshotId: reportId,
  reviewRevision: revision,
  campaignId: reportId,
  noticeVersion: code,
  questionnaireVersion: code,
  policyVersion: code,
  groupLabels: z.array(z.discriminatedUnion("scope", [
    z.object({ scope: z.literal("faculty"), facultyCode: code, label: z.string().trim().min(1).max(500) }).strict(),
    z.object({ scope: z.literal("department"), facultyCode: code, departmentCode: code, label: z.string().trim().min(1).max(500) }).strict(),
  ])).optional(),
  body: z.object({
    submissionCounts: countCells,
    metricCounts: z.array(z.object({ metricCode: code, cells: countCells }).strict()),
    metricDistributions: z.array(distribution),
  }).strict(),
}).strict();

export const reportSnapshot = aggregateSnapshot.extend({ status: z.literal("REQUIRES_DISCLOSURE_REVIEW"), createdAt: date });
export const releasedReport = aggregateSnapshot.extend({
  releasedAt: date,
  collection: z.object({ openedOn: calendarDate, closedOn: calendarDate, populationVersion: code }).strict().optional(),
});
export const releasedReportIndex = z.array(aggregateSnapshot.pick({ snapshotId: true, reviewRevision: true }).extend({ releasedAt: date }));

export const releaseManifestIndex = z.array(z.object({ id: reportId, expiresAt: date }).strict());
export const releaseManifest = z.object({
  manifestId: reportId, snapshotId: reportId, role: z.union([reviewRole, z.literal("VICE_CHANCELLOR")]),
  openedOn: calendarDate, closedOn: calendarDate, populationVersion: code, expiresAt: date, expired: z.boolean(),
  releasedAt: date.nullable(), withdrawnAt: date.nullable(), anotherManifestReleased: z.boolean(), configurationValid: z.boolean(),
  audience: z.array(z.object({ id: z.string(), name: z.string().nullable(), canPlan: z.boolean(), active: z.boolean() }).strict()),
  findings: z.array(z.object({ code, group: z.string(), evidence: z.string(), method: z.string(), validSubmissions: count,
    metric: code, category: code, value: z.number().min(0).max(100) }).strict()),
  decisions: z.array(z.object({ role: reviewRole, decision: reviewDecision, current: z.boolean() }).strict()),
}).strict();

export const distributionReference = z.object({ tenant: reportId, snapshot: reportId, manifest: reportId }).strict();
export const distributionCommand = z.object({ confirmed: z.literal("on"), decision: z.enum(["APPROVE", "REQUEST_CHANGES", "PUBLISH", "WITHDRAW"]) });

export function distributionReviewPath(reference: z.infer<typeof distributionReference>) {
  return `/reports/rsu/${reference.snapshot}/release/${reference.manifest}?tenant=${reference.tenant}`;
}
