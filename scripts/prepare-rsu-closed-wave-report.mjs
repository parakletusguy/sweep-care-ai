import { registerHooks } from "node:module";
import { extname } from "node:path";
import pg from "pg";

const [tenantId, snapshotId, ...extra] = process.argv.slice(2);
const connectionString = process.env.SWEEP_RSU_REPORT_DATABASE_URL;
if (!connectionString || !tenantId || !snapshotId || extra.length) {
  console.error("Set SWEEP_RSU_REPORT_DATABASE_URL for the dedicated worker login and pass the tenant and snapshot UUIDs.");
  process.exitCode = 1;
} else {
  const sourceDirectory = new URL("../src/", import.meta.url);
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        return nextResolve(new URL(specifier.slice(2) + ".ts", sourceDirectory).href, context);
      }
      if (context.parentURL?.startsWith(sourceDirectory.href) && /^\.\.?\//.test(specifier) && !extname(specifier)) {
        return nextResolve(new URL(specifier + ".ts", context.parentURL).href, context);
      }
      return nextResolve(specifier, context);
    },
  });
  const connection = new pg.Client({ connectionString, connectionTimeoutMillis: 5000, query_timeout: 60000 });
  try {
    const { prepareAuthorizedRsuClosedWaveReport } = await import("../src/lib/rsu-pilot/report-snapshot-writer.ts");
    await connection.connect();
    const result = await prepareAuthorizedRsuClosedWaveReport(connection, { tenantId, snapshotId });
    console.log(result);
    if (result === "unavailable" || result === "conflict") process.exitCode = 1;
  } catch {
    console.error("The closed-wave report candidate could not be prepared. Check the worker assignment and approved source.");
    process.exitCode = 1;
  } finally {
    hook.deregister();
    await connection.end();
  }
}
