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
});
