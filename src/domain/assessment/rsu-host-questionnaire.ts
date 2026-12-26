import { z } from "zod";
import { prepareRsuSessionFeedback } from "@/domain/scoring/rsu-session-feedback";
import { prepareRsuQuestionnaire } from "./rsu-survey-submission";

const presentationSchema = z.object({
  language: z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/),
  introduction: z.string().trim().min(1).max(1000).optional(),
  attribution: z.string().trim().min(1).max(1000).optional(),
  feedback: z.unknown().optional(),
  items: z.array(z.object({
    code: z.string(),
    prompt: z.string().trim().min(1).max(2000),
    options: z.array(z.object({ code: z.string(), label: z.string().trim().min(1).max(500) }).strict()),
  }).strict()),
}).strict();

/** Verify that the participant labels and choices match the exact intake definition. */
export function prepareRsuHostQuestionnaire(input: { definition?: unknown; presentation?: unknown }) {
  const questionnaire = prepareRsuQuestionnaire(input.definition);
  const parsed = presentationSchema.safeParse(input.presentation);
  if (!questionnaire || !parsed.success || parsed.data.items.length !== questionnaire.items.length) return null;

  const { language, introduction, attribution, feedback, items: labels } = parsed.data;
  const items = questionnaire.items.map((item, index) => {
    const display = labels[index];
    const matches = display.code === item.code && display.options.length === item.optionCodes.length
      && display.options.every(({ code }, optionIndex) => code === item.optionCodes[optionIndex]);
    return matches ? { ...item, prompt: display.prompt, options: display.options } : null;
  });
  if (items.some((item) => item === null)) return null;

  const sessionFeedback = prepareRsuSessionFeedback(feedback, questionnaire);
  return {
    language, introduction, attribution, items: items.filter((item) => item !== null), sessionFeedback,
    invalidFeedback: feedback !== undefined && sessionFeedback === null,
    noticeVersion: questionnaire.noticeVersion, questionnaireVersion: questionnaire.questionnaireVersion,
  };
}
