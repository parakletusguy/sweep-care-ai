import { defineConfig, devices } from "@playwright/test";
if (process.env.E2E_LOCAL_ONLY !== "1")
  throw new Error("Run npm run test:e2e against local Supabase only.");

const appServerEnv = { E2E_DATABASE_URL: "", E2E_SERVICE_ROLE_KEY: "" };

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: "line",
  use: {
    baseURL: "http://localhost:3107",
    trace: "off",
    video: "off",
    screenshot: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "npm run start -- -p 3107",
      url: "http://localhost:3107",
      env: {
        ...appServerEnv,
        SWEEP_SURVEY_ONLY: "",
        SWEEP_ANONYMOUS_DATABASE_URL: "",
        SWEEP_ANONYMOUS_LOCATOR_KEY: "",
        SWEEP_ANONYMOUS_COMPARISON_KEY: "",
      },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "npm run start -- -p 3108 -H 127.0.0.1",
      url: "http://127.0.0.1:3108/wellbeing-check/join",
      env: { ...appServerEnv, SWEEP_SURVEY_ONLY: "1" },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
