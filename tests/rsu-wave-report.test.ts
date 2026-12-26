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

describe("RSU report distributions from accepted answers", () => {
  const distributionPolicy = {
    ...policy,
    metrics: [{
      code: "exposure",
      allOf: [{ itemCode: "exposure" }],
      distribution: { itemCode: "exposure", categories: [
        { code: "reported", optionCodes: ["yes"] }, { code: "not-reported", optionCodes: ["no"] },
      ] },
    }, {
      code: "impact",
      allOf: [{ itemCode: "exposure", anyOf: ["yes"] }, { itemCode: "impact" }],
      distribution: { itemCode: "impact", categories: [
        { code: "higher", optionCodes: ["high"] }, { code: "lower", optionCodes: ["low"] },
      ] },
    }],
  };

  it("uses ordered categories and distinct eligible bases for exposure and impact", () => {
    const department = (facultyCode: string, departmentCode: string) => {
      const classification = [choice("faculty", facultyCode), choice("department", departmentCode)];
      return [
        ...records(15, [...classification, choice("exposure", "yes"), choice("impact", "low")]),
        ...records(15, [...classification, choice("exposure", "yes"), choice("impact", "high")]),
        ...records(30, [...classification, choice("exposure", "no")]),
      ];
    };
    const result = prepareRsuWaveReportCandidate(wave, [
      ...department("engineering", "civil"), ...department("science", "physics"),
    ], distributionPolicy);

    expect(result.metricCounts.map(({ cells }) => cells[0].validSubmissions)).toEqual([120, 60]);
    expect(result.metricDistributions.map(({ categoryCodes, cells }) => ({ categoryCodes, total: cells[0] }))).toEqual([
      { categoryCodes: ["reported", "not-reported"], total: { scope: "rsu", counts: [60, 60] } },
      { categoryCodes: ["higher", "lower"], total: { scope: "rsu", counts: [30, 30] } },
    ]);
    expect(result.metricDistributions[1].cells).toContainEqual({
      scope: "department", facultyCode: "engineering", departmentCode: "civil", counts: [15, 15],
    });
  });

  it("rejects overlapping groups and an item outside the defined valid base", () => {
    const metric = distributionPolicy.metrics[0];
    const withCategories = [{ code: "one", optionCodes: ["yes"] }, { code: "two", optionCodes: ["yes", "no"] }];
    expect(() => prepareRsuWaveReportCandidate(wave, [], { ...policy, metrics: [{
      ...metric, distribution: { itemCode: "exposure", categories: withCategories },
    }] })).toThrow("must partition the options");
    expect(() => prepareRsuWaveReportCandidate(wave, [], { ...policy, metrics: [{
      ...metric, distribution: { ...metric.distribution, itemCode: "faculty" },
    }] })).toThrow("requires one answered single-choice item");
  });
});

describe("RSU score distributions", () => {
  const scoredWave = { ...wave, scoreConfiguration: {
    method: "complete-sum-v1", measure: "Synthetic scale", multiplier: 4,
    items: ["scale-a", "scale-b"].map((code) => ({ code, options: [{ code: "0", points: 0 }, { code: "1", points: 3 }] })),
    interpretation: "Fixture interpretation", nextStep: "Fixture next step",
  } };
  const scorePolicy = { ...policy, metrics: [], scoreDistribution: {
    code: "synthetic-score", ranges: [{ minimum: 0, maximum: 11 }, { minimum: 12, maximum: 24 }],
  } };
  const lower = [choice("scale-a", "0"), choice("scale-b", "0"), choice("exposure", "yes")];
  const upper = [choice("scale-a", "1"), choice("scale-b", "1"), choice("exposure", "no")];
  const incomplete: Answer[] = [choice("scale-a", "1"), { itemCode: "scale-b", response: { status: "prefer_not_to_answer" } }];

  it("counts zero and maximum on the complete scale base and leaves separate items out of scoring", () => {
    const result = prepareRsuWaveReportCandidate(scoredWave, [
      ...records(15, lower), ...records(15, upper), ...records(15, incomplete),
    ], scorePolicy);
    expect(result.submissionCounts[0].validSubmissions).toBe(45);
    expect(result.metricCounts[0].cells[0].validSubmissions).toBe(30);
    expect(result.metricDistributions[0]).toMatchObject({
      metricCode: "synthetic-score", categoryCodes: ["score-0-to-11", "score-12-to-24"],
    });
    expect(result.metricDistributions[0].cells[0]).toEqual({ scope: "rsu", counts: [15, 15] });
  });

  it("withholds a small score range and also withholds a base that would reveal one incomplete response", () => {
    const smallRange = prepareRsuWaveReportCandidate(scoredWave, [...records(15, lower), ...records(14, upper)], scorePolicy);
    expect(smallRange.metricCounts[0].cells[0].validSubmissions).toBe(29);
    expect(smallRange.metricDistributions[0].cells[0].counts).toBeNull();
    const smallComplement = prepareRsuWaveReportCandidate(scoredWave,
      [...records(15, lower), ...records(15, upper), record(incomplete)], scorePolicy);
    expect(smallComplement.metricCounts[0].cells[0].validSubmissions).toBeNull();
    expect(smallComplement.metricDistributions[0].cells[0].counts).toBeNull();
  });

  it("requires the locked scoring configuration and an exact partition of its score range", () => {
    expect(() => prepareRsuWaveReportCandidate(wave, [], scorePolicy)).toThrow("locked scoring configuration");
    for (const [maximum, nextMinimum] of [[12, 12], [10, 12]]) {
      expect(() => prepareRsuWaveReportCandidate(scoredWave, [], { ...scorePolicy, scoreDistribution: {
        ...scorePolicy.scoreDistribution, ranges: [{ minimum: 0, maximum }, { minimum: nextMinimum, maximum: 24 }],
      } })).toThrow("must partition the locked score scale");
    }
    expect(() => prepareRsuWaveReportCandidate(scoredWave, [], { ...scorePolicy, scoreDistribution: {
      ...scorePolicy.scoreDistribution, ranges: [{ minimum: 0, maximum: 11 }, { minimum: 12, maximum: 23 }],
    } })).toThrow("must cover the locked score scale");
  });
});
