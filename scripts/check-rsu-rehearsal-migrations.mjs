import { readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import pg from "pg";
import { intakeDatabaseConfig } from "../src/lib/rsu-pilot/intake-database.mjs";
import { isRehearsalTarget } from "./check-rsu-survey-intake.mjs";

/** @param {string[]} files @param {string[]} applied */
export function compareMigrationHistory(files, applied) {
  const local = files.filter((file) => file.endsWith(".sql")).map((file) => {
    const version = /^(\d{14})_.+\.sql$/.exec(file)?.[1];
    if (!version) throw new Error("Invalid local migration filename.");
    return version;
  }).sort();
  if (!local.length || new Set(local).size !== local.length) throw new Error("Local migration versions are empty or duplicated.");
  if (applied.some((version) => !/^\d{14}$/.test(version))) throw new Error("Invalid recorded migration version.");
  const appliedVersions = new Set(applied);
  const localVersions = new Set(local);
  const pending = local.filter((version) => !appliedVersions.has(version));
  const unexpected = [...appliedVersions].filter((version) => !localVersions.has(version)).sort();
  const firstPending = pending[0];
  const outOfOrder = firstPending ? local.filter((version) => version > firstPending && appliedVersions.has(version)) : [];
  const status = unexpected.length || outOfOrder.length ? "drift" : pending.length ? "pending" : "current";
  return { status, localCount: local.length, appliedCount: appliedVersions.size, pending, unexpected, outOfOrder };
}

async function main() {
  const options = { "rehearsal-project": { type: "string" }, "production-project": { type: "string" } };
  let values;
  try { ({ values } = parseArgs({ options })); } catch { /* Report usage without echoing inputs. */ }
  const config = intakeDatabaseConfig(process.env.SWEEP_RSU_REHEARSAL_DATABASE_URL, process.env.SWEEP_ANONYMOUS_DATABASE_CA);
  if (!values || !isRehearsalTarget({ config, apiUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    rehearsalRef: values["rehearsal-project"], productionRef: values["production-project"],
  })) {
    console.error("Provide the separate rehearsal API URL and administrative database URL, plus --rehearsal-project REF --production-project REF.");
    return 2;
  }

  const client = new pg.Client({ ...config, connectionTimeoutMillis: 5000, query_timeout: 10000 });
  try {
    const files = readdirSync(new URL("../supabase/migrations/", import.meta.url));
    await client.connect();
    await client.query("begin read only");
    const { rows: [history] } = await client.query("select to_regclass('supabase_migrations.schema_migrations') is not null as has_history");
    let applied = [];
    if (history.has_history) {
      const { rows } = await client.query("select version from supabase_migrations.schema_migrations order by version");
      applied = rows.map(({ version }) => version);
    }
    const result = compareMigrationHistory(files, applied);
    await client.query("rollback");
    console.log(JSON.stringify(result, null, 2));
    return result.status === "current" ? 0 : 1;
  } catch {
    console.error("Could not read the rehearsal migration inventory. Check the approved connection and local migration files.");
    return 1;
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main();
