import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { extname } from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";

export async function assembleStaffQuestionnaire(reviewFile) {
  const sourceDirectory = new URL("../src/", import.meta.url);
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) return nextResolve(new URL(`${specifier.slice(2)}.ts`, sourceDirectory).href, context);
      if (context.parentURL?.startsWith(sourceDirectory.href) && /^\.\.?\//.test(specifier) && !extname(specifier)) {
        return nextResolve(new URL(`${specifier}.ts`, context.parentURL).href, context);
      }
      return nextResolve(specifier, context);
    },
  });
  try {
    const input = JSON.parse(await readFile(reviewFile, "utf8"));
    const { prepareRsuStaffQuestionnaire } = await import("../src/domain/assessment/rsu-staff-questionnaire.ts");
    return prepareRsuStaffQuestionnaire(input);
  } finally {
    hook.deregister();
  }
}

export async function verifyStaffQuestionnaireRegistration(connection, instrument, scope) {
  if (!instrument.reportClassification) return { passed: false, status: "staff_classification_missing" };
  const { rows: [evidence] } = await connection.query(`
    select
      version.id = $5::uuid and version.definition = $6::jsonb and version.scoring_rules = $7::jsonb
        as matches_reviewed_version,
      approval.instrument_digest = private.sweep_host_instrument_digest(version.definition, version.scoring_rules)
        as matches_registration_digest,
      approval.scenario = copy.scenario and copy.privacy_mode = 'anonymous' as matches_host_review,
      assessment.status = 'PUBLISHED' and version.published_at is not null and approval.withdrawn_at is null
        as available_tool,
      binding.approval_id = approval.id as bound_to_review,
      binding.approval_id is null or binding.approval_id = approval.id as compatible_binding,
      encode(approval.instrument_digest, 'hex') as registered_digest
    from public.sweep_host_campaign_review_copies as copy
    join public.sweep_tenants as tenant on tenant.id = copy.tenant_id and tenant.is_active
    join private.sweep_host_tool_approvals as approval on approval.tenant_id = copy.tenant_id and approval.id = $4::uuid
    join public.sweep_assessment_versions as version on version.id = approval.version_id and version.tenant_id = approval.tenant_id
    join public.sweep_assessments as assessment on assessment.id = version.assessment_id and assessment.tenant_id = version.tenant_id
    left join private.sweep_host_review_tool_bindings as binding on binding.tenant_id = copy.tenant_id
      and binding.draft_id = copy.draft_id and binding.revision = copy.revision
    where copy.tenant_id = $1::uuid and copy.draft_id = $2::uuid and copy.revision = $3::integer
  `, [scope.tenant, scope.draft, scope.revision, scope.approval, scope.version,
    JSON.stringify(instrument.definition), JSON.stringify(instrument.scoringRules)]);
  if (!evidence) return { passed: false, status: "registration_unavailable" };
  const passed = evidence.matches_reviewed_version && evidence.matches_registration_digest && evidence.matches_host_review
    && evidence.available_tool && evidence.compatible_binding;
  return { ...evidence, bound_to_review: evidence.bound_to_review === true, passed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [reviewFile, flag, tenant, draft, revision, approval, version, ...extra] = process.argv.slice(2);
  const verify = flag === "--verify-registration";
  const connectionString = process.env.SWEEP_RSU_TOOL_REVIEW_DATABASE_URL;
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const validScope = [tenant, draft, approval, version].every((value) => uuid.test(value ?? ""))
    && /^[1-9]\d{0,9}$/.test(revision ?? "") && Number(revision) <= 2147483647;
  if (!reviewFile || (flag && (!verify || !validScope || !connectionString || extra.length))) {
    console.error("Usage: node scripts/prepare-rsu-staff-questionnaire.mjs <review-input.json> [--verify-registration <tenant> <draft> <revision> <tool-approval> <version>]");
    if (verify && !connectionString) console.error("Set SWEEP_RSU_TOOL_REVIEW_DATABASE_URL to the approved operations connection.");
    process.exitCode = 2;
  } else {
    try {
      const instrument = await assembleStaffQuestionnaire(reviewFile);
      if (!verify) {
        process.stdout.write(`${JSON.stringify(instrument, null, 2)}\n`);
      } else {
        const connection = new pg.Client({ connectionString, connectionTimeoutMillis: 5000, query_timeout: 10000 });
        try {
          await connection.connect();
          await connection.query("begin read only");
          const evidence = await verifyStaffQuestionnaireRegistration(connection, instrument, { tenant, draft, revision, approval, version });
          await connection.query("rollback");
          console.log(JSON.stringify(evidence, null, 2));
          if (!evidence.passed) process.exitCode = 1;
        } finally {
          await connection.end();
        }
      }
    } catch {
      console.error(verify ? "Registration could not be verified. Check the review file, approved target and operator access."
        : "Questionnaire preparation failed. Check the review file, evidence references and workplace topic codes.");
      process.exitCode = 1;
    }
  }
}
