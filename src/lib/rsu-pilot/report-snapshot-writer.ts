import type { Client } from "pg";
import { z } from "zod";
import {
  prepareRsuWaveReportCandidate,
  type RsuReportPolicy,
  type RsuReportSubmission,
  type RsuReportWave,
} from "@/domain/analytics/rsu-wave-report";
import { calendarDate } from "@/lib/validation/calendar-date";

const id = z.string().uuid().transform((value) => value.toLowerCase());
const snapshotReference = z.object({
  tenantId: id,
  snapshotId: id,
  reviewRevision: z.number().int().min(1).max(2_147_483_647),
}).strict();
const sourceReference = snapshotReference.omit({ reviewRevision: true });
const reportCode = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/);
const policyFormat = z.object({
  version: reportCode,
  minimumValidSubmissions: z.number().int().safe().min(15),
  faculties: z.array(z.object({ code: reportCode, departmentCodes: z.array(reportCode) }).strict()),
  metrics: z.array(z.object({
    code: reportCode,
    allOf: z.array(z.object({ itemCode: reportCode, anyOf: z.array(reportCode).min(1).optional() }).strict()).min(1),
    distribution: z.object({
      itemCode: reportCode,
      categories: z.array(z.object({ code: reportCode, optionCodes: z.array(reportCode).min(1) }).strict()).min(2),
    }).strict().optional(),
  }).strict()),
  scoreDistribution: z.object({
    code: reportCode,
    ranges: z.array(z.object({ minimum: z.number().int().safe().nonnegative(), maximum: z.number().int().safe().nonnegative() }).strict()).min(2),
  }).strict().optional(),
  classificationItems: z.object({
    faculty: reportCode.optional(), department: reportCode.optional(), staffCategory: reportCode.optional(),
    departmentByFaculty: z.array(z.object({ facultyCode: reportCode, itemCode: reportCode }).strict()).optional(),
  }).strict().optional(),
}).strict();
const sourceFormat = z.object({
  wave: z.object({
    tenantId: id, campaignId: id, reviewRevision: snapshotReference.shape.reviewRevision, state: z.literal("closed"),
    questionnaire: z.object({ noticeVersion: reportCode, questionnaireVersion: reportCode, items: z.array(z.unknown()) }).strict(),
    scoreConfiguration: z.unknown().optional(),
    openedOn: calendarDate, closedOn: calendarDate, populationVersion: reportCode,
  }).strict(),
  policy: policyFormat,
  answers: z.array(z.unknown()),
}).strict();

type TenantWave = RsuReportWave & { tenantId: string; reviewRevision: number };
type TenantSubmission = RsuReportSubmission & { tenantId: string };
type CandidateSource = { wave: TenantWave; records: readonly TenantSubmission[]; policy: RsuReportPolicy };
const candidateWrite = "select private.sweep_save_rsu_report_candidate($1,$2,$3,$4,$5,$6,$7,$8) as outcome";
const closedWaveWrite = "select private.sweep_save_rsu_closed_wave_candidate($1,$2,$3,$4,$5,$6,$7,$8) as outcome";

/** Run using a trusted worker connection and a consistent read of the closed wave. */
export async function saveRsuWaveReportSnapshot(
  connection: Pick<Client, "query">,
  reference: z.input<typeof snapshotReference>,
  source: CandidateSource,
) {
  const outcome = await writeReportSnapshot(connection, reference, source, candidateWrite);
  if (outcome === "unavailable") throw new Error("The RSU report snapshot write returned an unexpected outcome.");
  return outcome;
}

async function writeReportSnapshot(
  connection: Pick<Client, "query">,
  reference: z.input<typeof snapshotReference>,
  source: CandidateSource,
  statement: typeof candidateWrite | typeof closedWaveWrite,
) {
  const parsed = snapshotReference.safeParse(reference);
  const campaignId = id.safeParse(source.wave.campaignId);
  if (!parsed.success || !campaignId.success) throw new Error("Invalid RSU snapshot reference.");

  const { tenantId, snapshotId, reviewRevision } = parsed.data;
  if (source.wave.tenantId !== tenantId || source.wave.reviewRevision !== reviewRevision ||
      source.records.some((record) => record.tenantId !== tenantId)) {
    throw new Error("The RSU report source does not match the intended organization and review copy.");
  }

  const candidate = prepareRsuWaveReportCandidate({ ...source.wave, campaignId: campaignId.data }, source.records, source.policy);
  const { submissionCounts, metricCounts, metricDistributions } = candidate;
  const body = { submissionCounts, metricCounts, metricDistributions };
  const result = await connection.query<{ outcome: string }>(
    statement,
    [tenantId, snapshotId, reviewRevision, candidate.campaignId, candidate.noticeVersion,
      candidate.questionnaireVersion, candidate.policyVersion, JSON.stringify(body)],
  );
  const outcome = result.rows[0]?.outcome;
  if (outcome !== "saved" && outcome !== "already_saved" && outcome !== "conflict" && outcome !== "unavailable") {
    throw new Error("The RSU report snapshot write returned an unexpected outcome.");
  }
  return outcome;
}

/** Use a dedicated worker connection so the source locks cover calculation and persistence. */
export async function prepareAuthorizedRsuClosedWaveReport(
  connection: Pick<Client, "query">,
  reference: z.input<typeof sourceReference>,
) {
  const { tenantId, snapshotId } = sourceReference.parse(reference);
  await connection.query("begin isolation level read committed");
  try {
    await connection.query("set local idle_in_transaction_session_timeout = '30s'");
    const { rows } = await connection.query<{ source: unknown }>(
      "select private.sweep_load_rsu_closed_wave_source($1,$2) as source", [tenantId, snapshotId],
    );
    if (rows[0]?.source === null) {
      await connection.query("commit");
      return "unavailable";
    }
    const { wave, policy, answers } = sourceFormat.parse(rows[0]?.source);
    const { noticeVersion, questionnaireVersion } = wave.questionnaire;
    const records = answers.map((payload) => ({
      tenantId: wave.tenantId, campaignId: wave.campaignId,
      submission: { noticeVersion, questionnaireVersion, answers: payload },
    }));
    const result = await writeReportSnapshot(connection, { tenantId, snapshotId, reviewRevision: wave.reviewRevision },
      { wave, records, policy }, closedWaveWrite);
    await connection.query("commit");
    return result;
  } catch (error) {
    await connection.query("rollback");
    throw error;
  }
}
