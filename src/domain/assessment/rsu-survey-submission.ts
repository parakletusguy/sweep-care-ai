import { z } from "zod";

const code = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/);
const nonAnswerStatus = z.enum(["skipped", "not_applicable", "prefer_not_to_answer"]);
const responseSchema = z.union([
  z.object({ status: z.literal("answered"), optionCodes: z.array(code).min(1) }).strict(),
  z.object({ status: nonAnswerStatus }).strict(),
]);
const answerSchema = z.object({ itemCode: code, response: responseSchema }).strict();
const itemSchema = z.object({
  code,
  optionCodes: z.array(code).min(1),
  maxSelections: z.number().int().positive(),
  required: z.boolean(),
  allowedNonAnswers: z.array(nonAnswerStatus),
  when: z.object({ itemCode: code, anyOf: z.array(code).min(1) }).strict().optional(),
}).strict();

const questionnaireSchema = z.object({
  noticeVersion: code,
  questionnaireVersion: code,
  items: z.array(itemSchema).min(1),
}).strict();

const recordedSubmissionSchema = z.object({
  noticeVersion: code,
  questionnaireVersion: code,
  answers: z.array(answerSchema),
}).strict();

const submissionSchema = recordedSubmissionSchema.extend({
  consent: z.literal(true),
  attemptKey: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i),
});

export type RsuSurveyItemDefinition = z.input<typeof itemSchema>;
export type ValidatedRsuSurveySubmission = z.infer<typeof recordedSubmissionSchema>;

type RecordedSubmissionResult =
  | { ok: false; reason: "invalid_submission" | "version_mismatch" }
  | { ok: true; submission: ValidatedRsuSurveySubmission };

type SubmissionResult =
  | { ok: false; reason: "invalid_questionnaire" | "invalid_submission" | "version_mismatch" }
  | { ok: true; attemptKey: string; submission: ValidatedRsuSurveySubmission };

function hasDuplicates(codes: readonly string[]): boolean {
  return new Set(codes).size !== codes.length;
}

/** Prepare one trusted questionnaire version for intake or closed-wave review. */
export function prepareRsuQuestionnaire(expected: unknown) {
  const questionnaire = questionnaireSchema.safeParse(expected);
  if (!questionnaire.success) return null;

  const { items, noticeVersion, questionnaireVersion } = questionnaire.data;
  const configuredOptions = new Map<string, Set<string>>();
  for (const item of items) {
    const options = new Set(item.optionCodes);
    const condition = item.when;
    const triggerOptions = condition ? configuredOptions.get(condition.itemCode) : undefined;
    if (
      configuredOptions.has(item.code) ||
      options.size !== item.optionCodes.length ||
      item.maxSelections > options.size ||
      hasDuplicates(item.allowedNonAnswers) ||
      (condition && (!triggerOptions || hasDuplicates(condition.anyOf) ||
        condition.anyOf.some((option) => !triggerOptions.has(option))))
    ) {
      return null;
    }
    configuredOptions.set(item.code, options);
  }

  function validateAnswers(record: ValidatedRsuSurveySubmission): RecordedSubmissionResult {
    if (record.noticeVersion !== noticeVersion || record.questionnaireVersion !== questionnaireVersion) {
      return { ok: false, reason: "version_mismatch" };
    }

    const received = new Map<string, z.infer<typeof responseSchema>>();
    for (const { itemCode, response } of record.answers) {
      if (!configuredOptions.has(itemCode) || received.has(itemCode)) {
        return { ok: false, reason: "invalid_submission" };
      }
      received.set(itemCode, response);
    }

    const selectedOptions = new Map<string, Set<string>>();
    const answers: z.infer<typeof answerSchema>[] = [];
    for (const item of items) {
      const response = received.get(item.code);
      const condition = item.when;
      const applicable = !condition || condition.anyOf.some((option) =>
        selectedOptions.get(condition.itemCode)?.has(option),
      );
      if ((!applicable && response) || (applicable && item.required && !response)) {
        return { ok: false, reason: "invalid_submission" };
      }
      if (!response) continue;

      if (response.status === "answered") {
        const selected = new Set(response.optionCodes);
        const ordered = item.optionCodes.filter((option) => selected.has(option));
        if (selected.size !== response.optionCodes.length || selected.size !== ordered.length || selected.size > item.maxSelections) {
          return { ok: false, reason: "invalid_submission" };
        }
        selectedOptions.set(item.code, selected);
        answers.push({ itemCode: item.code, response: { status: "answered", optionCodes: ordered } });
      } else {
        if (!item.allowedNonAnswers.includes(response.status)) {
          return { ok: false, reason: "invalid_submission" };
        }
        answers.push({ itemCode: item.code, response });
      }
    }

    return { ok: true, submission: { noticeVersion, questionnaireVersion, answers } };
  }

  return {
    noticeVersion,
    questionnaireVersion,
    items: items.map(({ code, optionCodes, maxSelections }) => ({ code, optionCodes: [...optionCodes], maxSelections })),
    validateRequest(payload: unknown): SubmissionResult {
      const parsed = submissionSchema.safeParse(payload);
      if (!parsed.success) return { ok: false, reason: "invalid_submission" };
      const result = validateAnswers(parsed.data);
      return result.ok ? { ...result, attemptKey: parsed.data.attemptKey.toLowerCase() } : result;
    },
    validateRecordedSubmission(payload: unknown): RecordedSubmissionResult {
      const parsed = recordedSubmissionSchema.safeParse(payload);
      return parsed.success ? validateAnswers(parsed.data) : { ok: false, reason: "invalid_submission" };
    },
  };
}

/** Validate a decoded request against the server-selected questionnaire and notice. */
export function validateRsuSurveySubmission(payload: unknown, expected: unknown): SubmissionResult {
  const questionnaire = prepareRsuQuestionnaire(expected);
  if (!questionnaire) return { ok: false, reason: "invalid_questionnaire" };
  return questionnaire.validateRequest(payload);
}
