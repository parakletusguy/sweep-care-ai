import type { Client } from "pg";
import { z } from "zod";
import {
  prepareRsuWaveReportCandidate,
  type RsuReportPolicy,
  type RsuReportSubmission,
  type RsuReportWave,
} from "@/domain/analytics/rsu-wave-report";

const id = z.string().uuid().transform((value) => value.toLowerCase());
const snapshotReference = z.object({
  tenantId: id,
  snapshotId: id,
  reviewRevision: z.number().int().min(1).max(2_147_483_647),
}).strict();

type TenantWave = RsuReportWave & { tenantId: string; reviewRevision: number };
type TenantSubmission = RsuReportSubmission & { tenantId: string };

/** Run using a trusted worker connection and a consistent read of the closed wave. */
export async function saveRsuWaveReportSnapshot(
  connection: Pick<Client, "query">,
  reference: z.input<typeof snapshotReference>,
  source: {
    wave: TenantWave;
    records: readonly TenantSubmission[];
    policy: RsuReportPolicy;
  },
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
    `select private.sweep_save_rsu_report_candidate($1,$2,$3,$4,$5,$6,$7,$8) as outcome`,
    [tenantId, snapshotId, reviewRevision, candidate.campaignId, candidate.noticeVersion,
      candidate.questionnaireVersion, candidate.policyVersion, JSON.stringify(body)],
  );
  const outcome = result.rows[0]?.outcome;
  if (outcome !== "saved" && outcome !== "already_saved" && outcome !== "conflict") {
    throw new Error("The RSU report snapshot write returned an unexpected outcome.");
  }
  return outcome;
}
