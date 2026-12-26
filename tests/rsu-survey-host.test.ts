import { afterEach, describe, expect, it, vi } from "vitest";
import { surveyHostSettings, workspaceSurveyLink } from "@/lib/rsu-pilot/survey-host";

const route = "/wellbeing-check/join";
afterEach(() => vi.unstubAllEnvs());

describe("RSU survey host configuration", () => {
  it("keeps local same-host operation available when a separate survey deployment is absent", () => {
    vi.stubEnv("SWEEP_SURVEY_ONLY", "");
    vi.stubEnv("SWEEP_SURVEY_ORIGIN", "");
    expect(surveyHostSettings()).toEqual({ separate: false, surveyOnly: false, origin: null });
    expect(workspaceSurveyLink(route)).toBe(route);
  });

  it("uses the configured origin on both deployments and refuses a different port on the workspace hostname", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3107");
    vi.stubEnv("SWEEP_SURVEY_ORIGIN", "http://127.0.0.1:3108");
    vi.stubEnv("SWEEP_SURVEY_ONLY", "");
    expect(workspaceSurveyLink(route)).toBe(`http://127.0.0.1:3108${route}`);
    vi.stubEnv("SWEEP_SURVEY_ONLY", "1");
    expect(surveyHostSettings()).toEqual({ separate: true, surveyOnly: true, origin: "http://127.0.0.1:3108" });

    vi.stubEnv("SWEEP_SURVEY_ORIGIN", "http://localhost:3108");
    expect(workspaceSurveyLink(route)).toBeNull();
  });

  it.each(["https://preview.example.invalid/path", "http://preview.example.invalid", "https://user@preview.example.invalid"])(
    "refuses to issue a survey link for %s", (origin) => {
      vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://workspace.example.invalid");
      vi.stubEnv("SWEEP_SURVEY_ORIGIN", origin);
      vi.stubEnv("SWEEP_SURVEY_ONLY", "");
      expect(surveyHostSettings().separate).toBe(true);
      expect(workspaceSurveyLink(route)).toBeNull();
    },
  );
});
