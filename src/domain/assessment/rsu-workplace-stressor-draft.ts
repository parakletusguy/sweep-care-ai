import type { RsuReportPolicy } from "@/domain/analytics/rsu-wave-report";
import type { RsuSurveyItemDefinition } from "./rsu-survey-submission";

/** English review copy. Release configuration must supply an institutionally approved version. */
export const rsuWorkplaceStressorDraft = {
  version: "rsu-workplace-stressors-draft-v1",
  state: "DRAFT",
  language: "en",
  audience: "Eligible adult academic and non-academic staff at RSU",
  exposureStem: "In the past four weeks, how often did you",
  impactPrompt: "When this happened, how much did it affect your wellbeing?",
  exposureOptions: [
    { code: "never", label: "Never" },
    { code: "rarely", label: "Rarely" },
    { code: "sometimes", label: "Sometimes" },
    { code: "often", label: "Often" },
    { code: "very-often", label: "Very often" },
  ],
  impactOptions: [
    { code: "not-at-all", label: "Not at all" },
    { code: "a-little", label: "A little" },
    { code: "moderately", label: "Moderately" },
    { code: "a-lot", label: "A lot" },
    { code: "extremely", label: "Extremely" },
  ],
  nonAnswerLabels: {
    skipped: "Skip this question",
    not_applicable: "Not applicable",
    prefer_not_to_answer: "Prefer not to answer",
  },
  topics: [
    { code: "duties", event: "have more duties than you could reasonably complete in your working hours" },
    { code: "staffing", event: "work with fewer staff than were needed for the work" },
    { code: "overlapping-deadlines", event: "have important tasks due at the same time" },
    { code: "after-hours", event: "have to work outside your usual working hours" },
    { code: "marking-volume", event: "receive more scripts to mark than you could reasonably complete in the time available" },
    { code: "marking-turnaround", event: "receive too little time to return a set of marked scripts" },
    { code: "class-size", event: "teach a class with more students than you could reasonably support" },
    { code: "training-length", event: "attend a work-related training session that ran longer than you could comfortably take part in" },
    { code: "training-breaks", event: "attend work-related training without enough breaks" },
    { code: "training-conflicts", event: "have a required training session clash with another work duty" },
    { code: "pay-relative-to-duties", event: "feel that your pay did not reflect the duties you were doing" },
    { code: "delayed-pay", event: "experience a delay in receiving an expected salary or allowance payment" },
    { code: "commute-cost", event: "have difficulty covering the cost of travelling to work" },
    { code: "roster-changes", event: "have your work schedule changed with little notice" },
    { code: "short-rest", event: "have too little time to rest between workdays or shifts" },
    { code: "contract-insecurity", event: "feel unsure whether your job or contract would continue" },
    { code: "unclear-role", event: "have difficulty finding out who was responsible for a work task" },
    { code: "limited-say", event: "have little say in how you carried out your own work" },
    { code: "supervisor-support", event: "need work-related help from a supervisor and find it unavailable" },
    { code: "bullying", event: "experience bullying at work" },
    { code: "harassment", event: "experience harassment at work" },
    { code: "discrimination", event: "experience discrimination at work" },
    { code: "retaliation-concern", event: "avoid raising a workplace concern because you worried about negative consequences" },
    { code: "equipment", event: "lack equipment you needed to do your work" },
    { code: "connectivity", event: "have unreliable internet interrupt your work" },
    { code: "physical-safety", event: "have to work in conditions where you felt physically unsafe" },
    { code: "facility-access", event: "have difficulty accessing a campus facility you needed for work" },
    { code: "workplace-adjustments", event: "need a workplace adjustment that was unavailable" },
    { code: "caregiving", event: "have difficulty balancing work and caring responsibilities" },
    { code: "flooding-access", event: "have flooding make it difficult to reach your place of work" },
  ],
  changePriority: {
    code: "workplace-change-priority",
    prompt: "Which one change would make the most difference to your working conditions?",
    options: [
      { code: "duties-and-staffing", label: "Adjust workload or staffing" },
      { code: "marking-assistance", label: "Provide marking assistance" },
      { code: "marking-deadlines", label: "Allow more time to return marked work" },
      { code: "scheduling-and-rest", label: "Improve work schedules and rest time" },
      { code: "training-design", label: "Improve training length, breaks or scheduling" },
      { code: "pay-processes", label: "Improve pay or payroll processes" },
      { code: "management-support", label: "Improve supervision or clarify responsibilities" },
      { code: "safe-reporting", label: "Provide safer ways to raise concerns" },
      { code: "equipment-and-access", label: "Improve equipment, facilities or accessibility" },
      { code: "none", label: "None of these changes" },
    ],
  },
} as const;

const validExposureOptions = rsuWorkplaceStressorDraft.exposureOptions.map(({ code }) => code);
const reportedExposureOptions = validExposureOptions.filter((code) => code !== "never");

/** Supply the proposed intake definitions and separate disclosure-review metrics for this draft. */
export function buildRsuStressorReviewModule() {
  const items = rsuWorkplaceStressorDraft.topics.flatMap<RsuSurveyItemDefinition>(({ code }) => {
    const exposure = `${code}-exposure`;
    return [
      { code: exposure, optionCodes: [...validExposureOptions], maxSelections: 1, required: false,
        allowedNonAnswers: ["skipped", "not_applicable", "prefer_not_to_answer"] },
      { code: `${code}-impact`, optionCodes: rsuWorkplaceStressorDraft.impactOptions.map((option) => option.code),
        maxSelections: 1, required: false, allowedNonAnswers: ["skipped", "prefer_not_to_answer"],
        when: { itemCode: exposure, anyOf: [...reportedExposureOptions] } },
    ];
  });
  items.push({ code: rsuWorkplaceStressorDraft.changePriority.code,
    optionCodes: rsuWorkplaceStressorDraft.changePriority.options.map(({ code }) => code),
    maxSelections: 1, required: false, allowedNonAnswers: ["skipped", "prefer_not_to_answer"] });

  const metrics = rsuWorkplaceStressorDraft.topics.flatMap<RsuReportPolicy["metrics"][number]>(({ code }) => {
    const exposure = `${code}-exposure`;
    const impact = `${code}-impact`;
    return [{
      code: exposure,
      allOf: [{ itemCode: exposure }],
      distribution: { itemCode: exposure, categories: [
        { code: "never", optionCodes: ["never"] },
        { code: "rarely-or-sometimes", optionCodes: ["rarely", "sometimes"] },
        { code: "often-or-very-often", optionCodes: ["often", "very-often"] },
      ] },
    }, {
      code: impact,
      allOf: [{ itemCode: exposure, anyOf: [...reportedExposureOptions] }, { itemCode: impact }],
      distribution: { itemCode: impact, categories: [
        { code: "not-at-all", optionCodes: ["not-at-all"] },
        { code: "a-little-or-moderately", optionCodes: ["a-little", "moderately"] },
        { code: "a-lot-or-extremely", optionCodes: ["a-lot", "extremely"] },
      ] },
    }];
  });
  return { items, metrics };
}
