import { afterEach, describe, expect, it, vi } from "vitest";
import { checkSurveyHost } from "../scripts/check-rsu-survey-host.mjs";

const workspace = "https://workspace.example.invalid";
const survey = "https://survey.example.invalid";
const assessmentEntry = "/wellbeing-check/join";
const surveyHeaders = {
  "cache-control": "private, no-store, max-age=0",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex, nofollow",
};

afterEach(() => vi.unstubAllGlobals());

describe("RSU host smoke check", () => {
  it("recognizes the preview sign-in boundary without following it or using cookies", async () => {
    const fetchMock = vi.fn((url: URL, _options: RequestInit) => {
      if (url.origin === workspace) {
        return new Response(null, { status: url.pathname === "/" ? 200 : 404, headers: surveyHeaders });
      }
      return new Response(null, { status: 302, headers: {
        ...surveyHeaders, location: "https://vercel.com/sso-api?probe=example", "set-cookie": "example=preview-only",
      } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const results = await checkSurveyHost({ workspace, survey, mode: "protected-preview" });
    expect(results.map(({ passed, setsCookie }) => [passed, setsCookie])).toEqual([[true, false], [true, false], [true, true]]);
    expect(JSON.stringify(results)).not.toContain("preview-only");
    expect(fetchMock.mock.calls.every(([, options]) => options.method === "HEAD" && options.redirect === "manual"
      && options.credentials === "omit")).toBe(true);
  });

  it("verifies the survey-only header, route and crawler controls", async () => {
    const requests: string[] = [];
    vi.stubGlobal("fetch", (url: URL, options: RequestInit) => {
      requests.push(`${options.method} ${url.origin}${url.pathname}`);
      if (url.origin === workspace) {
        return new Response(null, { status: url.pathname === "/" ? 200 : 404, headers: surveyHeaders });
      }
      switch (url.pathname) {
        case "/": return new Response(null, { status: 307, headers: { ...surveyHeaders, location: assessmentEntry } });
        case assessmentEntry: return new Response(null, { status: 200, headers: surveyHeaders });
        case "/robots.txt": return new Response("User-agent: *\nDisallow: /\n", { headers: surveyHeaders });
        case "/login": return new Response(null, { status: 404, headers: { ...surveyHeaders, "set-cookie": "test=unexpected" } });
        case "/admin": return new Response(null, { status: 403, headers: surveyHeaders });
        default: return new Response(null, { status: 404, headers: surveyHeaders });
      }
    });

    const results = await checkSurveyHost({ workspace, survey, mode: "survey-only" });
    expect(results.filter(({ passed }) => !passed).map(({ label }) => label)).toEqual(["Survey /login blocked", "Survey /admin blocked"]);
    expect(requests.filter((call) => !call.startsWith("HEAD"))).toEqual([`GET ${survey}/robots.txt`]);
  });

  it("rejects a shared hostname or origins containing credentials before sending requests", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkSurveyHost({ workspace, survey: `${workspace}:444`, mode: "survey-only" })).rejects.toThrow("separate hostnames");
    await expect(checkSurveyHost({ workspace, survey: "https://token@survey.example.invalid", mode: "survey-only" })).rejects.toThrow("no path, credentials");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const rehearsal = "https://sweep-rsu-survey-rehearsal-build-team.vercel.app";
  const rehearsalWorkspace = "https://sweep-rsu-survey-rehearsal-workspace-team.vercel.app";
  const rehearsalAccess = "synthetic-access-key";

  it("checks Vercel protection before testing app routes and the configured intake", async () => {
    const fetchMock = vi.fn((url: URL, options: RequestInit) => {
      const headers = new Headers(options.headers);
      expect([rehearsalWorkspace, rehearsal]).toContain(url.origin);
      expect(options).toMatchObject({ credentials: "omit", redirect: "manual" });
      if (!headers.has("x-vercel-protection-bypass")) {
        expect(url.pathname).toBe(url.origin === rehearsalWorkspace ? "/" : assessmentEntry);
        return new Response(null, { status: 302, headers: { ...surveyHeaders, location: "https://vercel.com/sso-api" } });
      }
      expect(headers.get("x-vercel-protection-bypass")).toBe(rehearsalAccess);
      if (url.origin === rehearsalWorkspace) {
        return new Response(null, { status: url.pathname === "/" ? 200 : 404, headers: surveyHeaders });
      }
      if (options.method === "POST") {
        expect(url.pathname).toMatch(/^\/wellbeing-check\/take\/[a-f0-9-]{36}\/submission$/);
        expect(options.body).toBe("{}");
        return Response.json({ error: "campaign_unavailable" }, { status: 404, headers: surveyHeaders });
      }
      switch (url.pathname) {
        case "/": return new Response(null, { status: 307, headers: { ...surveyHeaders, location: assessmentEntry } });
        case assessmentEntry: return new Response(null, { status: 200, headers: surveyHeaders });
        case "/robots.txt": return new Response("User-agent: *\nDisallow: /\n", { headers: surveyHeaders });
        default: return new Response(null, { status: 404, headers: surveyHeaders });
      }
    });
    vi.stubGlobal("fetch", fetchMock);

    const results = await checkSurveyHost({ workspace: rehearsalWorkspace, survey: rehearsal, mode: "protected-rehearsal", rehearsalAccess });
    expect(results).toHaveLength(11);
    expect(results.every(({ passed }) => passed)).toBe(true);
    expect(JSON.stringify(results)).not.toContain(rehearsalAccess);
    expect(fetchMock.mock.calls.slice(0, 2).every(([, options]) => !new Headers(options.headers).has("x-vercel-protection-bypass"))).toBe(true);
    expect(fetchMock.mock.calls.slice(2).every(([, options]) => new Headers(options.headers).get("x-vercel-protection-bypass") === rehearsalAccess)).toBe(true);
  });

  it("stops before sending the rehearsal credential if the site is public", async () => {
    const fetchMock = vi.fn((url: URL) => url.origin === rehearsalWorkspace
      ? new Response(null, { status: 200, headers: surveyHeaders })
      : new Response(null, { status: 302, headers: { ...surveyHeaders, location: "https://vercel.com/sso-api" } }));
    vi.stubGlobal("fetch", fetchMock);

    const results = await checkSurveyHost({ workspace: rehearsalWorkspace, survey: rehearsal, mode: "protected-rehearsal", rehearsalAccess });
    expect(results.map(({ passed }) => passed)).toEqual([false, true]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await expect(checkSurveyHost({ workspace, survey: rehearsal, mode: "protected-rehearsal", rehearsalAccess })).rejects.toThrow("issued Vercel rehearsal hostnames");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
