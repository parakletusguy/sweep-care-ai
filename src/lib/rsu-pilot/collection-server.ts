import "server-only";
import { Pool } from "pg";
import { z } from "zod";
import { prepareRsuHostQuestionnaire } from "@/domain/assessment/rsu-host-questionnaire";
import { intakeDatabaseConfig } from "./intake-database.mjs";
import { protectRsuRetryReceipt } from "./retry-receipt";
import { surveyHostSettings } from "./survey-host";
import type { RsuIntakeWrite } from "./survey-intake";

const referenceFormat = z.string().uuid();
const collectionFormat = z.object({
  id: referenceFormat,
  title: z.string(),
  notice: z.string(),
  supportDirectoryId: referenceFormat,
  estimatedSeconds: z.number().int().positive().optional(),
  definition: z.unknown(),
  presentation: z.unknown(),
}).strict();
const outcomes = z.enum(["accepted", "replayed", "campaign_unavailable", "version_mismatch", "attempt_conflict"]);

let pool: Pool | undefined;

export function collectionPublicationConfigured() {
  const host = surveyHostSettings();
  return host.separate ? !host.surveyOnly && host.origin !== null : getHostCollectionServer() !== null;
}

export function getHostCollectionServer() {
  const host = surveyHostSettings();
  if (host.separate && (!host.surveyOnly || !host.origin)) return null;
  const config = intakeDatabaseConfig(process.env.SWEEP_ANONYMOUS_DATABASE_URL, process.env.SWEEP_ANONYMOUS_DATABASE_CA);
  const locatorHex = process.env.SWEEP_ANONYMOUS_LOCATOR_KEY;
  const comparisonHex = process.env.SWEEP_ANONYMOUS_COMPARISON_KEY;
  if (!config || !locatorHex || !comparisonHex || !/^[a-f0-9]{64}$/i.test(locatorHex)
    || !/^[a-f0-9]{64}$/i.test(comparisonHex) || locatorHex.toLowerCase() === comparisonHex.toLowerCase()) return null;
  const receiptKeys = { locatorKey: Buffer.from(locatorHex, "hex"), comparisonKey: Buffer.from(comparisonHex, "hex") };

  if (!pool) {
    pool = new Pool({ ...config, max: 3, connectionTimeoutMillis: 3000, query_timeout: 5000, allowExitOnIdle: true });
    // The route returns a generic unavailable response. Driver messages can include connection details.
    pool.on("error", () => {});
  }
  const database = pool;
  return {
    maxBodyBytes: 65536,
    async resolveOpenCode(code: string) {
      const { rows } = await database.query<{ reference: unknown }>(
        "select private.sweep_resolve_open_host_collection_code($1) as reference", [code],
      );
      const reference = referenceFormat.safeParse(rows[0]?.reference);
      return reference.success ? reference.data : null;
    },
    async loadOpenCampaign(reference: string) {
      if (!referenceFormat.safeParse(reference).success) return null;
      const { rows } = await database.query<{ collection: unknown }>(
        "select private.sweep_load_open_host_collection($1) as collection", [reference],
      );
      const decoded = collectionFormat.safeParse(rows[0]?.collection);
      if (!decoded.success) return null;
      const { definition, presentation, ...campaign } = decoded.data;
      const questionnaire = prepareRsuHostQuestionnaire({ definition, presentation });
      if (!questionnaire) return null;
      const { language, introduction, attribution, items, sessionFeedback, noticeVersion, questionnaireVersion } = questionnaire;
      return {
        ...campaign, definition, language, introduction, attribution, items, noticeVersion, questionnaireVersion,
        sessionFeedback: sessionFeedback?.calculate ?? null,
      };
    },
    async loadClosedSupportDirectory(reference: string) {
      if (!referenceFormat.safeParse(reference).success) return null;
      const { rows } = await database.query<{ directory: unknown }>(
        "select private.sweep_closed_host_support_directory($1) as directory", [reference],
      );
      return referenceFormat.safeParse(rows[0]?.directory).data ?? null;
    },
    async writeSubmission(write: RsuIntakeWrite) {
      const { locator, comparison } = protectRsuRetryReceipt(write, receiptKeys);
      const { noticeVersion, questionnaireVersion, answers } = write.submission;
      const { rows } = await database.query<{ outcome: unknown }>(
        "select private.sweep_write_host_collection_answer($1,$2,$3,$4,$5,$6) as outcome",
        [write.campaignId, noticeVersion, questionnaireVersion, locator, comparison, JSON.stringify(answers)],
      );
      return outcomes.parse(rows[0]?.outcome);
    },
  };
}
