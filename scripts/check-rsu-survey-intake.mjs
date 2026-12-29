import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import pg from "pg";
import { intakeDatabaseConfig } from "../src/lib/rsu-pilot/intake-database.mjs";

export async function checkSurveyIntake(connection) {
  const { rows: [evidence] } = await connection.query(`
    with intake_functions as (
      select to_regprocedure(signature) as oid
      from (values
        ('private.sweep_load_open_host_collection(uuid)'),
        ('private.sweep_resolve_open_host_collection_code(text)'),
        ('private.sweep_closed_host_support_directory(uuid)'),
        ('private.sweep_write_host_collection_answer(uuid,text,text,bytea,bytea,jsonb)')
      ) as functions(signature)
    ), restricted_functions as (
      select to_regprocedure(signature) as oid
      from (values
        ('private.sweep_publish_host_collection(uuid,uuid,integer)'),
        ('private.sweep_close_host_collection(uuid,uuid,integer)'),
        ('private.sweep_load_rsu_closed_wave_source(uuid,uuid)'),
        ('private.sweep_run_host_collection_retention()'),
        ('private.sweep_read_host_collection_retention(uuid,uuid,integer)')
      ) as functions(signature)
    ), protected_tables as (
      select to_regclass(relation) as oid
      from (values
        ('private.sweep_host_collection_clearances'),
        ('private.sweep_host_collections'),
        ('private.sweep_host_collection_answers'),
        ('private.sweep_host_collection_receipts')
      ) as tables(relation)
    ), login as (
      select role.*, coalesce(has_schema_privilege(to_regnamespace('private'), 'USAGE'), false) as can_use_private
      from pg_catalog.pg_roles as role where role.rolname = current_user
    )
    select
      current_user = session_user and session_user <> 'sweep_survey_intake'
        and rolcanlogin and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb)
        and coalesce(pg_has_role(to_regrole('sweep_survey_intake'), 'USAGE'), false)
        and can_use_private and not coalesce(has_schema_privilege(to_regnamespace('private'), 'CREATE'), false)
        as scoped_login,
      case when can_use_private then
        (select bool_and(oid is not null and has_function_privilege(oid, 'EXECUTE')) from intake_functions)
        else false end
        as intake_functions_available,
      case when can_use_private then
        (select bool_and(oid is not null and not has_function_privilege(oid, 'EXECUTE')) from restricted_functions)
        else false end
        as restricted_functions_denied,
      case when can_use_private then
        (select bool_and(oid is not null
          and not has_table_privilege(oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
          and not has_any_column_privilege(oid, 'SELECT, INSERT, UPDATE, REFERENCES')) from protected_tables)
        else false end
        as protected_tables_denied,
      current_setting('log_statement', true) as log_statement,
      current_setting('log_min_error_statement', true) as log_min_error_statement,
      current_setting('log_parameter_max_length', true) as log_parameter_max_length,
      current_setting('log_parameter_max_length_on_error', true) as log_parameter_max_length_on_error,
      case coalesce(nullif(current_setting('pgaudit.log', true), ''), 'unavailable')
        when 'none' then 'none' when 'unavailable' then 'unavailable' else 'configured'
      end as pgaudit_log
    from login
  `);
  if (!evidence) throw new Error("The database did not return intake session evidence.");
  const passed = evidence.scoped_login && evidence.intake_functions_available
    && evidence.restricted_functions_denied && evidence.protected_tables_denied;
  return { passed, ...evidence };
}

export function isRehearsalTarget({ config, apiUrl, rehearsalRef, productionRef }) {
  const projectRef = /^[a-z0-9]{20}$/;
  if (!projectRef.test(rehearsalRef ?? "") || !projectRef.test(productionRef ?? "") || rehearsalRef === productionRef
    || !config?.ssl?.rejectUnauthorized) return false;

  const api = URL.parse(apiUrl ?? "");
  if (api?.href !== `https://${rehearsalRef}.supabase.co/`) return false;

  // Supabase's shared pooler uses the role suffix to select the project.
  if (/^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(config.host)) {
    return [5432, 6543].includes(config.port) && config.user.endsWith(`.${rehearsalRef}`);
  }
  return config.host === `db.${rehearsalRef}.supabase.co`
    && [5432, 6543].includes(config.port) && !config.user.includes(".");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = intakeDatabaseConfig(process.env.SWEEP_ANONYMOUS_DATABASE_URL, process.env.SWEEP_ANONYMOUS_DATABASE_CA);
  const options = { "rehearsal-project": { type: "string" }, "production-project": { type: "string" } };
  let values;
  try { ({ values } = parseArgs({ options })); } catch { /* Report usage without echoing inputs. */ }
  const rehearsal = process.argv.length > 2;
  if (!config || !values) {
    console.error("Set SWEEP_ANONYMOUS_DATABASE_URL for the dedicated intake login. For rehearsal, pass --rehearsal-project REF --production-project REF.");
    process.exitCode = 2;
  } else if (rehearsal && !isRehearsalTarget({
    config, apiUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    rehearsalRef: values["rehearsal-project"], productionRef: values["production-project"],
  })) {
    console.error("Rehearsal target mismatch. The Supabase API URL and intake connection must both point to the approved rehearsal project, distinct from production.");
    process.exitCode = 2;
  } else {
    const connection = new pg.Client({ ...config, connectionTimeoutMillis: 5000, query_timeout: 10000 });
    try {
      await connection.connect();
      await connection.query("begin read only");
      const evidence = await checkSurveyIntake(connection);
      await connection.query("rollback");
      console.log(JSON.stringify({ ...evidence, verified_client_tls: Boolean(config.ssl),
        ...(rehearsal && { verified_rehearsal_target: true }),
      }, null, 2));
      if (!evidence.passed) process.exitCode = 1;
    } catch {
      console.error("The intake login could not be verified. Check the approved target, connection and migration version.");
      process.exitCode = 1;
    } finally {
      await connection.end();
    }
  }
}
