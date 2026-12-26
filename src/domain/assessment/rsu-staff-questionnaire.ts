import { z } from "zod";
import { prepareRsuHostQuestionnaire } from "./rsu-host-questionnaire";
import { buildRsuStaffClassification, staffClassificationInput } from "./rsu-staff-classification";
import { buildRsuStressorReviewModule, rsuWorkplaceStressorDraft } from "./rsu-workplace-stressor-draft";

const sourceEdition = "WHO/UCN/MSD/MHE/2024.1";
const reviewReference = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/);
const wording = z.string().trim().min(1).max(1000);
const distinct = (values: string[]) => new Set(values).size === values.length;
const reviewInput = z.object({
  edition: z.literal(sourceEdition),
  language: z.literal("en"),
  introduction: wording,
  attribution: wording,
  statements: z.array(wording).length(5).refine(distinct),
  responseLabelsHighestToLowest: z.array(wording.max(500)).length(6).refine(distinct),
  feedback: z.object({ interpretation: wording, nextStep: wording }).strict(),
  workplace: z.object({
    version: z.literal(rsuWorkplaceStressorDraft.version),
    topicCodes: z.array(z.string()).refine(distinct),
    includeChangePriority: z.boolean(),
  }).strict(),
  reviews: z.object({ instrument: reviewReference, rights: reviewReference, methods: reviewReference,
    feedback: reviewReference, workplace: reviewReference }).strict(),
  classification: staffClassificationInput.optional(),
}).strict();

/** Assemble only from supplied review material. The reference strings are evidence pointers. */
export function prepareRsuStaffQuestionnaire(input: unknown) {
  const review = reviewInput.safeParse(input);
  if (!review.success) throw new Error("Provide the complete RSU questionnaire review input.");

  const { edition, language, introduction, attribution, statements, responseLabelsHighestToLowest, feedback,
    workplace, reviews, classification } = review.data;
  const allTopics = new Set<string>(rsuWorkplaceStressorDraft.topics.map(({ code }) => code));
  if (workplace.topicCodes.some((topic) => !allTopics.has(topic))) throw new Error("A workplace topic is not in the specified draft version.");

  const optionPoints = responseLabelsHighestToLowest.map((label, index) => ({ label, code: `p${5 - index}`, points: 5 - index }));
  const itemCodes = statements.map((_, index) => `who5-${index + 1}`);
  const workplaceModule = buildRsuStressorReviewModule();
  const workplaceCodes = new Set(workplace.topicCodes.flatMap((topic) => [`${topic}-exposure`, `${topic}-impact`]));
  if (workplace.topicCodes.some((topic) => topic === "marking-volume" || topic === "marking-turnaround")) workplaceCodes.add("marking-duty");
  if (workplace.includeChangePriority) workplaceCodes.add("workplace-change-priority");
  const staffClassification = classification ? buildRsuStaffClassification(classification) : null;

  const items = [...itemCodes.map((code) => ({
    code, optionCodes: optionPoints.map((option) => option.code), maxSelections: 1, required: false,
    allowedNonAnswers: ["skipped", "prefer_not_to_answer"],
  })), ...workplaceModule.items.filter(({ code }) => workplaceCodes.has(code)), ...(staffClassification?.items ?? [])];
  const presentation = {
    language, introduction, attribution,
    items: [...itemCodes.map((code, index) => ({
      code, prompt: statements[index], options: optionPoints.map(({ code: option, label }) => ({ code: option, label })),
    })), ...workplaceModule.presentation.items.filter(({ code }) => workplaceCodes.has(code)), ...(staffClassification?.presentationItems ?? [])],
    feedback: { method: "complete-sum-v1", measure: "WHO-5", multiplier: 4, ...feedback,
      items: itemCodes.map((code) => ({ code, options: optionPoints.map(({ code: option, points }) => ({ code: option, points })) })),
    },
  };
  const validated = prepareRsuHostQuestionnaire({ definition: {
    noticeVersion: "review-notice", questionnaireVersion: "review-questionnaire", items,
  }, presentation });
  if (!validated || validated.sessionFeedback?.minimum !== 0 || validated.sessionFeedback.maximum !== 100) {
    throw new Error("The supplied questionnaire could not be validated for host review.");
  }

  return {
    definition: { anonymousQuestionnaire: { items, presentation }, rsuStaffInstrument: {
      edition, workplace, reviews, ...(classification && { classificationReview: classification.review }),
    } },
    scoringRules: {},
    proposedWorkplaceMetrics: workplaceModule.metrics.filter(({ code }) => workplaceCodes.has(code)),
    ...(staffClassification && { reportClassification: staffClassification.reportClassification }),
  };
}
