import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";

const assessmentEntry = "/wellbeing-check/join";
const blockedSurveyPaths = ["/login", "/admin", "/api/assistant"];
const rehearsalHostname = /^sweep-rsu-survey-rehearsal-[a-z0-9-]+\.vercel\.app$/;

function httpsOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.origin !== url.href.slice(0, -1)) {
    throw new Error("Pass HTTPS origins with no path, credentials, query or fragment.");
  }
  return url.origin;
}

const hasDirective = (headers, name, directive) =>
  (headers.get(name) ?? "").toLowerCase().split(",").some((value) => value.trim() === directive);

function anonymousHeaders(headers) {
  return !headers.has("set-cookie")
    && hasDirective(headers, "cache-control", "no-store")
    && headers.get("referrer-policy")?.toLowerCase() === "no-referrer"
    && hasDirective(headers, "x-robots-tag", "noindex")
    && hasDirective(headers, "x-robots-tag", "nofollow");
}

function redirectsTo(response, origin, expected) {
  const location = response.headers.get("location");
  return [301, 302, 303, 307, 308].includes(response.status) && Boolean(location)
    && URL.parse(location, origin)?.href === expected;
}

/** @param {{ workspace: string, survey: string, mode: string, rehearsalAccess?: string }} input */
export async function checkSurveyHost({ workspace, survey, mode, rehearsalAccess }) {
  const workspaceOrigin = httpsOrigin(workspace);
  const surveyOrigin = httpsOrigin(survey);
  if (new URL(workspaceOrigin).hostname === new URL(surveyOrigin).hostname) {
    throw new Error("Use separate hostnames for the workspace and survey.");
  }
  if (!["protected-preview", "survey-only", "protected-rehearsal"].includes(mode)) {
    throw new Error("Choose protected-preview, survey-only or protected-rehearsal.");
  }
  const rehearsal = mode === "protected-rehearsal";
  if (rehearsal && (!rehearsalAccess?.trim()
    || ![workspaceOrigin, surveyOrigin].every((origin) => rehearsalHostname.test(new URL(origin).hostname)))) {
    throw new Error("Use the issued Vercel rehearsal hostnames and set VERCEL_AUTOMATION_BYPASS_SECRET for that project.");
  }

  const check = async (label, origin, pathname, verify, options = {}) => {
    try {
      const response = await fetch(new URL(pathname, origin), {
        method: "HEAD", ...options, credentials: "omit", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15_000),
      });
      const passed = Boolean(await verify(response));
      // Do not print header values, response bodies, or redirect URLs.
      return { label, status: response.status, setsCookie: response.headers.has("set-cookie"), passed };
    } catch {
      return { label, status: null, setsCookie: null, passed: false };
    }
  };

  const protectionCheck = (label, origin, pathname) => check(label, origin, pathname, ({ status, headers }) => {
    const login = URL.parse(headers.get("location") ?? "", origin);
    return [302, 303, 307, 308].includes(status) && login?.origin === "https://vercel.com"
      && login.pathname === "/sso-api" && hasDirective(headers, "cache-control", "no-store");
  });
  const applicationCheck = (label, origin, pathname, verify, options = {}) => check(label, origin, pathname, verify, {
    ...options,
    ...(rehearsal && { headers: { ...options.headers, "x-vercel-protection-bypass": rehearsalAccess } }),
  });
  const surveyCheck = (label, pathname, verify, options = {}) => applicationCheck(label, surveyOrigin, pathname, verify, options);
  const surveyOnlyChecks = () => [
    surveyCheck("Survey root routes to code entry", "/", (response) =>
      redirectsTo(response, surveyOrigin, surveyOrigin + assessmentEntry) && anonymousHeaders(response.headers)),
    surveyCheck("Survey assessment entry", assessmentEntry, ({ status, headers }) => status === 200 && anonymousHeaders(headers)),
    surveyCheck("Survey crawler rules", "/robots.txt", async (response) =>
      response.status === 200 && anonymousHeaders(response.headers)
      && /^User-agent: \*\r?\nDisallow: \/\s*$/i.test(await response.text()), { method: "GET" }),
    ...blockedSurveyPaths.map((pathname) => surveyCheck(`Survey ${pathname} blocked`, pathname,
      ({ status, headers }) => status === 404 && anonymousHeaders(headers))),
  ];
  const workspaceChecks = () => [
    applicationCheck("Workspace homepage", workspaceOrigin, "/", ({ status }) => status === 200),
    applicationCheck("Workspace assessment entry blocked", workspaceOrigin, assessmentEntry, ({ status, headers }) =>
      status === 404 && !headers.has("set-cookie") && hasDirective(headers, "cache-control", "no-store")),
  ];

  if (rehearsal) {
    const protection = await Promise.all([
      protectionCheck("Workspace Vercel sign-in boundary", workspaceOrigin, "/"),
      protectionCheck("Survey Vercel sign-in boundary", surveyOrigin, assessmentEntry),
    ]);
    if (protection.some(({ passed }) => !passed)) return protection;

    const unavailable = await surveyCheck("Unknown rehearsal invitation rejects submission", `/wellbeing-check/take/${randomUUID()}/submission`,
      async (response) => response.status === 404 && anonymousHeaders(response.headers)
        && (await response.json()).error === "campaign_unavailable",
      { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    return [...protection, ...await Promise.all([...workspaceChecks(), ...surveyOnlyChecks()]), unavailable];
  }

  const surveyChecks = mode === "protected-preview"
    ? [protectionCheck("Vercel sign-in boundary", surveyOrigin, "/api/rehearsal")] : surveyOnlyChecks();
  return Promise.all([...workspaceChecks(), ...surveyChecks]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , mode, workspace, survey, ...extra] = process.argv;
  if (!mode || !workspace || !survey || extra.length) {
    console.error("Usage: node scripts/check-rsu-survey-host.mjs <protected-preview|survey-only|protected-rehearsal> <workspace-origin> <survey-origin>");
    process.exitCode = 2;
  } else {
    try {
      const results = await checkSurveyHost({ mode, workspace, survey, rehearsalAccess: process.env.VERCEL_AUTOMATION_BYPASS_SECRET });
      for (const { label, status, setsCookie, passed } of results) {
        console.log(`${passed ? "PASS" : "FAIL"} ${label} · HTTP ${status ?? "unavailable"} · Set-Cookie ${setsCookie === null ? "unknown" : setsCookie ? "present" : "absent"}`);
      }
      if (results.some(({ passed }) => !passed)) process.exitCode = 1;
    } catch (error) {
      const safeMessage = error instanceof TypeError ? "Pass valid HTTPS origins." : error.message;
      console.error(safeMessage);
      process.exitCode = 2;
    }
  }
}
