import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { checkSurveyIntake } from "./check-rsu-survey-intake.mjs";

// No remote project, no linked flags, no production credentials. Local status
// is captured privately; do not echo its service-role key to CI output.
const localStatus = spawnSync("npx", ["supabase", "status", "-o", "json"], {
  encoding: "utf8",
  env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" },
  shell: process.platform === "win32",
  stdio: ["ignore", "pipe", "inherit"],
});
if (localStatus.status !== 0) {
  console.error("Browser tests require the running local Supabase stack. Start it with npx supabase start on a machine with Docker or Podman.");
  process.exit(localStatus.status ?? 1);
}
const status = JSON.parse(localStatus.stdout);
if (!URL.canParse(status.API_URL) || !URL.canParse(status.DB_URL))
  throw new Error("Local Supabase status must include both API_URL and DB_URL.");
const url = new URL(status.API_URL);
const database = new URL(status.DB_URL);
if (
  url.protocol !== "http:" ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.port !== "54321" ||
  !["postgres:", "postgresql:"].includes(database.protocol) ||
  !["localhost", "127.0.0.1"].includes(database.hostname) ||
  database.port !== "54322"
)
  throw new Error(
    "Browser tests require the isolated local Supabase stack. Remote targets are forbidden.",
  );
if (!status.ANON_KEY || !status.SERVICE_ROLE_KEY)
  throw new Error("Local test keys are missing.");
// Explicit blanks also override values that Next.js could load from .env.local.
const appEnv = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.ANON_KEY,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY,
  NEXT_PUBLIC_APP_URL: "http://localhost:3107",
  SWEEP_SURVEY_ORIGIN: "http://127.0.0.1:3108",
  SWEEP_SURVEY_ONLY: "",
  SWEEP_ANONYMOUS_DATABASE_CA: "",
  SWEEP_RSU_REPORT_DATABASE_URL: "",
  SWEEP_RSU_MANIFEST_DATABASE_URL: "",
  SWEEP_RSU_TOOL_REVIEW_DATABASE_URL: "",
  SWEEP_SENATE_DATABASE_URL: "",
  SWEEP_SENATE_PUBLIC_ORIGIN: "",
  SWEEP_SENATE_RECEIPT_KEY: "",
  VERCEL_ENV: "",
  VERCEL_URL: "",
  VERCEL_PROJECT_PRODUCTION_URL: "",
  VERCEL_OIDC_TOKEN: "",
  DATABASE_URL: "",
  DIRECT_URL: "",
  SUPABASE_SECRET_KEY: "",
  SUPABASE_SERVICE_ROLE_KEY: "",
  E2E_DATABASE_URL: "",
  E2E_SERVICE_ROLE_KEY: "",
};

// Rehearse the existing transactional, multi-role database tests on the fresh
// migrated local stack before testing through real browsers and HTTP routes.
const connection = new pg.Client({ connectionString: status.DB_URL });
const intakeLogin = `sweep_e2e_intake_${randomBytes(10).toString("hex")}`;
const intakePassword = randomBytes(32).toString("hex");
let createdIntakeLogin = false;
await connection.connect();
try {
  for (const file of ["completion_workflows.sql", "rsu_action_drafts.sql", "rsu_report_distribution.sql",
    "host_campaign_drafts.sql", "host_collection_retention.sql", "rsu_closed_wave_reporting.sql", "climate_environment_library.sql", "rsu_aggregate_retention.sql",
    "senate_meeting_pulse.sql", "rsu_programme_summaries.sql"]) {
    await connection.query(readFileSync(`supabase/tests/${file}`, "utf8"));
  }
  console.log(
    "Transactional multi-user database checks passed on isolated local Supabase.",
  );
  // The application can only use the guest intake functions. Keep the fixture
  // administrator connection in the test process, separate from that login.
  await connection.query(`create role ${intakeLogin} login password '${intakePassword}'`);
  createdIntakeLogin = true;
  await connection.query(`grant sweep_survey_intake to ${intakeLogin}`);
  const intake = new URL(database);
  intake.username = intakeLogin;
  intake.password = intakePassword;
  intake.search = "";
  const intakeConnection = new pg.Client({ connectionString: intake.href, connectionTimeoutMillis: 5000, query_timeout: 10000 });
  try {
    await intakeConnection.connect();
    const evidence = await checkSurveyIntake(intakeConnection);
    if (!evidence.passed) throw new Error("The disposable survey intake login failed its permission checks.");
    console.log("Disposable survey intake login passed its permission checks.");
  } finally {
    await intakeConnection.end();
  }
  const browserEnv = {
    ...appEnv,
    SWEEP_ANONYMOUS_DATABASE_URL: intake.href,
    SWEEP_ANONYMOUS_LOCATOR_KEY: randomBytes(32).toString("hex"),
    SWEEP_ANONYMOUS_COMPARISON_KEY: randomBytes(32).toString("hex"),
  };
  const testEnv = {
    ...browserEnv,
    E2E_LOCAL_ONLY: "1",
    E2E_SUPABASE_URL: status.API_URL,
    E2E_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
    E2E_DATABASE_URL: status.DB_URL,
  };
  for (const [args, env] of [
    [["run", "build"], browserEnv],
    [["exec", "--", "playwright", "test"], testEnv],
  ]) {
    const child = spawnSync("npm", args, {
      env,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (child.status !== 0) {
      process.exitCode = child.status ?? 1;
      break;
    }
  }
} finally {
  try {
    if (createdIntakeLogin) await connection.query(`drop role ${intakeLogin}`);
  } finally {
    await connection.end();
  }
}
