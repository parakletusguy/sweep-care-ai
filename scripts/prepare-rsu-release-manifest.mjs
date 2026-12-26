import pg from "pg";

const [tenantId, manifestId, ...extra] = process.argv.slice(2);
const connectionString = process.env.SWEEP_RSU_MANIFEST_DATABASE_URL;
if (!connectionString || !tenantId || !manifestId || extra.length) {
  console.error("Set SWEEP_RSU_MANIFEST_DATABASE_URL for the delegate login and pass the tenant and manifest UUIDs.");
  process.exitCode = 1;
} else {
  const connection = new pg.Client({ connectionString, connectionTimeoutMillis: 5000, query_timeout: 10000 });
  try {
    await connection.connect();
    const { rows: [{ result }] } = await connection.query(
      "select private.sweep_prepare_rsu_release_manifest($1,$2) as result", [tenantId, manifestId],
    );
    console.log(result);
    if (result !== "prepared" && result !== "already_prepared") process.exitCode = 1;
  } catch {
    console.error("The release manifest could not be prepared. Check the delegate assignment and registered plan.");
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}
