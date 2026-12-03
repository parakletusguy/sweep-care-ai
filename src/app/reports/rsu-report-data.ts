import { z } from "zod";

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
  body: z.object({
    submissionCounts: countCells,
    metricCounts: z.array(z.object({ metricCode: code, cells: countCells }).strict()),
    metricDistributions: z.array(distribution),
  }).strict(),
}).strict();

export const reportSnapshot = aggregateSnapshot.extend({ status: z.literal("REQUIRES_DISCLOSURE_REVIEW"), createdAt: date });
export const releasedReport = aggregateSnapshot.extend({ releasedAt: date });
export const releasedReportIndex = z.array(aggregateSnapshot.pick({ snapshotId: true, reviewRevision: true }).extend({ releasedAt: date }));
