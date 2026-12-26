import { pathToFileURL } from "node:url";

const assessmentEntry = "/wellbeing-check/join";
const blockedSurveyPaths = ["/login", "/admin", "/api/assistant"];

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

export async function checkSurveyHost({ workspace, survey, mode }) {
  const workspaceOrigin = httpsOrigin(workspace);
  const surveyOrigin = httpsOrigin(survey);
  if (new URL(workspaceOrigin).hostname === new URL(surveyOrigin).hostname) {
    throw new Error("Use separate hostnames for the workspace and survey.");
  }
  if (mode !== "protected-preview" && mode !== "survey-only") {
    throw new Error("Choose protected-preview or survey-only.");
  }

  const check = async (label, origin, pathname, verify, method = "HEAD") => {
    try {
      const response = await fetch(new URL(pathname, origin), {
        method, credentials: "omit", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15_000),
      });
      const passed = Boolean(await verify(response));
      // Do not print header values, response bodies, or redirect URLs.
      return { label, status: response.status, setsCookie: response.headers.has("set-cookie"), passed };
    } catch {
      return { label, status: null, setsCookie: null, passed: false };
    }
  };

  const workspaceChecks = [
    check("Workspace homepage", workspaceOrigin, "/", ({ status }) => status === 200),
    check("Workspace assessment entry blocked", workspaceOrigin, assessmentEntry, ({ status, headers }) =>
      status === 404 && !headers.has("set-cookie") && hasDirective(headers, "cache-control", "no-store")),
  ];
  const surveyChecks = mode === "protected-preview" ? [
    check("Vercel sign-in boundary", surveyOrigin, "/api/rehearsal", ({ status, headers }) => {
      const login = URL.parse(headers.get("location") ?? "", surveyOrigin);
      return [302, 303, 307, 308].includes(status) && login?.origin === "https://vercel.com"
        && login.pathname === "/sso-api" && hasDirective(headers, "cache-control", "no-store");
    }),
  ] : [
    check("Survey root routes to code entry", surveyOrigin, "/", (response) =>
      redirectsTo(response, surveyOrigin, surveyOrigin + assessmentEntry) && anonymousHeaders(response.headers)),
    check("Survey assessment entry", surveyOrigin, assessmentEntry, ({ status, headers }) => status === 200 && anonymousHeaders(headers)),
    check("Survey crawler rules", surveyOrigin, "/robots.txt", async (response) =>
      response.status === 200 && anonymousHeaders(response.headers)
      && /^User-agent: \*\r?\nDisallow: \/\s*$/i.test(await response.text()), "GET"),
    ...blockedSurveyPaths.map((pathname) => check(`Survey ${pathname} blocked`, surveyOrigin, pathname,
      ({ status, headers }) => status === 404 && anonymousHeaders(headers))),
  ];
  return Promise.all([...workspaceChecks, ...surveyChecks]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , mode, workspace, survey, ...extra] = process.argv;
  if (!mode || !workspace || !survey || extra.length) {
    console.error("Usage: node scripts/check-rsu-survey-host.mjs <protected-preview|survey-only> <workspace-origin> <survey-origin>");
    process.exitCode = 2;
  } else {
    try {
      const results = await checkSurveyHost({ mode, workspace, survey });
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
