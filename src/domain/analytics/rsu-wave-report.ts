import { prepareRsuQuestionnaire } from "@/domain/assessment/rsu-survey-submission";
import { prepareRsuWaveDisclosureCandidate, type RsuReportCountPolicy, type RsuWaveObservation } from "./rsu-disclosure-candidate";

type RequiredAnswer = { itemCode: string; anyOf?: readonly string[] };
type MetricDistribution = {
  itemCode: string;
  categories: readonly { code: string; optionCodes: readonly string[] }[];
};

export type RsuReportPolicy = RsuReportCountPolicy & {
  version: string;
  metrics: readonly { code: string; allOf: readonly RequiredAnswer[]; distribution?: MetricDistribution }[];
  classificationItems?: { faculty?: string; department?: string; staffCategory?: string };
};

export type RsuReportWave = { campaignId: string; state: string; questionnaire: unknown };
export type RsuReportSubmission = { campaignId: string; submission: unknown };

/** Prepare counts from one closed campaign's accepted records and locked questionnaire. */
export function prepareRsuWaveReportCandidate(
  wave: RsuReportWave,
  records: readonly RsuReportSubmission[],
  policy: RsuReportPolicy,
) {
  if (wave.state !== "closed" || !wave.campaignId) throw new Error("A closed campaign is required for review.");
  if (!policy.version || !Number.isSafeInteger(policy.minimumValidSubmissions) || policy.minimumValidSubmissions < 15) {
    throw new Error("A versioned RSU policy with a minimum of at least 15 is required.");
  }

  const questionnaire = prepareRsuQuestionnaire(wave.questionnaire);
  if (!questionnaire) throw new Error("The locked questionnaire is invalid or unavailable.");
  const itemsByCode = new Map(questionnaire.items.map((item) => [item.code, item]));

  const metricCodes = new Set<string>();
  const distributions = new Map<string, { itemCode: string; categoryCodes: string[]; optionCategories: Map<string, string> }>();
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
    if (metric.distribution) {
      const { itemCode, categories } = metric.distribution;
      const item = itemsByCode.get(itemCode);
      const requirement = metric.allOf.find((answer) => answer.itemCode === itemCode);
      if (!requirement || item?.maxSelections !== 1 || categories.length < 2) {
        throw new Error("A report distribution requires one answered single-choice item in its valid base.");
      }

      const allowedOptions = new Set(requirement.anyOf ?? item.optionCodes);
      const codes = new Set<string>();
      const optionCategories = new Map<string, string>();
      for (const category of categories) {
        if (!category.code || codes.has(category.code) || category.optionCodes.length === 0) {
          throw new Error("Invalid report distribution category.");
        }
        codes.add(category.code);
        for (const option of category.optionCodes) {
          if (!allowedOptions.has(option) || optionCategories.has(option)) {
            throw new Error("Distribution categories must partition the options in the valid base.");
          }
          optionCategories.set(option, category.code);
        }
      }
      if (optionCategories.size !== allowedOptions.size) {
        throw new Error("Distribution categories must partition the options in the valid base.");
      }
      distributions.set(metric.code, { itemCode, categoryCodes: [...codes], optionCategories });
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

    const validMetricCodes: string[] = [];
    const metricCategories: { metricCode: string; categoryCode: string }[] = [];
    for (const metric of policy.metrics) {
      const eligible = metric.allOf.every(({ itemCode, anyOf }) => {
        const selected = selections.get(itemCode);
        return selected && (anyOf === undefined || selected.some((option) => anyOf.includes(option)));
      });
      if (!eligible) continue;
      validMetricCodes.push(metric.code);

      const distribution = distributions.get(metric.code);
      if (distribution) {
        const selected = selections.get(distribution.itemCode)?.[0];
        const categoryCode = selected === undefined ? undefined : distribution.optionCategories.get(selected);
        if (categoryCode === undefined) throw new Error("A valid report record has no distribution category.");
        metricCategories.push({ metricCode: metric.code, categoryCode });
      }
    }

    return {
      validMetricCodes,
      metricCategories,
      facultyCode: faculty === undefined ? undefined : selections.get(faculty)?.[0],
      departmentCode: department === undefined ? undefined : selections.get(department)?.[0],
      staffCategory,
    };
  });

  const counts = prepareRsuWaveDisclosureCandidate(observations, {
    minimumValidSubmissions: policy.minimumValidSubmissions,
    faculties: policy.faculties,
    metricCodes: [...metricCodes],
    distributions: Array.from(distributions, ([metricCode, distribution]) => ({ metricCode, categoryCodes: distribution.categoryCodes })),
  });
  return {
    ...counts,
    campaignId: wave.campaignId,
    noticeVersion: questionnaire.noticeVersion,
    questionnaireVersion: questionnaire.questionnaireVersion,
    policyVersion: policy.version,
  };
}
