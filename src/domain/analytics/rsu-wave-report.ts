import { prepareRsuQuestionnaire } from "@/domain/assessment/rsu-survey-submission";
import { prepareRsuWaveDisclosureCandidate, type RsuReportCountPolicy, type RsuWaveObservation } from "./rsu-disclosure-candidate";

type RequiredAnswer = { itemCode: string; anyOf?: readonly string[] };

type ReportPolicy = RsuReportCountPolicy & {
  version: string;
  metrics: readonly { code: string; allOf: readonly RequiredAnswer[] }[];
  classificationItems?: { faculty?: string; department?: string; staffCategory?: string };
};

type Wave = { campaignId: string; state: string; questionnaire: unknown };
type WaveSubmission = { campaignId: string; submission: unknown };

/** Prepare counts from one closed campaign's accepted records and locked questionnaire. */
export function prepareRsuWaveReportCandidate(
  wave: Wave,
  records: readonly WaveSubmission[],
  policy: ReportPolicy,
) {
  if (wave.state !== "closed" || !wave.campaignId) throw new Error("A closed campaign is required for review.");
  if (!policy.version || !Number.isSafeInteger(policy.minimumValidSubmissions) || policy.minimumValidSubmissions < 15) {
    throw new Error("A versioned RSU policy with a minimum of at least 15 is required.");
  }

  const questionnaire = prepareRsuQuestionnaire(wave.questionnaire);
  if (!questionnaire) throw new Error("The locked questionnaire is invalid or unavailable.");
  const itemsByCode = new Map(questionnaire.items.map((item) => [item.code, item]));

  const metricCodes = new Set<string>();
  for (const metric of policy.metrics) {
    if (!metric.code || metricCodes.has(metric.code) || metric.allOf.length === 0) {
      throw new Error("Invalid report metric definition.");
    }
    metricCodes.add(metric.code);
    const requiredItems = new Set<string>();
    for (const { itemCode, anyOf } of metric.allOf) {
      const item = itemsByCode.get(itemCode);
      if (
        !item || requiredItems.has(itemCode) ||
        (anyOf && (anyOf.length === 0 || new Set(anyOf).size !== anyOf.length ||
          anyOf.some((option) => !item.optionCodes.includes(option))))
      ) {
        throw new Error("A report metric does not match the locked questionnaire.");
      }
      requiredItems.add(itemCode);
    }
  }

  const { faculty, department, staffCategory: staffCategoryItem } = policy.classificationItems ?? {};
  const classificationItems = [faculty, department, staffCategoryItem].filter((item) => item !== undefined);
  if (
    (department !== undefined && faculty === undefined) ||
    new Set(classificationItems).size !== classificationItems.length ||
    classificationItems.some((item) => itemsByCode.get(item)?.maxSelections !== 1)
  ) {
    throw new Error("The report classification does not match the locked questionnaire.");
  }

  const observations = records.map<RsuWaveObservation>(({ campaignId, submission }) => {
    if (campaignId !== wave.campaignId) throw new Error("A report record belongs to another campaign.");
    const result = questionnaire.validateRecordedSubmission(submission);
    if (!result.ok) throw new Error("A report record does not match the locked questionnaire and notice.");

    const selections = new Map<string, readonly string[]>();
    for (const { itemCode, response } of result.submission.answers) {
      if (response.status === "answered") selections.set(itemCode, response.optionCodes);
    }

    const staffCategory = staffCategoryItem === undefined ? undefined : selections.get(staffCategoryItem)?.[0];
    if (staffCategory !== undefined && staffCategory !== "academic" && staffCategory !== "non-academic") {
      throw new Error("A report record contains an unsupported staff category.");
    }

    const validMetricCodes = policy.metrics.filter((metric) => metric.allOf.every(({ itemCode, anyOf }) => {
      const selected = selections.get(itemCode);
      return selected && (anyOf === undefined || selected.some((option) => anyOf.includes(option)));
    })).map((metric) => metric.code);

    return {
      validMetricCodes,
      facultyCode: faculty === undefined ? undefined : selections.get(faculty)?.[0],
      departmentCode: department === undefined ? undefined : selections.get(department)?.[0],
      staffCategory,
    };
  });

  const counts = prepareRsuWaveDisclosureCandidate(observations, {
    minimumValidSubmissions: policy.minimumValidSubmissions,
    faculties: policy.faculties,
    metricCodes: [...metricCodes],
  });
  return {
    ...counts,
    campaignId: wave.campaignId,
    noticeVersion: questionnaire.noticeVersion,
    questionnaireVersion: questionnaire.questionnaireVersion,
    policyVersion: policy.version,
  };
}
