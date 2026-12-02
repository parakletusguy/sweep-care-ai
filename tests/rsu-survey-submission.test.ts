import { describe, expect, it } from "vitest";
import { validateRsuSurveySubmission } from "@/domain/assessment/rsu-survey-submission";

const exposure = {
  code: "exposure",
  optionCodes: ["0", "1"],
  maxSelections: 1,
  required: true,
  allowedNonAnswers: ["prefer_not_to_answer"],
};
const impact = {
  code: "impact",
  optionCodes: ["low", "high"],
  maxSelections: 1,
  required: false,
  allowedNonAnswers: ["skipped", "not_applicable"],
  when: { itemCode: "exposure", anyOf: ["1"] },
};
const changes = {
  code: "changes",
  optionCodes: ["first", "second", "third"],
  maxSelections: 2,
  required: false,
  allowedNonAnswers: [],
};
const expected = { noticeVersion: "notice-2", questionnaireVersion: "questionnaire-3", items: [exposure, impact, changes] };
const attemptKey = "22222222-2222-4222-a222-222222222abc";
const payload = { noticeVersion: "notice-2", questionnaireVersion: "questionnaire-3", consent: true, attemptKey };
const selected = (itemCode: string, ...optionCodes: string[]) => ({ itemCode, response: { status: "answered", optionCodes } });
const nonAnswer = (itemCode: string, status: string) => ({ itemCode, response: { status } });
const invalid = { ok: false, reason: "invalid_submission" };

describe("RSU shared-link submission validation", () => {
  it("keeps the attempt key outside the canonical submission and orders items and choices", () => {
    const answers = [selected("changes", "third", "first"), selected("impact", "low"), selected("exposure", "1")];
    const result = validateRsuSurveySubmission({ ...payload, attemptKey: attemptKey.toUpperCase(), answers }, expected);
    expect(result).toEqual({
      ok: true,
      attemptKey,
      submission: {
        noticeVersion: "notice-2",
        questionnaireVersion: "questionnaire-3",
        answers: [selected("exposure", "1"), selected("impact", "low"), selected("changes", "first", "third")],
      },
    });
  });

  it.each(["noticeVersion", "questionnaireVersion"])("rejects a stale %s", (field) => {
    expect(validateRsuSurveySubmission({ ...payload, [field]: "previous", answers: [] }, expected))
      .toEqual({ ok: false, reason: "version_mismatch" });
  });

  it("requires explicit consent and a version-four attempt key", () => {
    const answers = [selected("exposure", "0")];
    expect(validateRsuSurveySubmission({ ...payload, consent: false, answers }, expected)).toEqual(invalid);
    expect(validateRsuSurveySubmission({ ...payload, attemptKey: attemptKey.replace("-4222-", "-7222-"), answers }, expected))
      .toEqual(invalid);
  });

  it("preserves zero as an answer and distinguishes omission from approved nonanswers", () => {
    expect(validateRsuSurveySubmission({ ...payload, answers: [selected("exposure", "0")] }, expected))
      .toMatchObject({ ok: true, submission: { answers: [selected("exposure", "0")] } });
    expect(validateRsuSurveySubmission({ ...payload, answers: [nonAnswer("exposure", "prefer_not_to_answer")] }, expected))
      .toMatchObject({ ok: true, submission: { answers: [nonAnswer("exposure", "prefer_not_to_answer")] } });
    for (const status of ["skipped", "not_applicable"]) {
      const answers = [selected("exposure", "1"), nonAnswer("impact", status)];
      expect(validateRsuSurveySubmission({ ...payload, answers }, expected))
        .toMatchObject({ ok: true, submission: { answers } });
    }
  });

  it("validates conditional follow-ups against the final answers", () => {
    expect(validateRsuSurveySubmission({ ...payload, answers: [selected("exposure", "1")] }, expected))
      .toMatchObject({ ok: true, submission: { answers: [selected("exposure", "1")] } });
    expect(validateRsuSurveySubmission({ ...payload, answers: [selected("exposure", "0"), selected("impact", "high")] }, expected))
      .toEqual(invalid);
    expect(validateRsuSurveySubmission({ ...payload, answers: [nonAnswer("exposure", "prefer_not_to_answer"), nonAnswer("impact", "skipped")] }, expected))
      .toEqual(invalid);
    const requiredImpact = { ...expected, items: [exposure, { ...impact, required: true }] };
    expect(validateRsuSurveySubmission({ ...payload, answers: [selected("exposure", "1")] }, requiredImpact)).toEqual(invalid);
    expect(validateRsuSurveySubmission({ ...payload, answers: [selected("exposure", "0")] }, requiredImpact)).toMatchObject({ ok: true });
  });

  it("rejects fields that could carry identities, contact details or free text", () => {
    const answer = selected("exposure", "0");
    expect(validateRsuSurveySubmission({ ...payload, participantId: "staff-1", answers: [answer] }, expected)).toEqual(invalid);
    const withNote = { ...answer, response: { ...answer.response, note: "additional text" } };
    expect(validateRsuSurveySubmission({ ...payload, answers: [withNote] }, expected)).toEqual(invalid);
  });

  it("rejects missing required, unknown, duplicate or invalid answers", () => {
    const valid = selected("exposure", "0");
    for (const answers of [
      [],
      [nonAnswer("exposure", "skipped")],
      [selected("exposure", "unknown")],
      [selected("exposure", "0", "1")],
      [valid, valid],
      [valid, selected("unknown", "0")],
      [valid, selected("changes", "first", "first")],
    ]) {
      expect(validateRsuSurveySubmission({ ...payload, answers }, expected)).toEqual(invalid);
    }
  });

  it("fails closed when the expected configuration is missing or inconsistent", () => {
    const answers = [selected("exposure", "0")];
    for (const definition of [
      null,
      { ...expected, items: [impact, exposure] },
      { ...expected, items: [exposure, exposure] },
      { ...expected, items: [exposure, { ...impact, when: { itemCode: "exposure", anyOf: ["missing-option"] } }] },
    ]) {
      expect(validateRsuSurveySubmission({ ...payload, answers }, definition))
        .toEqual({ ok: false, reason: "invalid_questionnaire" });
    }
  });
});
