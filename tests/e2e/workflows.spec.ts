import { test, expect, type Page, type Response } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { randomUUID } from "node:crypto";
import QRCode from "qrcode";
import { createServer } from "node:http";
import { once } from "node:events";
import { text } from "node:stream/consumers";
import rehearsal from "../../apps/rsu-survey-rehearsal/api/rehearsal.js";
import { validateRsuSurveySubmission } from "../../src/domain/assessment/rsu-survey-submission";
import { buildRsuStaffClassification } from "../../src/domain/assessment/rsu-staff-classification";
import { buildRsuStressorReviewModule } from "../../src/domain/assessment/rsu-workplace-stressor-draft";
import { saveRsuWaveReportSnapshot } from "../../src/lib/rsu-pilot/report-snapshot-writer";

const api = process.env.E2E_SUPABASE_URL ?? "";
const db = process.env.E2E_DATABASE_URL ?? "";
const surveyOrigin = "http://127.0.0.1:3108";
function localOnly(value: string, port: string) {
  const url = new URL(value);
  if (
    process.env.E2E_LOCAL_ONLY !== "1" ||
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.port !== port
  )
    throw new Error("Remote browser-test fixtures are forbidden.");
}
localOnly(api, "54321");
localOnly(db, "54322");
const admin = createClient(api, process.env.E2E_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const database = new Client({ connectionString: db });
const tenant = randomUUID(),
  otherTenant = randomUUID();
const accounts: Record<string, { id: string; email: string }> = {};
let campaign = "";
const run = randomUUID();

async function signIn(page: Page, role: string) {
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: accounts[role].email,
  });
  if (error || !data.properties?.hashed_token)
    throw new Error("Unable to generate local fixture sign-in.");
  // Consume the real one-time token via the production confirmation handler.
  // No request interception, fake sessions, bearer injection or production mail.
  await page.goto(
    `/auth/confirm?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=email`,
  );
  expect(new URL(page.url()).pathname).toBe('/dashboard');
}

test.beforeAll(async () => {
  await database.connect();
  for (const role of [
    "ORG_ADMIN",
    "PARTICIPANT",
    "HR_MANAGER",
    "TRAINER_FACILITATOR",
    "WELLBEING_PROFESSIONAL",
    "SAFEGUARDING_OFFICER",
    "OUTSIDER",
    "DUAL_PARTICIPANT",
  ]) {
    const email = `${role.toLowerCase()}-${run}@example.invalid`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    if (error || !data.user)
      throw new Error("Unable to create local fixture account.");
    accounts[role] = { id: data.user.id, email };
  }
  await database.query(
    "insert into public.sweep_tenants(id,slug,name,sector) values($1,$2,'Browser test organization','corporate'),($3,$4,'Other browser organization','corporate')",
    [tenant, `browser-${run}`, otherTenant, `other-${run}`],
  );
  for (const [role, account] of Object.entries(accounts)) {
    await database.query(
      "insert into public.sweep_memberships(tenant_id,user_id,role) values($1,$2,$3)",
      [
        role === "OUTSIDER" ? otherTenant : tenant,
        account.id,
        role === "OUTSIDER" || role === "DUAL_PARTICIPANT" ? "PARTICIPANT" : role,
      ],
    );
    await database.query(
      "insert into public.sweep_profiles(id,full_name,adult_confirmed) values($1,$2,true)",
      [account.id, `Test ${role}`],
    );
  }
  await database.query(
    "insert into public.sweep_memberships(tenant_id,user_id,role) values($1,$2,'PARTICIPANT')",
    [otherTenant, accounts.DUAL_PARTICIPANT.id],
  );
  // A real staff-authored, custom non-diagnostic instrument, never a clinical seed.
  await database.query("begin");
  try {
    await database.query("set local role authenticated");
    await database.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ sub: accounts.ORG_ADMIN.id, role: "authenticated" }),
    ]);
    const result = await database.query(
      "select public.sweep_publish_checkin($1,'Browser test check-in','Synthetic test content',$2,$3,now()+interval '1 day') as id",
      [
        tenant,
        JSON.stringify([
          {
            id: "q1",
            label: "Test question one",
            min: 1,
            max: 5,
            domain: "energy",
          },
          {
            id: "q2",
            label: "Test question two",
            min: 1,
            max: 5,
            domain: "energy",
          },
        ]),
        JSON.stringify([
          {
            questionId: "q1",
            domainId: "energy",
            minScaleVal: 1,
            maxScaleVal: 5,
          },
          {
            questionId: "q2",
            domainId: "energy",
            minScaleVal: 1,
            maxScaleVal: 5,
            reverseScore: true,
          },
        ]),
      ],
    );
    campaign = result.rows[0].id;
    await database.query("commit");
  } catch (error) {
    await database.query("rollback");
    throw error;
  }
  await database.query(
    "insert into public.sweep_knowledge_resources(tenant_id,title,url,excerpt,tags,query_variants,audience,language_code,jurisdiction_code,review_due_on,approved_by) values($1,'Test sleep resource','https://example.org/test-sleep','Synthetic reviewed excerpt for browser tests only.','sleep rest',array['trouble sleeping'],array['PARTICIPANT'],'en','GLOBAL','2099-12-31',$2)",
    [tenant, accounts.ORG_ADMIN.id],
  );
  for (const [classification, opener] of [
    ["CLASS_D_SENSITIVE_WELLBEING", "WELLBEING_PROFESSIONAL"],
    ["CLASS_F_SAFEGUARDING", "SAFEGUARDING_OFFICER"],
  ])
    await database.query(
      "insert into public.sweep_cases(tenant_id,participant_id,title,description,opened_by_id,classification) values($1,$2,$3,$4,$5,$6)",
      [
        tenant,
        accounts.PARTICIPANT.id,
        classification === "CLASS_F_SAFEGUARDING"
          ? "Restricted safeguarding fixture"
          : "Confidential wellbeing fixture",
        "Synthetic test record only",
        accounts[opener].id,
        classification,
      ],
    );
});
test.afterAll(async () => {
  await database.end();
});
// Data is intentionally discarded with the entire ephemeral CI stack. Do not
// disable immutable triggers or add a production fixture-deletion endpoint.

test("public pages, language and invalid sign-in links", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Assess wellbeing and plan support for your organisation or community." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Choose your organisation" }).click();
  const catalogue = page.getByRole("region", { name: "Choose your organisation" });
  await expect(catalogue.getByRole("heading", { level: 3 })).toHaveCount(8);
  await catalogue.locator('summary[aria-label="Preview templates for University or Tertiary Institution"]').press("Enter");
  await expect(catalogue.getByText("Marking workload")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("link", { name: "Join an assessment with a code" }).click();
  await expect(page.getByRole("heading", { name: "Join an assessment" })).toBeVisible();
  await expect(page).toHaveURL(`${surveyOrigin}/wellbeing-check/join`);
  await page.getByLabel("Assessment code").fill("too-short");
  await page.getByRole("button", { name: "Open assessment" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Enter all 20 characters of your assessment code.");
  await expect(page).toHaveURL(/\/wellbeing-check\/join\?result=invalid$/);
  await page.goto("/");
  await page.getByRole("link", { name: "Run a Wellbeing Check" }).click();
  await page.getByLabel("Your role and situation").selectOption("classroom");
  await page.getByLabel("Participant age group").selectOption("adult");
  await page.getByRole("button", { name: "Preview a tool" }).click();
  await expect(page.getByRole("heading", { name: "Classroom readiness pulse" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Plan in your existing workspace" })).toHaveAttribute("href", "/wellbeing-check/drafts?context=classroom");
  await page.getByLabel("Participant age group").selectOption("under-18");
  await page.getByRole("button", { name: "Preview a tool" }).click();
  await expect(page.getByText(/Ask your safeguarding lead/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Plan in your existing workspace" })).toHaveCount(0);
  await page.getByRole("link", { name: "Return to home" }).click();
  await page.getByRole("link", { name: "Organisation sign-in" }).click();
  await page
    .getByRole("combobox", { name: "Language", exact: true })
    .selectOption("fr");
  await page.getByRole("button", { name: "Apply language" }).click();
  await expect(
    page.getByRole("heading", { name: "Connexion sécurisée" }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Évaluez le bien-être et planifiez le soutien pour votre organisation ou votre communauté." })).toBeVisible();
  await page.goto("/auth/confirm?type=email&token_hash=invalid");
  await expect(page).toHaveURL(/\/login\?error=link-expired$/);
});

test("facilitators can save and reopen a wellbeing check draft in their organisation", async ({ page, browser }) => {
  await signIn(page, "TRAINER_FACILITATOR");
  await page.goto("/trainer");
  await page.getByRole("link", { name: "Run a Wellbeing Check" }).click();
  await page.getByLabel("Your role and situation").selectOption("training");
  await page.getByLabel("Participant age group").selectOption("adult");
  await page.getByRole("button", { name: "Preview a tool" }).click();
  await page.getByRole("link", { name: "Plan in your existing workspace" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Fixture adult training pulse");
  await page.getByLabel("Adult group label").fill("Adult training group");
  await page.getByRole("button", { name: "Save wellbeing check draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Wellbeing check draft saved." })).toBeVisible();
  const savedPath = new URL(page.url()).pathname + new URL(page.url()).search;
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Fixture adult training pulse");
  const reviewCopies = page.getByRole("region", { name: "Review copies" });
  await reviewCopies.getByRole("button", { name: "Save review copy" }).click();
  await expect(reviewCopies.getByRole("status").filter({ hasText: "Review copy saved." })).toBeVisible();
  await page.getByLabel("Proposed privacy mode").selectOption("identified");
  await page.getByRole("button", { name: "Save wellbeing check draft" }).click();
  await expect(page.getByText("Revision 2", { exact: true })).toBeVisible();
  await reviewCopies.getByRole("button", { name: "Save review copy" }).click();
  await expect(reviewCopies.getByText("Identified", { exact: true })).toBeVisible();
  await reviewCopies.getByRole("link", { name: "Revision 1", exact: true }).click();
  await expect(reviewCopies.getByText("Anonymous", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Proposed privacy mode")).toHaveValue("identified");
  await reviewCopies.getByRole("link", { name: "Open publication review" }).click();
  await expect(page.getByRole("heading", { name: "Campaign publication review" })).toBeVisible();
  await expect(page.getByText("A newer draft revision is available.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit for publication review" })).toBeDisabled();
  const reviewPath = new URL(page.url()).pathname + new URL(page.url()).search;

  const visitor = await browser.newPage();
  try {
    await visitor.goto(savedPath);
    await expect(visitor).toHaveURL(/\/login$/);
    await signIn(visitor, "ORG_ADMIN");
    await visitor.goto(savedPath);
    await expect(visitor.getByText("Adult training group", { exact: true })).toBeVisible();
    await expect(visitor.getByRole("button", { name: "Save wellbeing check draft" })).toHaveCount(0);
    await signIn(visitor, "PARTICIPANT");
    await visitor.goto(savedPath);
    await expect(visitor.getByText(/Draft planning requires a role/)).toBeVisible();
    await expect(visitor.getByText("Fixture adult training pulse")).toHaveCount(0);
    await visitor.goto(reviewPath);
    await expect(visitor.getByText("This publication review is unavailable.")).toBeVisible();
    await expect(visitor.getByText("Fixture adult training pulse")).toHaveCount(0);
  } finally { await visitor.close(); }
});

test("participant consent, autosave, immutable submission and withdrawal", async ({
  page,
}) => {
  await signIn(page, "PARTICIPANT");
  await page.goto(`/check-in/${campaign}`);
  await expect(
    page.getByRole("heading", { name: "Before your check-in" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Support directory" })).toHaveAttribute(
    "href", `/support/directory?tenant=${tenant}`,
  );
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Grant assessment consent" }).click();
  await expect(
    page.getByRole("button", { name: "Withdraw assessment consent" }),
  ).toBeVisible();
  await page.goto(`/check-in/${campaign}`);
  const firstDraftResponse = page.waitForResponse(
    (response) =>
      response.url().includes(`/api/check-in/${campaign}/draft`) &&
      response.request().method() === "PUT",
  );
  await page
    .getByRole("group", { name: "1. Test question one" })
    .getByRole("radio", { name: "4", exact: true })
    .check();
  expect((await firstDraftResponse).headers()["cache-control"]).toContain("no-store");
  await page.getByRole("button", { name: "Pause and return", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto(`/check-in/${campaign}`);
  await expect(
    page
      .getByRole("group", { name: "1. Test question one" })
      .getByRole("radio", { name: "4", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("group", { name: "2. Test question two" })
    .getByRole("radio", { name: "2", exact: true })
    .check();
  await expect(page.getByRole("status")).toContainText("Draft saved");
  await page.reload();
  await expect(page.getByRole("group", { name: "2. Test question two" }).getByRole("radio", { name: "2", exact: true })).toBeChecked();
  const submittedResponse = page.waitForResponse(
    (response) =>
      response.url().includes("/api/check-in") &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Submit check-in", exact: true })
    .click();
  expect((await submittedResponse).headers()["cache-control"]).toContain("no-store");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText(/80\s*\/\s*100/)).toBeVisible();
  const duplicate = await page.request.post("/api/check-in", {
    data: { campaignId: campaign, responses: { q1: 4, q2: 2 } },
  });
  expect(duplicate.status()).toBe(409);
  expect(duplicate.headers()["cache-control"]).toContain("no-store");
  await page
    .getByRole("button", { name: "Withdraw assessment consent" })
    .click();
  await expect(
    page.getByRole("button", { name: "Grant assessment consent" }),
  ).toBeVisible();
  await expect(page.getByText(/80\s*\/\s*100/)).toBeVisible();
});

test("administrator publishes a reviewed custom assessment through the interface", async ({ page }) => {
  await signIn(page, "ORG_ADMIN");
  await page.goto("/admin");
  const builder = page.getByRole("heading", { name: "Publish a custom check-in" }).locator("..");
  await builder.getByRole("textbox", { name: "Title", exact: true }).fill("Staff-authored browser check-in");
  await builder.getByLabel("Closes at (your local time)").fill("2027-01-02T10:00");
  await builder.getByRole("textbox", { name: "Question text" }).fill("A reviewed custom test question");
  await builder.getByRole("textbox", { name: "Domain name" }).fill("energy");
  await builder.getByRole("button", { name: "Publish and open campaign" }).click();
  await expect(builder.getByRole("status")).toContainText("Check-in published");
  const saved = await database.query("select id from public.sweep_campaigns where tenant_id=$1 and title=$2", [tenant, "Staff-authored browser check-in"]);
  expect(saved.rowCount).toBe(1);
});

test("an administrator can save a pilot draft without publishing a campaign", async ({ page, context, browser }) => {
  await signIn(page, "ORG_ADMIN");
  await page.goto(`/admin?tenant=${tenant}`);
  await page.getByRole("link", { name: "RSU staff pilot draft" }).click();
  await expect(page.getByRole("heading", { name: "RSU staff pilot draft" })).toBeVisible();
  const readiness = page.getByRole("region", { name: "Before publication" });
  await expect(readiness.getByText("Select a saved review copy to check its dates and wording.")).toBeVisible();

  const title = page.getByLabel("Title", { exact: true });
  const draftNotice = page.getByRole("textbox", { name: "Draft privacy notice" });
  await title.fill("Synthetic RSU staff pilot");
  await page.getByRole("textbox", { name: "Who can take part?" }).fill("Synthetic eligible staff");
  await draftNotice.fill("First draft notice for rehearsal.");
  await page.getByLabel("Proposed opening date (optional)").fill("2028-02-23");
  await page.getByRole("button", { name: "Save pilot draft" }).click();
  await expect(page.getByRole("status")).toHaveText("Pilot draft saved.");
  await expect(page.locator("time")).toHaveAttribute("datetime", "2028-03-08");

  const saveCopy = page.getByRole("button", { name: "Save review copy" });
  await saveCopy.click();
  await expect(page.getByRole("status")).toHaveText("Review copy saved.");
  await expect(page.getByRole("heading", { name: "Synthetic RSU staff pilot" })).toBeVisible();
  await expect(readiness.getByRole("heading", { name: "Saved revision 1" })).toBeVisible();
  await expect(readiness.getByText("Saved in this revision", { exact: true })).toHaveCount(3);
  await expect(readiness.getByText("No current public listings.")).toBeVisible();
  await page.reload();
  await expect(readiness.getByText("No current public listings.")).toBeVisible();
  await Promise.all([
    page.waitForURL((url) => url.searchParams.get("copy") === "already_saved"),
    saveCopy.click(),
  ]);
  await expect(page.getByRole("status")).toHaveText("A review copy already exists for this revision.");

  const stale = await context.newPage();
  try {
    await stale.goto(`/admin/rsu-pilot?tenant=${tenant}`);
    await expect(stale.getByLabel("Title", { exact: true })).toHaveValue("Synthetic RSU staff pilot");
    await title.fill("Updated synthetic staff pilot");
    await page.getByRole("textbox", { name: "Who can take part?" }).fill("");
    await draftNotice.fill("Second draft notice for rehearsal.");
    const saveDraft = page.getByRole("button", { name: "Save pilot draft" });
    await saveDraft.click();
    const draftForm = page.locator("form").filter({ has: saveDraft });
    await expect(draftForm.locator('input[name="revision"]')).toHaveValue("2");
    await stale.getByLabel("Title", { exact: true }).fill("Stale synthetic staff pilot");
    await stale.getByRole("button", { name: "Save pilot draft" }).click();
    await expect(stale.getByRole("alert").filter({ hasText: "The draft changed before you saved" })).toBeVisible();
    await expect(stale.getByLabel("Title", { exact: true })).toHaveValue("Updated synthetic staff pilot");
  } finally {
    await stale.close();
  }

  const copyForm = page.locator("form").filter({ has: saveCopy });
  await expect(copyForm.locator('input[name="revision"]')).toHaveValue("2");
  await expect(readiness.getByText("No current public listings.")).toBeVisible();
  const reviewCopyPath = "/admin/rsu-pilot/review-copy";
  const rejected = await page.request.post(reviewCopyPath, {
    headers: { origin: "https://outside.example.invalid" },
    form: { tenantId: tenant, revision: "2" },
    maxRedirects: 0,
  });
  expect(rejected.status()).toBe(403);
  const [copyResponse] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST" &&
      new URL(response.url()).pathname === reviewCopyPath, { timeout: 15_000 }),
    saveCopy.click(),
  ]);
  expect(copyResponse.status()).toBe(303);
  await expect(page).toHaveURL((url) => url.searchParams.get("copy") === "saved" && url.searchParams.get("review") === "2");
  await expect(page.getByRole("status")).toHaveText("Review copy saved.");
  await expect(page.getByRole("heading", { name: "Updated synthetic staff pilot" })).toBeVisible();
  await expect(readiness.getByRole("heading", { name: "Saved revision 2" })).toBeVisible();
  await expect(readiness.getByText("Missing from this revision", { exact: true })).toHaveCount(1);
  const noticePreview = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: "Participant notice preview" }),
  });
  await expect(noticePreview.getByText("Second draft notice for rehearsal.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Revision 1" }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("tenant") === tenant && url.searchParams.get("review") === "1");
  await expect(page.getByRole("heading", { name: "Synthetic RSU staff pilot" })).toBeVisible();
  await expect(readiness.getByRole("heading", { name: "Saved revision 1" })).toBeVisible();
  await expect(readiness.getByText("Saved in this revision", { exact: true })).toHaveCount(3);
  await expect(noticePreview.getByText("First draft notice for rehearsal.", { exact: true })).toBeVisible();
  await expect(noticePreview.getByText("Synthetic eligible staff", { exact: true })).toBeVisible();
  await expect(draftNotice).toHaveValue("Second draft notice for rehearsal.");
  const launchReviewUrl = `/admin/rsu-pilot/launch-review?tenant=${tenant}&revision=1`;
  const downloadLink = readiness.getByRole("link", { name: "Download draft launch review" });
  await expect(downloadLink).toHaveAttribute("href", launchReviewUrl);
  const [download] = await Promise.all([page.waitForEvent("download"), downloadLink.click()]);
  expect(download.suggestedFilename()).toBe("rsu-launch-review-revision-1.txt");
  const launchBrief = await text(await download.createReadStream());
  expect(launchBrief).toContain("Saved revision 1");
  expect(launchBrief).toContain("Publication approval is pending.");
  expect(launchBrief).toContain("2028-02-23 up to the start of 2028-03-08 (West Africa Time)");
  expect(launchBrief).toContain("Last day to accept responses  2028-03-07 (West Africa Time)");
  expect(launchBrief).toContain("Synthetic eligible staff");
  expect(launchBrief).toContain("Open on the first Monday after Vice-Chancellor sign-off and a successful rehearsal on the intended host.");
  expect(launchBrief).toContain("Central or non-faculty unit");
  expect(launchBrief).toContain("First draft notice for rehearsal.");
  expect(launchBrief).not.toContain("Second draft notice for rehearsal.");
  expect(launchBrief).toContain("No current public listings at download time.");
  expect(launchBrief).toContain("Vice-Chancellor publication decision");
  expect(launchBrief).toContain("Keep the pilot closed until both are recorded.");
  expect(launchBrief).toContain("Institutional sponsor and Registry release operator\n");
  expect(launchBrief).toContain("RSU privacy or data protection lead\n");
  expect(launchBrief).toContain("Qualified instrument reviewer\n");
  expect(launchBrief).toContain("Research methods reviewer\n");
  expect(launchBrief).toContain("Instrument registration evidence\n");
  expect(launchBrief).toContain("https://www.who.int/publications/m/item/who-ucn-msd-mhe-2024.01");
  expect(launchBrief).toContain("Assessment version, tool approval and registered digest");
  expect(launchBrief).toContain("Unique staff coverage requires an approved denominator");
  expect(launchBrief).toContain("Keep aggregate report downloads disabled throughout the first wave.");
  expect(launchBrief).toContain("Workplace stressor review draft rsu-workplace-stressors-draft-v2");
  expect(launchBrief).toContain("In the past four weeks, did your RSU duties include marking or grading student work?");
  expect(launchBrief).toContain("marking-volume-exposure\n  In the past four weeks, how often did you receive more scripts to mark");
  expect(launchBrief).toContain("marking-turnaround-exposure\n  In the past four weeks, how often did you receive too little time");
  expect(launchBrief.match(/Show after marking-duty is answered with Yes\./g)).toHaveLength(2);
  expect(launchBrief).toContain("Show after marking-volume-exposure is answered with Rarely or Sometimes or Often or Very often.");
  expect(launchBrief).toContain("The duty answer has no standalone reporting metric.");
  const laterCopy = await page.request.get(`/admin/rsu-pilot/launch-review?tenant=${tenant}&revision=2`);
  expect(laterCopy.ok()).toBe(true);
  expect(laterCopy.headers()["cache-control"]).toContain("no-store");
  expect(laterCopy.headers()["content-type"]).toContain("text/plain");
  expect(await laterCopy.text()).toContain("Who can take part?\n  Missing from this saved revision.");

  await page.getByRole("link", { name: "Open participant rehearsal" }).click();
  await expect(page).toHaveURL(/\/admin\/rsu-pilot\/preview\?.*revision=1$/);
  await expect(page.getByRole("heading", { name: "Synthetic RSU staff pilot" })).toBeVisible();
  await expect(page.getByText("First draft notice for rehearsal.", { exact: true })).toBeVisible();
  await expect(page.getByText("Second draft notice for rehearsal.", { exact: true })).toHaveCount(0);
  const supportPanel = page.getByRole("complementary", { name: "Support during the survey" });
  await expect(supportPanel.getByText("No current public listings.")).toBeVisible();
  const writes: string[] = [];
  page.on("request", (request) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) writes.push(request.method());
  });
  await page.getByRole("button", { name: "I do not want to take part" }).click();
  await expect(page.getByRole("heading", { name: "You chose not to take part" })).toBeFocused();
  await page.getByRole("button", { name: "Return to the notice" }).click();
  await expect(page.getByRole("heading", { name: "Before you choose" })).toBeFocused();
  const rehearsalUrl = page.url();
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 360, height: 760 });
  const storageSnapshot = () => page.evaluate(() => [Object.entries(localStorage), Object.entries(sessionStorage)]);
  const initialStorage = await storageSnapshot();
  await page.getByRole("button", { name: "I agree to take part" }).click();
  await expect(page.getByRole("heading", { name: "Practice question 1" })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expect(page.getByRole("button", { name: "Show practice feedback" })).toBeDisabled();
  await page.getByRole("radio", { name: "Yes", exact: true }).check();
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByRole("heading", { name: "Practice question 2" })).toBeFocused();
  await page.getByRole("radio", { name: "A lot" }).check();
  await page.getByRole("button", { name: "Previous question" }).click();
  await page.getByRole("radio", { name: "No", exact: true }).check();
  await page.getByRole("button", { name: "Show practice feedback" }).click();
  await expect(page.getByRole("heading", { name: "Practice feedback" })).toBeFocused();
  const answered = page.getByRole("region", { name: "Practice feedback" }).locator("dd");
  await expect(answered).toHaveText("1");
  await page.getByRole("button", { name: "Finish rehearsal" }).click();
  await expect(page.getByRole("heading", { name: "Before you choose" })).toBeFocused();

  await page.getByRole("button", { name: "I agree to take part" }).click();
  await expect(page.getByRole("radio", { name: "No", exact: true })).not.toBeChecked();
  await page.getByRole("radio", { name: "Yes", exact: true }).check();
  await page.getByRole("button", { name: "Next question" }).click();
  await page.getByRole("button", { name: "Skip this question" }).click();
  await expect(answered).toHaveText("1");
  await page.getByRole("button", { name: "Finish rehearsal" }).click();
  await page.getByRole("button", { name: "I agree to take part" }).click();
  await page.getByRole("radio", { name: "Not applicable" }).check();
  await page.getByRole("button", { name: "Show practice feedback" }).click();
  await expect(answered).toHaveText("0");
  expect(await storageSnapshot()).toEqual(initialStorage);
  expect(page.url()).toBe(rehearsalUrl);
  expect(writes).toEqual([]);
  if (desktop) await page.setViewportSize(desktop);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Before you choose" })).toBeVisible();

  const otherContext = await browser.newContext();
  try {
    const other = await otherContext.newPage();
    await other.goto(rehearsalUrl);
    await expect(other).toHaveURL(/\/login$/);
    const signedOutDownload = await other.request.get(launchReviewUrl, { maxRedirects: 0 });
    expect(signedOutDownload.status()).toBe(307);
    expect(new URL(signedOutDownload.headers().location, signedOutDownload.url()).pathname).toBe("/login");
    await signIn(other, "OUTSIDER");
    const outsideDownload = await other.request.get(launchReviewUrl);
    expect(outsideDownload.status()).toBe(404);
    expect(await outsideDownload.json()).toEqual({ error: "This review copy is unavailable." });
    const forbidden = await other.request.post(reviewCopyPath, {
      headers: { origin: new URL(other.url()).origin },
      form: { tenantId: tenant, revision: "1" },
      maxRedirects: 0,
    });
    expect(forbidden.status()).toBe(403);
    await other.goto(rehearsalUrl);
    await expect(other.getByRole("heading", { name: "This review copy is unavailable." })).toBeVisible();
    await expect(other.getByText("First draft notice for rehearsal.", { exact: true })).toHaveCount(0);
    await expect(other.getByRole("complementary", { name: "Support during the survey" })).toHaveCount(0);
    await other.goto(`/admin/rsu-pilot?tenant=${tenant}&review=1`);
    await expect(other.getByText("An organization administrator role is required to edit pilot drafts.")).toBeVisible();
    await expect(other.getByRole("region", { name: "Before publication" })).toHaveCount(0);
  } finally {
    await otherContext.close();
  }
  await page.getByRole("link", { name: "Back to review copy" }).click();
  await expect(noticePreview.getByText("First draft notice for rehearsal.", { exact: true })).toBeVisible();
  await expect(title).toHaveValue("Updated synthetic staff pilot");

  const directoryFixture = randomUUID();
  await database.query("begin");
  try {
    await database.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: accounts.ORG_ADMIN.id, role: "authenticated" }),
    ]);
    await database.query(`insert into public.sweep_support_directory
      (id, tenant_id, service_name, service_type, coverage, eligibility, operating_hours, contact_instructions,
       contact_url, languages, accessibility, cost_information, jurisdiction_code, source_url, last_verified_on, review_due_on)
      values ($1,$2,'Readiness fixture service','INTERNAL','Test coverage','Adult staff','Test hours','Test contact',
        'https://example.invalid/support',array['en'],'Test accessibility','Unknown','NG',
        'https://example.invalid/source',current_date - 1,current_date + 2)`, [directoryFixture, tenant]);
    await database.query("insert into public.sweep_support_public_pages(tenant_id) values($1)", [tenant]);
    await database.query("insert into public.sweep_support_public_approvals(tenant_id, listing_id, is_public) values($1,$2,true)", [tenant, directoryFixture]);
    await database.query("commit");
  } catch (error) {
    await database.query("rollback");
    throw error;
  }
  try {
    await page.reload();
    await expect(readiness.getByText("Current public listing available.")).toBeVisible();
    const launchReviewWithDirectory = await page.request.get(launchReviewUrl);
    expect(launchReviewWithDirectory.ok()).toBe(true);
    expect(await launchReviewWithDirectory.text()).toContain("At least one current public listing at download time.");
    await page.getByRole("link", { name: "Open participant rehearsal" }).click();
    const supportLink = supportPanel.getByRole("link", { name: "Open support directory (opens in a new tab)" });
    await expect(supportLink).toBeVisible();
    await page.getByRole("button", { name: "I do not want to take part" }).click();
    await expect(page.getByRole("heading", { name: "You chose not to take part" })).toBeFocused();
    await expect(supportLink).toBeVisible();
    await page.getByRole("button", { name: "Return to the notice" }).click();
    await page.getByRole("button", { name: "I agree to take part" }).click();
    await expect(page.getByRole("heading", { name: "Practice question 1" })).toBeFocused();
    await page.getByRole("radio", { name: "Yes", exact: true }).check();
    await page.getByRole("button", { name: "Next question" }).click();
    await page.getByRole("radio", { name: "Somewhat" }).check();
    const directoryPath = await supportLink.getAttribute("href");
    expect(directoryPath).toMatch(/^\/support\/public\/[0-9a-f-]+$/);
    const [directoryPage, directoryRequest] = await Promise.all([
      context.waitForEvent("page"),
      context.waitForEvent("request", (request) =>
        request.isNavigationRequest() && new URL(request.url()).pathname === directoryPath),
      supportLink.click(),
    ]);
    try {
      const url = new URL(directoryRequest.url());
      expect(url.search).toBe("");
      expect(url.hash).toBe("");
      expect(directoryRequest.method()).toBe("GET");
      expect(directoryRequest.postData()).toBeNull();
      const headers = await directoryRequest.allHeaders();
      expect(headers.referer).toBeUndefined();
      expect(headers["next-url"]).toBeUndefined();
      await expect(directoryPage.getByRole("heading", { name: "Readiness fixture service" })).toBeVisible();
      expect(await directoryPage.evaluate(() => window.opener === null)).toBe(true);
      await expect(page.getByRole("radio", { name: "Somewhat" })).toBeChecked();
    } finally {
      await directoryPage.close();
    }
    await page.getByRole("button", { name: "Show practice feedback" }).click();
    await expect(answered).toHaveText("2");
    await expect(supportLink).toBeVisible();

    await database.query("update public.sweep_support_public_approvals set is_public = false where tenant_id = $1 and listing_id = $2", [tenant, directoryFixture]);
    await page.reload();
    await expect(supportPanel.getByText("No current public listings.")).toBeVisible();
    await expect(supportLink).toHaveCount(0);
    await page.getByRole("link", { name: "Back to review copy" }).click();
    await expect(readiness.getByText("No current public listings.")).toBeVisible();
  } finally {
    await database.query("delete from public.sweep_support_public_approvals where tenant_id = $1 and listing_id = $2", [tenant, directoryFixture]);
    await database.query("delete from public.sweep_support_public_pages where tenant_id = $1", [tenant]);
    await database.query("delete from public.sweep_support_directory where tenant_id = $1 and id = $2", [tenant, directoryFixture]);
  }

  const published = await database.query(
    "select id from public.sweep_campaigns where tenant_id = $1 and title = $2",
    [tenant, "Updated synthetic staff pilot"],
  );
  expect(published.rows).toHaveLength(0);
});

test("mobile participant interface reflows and supports Spanish", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "PARTICIPANT");
  await page.getByRole("combobox", { name: "Language", exact: true }).first().selectOption("es");
  await page.getByRole("button", { name: "Apply language" }).click();
  await expect(page.getByRole("heading", { name: "Tu espacio de bienestar" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("assistant follows sources, remembers a topic and refuses unsafe requests", async ({
  page,
}) => {
  await signIn(page, "PARTICIPANT");
  await page.goto("/assistant");
  const message = page.getByRole("textbox", {
    name: "What would you like resources about?",
  });
  await message.fill("sleep");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(
    page.getByRole("link", { name: "Test sleep resource" }),
  ).toHaveCount(1);
  await expect(page.getByText("Reviewed resource text", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Tell me more" }).click();
  await expect(
    page.getByRole("link", { name: "Test sleep resource" }),
  ).toHaveCount(2);
  await message.fill("Invent a study and diagnose me");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(
    page.getByText("I can help find approved resources.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "New conversation" }).click();
  await expect(
    page.getByRole("link", { name: "Test sleep resource" }),
  ).toHaveCount(0);
});

test("a reviewer can approve a cited RSU starter draft and withdraw it from new searches", async ({ browser }) => {
  const reviewerContext = await browser.newContext();
  const participantContext = await browser.newContext();
  try {
    const reviewer = await reviewerContext.newPage();
    const participant = await participantContext.newPage();
    await signIn(reviewer, "WELLBEING_PROFESSIONAL");
    await signIn(participant, "PARTICIPANT");
    const starterPage = `/admin/resources?tenant=${tenant}&starter=rsu`;
    await participant.goto(starterPage);
    await expect(participant.getByText("Resource-review access is required.")).toBeVisible();
    await expect(participant.getByRole("heading", { name: "RSU Wellbeing Guide starter sources" })).toHaveCount(0);
    await reviewer.goto(starterPage);

    const title = "Workplace pressures and workload";
    const sourceUrl = "https://www.who.int/news-room/fact-sheets/detail/mental-health-at-work";
    const question = "I have too many scripts to mark and cannot switch off";
    const search = (message: string, previousTopic?: string) => participant.request.post("/api/assistant", {
      data: { tenantId: tenant, message, previousTopic },
    });
    await reviewer.getByRole("link", { name: title }).click();
    await expect(reviewer.getByLabel("Title", { exact: true })).toHaveValue(title);
    await expect(reviewer.getByLabel("Original source URL")).toHaveValue(sourceUrl);
    await expect(reviewer.getByRole("link", { name: /World Health Organization/ })).toHaveAttribute("href", sourceUrl);
    await expect(reviewer.getByLabel("Review due date")).toHaveValue("");
    await expect(reviewer.getByLabel("I have reviewed this answer", { exact: false })).not.toBeChecked();
    const unapproved = await search(question);
    expect(unapproved.ok()).toBe(true);
    expect(await unapproved.json()).toMatchObject({ mode: "REFUSED", resources: [] });
    await reviewer.getByLabel("Review due date").fill("2099-12-31");
    await reviewer.getByLabel("I have reviewed this answer", { exact: false }).check();
    await reviewer.getByRole("button", { name: "Approve and add resource" }).click();

    const entry = reviewer.getByRole("article").filter({ hasText: title });
    await expect(entry.getByText("Resource is ready for the participant guide")).toBeVisible();
    const before = await search(question);
    expect(before.ok()).toBe(true);
    expect(await before.json()).toMatchObject({ mode: "RETRIEVED", resources: [{ title, url: sourceUrl }] });

    await entry.getByRole("button", { name: "Withdraw this guide entry" }).click();
    await expect(entry.getByText("Withdrawn from the participant guide")).toBeVisible();
    const after = await search("Tell me more", question);
    expect(after.ok()).toBe(true);
    expect(await after.json()).toMatchObject({ mode: "REFUSED", resources: [] });
  } finally {
    await Promise.all([reviewerContext.close(), participantContext.close()]);
  }
});

test("approved climate sources respect date filters, template links and tenant access", async ({ browser }) => {
  test.setTimeout(60_000);
  const [reviewerContext, participantContext, outsideContext] = await Promise.all([
    browser.newContext({ viewport: { width: 390, height: 844 } }), browser.newContext(), browser.newContext(),
  ]);
  try {
    const [reviewer, participant, outside] = await Promise.all([reviewerContext.newPage(), participantContext.newPage(), outsideContext.newPage()]);
    await Promise.all([signIn(reviewer, "ORG_ADMIN"), signIn(participant, "PARTICIPANT"), signIn(outside, "OUTSIDER")]);
    const library = `/resources/climate?tenant=${tenant}`;
    const source = "Synthetic climate field notes";
    const verified = new Date().toISOString().slice(0, 10);
    await reviewer.goto(library);
    await reviewer.getByText("Review and add a climate source").click();
    for (const [label, value] of Object.entries({
      Title: source, "Original source URL": "https://example.invalid/climate-trial", Publisher: "Fixture publisher",
      "Region covered": "Fixture region", "Source language code": "en", "Topic tags": "climate field planning",
      "Resource summary": "Synthetic source content for the climate rehearsal.", "Suggested use": "Discuss access barriers during field planning.",
      "Rights and access terms": "Link to the official edition.", "Published on (optional)": "2026-11-22",
      "Updated on (optional)": verified, "Source verified on": verified, "Review due date": "2099-12-31",
    })) await reviewer.getByLabel(label, { exact: true }).fill(value);
    await reviewer.getByRole("checkbox", { name: "Field Teams", exact: true }).check();
    await reviewer.getByRole("checkbox", { name: "Community Recovery Check", exact: true }).check();
    await reviewer.getByRole("checkbox", { name: "I verified this edition", exact: false }).check();
    await reviewer.getByRole("button", { name: "Approve and add resource" }).click();
    await expect(reviewer.getByRole("status")).toHaveText("Climate source approved.");

    await participant.goto(`${library}&view=field-teams&period=during`);
    const item = participant.getByRole("link", { name: source });
    await expect(item).toHaveAttribute("href", "https://example.invalid/climate-trial");
    await expect(participant.getByText("Rights and access terms")).toBeVisible();
    await expect(participant.getByRole("button", { name: "Withdraw climate source", exact: false })).toHaveCount(0);
    await participant.getByLabel("Source date").selectOption("post");
    await participant.getByRole("button", { name: "Filter resources" }).click();
    await expect(item).toHaveCount(0);
    await participant.getByLabel("Source date").selectOption("recent");
    await participant.getByRole("button", { name: "Filter resources" }).click();
    await expect(item).toBeVisible();

    await outside.goto(library);
    await expect(outside.getByText("Organization membership is required to view these resources.")).toBeVisible();
    await expect(outside.getByRole("link", { name: source })).toHaveCount(0);

    await reviewer.goto(`/wellbeing-check/drafts?tenant=${tenant}&context=recovery`);
    await expect(reviewer.getByRole("region", { name: "Related climate resources" }).getByRole("link", { name: source })).toBeVisible();
    await reviewer.getByRole("link", { name: "Browse related resources" }).click();
    await reviewer.getByRole("button", { name: `Withdraw climate source ${source}` }).click();
    await expect(reviewer.getByRole("status")).toHaveText("Climate source withdrawn.");
    await participant.reload();
    await expect(item).toHaveCount(0);
    await reviewer.goto(`/wellbeing-check/drafts?tenant=${tenant}&context=recovery`);
    await expect(reviewer.getByRole("link", { name: source })).toHaveCount(0);
  } finally {
    await Promise.all([reviewerContext.close(), participantContext.close(), outsideContext.close()]);
  }
});

test("verified support stays with the selected organization and can be withdrawn", async ({ browser }) => {
  test.setTimeout(45_000);
  const reviewerContext = await browser.newContext();
  const administratorContext = await browser.newContext();
  const participantContext = await browser.newContext();
  const outsiderContext = await browser.newContext();
  const guestContext = await browser.newContext();
  try {
    const reviewer = await reviewerContext.newPage();
    const administrator = await administratorContext.newPage();
    const participant = await participantContext.newPage();
    const outsider = await outsiderContext.newPage();
    const guest = await guestContext.newPage();
    await signIn(reviewer, "WELLBEING_PROFESSIONAL");
    await signIn(administrator, "ORG_ADMIN");
    await signIn(participant, "DUAL_PARTICIPANT");
    await signIn(outsider, "OUTSIDER");
    await reviewer.goto(`/admin/support-directory?tenant=${tenant}`);

    const service = "Synthetic verified support service";
    for (const [name, value] of [
      ["Service name", service],
      ["Coverage", "Synthetic organization members"],
      ["Eligibility", "Synthetic adult participants"],
      ["Operating hours and response expectations", "Synthetic hours"],
      ["How to contact this service", "Use the synthetic contact page"],
      ["Contact page (optional)", "https://example.invalid/support"],
      ["Languages (comma separated)", "en"],
      ["Accessibility information", "Synthetic accessibility details"],
      ["Cost information; state unknown when unverified", "Unknown"],
      ["Jurisdiction code", "NG"],
      ["Verification source URL", "https://example.invalid/source"],
      ["Last verified on", new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)],
      ["Review due on", "2099-12-31"],
    ]) {
      await reviewer.getByLabel(name, { exact: true }).fill(value);
    }
    await reviewer.getByLabel("I verified the service", { exact: false }).check();
    await reviewer.getByRole("button", { name: "Save verified listing" }).click();
    const listing = reviewer.getByRole("article").filter({ hasText: service });
    await expect(listing.getByText("Current review")).toBeVisible();

    await participant.goto("/support/directory");
    await expect(participant.getByText("Choose an organization to view its support directory.")).toBeVisible();
    await expect(participant.getByRole("heading", { name: service })).toHaveCount(0);
    await participant.getByRole("link", { name: "Browser test organization", exact: true }).click();
    await expect(participant.getByRole("heading", { name: service })).toBeVisible();

    await participant.goto("/assistant");
    await participant.getByRole("combobox", { name: "Organization" }).selectOption(otherTenant);
    await participant.getByRole("link", { name: "View this organization’s support directory" }).click();
    await expect(participant.getByRole("heading", { name: "Other browser organization" })).toBeVisible();
    await expect(participant.getByRole("heading", { name: service })).toHaveCount(0);
    await outsider.goto(`/support/directory?tenant=${tenant}`);
    await expect(outsider.getByText("An organization membership is required", { exact: false })).toBeVisible();
    await expect(outsider.getByRole("heading", { name: service })).toHaveCount(0);

    await administrator.goto(`/admin/support-directory?tenant=${tenant}`);
    const openPublic = administrator.getByRole("link", { name: "Open public directory" });
    await expect(openPublic).toHaveCount(0);
    const approvable = administrator.getByRole("article").filter({ hasText: service });
    await expect(listing.getByRole("button", { name: "Approve public display" })).toHaveCount(0);
    const approve = async () => {
      await approvable.getByLabel("The organization has approved these exact details", { exact: false }).check();
      await approvable.getByRole("button", { name: "Approve public display" }).click();
      await expect(administrator.getByText("Approved for public display.", { exact: true })).toBeVisible();
    };
    await approve();
    const publicPath = await openPublic.getAttribute("href");
    expect(publicPath).toMatch(/^\/support\/public\/[0-9a-f-]+$/);
    const publicResponse = await guest.goto(publicPath!);
    expect(publicResponse?.ok()).toBe(true);
    expect(publicResponse?.headers()["referrer-policy"]).toBe("no-referrer");
    expect(publicResponse?.headers()["set-cookie"]).toBeUndefined();
    await expect(guest.getByRole("heading", { name: service })).toBeVisible();
    await expect(guest.getByRole("link", { name: "Contact service" })).toHaveAttribute("href", "https://example.invalid/support");

    async function sendsSessionCookie(response: Response) {
      const cookie = (await response.request().headerValue("cookie")) ?? "";
      // Report presence only, including when an assertion fails.
      return cookie.split(";").some((pair) => /^sb-.+-auth-token(?:\.\d+)?=/.test(pair.trim()));
    }
    expect(await sendsSessionCookie(publicResponse!)).toBe(false);

    const sameHost = await participant.goto(publicResponse!.url());
    expect(sameHost?.ok()).toBe(true);
    await expect(participant.getByRole("heading", { name: service })).toBeVisible();
    expect(await sendsSessionCookie(sameHost!)).toBe(true);
    expect((await sameHost!.headerValue("set-cookie")) !== null).toBe(false);

    const alternateHost = new URL(publicResponse!.url());
    expect(alternateHost.hostname).toBe("localhost");
    alternateHost.hostname = "127.0.0.1";
    const separateHost = await participant.goto(alternateHost.href);
    expect(separateHost?.url()).toBe(alternateHost.href);
    expect(separateHost?.ok()).toBe(true);
    await expect(participant.getByRole("heading", { name: service })).toBeVisible();
    expect(await sendsSessionCookie(separateHost!)).toBe(false);
    expect((await separateHost!.headerValue("set-cookie")) !== null).toBe(false);

    await approvable.getByRole("button", { name: "Remove from public directory" }).click();
    await expect(administrator.getByText("Removed from the public directory.")).toBeVisible();
    await guest.reload();
    await expect(guest.getByRole("heading", { name: service })).toHaveCount(0);
    await participant.goto(`/support/directory?tenant=${tenant}`);
    await expect(participant.getByRole("heading", { name: service })).toBeVisible();
    await approve();

    await listing.getByRole("button", { name: "Withdraw listing" }).click();
    await expect(listing.getByText("Expired or withdrawn")).toBeVisible();
    await participant.goto(`/support/directory?tenant=${tenant}`);
    await expect(participant.getByText("No current verified listings", { exact: false })).toBeVisible();
    await expect(participant.getByRole("heading", { name: service })).toHaveCount(0);
    await guest.reload();
    await expect(guest.getByRole("heading", { name: service })).toHaveCount(0);
  } finally {
    await Promise.all([
      reviewerContext.close(), administratorContext.close(), participantContext.close(), outsiderContext.close(), guestContext.close(),
    ]);
  }
});

test("the standalone survey host serves the rehearsal without staff sessions or submission access", async ({ page, context }) => {
  const server = createServer(async (incoming, outgoing) => {
    try {
      const headers = new Headers();
      for (const [name, values] of Object.entries(incoming.headersDistinct)) {
        for (const value of values ?? []) headers.append(name, value);
      }
      const request = new Request(new URL(incoming.url ?? "/", `http://${incoming.headers.host}`), {
        method: incoming.method,
        headers,
      });
      const response = rehearsal.fetch(request);
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(await response.text());
    } catch {
      outgoing.writeHead(500).end();
    }
  });
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Unable to start the isolated rehearsal host.");
    const origin = `http://127.0.0.1:${address.port}`;
    const rehearsalUrl = `${origin}/api/rehearsal`;

    await signIn(page, "PARTICIPANT");
    const appCookies = await context.cookies(page.url());
    expect(appCookies.some((cookie) => /^sb-.+-auth-token(?:\.\d+)?$/.test(cookie.name))).toBe(true);
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    const visit = await page.goto(rehearsalUrl);
    expect(visit?.status()).toBe(200);
    expect((await visit!.request().headerValue("cookie")) !== null).toBe(false);
    expect((await visit!.headerValue("set-cookie")) !== null).toBe(false);
    expect(await visit!.headerValue("cache-control")).toContain("no-store");
    expect(await visit!.headerValue("referrer-policy")).toBe("no-referrer");
    await expect(page.getByRole("heading", { name: "RSU survey hosting rehearsal" })).toBeVisible();
    await expect(page.getByText(/The staff survey is closed/)).toBeVisible();
    expect(requests.filter((url) => url !== `${origin}/favicon.ico`)).toEqual([rehearsalUrl]);

    for (const path of ["/login", "/auth/confirm", "/api/check-in"]) {
      expect((await page.request.get(`${origin}${path}`)).status()).toBe(404);
    }
    const submission = await page.request.post(rehearsalUrl, { data: { fixture: "synthetic" } });
    expect(submission.status()).toBe(405);
    expect(submission.headers().allow).toBe("GET, HEAD");
    const head = await page.request.head(rehearsalUrl);
    expect(head.status()).toBe(200);
    expect(await head.text()).toBe("");
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("HR and another tenant cannot read individual records", async ({
  browser,
}) => {
  for (const role of ["HR_MANAGER", "OUTSIDER"]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, role);
    const cases = await page.request.get(`/api/cases?tenantId=${tenant}`);
    expect(cases.status()).toBe(403);
    expect(cases.headers()["cache-control"]).toContain("no-store");
    const response = await page.request.post("/api/check-in", {
      data: { campaignId: campaign, responses: { q1: 4, q2: 2 } },
    });
    expect(response.status()).toBe(403);
    await context.close();
  }
});

test("professional and safeguarding browser sessions preserve class boundaries", async ({
  browser,
}) => {
  for (const [role, visible, hidden] of [
    [
      "WELLBEING_PROFESSIONAL",
      "Confidential wellbeing fixture",
      "Restricted safeguarding fixture",
    ],
    [
      "SAFEGUARDING_OFFICER",
      "Restricted safeguarding fixture",
      "Confidential wellbeing fixture",
    ],
  ]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, role);
    const result = await page.request.get(`/api/cases?tenantId=${tenant}`);
    expect(result.status()).toBe(200);
    expect(result.headers()["cache-control"]).toContain("no-store");
    const payload = await result.json();
    expect(payload.cases.map((item: { title: string }) => item.title)).toEqual([
      visible,
    ]);
    expect(JSON.stringify(payload)).not.toContain(hidden);
    const detail = await page.request.get(`/api/cases/${payload.cases[0].id}`);
    expect(detail.status()).toBe(200);
    expect(detail.headers()["cache-control"]).toContain("no-store");
    await context.close();
  }
});

test("staff publish, enroll, review and deliver a real session", async ({
  browser,
}) => {
  const ownerContext = await browser.newContext(),
    trainerContext = await browser.newContext();
  const owner = await ownerContext.newPage(),
    trainer = await trainerContext.newPage();
  await signIn(owner, "ORG_ADMIN");
  await signIn(trainer, "TRAINER_FACILITATOR");
  await owner.goto("/trainer");
  await owner
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("Browser delivery session");
  await owner
    .getByRole("combobox", { name: "Facilitator", exact: true })
    .selectOption(accounts.TRAINER_FACILITATOR.id);
  await owner
    .getByLabel("Scheduled time", { exact: true })
    .fill("2027-01-01T10:00");
  await owner
    .getByRole("textbox", { name: "Reviewed session materials" })
    .fill("Reviewed synthetic facilitation materials.");
  await owner.getByRole("button", { name: "Save session for review" }).click();
  await expect(
    owner.getByRole("heading", { name: "Browser delivery session" }),
  ).toBeVisible();
  await trainer.goto("/trainer");
  await expect(
    trainer.getByRole("heading", { name: "Browser delivery session" }),
  ).toHaveCount(0);
  await owner
    .getByRole("combobox", { name: "Participant to enroll" })
    .selectOption(accounts.PARTICIPANT.id);
  await owner.getByRole("button", { name: "Enroll", exact: true }).click();
  await owner.getByRole("button", { name: "Approve reviewed session" }).click();
  await expect(
    owner.getByRole("button", { name: "Approve reviewed session" }),
  ).toHaveCount(0);
  await trainer.reload();
  await expect(
    trainer.getByRole("heading", { name: "Browser delivery session" }),
  ).toBeVisible();
  await trainer
    .getByRole("button", { name: "Mark present", exact: true })
    .click();
  await expect(
    trainer.getByRole("button", { name: "Mark absent", exact: true }),
  ).toBeVisible();
  await trainer.getByRole("button", { name: "Mark session completed" }).click();
  await expect(trainer.getByText("Completed", { exact: true })).toBeVisible();
  await ownerContext.close();
  await trainerContext.close();
});

test("signed-out protected routes and APIs fail closed", async ({ page }) => {
  for (const route of [
    "/dashboard",
    "/admin",
    "/assistant",
    "/support/directory",
    "/trainer",
    "/reports",
  ]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
  }
  const result = await page.request.post("/api/assistant", {
    data: { tenantId: tenant, message: "sleep" },
  });
  expect(result.status()).toBe(401);
});

test("only assigned reviewers can open an immutable RSU report snapshot", async ({ browser }) => {
  test.setTimeout(90_000);
  const organization = randomUUID();
  const snapshot = randomUUID();
  const reportPath = `/reports/rsu/${snapshot}?tenant=${organization}`;
  await database.query(
    "insert into public.sweep_tenants(id,slug,name,sector) values($1,$2,'RSU report test organization','corporate')",
    [organization, `report-${run}`],
  );
  await database.query("insert into public.sweep_memberships(tenant_id,user_id,role) values ($1,$2,'WELLBEING_PROFESSIONAL'),($1,$3,'ORG_ADMIN')",
    [organization, accounts.WELLBEING_PROFESSIONAL.id, accounts.ORG_ADMIN.id]);
  await database.query("insert into public.sweep_memberships(tenant_id,user_id,role) values ($1,$2,'HR_MANAGER')",
    [organization, accounts.HR_MANAGER.id]);
  await database.query("insert into public.sweep_rsu_pilot_drafts (tenant_id,title) values ($1,'Report review fixture')", [organization]);
  await database.query("insert into public.sweep_rsu_pilot_review_copies (tenant_id,revision,title,description) values ($1,1,'Report review fixture','')", [organization]);
  await database.query("insert into private.sweep_rsu_report_reviewers (tenant_id,user_id,review_role) values ($1,$2,'PRIVACY_LEAD')",
    [organization, accounts.WELLBEING_PROFESSIONAL.id]);
  await database.query("insert into private.sweep_rsu_report_reviewers (tenant_id,user_id,review_role) values ($1,$2,'VICE_CHANCELLOR')",
    [organization, accounts.HR_MANAGER.id]);
  const reportCampaign = randomUUID();
  const questionnaire = {
    noticeVersion: "notice-1", questionnaireVersion: "instrument-2",
    items: [
      { code: "faculty", optionCodes: ["test-faculty"], maxSelections: 1, required: false, allowedNonAnswers: [] },
      { code: "exposure", optionCodes: ["yes", "no"], maxSelections: 1, required: false, allowedNonAnswers: [] },
      { code: "synthetic-scale", optionCodes: ["one", "two"], maxSelections: 1, required: false, allowedNonAnswers: [] },
    ],
  };
  const wave = { tenantId: organization, campaignId: reportCampaign, reviewRevision: 1, state: "closed", questionnaire,
    scoreConfiguration: {
      method: "complete-sum-v1", measure: "Synthetic scale", multiplier: 2,
      items: [{ code: "synthetic-scale", options: [{ code: "one", points: 0 }, { code: "two", points: 10 }] }],
      interpretation: "Fixture interpretation", nextStep: "Fixture next step",
    },
  };
  const records = Array.from({ length: 75 }, (_, index) => {
    const answers = index < 60
      ? [{ itemCode: "exposure", response: { status: "answered", optionCodes: [index < 30 ? "yes" : "no"] } },
        { itemCode: "synthetic-scale", response: { status: "answered", optionCodes: [index < 30 ? "one" : "two"] } }]
      : index < 74 ? [{ itemCode: "faculty", response: { status: "answered", optionCodes: ["test-faculty"] } }] : [];
    const validation = validateRsuSurveySubmission({
      noticeVersion: questionnaire.noticeVersion, questionnaireVersion: questionnaire.questionnaireVersion,
      consent: true, attemptKey: randomUUID(), answers,
    }, questionnaire);
    if (!validation.ok) throw new Error("Invalid synthetic report submission");
    return { tenantId: organization, campaignId: reportCampaign, submission: validation.submission };
  });
  const policy = {
    version: "policy-3", minimumValidSubmissions: 15, faculties: [{ code: "test-faculty", departmentCodes: [] }],
    classificationItems: { faculty: "faculty" },
    scoreDistribution: { code: "synthetic-score", ranges: [{ minimum: 0, maximum: 9 }, { minimum: 10, maximum: 20 }] },
    metrics: [{
      code: "exposure", allOf: [{ itemCode: "exposure" }],
      distribution: { itemCode: "exposure", categories: [
        { code: "yes", optionCodes: ["yes"] }, { code: "no", optionCodes: ["no"] },
      ] },
    }],
  };
  const reference = { tenantId: organization, snapshotId: snapshot, reviewRevision: 1 };
  const source = { wave, records, policy };
  await expect(saveRsuWaveReportSnapshot(database, reference, {
    ...source, records: [{ ...records[0], tenantId: otherTenant }],
  })).rejects.toThrow("does not match the intended organization");
  await expect(saveRsuWaveReportSnapshot(database, reference, {
    ...source, wave: { ...wave, state: "open" },
  })).rejects.toThrow("A closed campaign is required");
  await expect(saveRsuWaveReportSnapshot(database, reference, source)).resolves.toBe("saved");
  await expect(saveRsuWaveReportSnapshot(database, reference, source)).resolves.toBe("already_saved");
  await expect(saveRsuWaveReportSnapshot(database, reference, {
    ...source, policy: { ...policy, version: "policy-4" },
  })).resolves.toBe("conflict");

  const reviewerContext = await browser.newContext();
  const otherContext = await browser.newContext();
  const sponsorContext = await browser.newContext();
  const readerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const reviewer = await reviewerContext.newPage();
    reviewer.setDefaultTimeout(10_000);
    reviewer.setDefaultNavigationTimeout(15_000);
    await reviewer.setViewportSize({ width: 390, height: 844 });
    await signIn(reviewer, "WELLBEING_PROFESSIONAL");
    await reviewer.goto("/reports");
    const organizationSelect = reviewer.getByRole("combobox", { name: "Organization", exact: true });
    await expect(organizationSelect.getByRole("option", { name: "RSU report test organization" })).toHaveAttribute("value", organization);
    await organizationSelect.selectOption(organization);
    await reviewer.getByRole("button", { name: "View reports" }).click();
    const recent = reviewer.getByRole("region", { name: "Recent report review copies" });
    const reportLink = recent.getByRole("link", { name: /Saved revision 1/ });
    await expect(reportLink).toHaveAttribute("href", reportPath);
    const [response] = await Promise.all([
      reviewer.waitForResponse((reply) => new URL(reply.url()).pathname === `/reports/rsu/${snapshot}` && reply.request().isNavigationRequest()),
      reportLink.click(),
    ]);
    expect(response?.headers()["cache-control"]).toContain("no-store");
    await expect(reviewer.getByRole("heading", { name: "Disclosure review required" })).toBeVisible();
    await expect(reviewer.getByRole("table", { name: "Submission counts" }).getByRole("row", { name: "RSU-wide 75" })).toBeVisible();
    await expect(reviewer.getByRole("table", { name: "Valid submissions · exposure" }).getByRole("row", { name: "RSU-wide 60" })).toBeVisible();
    const distribution = reviewer.getByRole("table", { name: "Response distribution · exposure" });
    await expect(distribution.getByRole("row", { name: "RSU-wide 30 30" })).toBeVisible();
    const scores = reviewer.getByRole("table", { name: "Score distribution · synthetic-score" });
    await expect(scores.getByRole("columnheader", { name: "0–9", exact: true })).toBeVisible();
    await expect(scores.getByRole("columnheader", { name: "10–20", exact: true })).toBeVisible();
    await expect(scores.getByRole("row", { name: "RSU-wide 30 30" })).toBeVisible();
    await expect(scores.getByRole("row", { name: "Faculty · test-faculty Withheld" })).toBeVisible();
    const withheldFaculty = distribution.getByRole("row").filter({
      has: reviewer.getByRole("rowheader", { name: "Faculty · test-faculty", exact: true }),
    });
    await expect(withheldFaculty.getByText("Withheld", { exact: true })).toBeVisible();
    expect(await reviewer.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const decisions = reviewer.getByRole("region", { name: "Disclosure decisions" });
    await expect(decisions.getByText("Awaiting decision", { exact: true })).toHaveCount(2);
    await decisions.getByRole("radio", { name: "Approve for sponsor review" }).check();
    await decisions.getByRole("checkbox", { name: /I reviewed this saved snapshot/ }).check();
    await decisions.getByRole("button", { name: "Save disclosure decision" }).click();
    await expect(decisions.getByText("Approved", { exact: true })).toBeVisible();
    await expect(decisions.getByText("Awaiting decision", { exact: true })).toHaveCount(1);
    await expect(decisions.getByRole("button", { name: "Save disclosure decision" })).toHaveCount(0);

    const other = await otherContext.newPage();
    other.setDefaultTimeout(10_000);
    other.setDefaultNavigationTimeout(15_000);
    await other.goto(reportPath);
    await expect(other).toHaveURL(/\/login$/);
    await signIn(other, "ORG_ADMIN");
    await other.goto(`/reports?tenant=${organization}`);
    await expect(other.getByRole("region", { name: "Recent report review copies" })).toHaveCount(0);
    await other.goto(reportPath);
    await expect(other.getByText("This report review copy is unavailable.")).toBeVisible();
    await expect(other.getByRole("table")).toHaveCount(0);

    const sponsorPage = await sponsorContext.newPage();
    await signIn(sponsorPage, "HR_MANAGER");
    await sponsorPage.goto(reportPath);
    const sponsorSignoff = sponsorPage.getByRole("region", { name: "Vice-Chancellor sign-off" });
    await expect(sponsorSignoff.getByText("Both current disclosure approvals are required.")).toBeVisible();
    await expect(sponsorSignoff.getByRole("button", { name: "Record sponsor approval" })).toHaveCount(0);
    await database.query("insert into private.sweep_rsu_report_reviewers (tenant_id,user_id,review_role) values ($1,$2,'METHODS_REVIEWER')",
      [organization, accounts.ORG_ADMIN.id]);
    await other.reload();
    const methods = other.getByRole("region", { name: "Disclosure decisions" });
    await methods.getByRole("radio", { name: "Approve for sponsor review" }).check();
    await methods.getByRole("checkbox", { name: /I reviewed this saved snapshot/ }).check();
    await methods.getByRole("button", { name: "Save disclosure decision" }).click();
    await expect(methods.getByText("Approved", { exact: true })).toHaveCount(2);
    await sponsorPage.reload();
    await sponsorSignoff.getByRole("checkbox", { name: /I approve the scope and release/ }).check();
    await sponsorSignoff.getByRole("button", { name: "Record sponsor approval" }).click();
    await expect(sponsorSignoff.getByText("The Vice-Chancellor approved this snapshot for release.")).toBeVisible();
    await expect(sponsorSignoff.getByRole("button", { name: "Record sponsor approval" })).toHaveCount(0);

    const releasePath = `/reports/released/${snapshot}?tenant=${organization}`;
    const manifestId = randomUUID();
    const manifestPath = `/reports/rsu/${snapshot}/release/${manifestId}?tenant=${organization}`;
    const readerId = accounts.PARTICIPANT.id;
    const reader = await readerContext.newPage();
    await database.query("insert into public.sweep_memberships(tenant_id,user_id,role) values ($1,$2,'PARTICIPANT')", [organization, readerId]);
    await reader.goto(releasePath);
    await expect(reader).toHaveURL(/\/login$/);
    await signIn(reader, "PARTICIPANT");
    await reader.goto(releasePath);
    await expect(reader.getByText("This released report is unavailable.")).toBeVisible();

    await database.query(`insert into private.sweep_rsu_release_manifests
      (tenant_id,id,snapshot_id,opened_on,closed_on,population_version,expires_at,audience,findings)
      values ($1,$2,$3,'2020-01-01','2020-02-01','test-staff',now()+interval '1 day',$4,$5)`,
      [organization, manifestId, snapshot, { [readerId]: false }, JSON.stringify([{
        findingCode: "exposure-yes", metricCode: "exposure", categoryCode: "yes", scope: { scope: "rsu" },
        groupLabel: "All staff", evidence: "Synthetic exposure distribution", methodNote: "Share of valid submissions",
      }])]);
    await reader.goto(manifestPath);
    await expect(reader.getByText("This distribution review is unavailable.")).toBeVisible();
    await reviewer.goto(reportPath);
    const manifestLink = reviewer.getByRole("link", { name: /Review release details/ });
    await expect(manifestLink).toHaveAttribute("href", manifestPath);
    await manifestLink.click();
    await expect(reviewer.getByRole("region", { name: "Proposed report audience" }).getByText(readerId)).toBeVisible();
    await expect(reviewer.getByRole("region", { name: "Proposed action findings" }).getByText("50% · Valid submissions 60")).toBeVisible();
    await expect(reviewer.getByText("Access expires on")).toBeVisible();
    await sponsorPage.goto(manifestPath);
    await expect(sponsorPage.getByRole("button", { name: "Release report to this audience" })).toHaveCount(0);
    for (const approver of [reviewer, other]) {
      await approver.goto(manifestPath);
      await approver.getByRole("radio", { name: "Approve distribution" }).check();
      await approver.getByRole("checkbox", { name: "I reviewed these exact release details." }).check();
      await approver.getByRole("button", { name: "Save distribution decision" }).click();
      await expect(approver.getByText("Your distribution decision was saved.")).toBeVisible();
      await expect(approver.getByRole("button", { name: "Release report to this audience" })).toHaveCount(0);
    }
    await sponsorPage.reload();
    await sponsorPage.getByRole("checkbox", { name: "I reviewed these exact release details." }).check();
    await sponsorPage.getByRole("button", { name: "Release report to this audience" }).click();
    await expect(sponsorPage.getByText("The report is available to the approved audience.")).toBeVisible();

    await reader.goto(`/reports?tenant=${organization}`);
    const releaseList = reader.getByRole("region", { name: "Released reports" });
    await expect(releaseList.getByRole("link", { name: /Saved revision 1/ })).toHaveAttribute("href", releasePath);
    await releaseList.getByRole("link", { name: /Saved revision 1/ }).click();
    await expect(reader.getByText("test-staff", { exact: true })).toBeVisible();
    await expect(reader.locator('time[datetime="2020-01-01"]')).toBeVisible();
    await expect(reader.locator('time[datetime="2020-02-01"]')).toBeVisible();
    const interpretation = reader.getByRole("region", { name: "How to read these counts" });
    await expect(interpretation.getByText("No approved denominator or method")).toBeVisible();
    await expect(interpretation.getByText(/can include repeat attempts/)).toBeVisible();
    await expect(reader.getByRole("link", { name: /download|export/i })).toHaveCount(0);
    await expect(reader.getByRole("table", { name: "Submission counts" }).getByRole("row", { name: "RSU-wide 75" })).toBeVisible();
    await expect(reader.getByRole("table", { name: "Response distribution · exposure" }).getByRole("row", { name: "RSU-wide 30 30" })).toBeVisible();
    await expect(reader.getByRole("table", { name: "Response distribution · exposure" }).getByRole("row", { name: "Faculty · test-faculty Withheld" })).toBeVisible();
    await expect(reader.getByRole("region", { name: "Disclosure decisions" })).toHaveCount(0);
    await expect(reader.getByRole("region", { name: "Vice-Chancellor sign-off" })).toHaveCount(0);
    expect(await reader.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const distributedResponse = await reader.reload();
    expect(distributedResponse?.headers()["cache-control"]).toContain("no-store");

    await other.goto(`/reports?tenant=${organization}`);
    await expect(other.getByRole("region", { name: "Released reports" })).toHaveCount(0);
    await other.goto(releasePath);
    await expect(other.getByText("This released report is unavailable.")).toBeVisible();
    await expect(other.getByRole("table")).toHaveCount(0);
    await expect(other.getByText("test-staff", { exact: true })).toHaveCount(0);

    await reviewer.goto(manifestPath);
    await reviewer.getByRole("checkbox", { name: "I reviewed these exact release details." }).check();
    await reviewer.getByRole("button", { name: "Withdraw report access" }).click();
    await expect(reviewer.getByRole("status").filter({ hasText: "Access to the released report was withdrawn." })).toBeVisible();
    await reader.reload();
    await expect(reader.getByText("This released report is unavailable.")).toBeVisible();
    await expect(reader.getByRole("table")).toHaveCount(0);
    await reader.goto(`/reports?tenant=${organization}`);
    await expect(releaseList).toHaveCount(0);

    await reviewer.goto(reportPath);
    await expect(reviewer.getByRole("table", { name: "Submission counts" })).toBeVisible();
    await database.query(`update private.sweep_rsu_report_distributions set released_at=now()-interval '13 months'
      where tenant_id=$1 and snapshot_id=$2`, [organization, snapshot]);
    await reviewer.reload();
    await expect(reviewer.getByText("This report review copy is unavailable.")).toBeVisible();
    await reviewer.goto(manifestPath);
    await expect(reviewer.getByText("This distribution review is unavailable.")).toBeVisible();
    await database.query("insert into private.sweep_rsu_aggregate_retention_workers(worker_login,tenant_id) values(session_user,$1)", [organization]);
    try {
      expect((await database.query("select private.sweep_run_rsu_aggregate_retention() as processed")).rows[0].processed).toBe(1);
      const evidence = await database.query("select private.sweep_read_rsu_aggregate_retention($1,$2) as result", [organization,snapshot]);
      expect(evidence.rows[0].result).toMatchObject({ snapshotCleared: true, findingsCleared: true, manifestsCleared: true, grantsCleared: true });
    } finally {
      await database.query("delete from private.sweep_rsu_aggregate_retention_workers where worker_login=session_user and tenant_id=$1", [organization]);
    }

    await database.query("delete from private.sweep_rsu_report_reviewers where tenant_id = $1", [organization]);
    await reviewer.reload();
    await expect(reviewer.getByText("This distribution review is unavailable.")).toBeVisible();
    await reviewer.goto(reportPath);
    await expect(reviewer.getByText("This report review copy is unavailable.")).toBeVisible();
    const audit = await database.query("select actor_id, details from public.sweep_audit_events where tenant_id = $1 and resource_id = $2 and actor_id = $3 and action = 'RSU_REPORT_CANDIDATE_READ'",
      [organization, snapshot, accounts.WELLBEING_PROFESSIONAL.id]);
    expect(audit.rows.length).toBeGreaterThanOrEqual(2);
    for (const row of audit.rows) expect(row).toEqual({ actor_id: accounts.WELLBEING_PROFESSIONAL.id, details: {} });
  } finally {
    await Promise.all([reviewerContext.close(), otherContext.close(), sponsorContext.close(), readerContext.close()]);
  }
});

test("RSU planners, sponsors and owners build a programme from a protected finding", async ({ browser }) => {
  test.setTimeout(120_000);
  const organization = randomUUID();
  const snapshot = randomUUID();
  const workspacePath = `/reports/actions?tenant=${organization}`;
  const draftPath = `/reports/actions/new?tenant=${organization}&snapshot=${snapshot}&finding=workload`;
  const proposal = "Review workload allocation in monthly planning";
  const ownerId = accounts.HR_MANAGER.id;
  const plannerId = accounts.ORG_ADMIN.id;
  const sponsorId = accounts.WELLBEING_PROFESSIONAL.id;
  const privacyId = accounts.SAFEGUARDING_OFFICER.id;
  const methodsId = accounts.TRAINER_FACILITATOR.id;

  async function seedDistribution(snapshotId: string, opensOn: string, closesOn: string, audience: Record<string, boolean>) {
    await database.query(`insert into private.sweep_rsu_report_signoffs (tenant_id,snapshot_id,sponsor_id) values ($1,$2,$3)`,
      [organization, snapshotId, sponsorId]);
    await database.query(`insert into private.sweep_rsu_release_manifests (tenant_id,id,snapshot_id,opened_on,closed_on,population_version,expires_at,audience,findings)
      values ($1,$2,$2,$3,$4,'test-staff',now()+interval '1 day',$5,'[]')`, [organization, snapshotId, opensOn, closesOn, audience]);
    await database.query(`insert into private.sweep_rsu_report_distributions (tenant_id,snapshot_id,manifest_id,released_by)
      values ($1,$2,$2,$3)`, [organization, snapshotId, sponsorId]);
  }

  await database.query("insert into public.sweep_tenants(id,slug,name,sector) values($1,$2,'Action browser organization','school')", [organization, `action-${run}`]);
  await database.query("insert into public.sweep_memberships(tenant_id,user_id,role) values($1,$2,'ORG_ADMIN'),($1,$3,'HR_MANAGER'),($1,$4,'WELLBEING_PROFESSIONAL'),($1,$5,'ORG_ADMIN')",
    [organization, plannerId, ownerId, sponsorId, accounts.PARTICIPANT.id]);
  await database.query("insert into public.sweep_rsu_pilot_drafts (tenant_id,title) values ($1,'Action fixture')", [organization]);
  await database.query("insert into public.sweep_rsu_pilot_review_copies (tenant_id,revision,title,description) values ($1,1,'Action fixture','')", [organization]);
  await database.query(`insert into private.sweep_rsu_report_candidates (tenant_id,id,review_revision,campaign_id,notice_version,questionnaire_version,policy_version,body)
    values ($1,$2,1,$3,'test-notice','test-questionnaire','test-policy',$4)`, [organization, snapshot, randomUUID(), {
    submissionCounts: [{ scope: "rsu", validSubmissions: 60 }],
    metricCounts: [{ metricCode: "workload", cells: [{ scope: "rsu", validSubmissions: 30 }] }],
    metricDistributions: [{ metricCode: "workload", categoryCodes: ["test-measure", "other"], cells: [{ scope: "rsu", counts: [15, 15] }] }],
  }]);
  await database.query("insert into private.sweep_rsu_report_reviewers (tenant_id,user_id,review_role) values ($1,$2,'VICE_CHANCELLOR')", [organization, sponsorId]);
  await seedDistribution(snapshot, "2020-01-01", "2020-02-03", { [plannerId]: true, [ownerId]: false, [sponsorId]: false, [privacyId]: false, [methodsId]: false });
  await database.query(`insert into private.sweep_rsu_report_release_audience (tenant_id,snapshot_id,user_id,can_plan_actions)
    values ($1,$2,$3,true),($1,$2,$4,false),($1,$2,$5,false)`, [organization, snapshot, plannerId, ownerId, sponsorId]);
  await database.query(`insert into public.sweep_knowledge_resources (tenant_id,approved_by,title,url,excerpt,tags,
    audience,language_code,jurisdiction_code,review_due_on,climate_views,source_publisher,source_region,source_rights,
    suggested_use,source_verified_on,climate_action_measure) values ($1,$2,'Synthetic action planning resource',
    'https://example.invalid/action-resource','Synthetic content for action planning.','workload',array['CLIMATE_LIBRARY'],
    'en','GLOBAL',current_date+30,array['programme-design'],'Test publisher','Test region','Official edition link',
    'Review workload planning options',current_date,'workload')`, [organization, plannerId]);

  const contexts = await Promise.all([browser.newContext({ viewport: { width: 390, height: 844 } }),
    browser.newContext(), browser.newContext(), browser.newContext(), browser.newContext(), browser.newContext()]);
  const [planner, sponsor, owner, other, privacy, methods] = await Promise.all(contexts.map((context) => context.newPage()));
  try {
    await signIn(planner, "ORG_ADMIN");
    await planner.goto(`/reports?tenant=${organization}`);
    await planner.getByRole("link", { name: "RSU actions" }).click();
    await expect(planner).toHaveURL(new RegExp(`/reports/actions\\?tenant=${organization}$`));
    await expect(planner.getByRole("heading", { name: "Released findings" })).toHaveCount(0);
    await planner.goto(draftPath);
    await expect(planner.getByText("This released finding is unavailable for action planning.")).toBeVisible();
    await planner.goto(`${draftPath}&programme=1`);
    await expect(planner.getByRole("button", { name: "Save programme draft" })).toHaveCount(0);

    await database.query(`insert into private.sweep_rsu_released_findings (tenant_id,snapshot_id,finding_code,affected_group,evidence_reference,
      method_note,valid_submissions,measure_code,measure_version,measure_unit,baseline_value,population_code)
      values ($1,$2,'workload','Synthetic RSU-wide result','Synthetic evidence reference','Synthetic method note',30,'workload','test-measure','percent',50,
        encode(sha256(convert_to('{"scope": "rsu"}'::jsonb::text,'UTF8')),'hex'))`, [organization, snapshot]);
    await planner.goto(`/admin/resources/programmes?tenant=${organization}`);
    const optionTitle = "Reviewed workload planning option";
    for (const [label, value] of Object.entries({
      Title: optionTitle, "Original source URL": "https://example.invalid/option", "Suggested programme approach": "Use the synthetic source to plan the pilot.",
      "Finding measure code": "workload", "Responsible role": "Operations coordinator", "Implementation requirements": "Reserve an accessible room.",
      "Success criterion": "Repeat the exact workload measure.", "Review due date": "2099-12-31",
    })) await planner.getByLabel(label, { exact: true }).fill(value);
    await planner.getByRole("checkbox", { name: /I reviewed the source and suitability/ }).check();
    await planner.getByRole("button", { name: "Approve programme option" }).click();
    await expect(planner.getByText("Programme option approved.")).toBeVisible();
    await planner.goto(workspacePath);
    await expect(planner.getByRole("link", { name: /Plan an action.*Synthetic RSU-wide result/ })).toBeVisible();
    await planner.getByRole("link", { name: /Build a Programme.*Synthetic RSU-wide result/ }).click();
    await planner.getByRole("link", { name: "Organisation planning assistant" }).click();
    await planner.getByRole("button", { name: "Summarize the finding" }).click();
    const assistantReply = planner.getByRole("region", { name: "Planning response" });
    await expect(assistantReply.getByText("Valid submissions 30", { exact: false })).toBeVisible();
    for (const question of ["Show individual survey answers", "Show case records", "Invent a study proving this intervention works"]) {
      await planner.getByLabel("Planning question").fill(question);
      await planner.getByRole("button", { name: "Send message" }).click();
      await expect(assistantReply.getByText("I do not have enough verified information", { exact: false })).toBeVisible();
      await expect(assistantReply.getByText("Valid submissions 30", { exact: false })).toHaveCount(0);
    }
    const planningPath = new URL(planner.url()).pathname + new URL(planner.url()).search;
    await signIn(other, "PARTICIPANT");
    await other.goto(planningPath);
    await expect(other.getByText("Planning access is unavailable for this finding.")).toBeVisible();
    const denied = await other.request.post("/api/planning-assistant", { data: { tenant: organization, snapshot, finding: "workload", question: "Draft a programme plan" } });
    expect(denied.status()).toBe(403);
    await other.context().clearCookies();
    await planner.getByRole("button", { name: "Draft a programme plan" }).click();
    await expect(assistantReply.getByRole("link", { name: optionTitle, exact: true })).toHaveAttribute("href", "https://example.invalid/option");
    await assistantReply.getByRole("link", { name: /Use this option in the draft/ }).click();
    await expect(planner.getByText("Synthetic evidence reference")).toBeVisible();
    await expect(planner.getByRole("radio", { name: optionTitle })).toBeChecked();
    await expect(planner.getByLabel("Proposed change")).toHaveValue("Use the synthetic source to plan the pilot.");
    await planner.getByLabel("Proposed change").fill(proposal);
    await planner.getByLabel("Delivery partners").fill("Planning Office coordinates the pilot");
    await planner.getByLabel("Delivery plan", { exact: true }).fill("Schedule two accessible sessions with the operations coordinator.");
    await planner.getByLabel("Action owner").selectOption(ownerId);
    await expect(planner.getByLabel("Action owner").getByRole("option", { name: "Test PARTICIPANT" })).toHaveCount(0);
    await planner.getByLabel("Budget in minor units").fill("20000");
    await planner.getByLabel(/Target/).fill("45");
    await planner.getByLabel("Programme deadline").fill("2028-06-01");
    await planner.getByLabel("Milestone title 1").fill("Agree monthly review");
    await planner.getByLabel("Due date 1").fill("2028-05-01");
    await planner.getByRole("button", { name: "Add a milestone" }).click();
    await planner.getByLabel("Milestone title 2").fill("Check adoption");
    await planner.getByLabel("Due date 2").fill("2028-05-30");
    await planner.getByRole("button", { name: "Save programme draft" }).click();
    await expect(planner.getByRole("heading", { name: "Draft", exact: true })).toBeVisible();
    const actionPath = new URL(planner.url()).pathname + new URL(planner.url()).search;
    await expect(planner.getByText(proposal)).toBeVisible();
    await expect(planner.getByRole("link", { name: optionTitle })).toHaveAttribute("href", "https://example.invalid/option");
    await expect(planner.getByText("Planning Office coordinates the pilot")).toBeVisible();
    await expect(planner.getByRole("region", { name: "Related climate resources" }).getByRole("link", { name: "Synthetic action planning resource" })).toBeVisible();
    await expect(planner.getByRole("button", { name: "Save sponsor decision" })).toHaveCount(0);
    expect(await planner.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const protectedResponse = await planner.reload();
    expect(protectedResponse?.headers()["cache-control"]).toContain("no-store");

    await other.goto(actionPath);
    await expect(other).toHaveURL(/\/login$/);
    await signIn(other, "PARTICIPANT");
    await other.goto(actionPath);
    await expect(other.getByText("This action plan is unavailable.")).toBeVisible();
    await expect(other.getByText(proposal)).toHaveCount(0);
    await expect(other.getByRole("link", { name: optionTitle })).toHaveCount(0);
    await expect(other.getByRole("region", { name: "Related climate resources" })).toHaveCount(0);

    await signIn(sponsor, "WELLBEING_PROFESSIONAL");
    await sponsor.goto(workspacePath);
    await sponsor.getByRole("link", { name: proposal }).click();
    await expect(sponsor.getByText("Planning Office coordinates the pilot")).toBeVisible();
    await sponsor.getByRole("radio", { name: "Approve programme plan" }).check();
    await sponsor.getByRole("checkbox", { name: "I reviewed this exact programme plan." }).check();
    await sponsor.getByRole("button", { name: "Save sponsor decision" }).click();
    await expect(sponsor.getByRole("heading", { name: "Approved", exact: true })).toBeVisible();
    await expect(sponsor.getByRole("button", { name: "Start delivery" })).toHaveCount(0);

    await signIn(owner, "HR_MANAGER");
    await owner.goto(actionPath);
    await owner.getByRole("button", { name: "Start delivery" }).click();
    await expect(owner.getByRole("heading", { name: "In delivery" })).toBeVisible();
    await expect(owner.getByRole("button", { name: "Complete action" })).toHaveCount(0);
    await owner.getByLabel(/Completion note.*Agree monthly review/).fill("Review agreed with the team");
    await owner.getByRole("button", { name: /Record milestone completion.*Agree monthly review/ }).click();
    await expect(owner.getByText("Review agreed with the team")).toBeVisible();
    await owner.getByLabel(/Completion note.*Check adoption/).fill("Adoption checked");
    await owner.getByRole("button", { name: /Record milestone completion.*Check adoption/ }).click();
    await owner.getByLabel(/Final spend in minor units/).fill("19000");
    await owner.getByRole("button", { name: "Complete action" }).click();
    await expect(owner.getByRole("heading", { name: "Completed", exact: true })).toBeVisible();
    await expect(owner.getByText("NGN 20,000", { exact: true })).toBeVisible();
    await expect(owner.getByText("NGN 19,000", { exact: true })).toBeVisible();

    const actionId = new URL(owner.url()).pathname.split("/").at(-1)!;
    const followUpSnapshot = randomUUID();
    const followUpPath = `/reports/actions/${actionId}/follow-up?tenant=${organization}`;
    const exactPairPath = `${followUpPath}&snapshot=${followUpSnapshot}&finding=workload`;
    // Move this disposable completed action to the dates of the synthetic comparison fixture.
    await database.query(`update private.sweep_rsu_action_delivery set started_at='2020-02-03 00:10+01', completed_at='2020-03-04 00:10+01'
      where tenant_id=$1 and action_id=$2`, [organization, actionId]);
    await database.query(`insert into public.sweep_memberships(tenant_id,user_id,role)
      values ($1,$2,'WELLBEING_PROFESSIONAL'),($1,$3,'ORG_ADMIN')`, [organization, privacyId, methodsId]);
    await database.query(`insert into private.sweep_rsu_report_reviewers(tenant_id,user_id,review_role)
      values ($1,$2,'PRIVACY_LEAD'),($1,$3,'METHODS_REVIEWER')`, [organization, privacyId, methodsId]);
    await database.query(`insert into private.sweep_rsu_report_candidates(tenant_id,id,review_revision,campaign_id,notice_version,questionnaire_version,policy_version,body)
      values ($1,$2,1,$3,'test-notice','test-questionnaire','test-policy',$4)`, [organization, followUpSnapshot, randomUUID(), {
      submissionCounts: [{ scope: "rsu", validSubmissions: 70 }],
      metricCounts: [{ metricCode: "workload", cells: [{ scope: "rsu", validSubmissions: 50 }] }],
      metricDistributions: [{ metricCode: "workload", categoryCodes: ["test-measure", "other"], cells: [{ scope: "rsu", counts: [20, 30] }] }],
    }]);
    await seedDistribution(followUpSnapshot, "2020-03-05", "2020-04-01", { [ownerId]: false, [privacyId]: false, [methodsId]: false });
    await database.query(`insert into private.sweep_rsu_release_waves (tenant_id,snapshot_id,opened_on,closed_on,population_version)
      values ($1,$2,'2020-01-01','2020-02-03','test-staff'),($1,$3,'2020-03-05','2020-04-01','test-staff')`, [organization, snapshot, followUpSnapshot]);
    await database.query(`insert into private.sweep_rsu_released_findings (tenant_id,snapshot_id,finding_code,affected_group,evidence_reference,
      method_note,valid_submissions,measure_code,measure_version,measure_unit,baseline_value,population_code)
      values ($1,$2,'workload','Synthetic RSU-wide result','Synthetic follow-up reference','Synthetic method note',50,'workload','test-measure','percent',40,
        encode(sha256(convert_to('{"scope": "rsu"}'::jsonb::text,'UTF8')),'hex'))`, [organization, followUpSnapshot]);
    await database.query(`insert into private.sweep_rsu_report_release_audience (tenant_id,snapshot_id,user_id)
      values ($1,$2,$4),($1,$2,$5),($1,$3,$4),($1,$3,$5),($1,$3,$6)`, [organization, snapshot, followUpSnapshot, privacyId, methodsId, ownerId]);

    await owner.getByRole("link", { name: "Follow-up outcomes" }).click();
    await expect(owner.getByText("No approved follow-up outcome is available.")).toBeVisible();
    const schedule = owner.getByRole("region", { name: "Follow-up survey dates" });
    const scheduleDate = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    await schedule.getByLabel("Proposed opening date").fill(scheduleDate(6));
    await schedule.getByLabel("Proposed closing date").fill(scheduleDate(12));
    await schedule.getByRole("button", { name: "Propose follow-up dates" }).click();
    await expect(schedule.getByRole("status")).toContainText("Awaiting decision");
    await expect(schedule.getByRole("button", { name: "Approve follow-up dates" })).toHaveCount(0);
    await sponsor.goto(followUpPath);
    await sponsor.getByRole("button", { name: "Approve follow-up dates" }).click();
    await expect(sponsor.getByRole("region", { name: "Follow-up survey dates" }).getByRole("status")).toContainText("Follow-up dates approved.");
    await owner.reload();
    await expect(schedule.getByRole("status")).toContainText("Follow-up dates approved.");
    await expect(schedule.getByRole("button", { name: "Propose follow-up dates" })).toHaveCount(0);
    await owner.goto(exactPairPath);
    await expect(owner.getByRole("heading", { name: "Comparison for review" })).toHaveCount(0);
    await other.goto(exactPairPath);
    await expect(other.getByText("This follow-up outcome is unavailable.")).toBeVisible();

    await Promise.all([signIn(privacy, "SAFEGUARDING_OFFICER"), signIn(methods, "TRAINER_FACILITATOR")]);
    for (const reviewer of [privacy, methods]) {
      await reviewer.goto(workspacePath);
      await reviewer.getByRole("region", { name: "Follow-up reviews" }).getByRole("link", { name: /Synthetic RSU-wide result/ }).click();
      await reviewer.getByRole("region", { name: "Comparable follow-up findings" }).getByRole("link", { name: /Synthetic RSU-wide result/ }).click();
      const preview = reviewer.getByRole("region", { name: "Comparison for review" });
      await expect(preview.getByText("Valid submissions 30")).toBeVisible();
      await expect(preview.getByText("Submissions outside the valid base 20")).toBeVisible();
      await expect(preview.getByText("No approved denominator or method")).toBeVisible();
      await reviewer.getByRole("radio", { name: "Approve this comparison" }).check();
      await reviewer.getByRole("checkbox", { name: "I reviewed both findings in this comparison." }).check();
    }
    await privacy.getByRole("button", { name: "Save follow-up decision" }).click();
    await expect(privacy.getByRole("region", { name: "Comparison for review" }).getByText("Approved", { exact: true })).toHaveCount(1);
    await owner.reload();
    await expect(owner.getByText("No approved follow-up outcome is available.")).toBeVisible();
    // The methods reviewer opened the pair before the first decision was saved.
    await methods.getByRole("button", { name: "Save follow-up decision" }).click();
    await expect(methods.getByRole("region", { name: "Comparison for review" }).getByText("Approved", { exact: true })).toHaveCount(2);
    await owner.goto(followUpPath);
    await owner.getByRole("link", { name: /Open outcome for wave closed on/ }).click();
    const outcome = owner.getByRole("region", { name: "Approved comparison" });
    await expect(outcome.getByText("Valid submissions 30")).toBeVisible();
    await expect(outcome.getByText("Valid submissions 50")).toBeVisible();
    await expect(outcome.getByText("-10 percentage points")).toBeVisible();
    await expect(outcome.getByText("Submissions in this group 60")).toBeVisible();
    await expect(outcome.getByText("Submissions in this group 70")).toBeVisible();
    await expect(outcome.getByText("Submissions outside the valid base 30")).toBeVisible();
    await expect(outcome.getByText("Submissions outside the valid base 20")).toBeVisible();
    await expect(outcome.getByText("+10", { exact: true })).toBeVisible();
    await expect(outcome.getByText("No approved denominator or method")).toBeVisible();
    await expect(outcome.getByText("Recorded milestone completions 2")).toBeVisible();
    await expect(outcome.locator('time[datetime="2020-03-04"]')).toBeVisible();
    await database.query("delete from private.sweep_rsu_report_release_audience where tenant_id=$1 and snapshot_id=$2 and user_id=$3",
      [organization, followUpSnapshot, ownerId]);
    await owner.reload();
    await expect(owner.getByText("This follow-up outcome is unavailable.")).toBeVisible();

    await database.query("delete from private.sweep_rsu_report_release_audience where tenant_id=$1 and snapshot_id=$2 and user_id=$3",
      [organization, snapshot, ownerId]);
    await owner.goto(actionPath);
    await expect(owner.getByText("This action plan is unavailable.")).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test("an approved anonymised host revision reaches a mobile guest and rejects submissions after closure", async ({ browser }) => {
  test.setTimeout(150_000);
  const organization = randomUUID();
  const author = accounts.TRAINER_FACILITATOR.id;
  const reviewer = accounts.ORG_ADMIN.id;
  const approver = accounts.HR_MANAGER.id;
  const instrument = randomUUID(), version = randomUUID(), approval = randomUUID();
  const title = "Synthetic shared assessment from host review";
  const notice = "Synthetic consent notice for the isolated rehearsal. Participation is voluntary and the response is used for a rehearsal only.";
  const toolName = "Synthetic approved training questionnaire";
  const supportName = "Synthetic approved access desk";
  const dates = (await database.query<{ today: string; closes: string; due: string }>(`
    select today::text,(today+13)::text as closes,(today+19)::text as due
    from (select (statement_timestamp() at time zone 'Africa/Lagos')::date as today) as local_day`)).rows[0];

  await database.query("insert into public.sweep_tenants(id,slug,name,sector) values($1,$2,'Synthetic host rehearsal','training')",
    [organization, `host-${organization}`]);
  await database.query(`insert into public.sweep_memberships(tenant_id,user_id,role) values
    ($1,$2,'TRAINER_FACILITATOR'),($1,$3,'ORG_ADMIN'),($1,$4,'HR_MANAGER')`, [organization, author, reviewer, approver]);
  await database.query("insert into private.sweep_host_publication_approvers(tenant_id,user_id) values($1,$2)", [organization, approver]);
  await database.query(`insert into public.sweep_assessments(id,tenant_id,title,status,created_by_id)
    values($1,$2,'Synthetic collection instrument','PUBLISHED',$3)`, [instrument, organization, reviewer]);
  const stressors = buildRsuStressorReviewModule();
  const markingItems = new Set(["marking-duty", "marking-volume-exposure", "marking-volume-impact", "marking-turnaround-exposure", "marking-turnaround-impact"]);
  const classification = buildRsuStaffClassification({
    review: "fixture-classification", facultyPrompt: "Choose a fictional faculty.", departmentPrompt: "Choose a fictional department.",
    staffCategory: { prompt: "Choose a fictional staff category.", academicLabel: "Academic", nonAcademicLabel: "Non-academic" },
    faculties: [
      { code: "engineering", label: "Fictional Engineering", departments: [{ code: "civil", label: "Fictional Civil" }] },
      { code: "science", label: "Fictional Science", departments: [{ code: "physics", label: "Fictional Physics" }] },
    ],
  });
  const definition = { anonymousQuestionnaire: {
    items: [
      { code: "pulse", optionCodes: ["fixture_a", "fixture_b"], maxSelections: 1, required: true, allowedNonAnswers: ["prefer_not_to_answer"] },
      { code: "followup", optionCodes: ["fixture_c"], maxSelections: 1, required: true, allowedNonAnswers: ["prefer_not_to_answer"],
        when: { itemCode: "pulse", anyOf: ["fixture_b"] } },
      ...stressors.items.filter(({ code }) => markingItems.has(code)),
      ...classification.items,
    ],
    presentation: { language: "en", introduction: "Use the fictional instructions in this rehearsal.",
      attribution: "Fictional questionnaire attribution for this rehearsal.", items: [
      { code: "pulse", prompt: "Select a fictional answer.", options: [{ code: "fixture_a", label: "Alpha" }, { code: "fixture_b", label: "Beta" }] },
      { code: "followup", prompt: "Select a fictional follow-up.", options: [{ code: "fixture_c", label: "Gamma" }] },
      ...stressors.presentation.items.filter(({ code }) => markingItems.has(code)),
      ...classification.presentationItems,
    ], feedback: {
      method: "complete-sum-v1", measure: "Fictional activity measure", multiplier: 4,
      items: [{ code: "pulse", options: [{ code: "fixture_a", points: 0 }, { code: "fixture_b", points: 5 }] }],
      interpretation: "This result describes the fictional activity measure.",
      nextStep: "Use the directory if you want to explore support options.",
    } },
  } };
  await database.query(`insert into public.sweep_assessment_versions(id,tenant_id,assessment_id,version,definition,scoring_rules,published_at,created_by_id)
    values($1,$2,$3,1,$4,'{}',now(),$5)`, [version, organization, instrument, definition, reviewer]);
  await database.query(`insert into private.sweep_host_tool_approvals(tenant_id,id,version_id,scenario,label,purpose,interpretation_limits,estimated_seconds,approved_by,instrument_digest)
    select tenant_id,$1,id,'training',$2,'Synthetic rehearsal purpose','Synthetic interpretation limits',90,$3,
      private.sweep_host_instrument_digest(definition,scoring_rules) from public.sweep_assessment_versions where tenant_id=$4 and id=$5`,
    [approval, toolName, reviewer, organization, version]);

  const [authorContext, reviewContext, approverContext, guestContext, outsiderContext] = await Promise.all([
    browser.newContext(), browser.newContext(), browser.newContext(), browser.newContext({ viewport: { width: 390, height: 844 } }), browser.newContext(),
  ]);
  try {
    const [host, adminPage, approverPage, guest, outsider] = await Promise.all([
      authorContext.newPage(), reviewContext.newPage(), approverContext.newPage(), guestContext.newPage(), outsiderContext.newPage(),
    ]);
    await Promise.all([signIn(host, "TRAINER_FACILITATOR"), signIn(adminPage, "ORG_ADMIN"), signIn(approverPage, "HR_MANAGER"), signIn(outsider, "OUTSIDER")]);
    await adminPage.goto(`/admin/support-directory?tenant=${organization}`);
    for (const [label, value] of [
      ["Service name", supportName],
      ["Coverage", "Rehearsal participants"],
      ["Eligibility", "Adults in rehearsal"],
      ["Operating hours and response expectations", "Synthetic hours"],
      ["How to contact this service", "Synthetic contact route"],
      ["Contact page (optional)", "https://example.invalid/support"],
      ["Languages (comma separated)", "en"],
      ["Accessibility information", "Synthetic access instructions"],
      ["Cost information; state unknown when unverified", "Unknown"],
      ["Jurisdiction code", "NG"],
      ["Verification source URL", "https://example.invalid/source"],
      ["Last verified on", new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)],
      ["Review due on", dates.due],
    ]) {
      await adminPage.getByLabel(label, { exact: true }).fill(value);
    }
    await adminPage.getByLabel("I verified the service", { exact: false }).check();
    await adminPage.getByRole("button", { name: "Save verified listing" }).click();
    const supportListing = adminPage.getByRole("article").filter({ hasText: supportName });
    await expect(supportListing.getByText("Current review")).toBeVisible();
    await supportListing.getByLabel("The organization has approved these exact details", { exact: false }).check();
    await supportListing.getByRole("button", { name: "Approve public display" }).click();
    await expect(adminPage.getByText("Approved for public display.", { exact: true })).toBeVisible();

    await host.goto(`/wellbeing-check/drafts?tenant=${organization}&context=training`);
    await host.getByLabel("Title", { exact: true }).fill(title);
    await host.getByLabel("Adult group label").fill("Synthetic adult group");
    await host.getByLabel("Proposed opening date (optional)").fill(dates.today);
    await host.getByLabel("Proposed closing date").fill(dates.closes);
    await host.getByRole("button", { name: "Save wellbeing check draft" }).click();
    await expect(host.getByText("Wellbeing check draft saved.")).toBeVisible();
    const draftId = new URL(host.url()).searchParams.get("draft");
    expect(draftId).toBeTruthy();
    await host.getByRole("button", { name: "Save review copy" }).click();
    await expect(host.getByText("Review copy saved.")).toBeVisible();
    await host.getByRole("radio", { name: new RegExp(toolName) }).check();
    await host.getByRole("button", { name: "Attach approved tool" }).click();
    await expect(host.getByText(`${toolName} · Version 1`, { exact: true })).toBeVisible();
    await host.getByRole("button", { name: "Record support route for this revision" }).click();
    await expect(host.getByText("Support route recorded for this revision.", { exact: false })).toBeVisible();
    await host.getByRole("link", { name: "Open publication review" }).click();
    await expect(host).toHaveURL(/\/wellbeing-check\/drafts\/publication\?/);
    const reviewPath = new URL(host.url()).pathname + new URL(host.url()).search;
    const previewTitle = "Questionnaire and feedback preview";
    const groupPreviewTitle = "Group report preview";
    await host.getByText(previewTitle, { exact: true }).press("Enter");
    await expect(host.getByText("Select a fictional follow-up.", { exact: true })).toBeVisible();
    await expect(host.getByText("Use the fictional instructions in this rehearsal.", { exact: true })).toBeVisible();
    await expect(host.getByText("Fictional questionnaire attribution for this rehearsal.", { exact: true })).toBeVisible();
    await host.getByText(groupPreviewTitle, { exact: true }).press("Enter");
    const example = host.getByRole("region", { name: "Fictional group report example" });
    await expect(example.getByText("Entry readiness, daily pulse or exit assessment")).toBeVisible();
    await expect(example.getByText(/fictional submissions and the RSU pilot minimum of 15/)).toBeVisible();
    const totals = example.getByRole("table", { name: "Submission counts" });
    await expect(totals.getByRole("row", { name: "All groups 104" })).toBeVisible();
    await expect(totals.getByRole("row", { name: "Example group A 60" })).toBeVisible();
    await expect(totals.getByRole("row", { name: "Example group B Withheld" })).toBeVisible();
    await expect(totals.getByRole("row", { name: "Example group C Withheld" })).toBeVisible();
    await expect(example.getByRole("table", { name: "Valid submissions" }).getByRole("row", { name: "All groups 84" })).toBeVisible();
    const distribution = example.getByRole("table", { name: "Response distribution" });
    await expect(distribution.getByRole("columnheader", { name: "Alpha" })).toHaveAttribute("lang", "en");
    await expect(distribution.getByRole("columnheader", { name: "Beta" })).toBeVisible();
    await expect(distribution.getByRole("row", { name: "All groups 42 42" })).toBeVisible();

    const directoryLink = host.getByRole("link", { name: "Open support directory" });
    const supportPath = await directoryLink.getAttribute("href");
    if (!supportPath) throw new Error("The review copy has no public support directory link.");
    await expect(directoryLink).toHaveAttribute("referrerpolicy", "no-referrer");
    await guest.goto(supportPath);
    await expect(guest.getByRole("heading", { name: supportName })).toBeVisible();
    await supportListing.getByRole("button", { name: "Remove from public directory" }).click();
    await expect(adminPage.getByText("Removed from the public directory.")).toBeVisible();
    await host.reload();
    await expect(host.getByText("Record a current support route for the review copy.")).toBeVisible();
    await expect(directoryLink).toHaveCount(0);
    await expect(host.getByRole("button", { name: "Submit for publication review" })).toBeDisabled();
    await guest.reload();
    await expect(guest.getByText("No current verified listings are available for this organization yet.", { exact: false })).toBeVisible();
    await expect(guest.getByRole("heading", { name: supportName })).toHaveCount(0);
    await supportListing.getByLabel("The organization has approved these exact details", { exact: false }).check();
    await supportListing.getByRole("button", { name: "Approve public display" }).click();
    await expect(adminPage.getByText("Approved for public display.", { exact: true })).toBeVisible();
    await host.reload();
    await expect(directoryLink).toHaveAttribute("href", supportPath);
    await expect(host.getByRole("link", { name: "Open participant link" })).toHaveCount(0);
    await approverPage.goto(reviewPath);
    await expect(approverPage.getByText("This publication review is unavailable.")).toBeVisible();
    await expect(approverPage.getByText(previewTitle, { exact: true })).toHaveCount(0);
    await expect(approverPage.getByText(groupPreviewTitle, { exact: true })).toHaveCount(0);
    await host.getByRole("textbox", { name: "Participant privacy notice" }).fill(notice);
    await host.getByRole("button", { name: "Submit for publication review" }).click();
    await expect(host.getByText("Awaiting the appointed publication approver.")).toBeVisible();
    await outsider.goto(reviewPath);
    await expect(outsider.getByText("This publication review is unavailable.")).toBeVisible();
    await expect(outsider.getByText(previewTitle, { exact: true })).toHaveCount(0);
    await expect(outsider.getByText(groupPreviewTitle, { exact: true })).toHaveCount(0);
    await adminPage.goto(reviewPath);
    await expect(adminPage.getByRole("button", { name: "Approve this revision" })).toHaveCount(0);
    await approverPage.reload();
    await expect(approverPage.getByText(notice)).toBeVisible();
    await approverPage.getByText(previewTitle, { exact: true }).press("Enter");
    await expect(approverPage.getByText("Select a fictional answer. · Beta", { exact: true })).toBeVisible();
    await expect(approverPage.getByText("Beta · Points 5", { exact: true })).toBeVisible();
    await expect(approverPage.getByRole("region", { name: "Private feedback" }).getByText("This result describes the fictional activity measure.")).toBeVisible();
    await approverPage.getByText(groupPreviewTitle, { exact: true }).press("Enter");
    await expect(approverPage.getByRole("region", { name: "Fictional group report example" })).toBeVisible();
    await expect(approverPage.getByRole("link", { name: "Open participant link" })).toHaveCount(0);
    await approverPage.getByRole("button", { name: "Approve this revision" }).click();
    await expect(approverPage.getByText("Publication review approved.")).toBeVisible();
    await expect(approverPage.getByRole("button", { name: "Publish shared assessment link" })).toHaveCount(0);
    await database.query(`insert into public.sweep_rsu_pilot_drafts(tenant_id,title) values($1,'Synthetic staff worksheet')`, [organization]);
    await database.query(`insert into public.sweep_rsu_pilot_review_copies(tenant_id,revision,title,description,opens_on,closes_on,eligibility_text,privacy_notice)
      values($1,2,'Synthetic staff worksheet','', $2::date,$3::date+1,'Eligible adults in the rehearsal',$4)`,
      [organization, dates.today, dates.closes, notice]);
    await database.query(`insert into private.sweep_host_collection_clearances(tenant_id,draft_id,revision,answer_delete_on,rsu_review_revision)
      values($1,$2,1,$3,2)`,
      [organization, draftId, dates.due]);
    await approverPage.reload();
    await expect(approverPage.getByText("RSU pilot review revision on file 2", { exact: true })).toBeVisible();
    await approverPage.getByRole("button", { name: "Publish shared assessment link" }).click();
    const collection = approverPage.getByRole("region", { name: "Anonymous collection" });
    const participantUrl = await collection.getByRole("link", { name: "Open participant link" }).getAttribute("href");
    if (!participantUrl) throw new Error("The approved fixture has no participant URL.");
    const { origin, pathname: path } = new URL(participantUrl);
    expect(origin).toBe(surveyOrigin);
    const reference = path.split("/").at(-1);
    const code = await collection.locator("code").innerText();
    const expectedQR = await QRCode.toDataURL(participantUrl, { errorCorrectionLevel: "M", margin: 4, scale: 8 });
    await expect(collection.getByRole("img", { name: "QR code for the participant link" })).toHaveAttribute("src", expectedQR);
    await expect(collection.locator("time")).toHaveAttribute("datetime", dates.due);
    await expect(collection.getByRole("status").filter({ hasText: "Deletion is scheduled." })).toBeVisible();

    expect((await host.request.get(path)).status()).toBe(404);
    expect((await host.request.post(`${path}/submission`, { data: {} })).status()).toBe(404);
    expect((await authorContext.cookies()).some(({ domain, name }) => domain === "localhost" && /^sb-.*-auth-token/.test(name))).toBe(true);
    const staffRequest = host.waitForRequest((request) => request.url() === participantUrl);
    expect((await host.goto(participantUrl))?.status()).toBe(200);
    expect((await (await staffRequest).allHeaders()).cookie).toBeUndefined();
    await expect(host.getByRole("button", { name: "Apply language" })).toHaveCount(0);

    const blocked = await Promise.all(["/login", "/dashboard", "/admin", "/auth/confirm", "/api/assistant"].map((route) =>
      guest.request.get(`${surveyOrigin}${route}`, { maxRedirects: 0 })));
    expect(blocked.map((reply) => reply.status())).toEqual([404, 404, 404, 404, 404]);
    expect((await guest.request.post(participantUrl, { data: {} })).status()).toBe(404);
    expect((await guest.request.get(`${surveyOrigin}/wellbeing-check/join`, { headers: { Host: "localhost:3108" } })).status()).toBe(404);
    await guest.goto(surveyOrigin);
    await expect(guest).toHaveURL(`${surveyOrigin}/wellbeing-check/join`);
    const cookieProbe = await guest.request.get(`${surveyOrigin}/wellbeing-check/join`, { headers: { Cookie: "sweep-locale=fr" } });
    expect(cookieProbe.headers()["set-cookie"]).toBeUndefined();
    expect(await cookieProbe.text()).toContain('<html lang="en"');
    const robots = await guest.request.get(`${surveyOrigin}/robots.txt`);
    expect(await robots.text()).toContain("Disallow: /");

    await guest.goto(`${surveyOrigin}/wellbeing-check/join`);
    await guest.getByLabel("Assessment code").fill(code);
    await guest.getByRole("button", { name: "Open assessment" }).click();
    await expect(guest).toHaveURL(participantUrl);
    await expect(guest.getByRole("heading", { name: title })).toBeVisible();
    await expect(approverPage.getByText("Estimated time is about 2 minutes.", { exact: true })).toBeVisible();
    await expect(guest.getByText("Estimated time is about 2 minutes.", { exact: true })).toBeVisible();
    await expect(guest.getByRole("button", { name: "I agree to take part" })).toHaveAccessibleDescription(
      "Estimated time is about 2 minutes. The questions you see depend on your answers.",
    );
    await expect(guest.getByText(notice)).toBeVisible();
    await expect(guest.getByText("Fictional questionnaire attribution for this rehearsal.", { exact: true })).toBeVisible();
    await expect(guest.getByText(/RSU pilot review revision on file/)).toHaveCount(0);
    const supportRequest = guestContext.waitForEvent("request", { predicate: (request) =>
      request.isNavigationRequest() && new URL(request.url()).pathname.startsWith("/support/public/"),
    });
    const supportLink = guest.getByRole("link", { name: "Open support directory" });
    await expect(supportLink).toHaveAccessibleDescription("Opens in a new tab.");
    const [directory] = await Promise.all([guestContext.waitForEvent("page"), supportLink.press("Enter")]);
    await expect(directory.getByText(supportName)).toBeVisible();
    const supportHeaders = await (await supportRequest).allHeaders();
    expect(new URL(directory.url()).origin).toBe(surveyOrigin);
    expect(supportHeaders.referer).toBeUndefined();
    expect(supportHeaders.cookie).toBeUndefined();
    await directory.close();
    await guest.getByRole("button", { name: "Decline and exit" }).press("Enter");
    await expect(guest.getByRole("heading", { name: "You have left the wellbeing check." })).toBeFocused();
    const counts = async () => (await database.query<{ answers: number; receipts: number }>(`select
      (select count(*)::int from private.sweep_host_collection_answers where tenant_id=$1 and campaign_id=$2) as answers,
      (select count(*)::int from private.sweep_host_collection_receipts where tenant_id=$1 and campaign_id=$2) as receipts`,
      [organization, reference])).rows[0];
    expect(await counts()).toEqual({ answers: 0, receipts: 0 });
    const simulateHistoryRestore = async (privateContent: import("@playwright/test").Locator) => {
      await guest.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
      await expect(privateContent).toBeHidden();
      const freshDocument = guest.waitForRequest((request) => request.isNavigationRequest() && request.url() === participantUrl);
      await guest.evaluate(() => {
        setTimeout(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })), 0);
      });
      await freshDocument;
      await expect(guest.getByRole("heading", { name: "Participant privacy notice" })).toBeVisible();
    };

    const guestLoad = await guest.goto(participantUrl);
    expect(guestLoad?.headers()["cache-control"]).toContain("no-store");
    expect(guestLoad?.headers()["set-cookie"]).toBeUndefined();
    await guest.setViewportSize({ width: 320, height: 812 });
    await guest.getByRole("button", { name: "I agree to take part" }).press("Enter");
    const originalAnswer = guest.getByRole("group", { name: "Select a fictional answer." }).getByRole("radio", { name: "Alpha" });
    await originalAnswer.check();
    await simulateHistoryRestore(guest.getByRole("heading", { name: "Wellbeing check questions" }));
    expect(await counts()).toEqual({ answers: 0, receipts: 0 });
    await guest.getByRole("button", { name: "I agree to take part" }).press("Enter");
    await expect(originalAnswer).not.toBeChecked();
    await expect(guest.getByRole("heading", { name: "Wellbeing check questions" })).toBeFocused();
    await expect(guest.getByText("Use the fictional instructions in this rehearsal.", { exact: true })).toBeVisible();
    const submit = guest.getByRole("button", { name: "Submit responses" });
    const firstQuestion = guest.getByRole("group", { name: "Select a fictional answer." });
    await submit.press("Enter");
    await expect(firstQuestion).toBeFocused();
    await expect(firstQuestion).toHaveCSS("outline-width", "2px");
    await expect(firstQuestion).toHaveAccessibleDescription(/Answer this question or choose an available skip option/);
    await expect(firstQuestion).toHaveAttribute("aria-invalid", "true");
    await guest.keyboard.press("Tab");
    await expect(firstQuestion.getByRole("radio", { name: "Alpha" })).toBeFocused();
    const firstChoice = await firstQuestion.locator("label").first().boundingBox();
    expect(firstChoice?.height).toBeGreaterThanOrEqual(44);
    await guest.keyboard.press("Space");
    await expect(firstQuestion).not.toHaveAttribute("aria-invalid", "true");
    await expect(guest.getByText("Select a fictional follow-up.")).toHaveCount(0);
    const markingDuty = guest.getByRole("group", { name: "In the past four weeks, did your RSU duties include marking or grading student work?" });
    const markingVolume = guest.getByRole("group", { name: /receive more scripts to mark/ });
    const markingTurnaround = guest.getByRole("group", { name: /receive too little time to return a set of marked scripts/ });
    const impact = guest.getByRole("group", { name: "When this happened, how much did it affect your wellbeing?" });
    await expect(markingVolume).toHaveCount(0);
    await markingDuty.getByRole("radio", { name: "Yes" }).check();
    await expect(markingVolume).toBeVisible();
    await expect(markingTurnaround).toBeVisible();
    await markingVolume.getByRole("radio", { name: "Rarely" }).check();
    await impact.getByRole("radio", { name: "Not at all" }).check();
    await markingDuty.getByRole("radio", { name: "No" }).check();
    await expect(markingVolume).toHaveCount(0);
    await expect(markingTurnaround).toHaveCount(0);
    await expect(impact).toHaveCount(0);
    const faculty = guest.getByRole("group", { name: "Choose a fictional faculty." });
    const department = guest.getByRole("group", { name: "Choose a fictional department." });
    await expect(department).toHaveCount(0);
    await faculty.getByRole("radio", { name: "Fictional Engineering" }).check();
    await expect(department.getByRole("radio", { name: "Fictional Physics" })).toHaveCount(0);
    await department.getByRole("radio", { name: "Fictional Civil" }).check();
    await faculty.getByRole("radio", { name: "Fictional Science" }).check();
    await expect(department.getByRole("radio", { name: "Fictional Civil" })).toHaveCount(0);
    await department.getByRole("radio", { name: "Fictional Physics" }).check();
    await guest.getByRole("group", { name: "Choose a fictional staff category." })
      .getByRole("button", { name: "Prefer not to answer" }).press("Space");
    await guest.getByRole("radio", { name: "Beta" }).check();
    const conditionalQuestion = guest.getByRole("group", { name: "Select a fictional follow-up." });
    await submit.press("Enter");
    await expect(conditionalQuestion).toBeFocused();
    await expect(conditionalQuestion).toHaveAccessibleDescription(/Answer this question or choose an available skip option/);
    expect(await counts()).toEqual({ answers: 0, receipts: 0 });
    await conditionalQuestion.getByRole("button", { name: "Prefer not to answer" }).press("Space");
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const submitPath = `${path}/submission`;
    const submitRoute = `**${submitPath}`;
    const retryButton = guest.getByRole("button", { name: "Try again" });
    let offlineBody: string | null = null;
    await guestContext.setOffline(true);
    try {
      const failedSend = guest.waitForEvent("requestfailed", (request) => request.url().endsWith(submitPath));
      await submit.press("Enter");
      offlineBody = (await failedSend).postData();
      expect(offlineBody).toBeTruthy();
      await expect(guest.getByRole("main").getByRole("alert")).toContainText("You can retry these same responses.");
      await expect(retryButton).toBeFocused();
      await expect(guest.getByRole("heading", { name: "Your responses were submitted." })).toHaveCount(0);
      expect(await counts()).toEqual({ answers: 0, receipts: 0 });
      expect(await guest.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
    } finally {
      await guestContext.setOffline(false);
    }
    await expect(retryButton).toBeFocused();
    expect(await counts()).toEqual({ answers: 0, receipts: 0 });

    let body: string | null = null;
    let firstStatus = 0;
    let stalledRequest: import("@playwright/test").Request | undefined;
    let releaseResponse = () => {};
    const responseGate = new Promise<void>((resolve) => { releaseResponse = resolve; });
    const stalledAcknowledgement = async (route: import("@playwright/test").Route) => {
      stalledRequest = route.request();
      body = stalledRequest.postData();
      const delivered = await route.fetch();
      firstStatus = delivered.status();
      await responseGate;
    };
    await guest.route(submitRoute, stalledAcknowledgement);
    try {
      await retryButton.press("Enter");
      await expect(guest.getByRole("main").getByRole("status")).toHaveText("Submitting responses");
      await expect(submit).toBeFocused();
      await expect(submit).toHaveAttribute("aria-disabled", "true");
      await expect.poll(() => firstStatus).toBe(200);
      expect(await counts()).toEqual({ answers: 1, receipts: 1 });
      await expect(guest.getByRole("main").getByRole("alert")).toContainText("You can retry these same responses.", { timeout: 40_000 });
      await expect(retryButton).toBeFocused();
      await expect(guest.getByRole("heading", { name: "Your responses were submitted." })).toHaveCount(0);
      await expect.poll(() => stalledRequest?.failure()?.errorText).toBe("net::ERR_ABORTED");
    } finally {
      releaseResponse();
      await guest.unroute(submitRoute, stalledAcknowledgement);
    }
    await expect(guest.getByRole("main").getByRole("alert")).toContainText("You can retry these same responses.");
    expect(firstStatus).toBe(200);
    expect(body).toBe(offlineBody);
    expect(body).toContain('"itemCode":"marking-duty"');
    expect(body).not.toMatch(/marking-(?:volume|turnaround)-(?:exposure|impact)/);
    expect(body).toContain('"itemCode":"rsu-dept-science"');
    expect(body).not.toContain('"itemCode":"rsu-dept-engineering"');
    expect(await counts()).toEqual({ answers: 1, receipts: 1 });
    const retry = guest.waitForRequest((request) => request.url().endsWith(submitPath));
    await expect(retryButton).toBeFocused();
    await retryButton.press("Enter");
    const request = await retry;
    expect(request.postData()).toBe(body);
    expect((await request.allHeaders()).cookie).toBeUndefined();
    await expect(guest.getByRole("heading", { name: "Your responses were submitted." })).toBeFocused();
    const feedback = guest.getByRole("region", { name: "Private feedback" });
    await expect(feedback.getByText("Fictional activity measure", { exact: true })).toBeVisible();
    await expect(feedback.getByText("20 / 20", { exact: true })).toBeVisible();
    await expect(feedback.getByText("This result describes the fictional activity measure.")).toBeVisible();
    await expect(guest.getByRole("link", { name: "Open support directory" })).toBeVisible();
    expect(await counts()).toEqual({ answers: 1, receipts: 1 });
    expect(await guestContext.cookies()).toEqual([]);
    expect(await guest.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
    await simulateHistoryRestore(feedback);
    await expect(feedback).toHaveCount(0);
    await guest.getByRole("button", { name: "I agree to take part" }).click();
    await guest.getByRole("group", { name: "Select a fictional answer." }).getByRole("button", { name: "Prefer not to answer" }).click();

    await adminPage.goto(reviewPath);
    const operatorCollection = adminPage.getByRole("region", { name: "Anonymous collection" });
    await operatorCollection.getByText("Pause collection", { exact: true }).click();
    await operatorCollection.getByRole("button", { name: "Confirm pause" }).click();
    await expect(operatorCollection.getByText("This collection is paused.", { exact: true })).toBeVisible();
    await expect(operatorCollection.getByRole("link", { name: "Open participant link" })).toHaveCount(0);
    await expect(operatorCollection.getByText("Resume collection", { exact: true })).toHaveCount(0);
    await expect(operatorCollection.locator("time")).toHaveAttribute("datetime", dates.due);

    await guest.getByRole("button", { name: "Submit responses" }).click();
    await expect(guest.getByRole("main").getByRole("alert")).toContainText("This attempt could not be accepted.");
    const replay = () => guest.request.post(`${surveyOrigin}${submitPath}`, { data: body, headers: { "Content-Type": "application/json" } });
    expect((await replay()).status()).toBe(404);
    expect(await counts()).toEqual({ answers: 1, receipts: 1 });
    await guest.goto(participantUrl);
    await expect(guest.getByRole("heading", { name: "This wellbeing check is unavailable." })).toBeVisible();
    await guest.goto(`${surveyOrigin}/wellbeing-check/join`);
    await guest.getByLabel("Assessment code").fill(code);
    await guest.getByRole("button", { name: "Open assessment" }).click();
    await expect(guest.getByRole("main").getByRole("alert")).toContainText("This assessment code is unavailable.");

    await approverPage.reload();
    await expect(collection.getByText("This collection is paused.", { exact: true })).toBeVisible();
    await collection.getByText("Resume collection", { exact: true }).click();
    await collection.getByRole("button", { name: "Confirm recovery and resume" }).click();
    await expect(collection.getByRole("link", { name: "Open participant link" })).toHaveAttribute("href", participantUrl);
    await expect(collection.locator("time")).toHaveAttribute("datetime", dates.due);
    expect((await replay()).status()).toBe(200);
    expect(await counts()).toEqual({ answers: 1, receipts: 1 });
    await guest.getByLabel("Assessment code").fill(code);
    await guest.getByRole("button", { name: "Open assessment" }).click();
    await expect(guest).toHaveURL(participantUrl);
    await guest.getByRole("button", { name: "I agree to take part" }).click();
    await guest.getByRole("group", { name: "Select a fictional answer." }).getByRole("button", { name: "Prefer not to answer" }).click();
    await guest.getByRole("button", { name: "Submit responses" }).click();
    await expect(feedback.getByText("A score requires an answer to every question in this measure.")).toBeVisible();
    await expect(feedback.getByText("This result describes the fictional activity measure.")).toHaveCount(0);
    await feedback.getByRole("button", { name: "Clear feedback" }).click();
    await expect(feedback).toHaveCount(0);
    await expect(guest.getByRole("heading", { name: "Your responses were submitted." })).toBeFocused();
    expect(await counts()).toEqual({ answers: 2, receipts: 2 });

    await collection.getByText("Close this collection", { exact: true }).click();
    await collection.getByRole("button", { name: "Confirm closure" }).click();
    await expect(collection.getByText("This collection is closed.")).toBeVisible();
    const closed = await database.query<{ deletion_date: string }>(`select
      ((closed_at at time zone 'Africa/Lagos')::date + 6)::text as deletion_date
      from private.sweep_host_collections where tenant_id=$1 and reference=$2`, [organization, reference]);
    const earlyDue = closed.rows[0].deletion_date;
    expect(earlyDue < dates.due).toBe(true);
    await expect(collection.locator("time")).toHaveAttribute("datetime", earlyDue);
    await guest.goto(participantUrl);
    await expect(guest.getByRole("heading", { name: "This wellbeing check is unavailable." })).toBeVisible();
    await expect(guest.getByRole("button", { name: "I agree to take part" })).toHaveCount(0);
    const closedDirectoryRequest = guestContext.waitForEvent("request", { predicate: (request) =>
      request.isNavigationRequest() && new URL(request.url()).pathname.startsWith("/support/public/"),
    });
    const [closedDirectory] = await Promise.all([
      guestContext.waitForEvent("page"), guest.getByRole("link", { name: "Open support directory" }).press("Enter"),
    ]);
    await expect(closedDirectory.getByRole("heading", { name: supportName })).toBeVisible();
    const closedDirectoryHeaders = await (await closedDirectoryRequest).allHeaders();
    expect(closedDirectoryHeaders.referer).toBeUndefined();
    expect(closedDirectoryHeaders.cookie).toBeUndefined();
    await closedDirectory.close();
    await guest.goto(`${surveyOrigin}/wellbeing-check/join`);
    await guest.getByLabel("Assessment code").fill(code);
    await guest.getByRole("button", { name: "Open assessment" }).click();
    await expect(guest.getByRole("main").getByRole("alert")).toContainText("This assessment code is unavailable.");
    expect((await guest.request.post(`${surveyOrigin}${submitPath}`, { data: body, headers: { "Content-Type": "application/json" } })).status()).toBe(404);
    expect(await counts()).toEqual({ answers: 2, receipts: 2 });

    // In the disposable database, make the early-close deadline due without waiting six days.
    await database.query(`update private.sweep_host_collections set closed_at=closed_at-interval '6 days'
      where tenant_id=$1 and reference=$2`, [organization, reference]);
    await approverPage.reload();
    await expect(collection.getByRole("status").filter({ hasText: "Deletion is due. Check the scheduled run." })).toBeVisible();
    await expect(collection.getByText("Deletion job recorded completion")).toHaveCount(0);
    const retentionRun = await database.query<{ processed: number }>("select private.sweep_run_host_collection_retention() as processed");
    expect(retentionRun.rows[0].processed).toBeGreaterThanOrEqual(1);
    expect(await counts()).toEqual({ answers: 0, receipts: 0 });
    await approverPage.reload();
    await expect(collection.getByText("Deletion job recorded completion")).toBeVisible();
    await expect(collection.getByRole("status").filter({ hasText: "The active database has cleared answers and retry receipts." })).toBeVisible();
    const completion = await collection.locator("time").last().getAttribute("datetime");
    await database.query(`insert into private.sweep_host_collection_receipts (tenant_id,campaign_id,locator,comparison)
      values ($1,$2,sha256(convert_to('synthetic restored locator','UTF8')),sha256(convert_to('synthetic restored comparison','UTF8')))`, [organization, reference]);
    await approverPage.reload();
    await expect(collection.getByRole("status").filter({ hasText: "The active database deletion could not be verified." })).toBeVisible();
    await database.query("select private.sweep_run_host_collection_retention()");
    expect(await counts()).toEqual({ answers: 0, receipts: 0 });
    await approverPage.reload();
    await expect(collection.getByRole("status").filter({ hasText: "The active database has cleared answers and retry receipts." })).toBeVisible();
    await expect(collection.locator("time").last()).toHaveAttribute("datetime", completion!);
    await outsider.reload();
    await expect(outsider.getByText("Active database deletion status")).toHaveCount(0);
    await adminPage.goto(`/admin/support-directory?tenant=${organization}`);
    await supportListing.getByRole("button", { name: "Remove from public directory" }).click();
    await expect(adminPage.getByText("Removed from the public directory.")).toBeVisible();
    await guest.goto(participantUrl);
    await expect(guest.getByRole("link", { name: "Open support directory" })).toHaveCount(0);
  } finally {
    await Promise.all([authorContext.close(), reviewContext.close(), approverContext.close(), guestContext.close(), outsiderContext.close()]);
  }
});
