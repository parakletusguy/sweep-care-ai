import { z } from "zod";
import type { RsuSurveyItemDefinition, ValidatedRsuSurveySubmission } from "@/domain/assessment/rsu-survey-submission";

const code = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/);
const text = z.string().trim().min(1).max(1000);

const configurationSchema = z.object({
  method: z.literal("complete-sum-v1"),
  measure: z.string().trim().min(1).max(160),
  multiplier: z.number().int().min(1).max(100),
  items: z.array(z.object({
    code,
    options: z.array(z.object({ code, points: z.number().int().min(0).max(100) }).strict()).min(2).max(50),
  }).strict()).min(1).max(50),
  interpretation: text,
  nextStep: text,
}).strict();

export const rsuSessionFeedbackSchema = z.object({
  measure: configurationSchema.shape.measure,
  answered: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  score: z.number().int().nonnegative().nullable(),
  maximum: z.number().int().positive(),
  interpretation: text.nullable(),
  nextStep: text,
}).strict().refine(({ answered, total, score, maximum, interpretation }) =>
  answered <= total && (answered === total
    ? score !== null && score <= maximum && interpretation !== null
    : score === null && interpretation === null),
);

export type RsuSessionFeedback = z.infer<typeof rsuSessionFeedbackSchema>;

/** Bind opt-in feedback to the server-selected questionnaire and notice. */
export function prepareRsuSessionFeedback(configuration: unknown, questionnaire: {
  items: readonly RsuSurveyItemDefinition[];
  questionnaireVersion: string;
  noticeVersion: string;
}) {
  const parsed = configurationSchema.safeParse(configuration);
  if (!parsed.success) return null;

  const { measure, multiplier, items, interpretation, nextStep } = parsed.data;
  const questions = new Map(questionnaire.items.map((item) => [item.code, item]));
  const scoredItems = new Map<string, Map<string, number>>();
  let minimum = 0;
  let maximum = 0;
  for (const { code: itemCode, options } of items) {
    const question = questions.get(itemCode);
    const points = new Map(options.map((option) => [option.code, option.points]));
    const highest = Math.max(...points.values());
    if (!question || question.when || question.maxSelections !== 1 || scoredItems.has(itemCode)
      || points.size !== options.length || points.size !== question.optionCodes.length
      || !question.optionCodes.every((option) => points.has(option)) || highest === 0) return null;
    minimum += Math.min(...points.values()) * multiplier;
    maximum += highest * multiplier;
    scoredItems.set(itemCode, points);
  }

  function calculate(submission: ValidatedRsuSurveySubmission): RsuSessionFeedback | null {
    if (submission.questionnaireVersion !== questionnaire.questionnaireVersion
      || submission.noticeVersion !== questionnaire.noticeVersion) return null;

    let answered = 0;
    let sum = 0;
    for (const { itemCode, response } of submission.answers) {
      if (response.status !== "answered") continue;
      const points = scoredItems.get(itemCode)?.get(response.optionCodes[0]);
      if (points === undefined) continue;
      answered++;
      sum += points;
    }
    const total = scoredItems.size;
    const complete = answered === total;
    return { measure, answered, total, score: complete ? sum * multiplier : null, maximum,
      interpretation: complete ? interpretation : null, nextStep };
  }

  return { configuration: parsed.data, minimum, maximum, calculate };
}
