import { describe, expect, it } from "vitest";
import { prepareRsuWaveReportCandidate } from "@/domain/analytics/rsu-wave-report";
import { prepareRsuQuestionnaire, type ValidatedRsuSurveySubmission } from "@/domain/assessment/rsu-survey-submission";
import { buildRsuStressorReviewModule, rsuWorkplaceStressorDraft } from "@/domain/assessment/rsu-workplace-stressor-draft";

type Answer = ValidatedRsuSurveySubmission["answers"][number];
const choice = (itemCode: string, optionCode: string): Answer =>
  ({ itemCode, response: { status: "answered", optionCodes: [optionCode] } });
const { items, presentation, metrics } = buildRsuStressorReviewModule();
const { version, state, changePriority, markingDuty } = rsuWorkplaceStressorDraft;
const noticeVersion = "synthetic-notice";
const questionnaireVersion = version;
const questionnaire = { noticeVersion, questionnaireVersion, items };
const review = prepareRsuQuestionnaire(questionnaire)!;
const reportPolicy = { version, minimumValidSubmissions: 15, faculties: [], metrics };
const wave = { campaignId: "synthetic-workplace-wave", state: "closed", questionnaire };
const exposure = "marking-volume-exposure";
const impact = "marking-volume-impact";
const marksStudentWork = choice(markingDuty.code, "yes");
const record = (answers: Answer[]) => ({ noticeVersion, questionnaireVersion, answers });
const rows = (n: number, ...answers: Answer[]) => Array.from({ length: n }, () => ({
  campaignId: wave.campaignId, submission: record(answers),
}));

describe("RSU workplace stressor review bank", () => {
  it("builds unique optional item pairs and keeps marking volume and turnaround separate", () => {
    expect(state).toBe("DRAFT");
    expect(review.items).toHaveLength(rsuWorkplaceStressorDraft.topics.length * 2 + 2);
    expect(presentation.items.map(({ code, options }) => ({ code, optionCodes: options.map((option) => option.code) })))
      .toEqual(items.map(({ code, optionCodes }) => ({ code, optionCodes })));
    expect(metrics.some(({ code }) => code === markingDuty.code)).toBe(false);
    expect(review.validateRecordedSubmission(record([
      marksStudentWork,
      choice(exposure, "often"), choice(impact, "not-at-all"),
      choice("marking-turnaround-exposure", "never"), choice(changePriority.code, "marking-assistance"),
    ])).ok).toBe(true);
    expect(review.validateRecordedSubmission(record([choice(changePriority.code, "marking-deadlines")])).ok).toBe(true);
    expect(review.validateRecordedSubmission(record([])).ok).toBe(true);
  });

  it("accepts marking answers only after a yes to marking duty and keeps other stressors open", () => {
    const nonMarkingAnswers: Answer[][] = [[], [choice(markingDuty.code, "no")],
      [{ itemCode: markingDuty.code, response: { status: "skipped" } }],
      [{ itemCode: markingDuty.code, response: { status: "prefer_not_to_answer" } }]];
    for (const answers of nonMarkingAnswers) {
      for (const itemCode of [exposure, "marking-turnaround-exposure"]) {
        expect(review.validateRecordedSubmission(record([...answers, choice(itemCode, "never")]))).toEqual({
          ok: false, reason: "invalid_submission",
        });
      }
      expect(review.validateRecordedSubmission(record([...answers, choice("after-hours-exposure", "sometimes")])).ok).toBe(true);
    }
    expect(review.validateRecordedSubmission(record([
      marksStudentWork, choice("marking-turnaround-exposure", "often"), choice("marking-turnaround-impact", "a-little"),
    ])).ok).toBe(true);
  });

  it("allows impact only after an applicable reported exposure", () => {
    const nonAnswers = ["skipped", "prefer_not_to_answer", "not_applicable"] as const;
    const invalidPrerequisites: Answer[][] = [[], [choice(exposure, "never")],
      ...nonAnswers.map((status) => [{ itemCode: exposure, response: { status } }])];
    for (const prerequisites of invalidPrerequisites) {
      expect(review.validateRecordedSubmission(record([marksStudentWork, ...prerequisites, choice(impact, "extremely")]))).toEqual({
        ok: false, reason: "invalid_submission",
      });
    }
    for (const frequency of ["rarely", "sometimes", "often", "very-often"]) {
      expect(review.validateRecordedSubmission(record([marksStudentWork, choice(exposure, frequency), choice(impact, "not-at-all")])).ok).toBe(true);
      expect(review.validateRecordedSubmission(record([marksStudentWork, choice(exposure, frequency)])).ok).toBe(true);
    }
  });

  function candidate(highImpactCount: number) {
    return prepareRsuWaveReportCandidate(wave, [
      ...rows(15, marksStudentWork, choice(exposure, "never")),
      ...rows(15, marksStudentWork, choice(exposure, "rarely"), choice(impact, "not-at-all")),
      ...rows(15, marksStudentWork, choice(exposure, "sometimes"), choice(impact, "moderately")),
      ...rows(highImpactCount, marksStudentWork, choice(exposure, "often"), choice(impact, "a-lot")),
      ...rows(15, marksStudentWork, choice(exposure, "very-often"), { itemCode: impact, response: { status: "skipped" } }),
      ...rows(15, marksStudentWork, { itemCode: exposure, response: { status: "not_applicable" } }),
      ...rows(15, marksStudentWork, { itemCode: exposure, response: { status: "prefer_not_to_answer" } }),
      ...rows(15, choice(markingDuty.code, "no")),
      ...rows(15, { itemCode: markingDuty.code, response: { status: "prefer_not_to_answer" } }),
      ...rows(15),
    ], reportPolicy);
  }

  it("counts a valid never in exposure and a valid not-at-all in impact on their distinct bases", () => {
    const result = candidate(15);
    expect(result.status).toBe("REQUIRES_DISCLOSURE_REVIEW");
    const bases = result.metricCounts.filter(({ metricCode }) => [exposure, impact].includes(metricCode));
    expect(bases.map(({ cells }) => cells[0].validSubmissions)).toEqual([75, 45]);
    const distributions = result.metricDistributions.filter(({ metricCode }) => [exposure, impact].includes(metricCode));
    expect(distributions.map(({ cells }) => cells[0].counts)).toEqual([[15, 30, 30], [15, 15, 15]]);
  });

  it("withholds an impact distribution that would disclose a cell below fifteen", () => {
    const result = candidate(14);
    expect(result.metricDistributions.find(({ metricCode }) => metricCode === impact)?.cells[0].counts).toBeNull();
  });
});
