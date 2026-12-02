import { describe, expect, it } from "vitest";
import type { ValidatedRsuSurveySubmission } from "@/domain/assessment/rsu-survey-submission";
import { prepareRsuWaveReportCandidate } from "@/domain/analytics/rsu-wave-report";

type Answer = ValidatedRsuSurveySubmission["answers"][number];
const choice = (itemCode: string, option: string): Answer => ({ itemCode, response: { status: "answered", optionCodes: [option] } });
const item = (code: string, optionCodes: string[]) => ({
  code, optionCodes, maxSelections: 1, required: false,
  allowedNonAnswers: ["skipped", "prefer_not_to_answer", "not_applicable"],
});
const questionnaire = {
  noticeVersion: "notice-2", questionnaireVersion: "questionnaire-3",
  items: [
    item("faculty", ["engineering", "science"]),
    item("department", ["civil", "physics"]),
    item("staff", ["academic", "non-academic"]),
    item("exposure", ["yes", "no"]),
    { ...item("impact", ["low", "high"]), when: { itemCode: "exposure", anyOf: ["yes"] } },
    item("scale-a", ["0", "1"]),
    item("scale-b", ["0", "1"]),
  ],
};
const wave = { campaignId: "synthetic-campaign", state: "closed", questionnaire };
const policy = {
  version: "review-1",
  minimumValidSubmissions: 15,
  faculties: [
    { code: "engineering", departmentCodes: ["civil"] },
    { code: "science", departmentCodes: ["physics"] },
  ],
  classificationItems: { faculty: "faculty", department: "department", staffCategory: "staff" },
  metrics: [
    { code: "exposure-base", allOf: [{ itemCode: "exposure" }] },
    { code: "impact-base", allOf: [{ itemCode: "exposure", anyOf: ["yes"] }, { itemCode: "impact" }] },
    { code: "scale-complete", allOf: [{ itemCode: "scale-a" }, { itemCode: "scale-b" }] },
  ],
};
const record = (answers: Answer[]) => ({
  campaignId: wave.campaignId,
  submission: { noticeVersion: questionnaire.noticeVersion, questionnaireVersion: questionnaire.questionnaireVersion, answers },
});
const records = (count: number, answers: Answer[]) => Array.from({ length: count }, () => record(answers));

describe("RSU report counts from accepted answers", () => {
  it("applies distinct valid bases for exposure, conditional impact and a complete scale", () => {
    const result = prepareRsuWaveReportCandidate(wave, [
      ...records(15, [choice("faculty", "engineering"), choice("department", "civil"), choice("staff", "academic"),
        choice("exposure", "yes"), choice("impact", "high"), choice("scale-a", "0"), choice("scale-b", "1")]),
      ...records(15, [choice("faculty", "engineering"), choice("department", "civil"), choice("staff", "academic"),
        choice("exposure", "yes"), { itemCode: "impact", response: { status: "skipped" } }, choice("scale-a", "0"),
        { itemCode: "scale-b", response: { status: "prefer_not_to_answer" } }]),
      ...records(15, [choice("faculty", "science"), choice("department", "physics"), choice("staff", "non-academic"),
        choice("exposure", "no"), choice("scale-a", "1"), choice("scale-b", "0")]),
      ...records(15, [{ itemCode: "exposure", response: { status: "not_applicable" } }]),
      ...records(15, []),
    ], policy);

    expect(result).toMatchObject({
      status: "REQUIRES_DISCLOSURE_REVIEW", campaignId: wave.campaignId,
      noticeVersion: "notice-2", questionnaireVersion: "questionnaire-3", policyVersion: "review-1",
    });
    expect(result.submissionCounts[0]).toEqual({ scope: "rsu", validSubmissions: 75 });
    expect(result.metricCounts.map(({ cells }) => cells[0].validSubmissions)).toEqual([45, 15, 30]);
    expect(result.metricCounts[1].cells).toContainEqual({
      scope: "department", facultyCode: "engineering", departmentCode: "civil", validSubmissions: 15,
    });
    expect(result.submissionCounts).toContainEqual({
      scope: "staff-category", staffCategory: "non-academic", validSubmissions: 15,
    });
    expect(result).not.toHaveProperty("records");
    expect(result).not.toHaveProperty("answers");
  });

  it("suppresses a valid base when comparing it with the total would expose one omission", () => {
    const result = prepareRsuWaveReportCandidate(wave, [
      ...records(29, [choice("exposure", "no")]),
      record([]),
    ], policy);
    expect(result.submissionCounts[0].validSubmissions).toBe(30);
    expect(result.metricCounts[0].cells[0].validSubmissions).toBeNull();
  });

  it("rejects records from another campaign or version and rejects unexpected stored fields", () => {
    const original = record([]);
    expect(() => prepareRsuWaveReportCandidate(wave, [{ ...original, campaignId: "other" }], policy))
      .toThrow("another campaign");
    for (const submission of [
      { ...original.submission, noticeVersion: "stale" },
      { ...original.submission, questionnaireVersion: "stale" },
      { ...original.submission, attemptKey: "synthetic-token" },
      record([choice("exposure", "no"), choice("impact", "low")]).submission,
    ]) {
      expect(() => prepareRsuWaveReportCandidate(wave, [{ ...original, submission }], policy))
        .toThrow("locked questionnaire and notice");
    }
  });

  it("requires a closed wave, a supported policy and a valid faculty–department pair", () => {
    expect(() => prepareRsuWaveReportCandidate({ ...wave, state: "open" }, [], policy)).toThrow("closed campaign");
    expect(() => prepareRsuWaveReportCandidate(wave, [], { ...policy, minimumValidSubmissions: 14 }))
      .toThrow("minimum of at least 15");
    expect(() => prepareRsuWaveReportCandidate(wave, [], {
      ...policy, metrics: [{ code: "unexpected", allOf: [{ itemCode: "exposure", anyOf: ["unknown"] }] }],
    })).toThrow("does not match the locked questionnaire");
    expect(() => prepareRsuWaveReportCandidate(wave, [record([
      choice("faculty", "science"), choice("department", "civil"),
    ])], policy)).toThrow("does not match the report mapping");
  });
});
