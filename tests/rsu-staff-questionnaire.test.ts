import { describe, expect, test } from "vitest";
import { prepareRsuWaveReportCandidate } from "@/domain/analytics/rsu-wave-report";
import { prepareRsuHostQuestionnaire } from "@/domain/assessment/rsu-host-questionnaire";
import { prepareRsuStaffQuestionnaire } from "@/domain/assessment/rsu-staff-questionnaire";
import type { ValidatedRsuSurveySubmission } from "@/domain/assessment/rsu-survey-submission";
import { rsuWorkplaceStressorDraft } from "@/domain/assessment/rsu-workplace-stressor-draft";

const reviewedInput = {
  edition: "WHO/UCN/MSD/MHE/2024.1", language: "en",
  introduction: "Fictional instructions for the rehearsal.", attribution: "Fictional attribution.",
  statements: Array.from({ length: 5 }, (_, index) => `Fictional statement ${index + 1}`),
  responseLabelsHighestToLowest: Array.from({ length: 6 }, (_, index) => `Fictional choice ${index + 1}`),
  feedback: { interpretation: "Fictional feedback", nextStep: "Fictional next step" },
  workplace: { version: rsuWorkplaceStressorDraft.version, topicCodes: ["marking-volume"], includeChangePriority: false },
  reviews: { instrument: "fixture-instrument", rights: "fixture-rights", methods: "fixture-methods", feedback: "fixture-feedback", workplace: "fixture-workplace" },
};

describe("RSU staff assessment preparation", () => {
  test("keeps the exact scored order, wording and evidence, and limits workplace items to the selected modules", () => {
    const result = prepareRsuStaffQuestionnaire(reviewedInput);
    const { items, presentation } = result.definition.anonymousQuestionnaire;
    expect(result.definition.rsuStaffInstrument.reviews).toEqual(reviewedInput.reviews);
    expect(presentation.introduction).toBe(reviewedInput.introduction);
    expect(presentation.attribution).toBe(reviewedInput.attribution);
    expect(presentation.items.slice(0, 5).map(({ prompt }) => prompt)).toEqual(reviewedInput.statements);
    expect(presentation.items[0].options.map(({ label }) => label)).toEqual(reviewedInput.responseLabelsHighestToLowest);
    expect(items.slice(5).map(({ code }) => code)).toEqual(["marking-duty", "marking-volume-exposure", "marking-volume-impact"]);
    expect(result.proposedWorkplaceMetrics.map(({ code }) => code)).toEqual(["marking-volume-exposure", "marking-volume-impact"]);
    expect(items.find(({ code }) => code === "marking-volume-exposure")).toMatchObject({ when: { itemCode: "marking-duty", anyOf: ["yes"] } });

    const versions = { noticeVersion: "fixture-notice", questionnaireVersion: "fixture-questionnaire" };
    const host = prepareRsuHostQuestionnaire({ definition: { ...versions, items }, presentation });
    const score = (points: readonly number[]) => host?.sessionFeedback?.calculate({ ...versions, answers: [
      ...points.map((point, index) => ({ itemCode: `who5-${index + 1}`, response: { status: "answered" as const, optionCodes: [`p${point}`] } })),
      { itemCode: "marking-volume-exposure", response: { status: "answered", optionCodes: ["very-often"] } },
    ] });
    expect(score([0, 0, 0, 0, 0])?.score).toBe(0);
    expect(score([5, 5, 5, 5, 5])?.score).toBe(100);
    expect(score([0, 1, 2, 3, 4])?.score).toBe(40);
    expect(score([0, 1, 2, 3])).toMatchObject({ score: null, answered: 4, total: 5, interpretation: null });
  });

  test("requires full reviewer input and rejects an invented version or unknown workplace topic", () => {
    expect(() => prepareRsuStaffQuestionnaire({ ...reviewedInput, reviews: { ...reviewedInput.reviews, rights: "" } })).toThrow();
    expect(() => prepareRsuStaffQuestionnaire({ ...reviewedInput, reviews: { ...reviewedInput.reviews, rights: "https://example.invalid/restricted" } })).toThrow();
    expect(() => prepareRsuStaffQuestionnaire({ ...reviewedInput, statements: reviewedInput.statements.slice(0, 4) })).toThrow();
    expect(() => prepareRsuStaffQuestionnaire({ ...reviewedInput, edition: "unreviewed-edition" })).toThrow();
    expect(() => prepareRsuStaffQuestionnaire({ ...reviewedInput, workplace: { ...reviewedInput.workplace, topicCodes: ["unreviewed"] } })).toThrow();
  });

  test("locks each optional department to its reviewed faculty and counts unclassified submissions overall", () => {
    const classification = {
      review: "fixture-population-review", facultyPrompt: "Which fictional faculty?", departmentPrompt: "Which fictional department?",
      staffCategory: { prompt: "Which fictional staff category?", academicLabel: "Academic", nonAcademicLabel: "Non-academic" },
      faculties: [
        { code: "engineering", label: "Engineering", departments: [{ code: "civil", label: "Civil" }] },
        { code: "science", label: "Science", departments: [{ code: "physics", label: "Physics" }, { code: "chemistry", label: "Chemistry" }] },
      ],
    };
    const assembled = prepareRsuStaffQuestionnaire({ ...reviewedInput, classification });
    const { items } = assembled.definition.anonymousQuestionnaire;
    expect(items.find(({ code }) => code === "rsu-dept-engineering")).toMatchObject({
      when: { itemCode: "rsu-faculty", anyOf: ["engineering"] }, optionCodes: ["civil"], required: false,
    });
    expect(assembled.definition.rsuStaffInstrument.classificationReview).toBe(classification.review);
    const { reportClassification } = assembled;
    if (!reportClassification) throw new Error("Expected the reviewed classification.");
    const versions = { noticeVersion: "fixture-notice", questionnaireVersion: "fixture-questionnaire" };
    const wave = { campaignId: "fictional-staff-wave", state: "closed", questionnaire: { ...versions, items } };
    const policy = { version: "fixture-policy", minimumValidSubmissions: 15, metrics: [], ...reportClassification };
    const answered = (itemCode: string, option: string): ValidatedRsuSurveySubmission["answers"][number] =>
      ({ itemCode, response: { status: "answered", optionCodes: [option] } });
    const records = (count: number, ...answers: ValidatedRsuSurveySubmission["answers"]) => Array.from({ length: count }, () =>
      ({ campaignId: wave.campaignId, submission: { ...versions, answers } }));
    const recordsForFaculty = (count: number, faculty: string, staff: string, department?: string) => records(count,
      answered("rsu-faculty", faculty), answered("rsu-staff-category", staff), ...(department ? [answered(`rsu-dept-${faculty}`, department)] : []));

    const result = prepareRsuWaveReportCandidate(wave, [
      ...recordsForFaculty(15, "engineering", "academic", "civil"), ...recordsForFaculty(15, "engineering", "academic"),
      ...recordsForFaculty(29, "science", "non-academic", "physics"), ...recordsForFaculty(1, "science", "non-academic", "chemistry"),
      ...records(15, { itemCode: "rsu-faculty", response: { status: "prefer_not_to_answer" } }),
    ], policy);
    expect(result.submissionCounts).toEqual(expect.arrayContaining([
      { scope: "rsu", validSubmissions: 75 },
      { scope: "faculty", facultyCode: "science", validSubmissions: 30 },
      { scope: "staff-category", staffCategory: "academic", validSubmissions: 30 },
      { scope: "department", facultyCode: "engineering", departmentCode: "civil", validSubmissions: 15 },
      { scope: "department", facultyCode: "science", departmentCode: "physics", validSubmissions: null },
      { scope: "department", facultyCode: "science", departmentCode: "chemistry", validSubmissions: null },
    ]));
    expect(() => prepareRsuWaveReportCandidate(wave, records(1, answered("rsu-faculty", "science"),
      answered("rsu-dept-engineering", "civil")), policy)).toThrow("locked questionnaire and notice");
    expect(() => prepareRsuWaveReportCandidate(wave, [], { ...policy, classificationItems: {
      ...policy.classificationItems, departmentByFaculty: [{ facultyCode: "science", itemCode: "rsu-dept-engineering" }],
    } })).toThrow("department branches");
    expect(() => prepareRsuStaffQuestionnaire({ ...reviewedInput, classification: {
      ...classification, faculties: [classification.faculties[0], classification.faculties[0]],
    } })).toThrow();
  });
});
