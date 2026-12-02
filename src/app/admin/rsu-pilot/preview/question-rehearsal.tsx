"use client";

import { useEffect, useRef, useState } from "react";
import { useUiText } from "@/components/locale-context";
import { prepareRsuQuestionnaire, type ValidatedRsuSurveySubmission } from "@/domain/assessment/rsu-survey-submission";

const preferNotToAnswer = { code: "prefer_not_to_answer", label: "Prefer not to answer" } as const;
const questions = {
  exposure: {
    code: "sample-exposure",
    heading: "Practice question 1",
    prompt: "Did the fictional staff member face a change to their work plan?",
    options: [
      { code: "yes", label: "Yes" },
      { code: "no", label: "No" },
      { code: "not_applicable", label: "Not applicable" },
      preferNotToAnswer,
    ],
  },
  impact: {
    code: "sample-impact",
    heading: "Practice question 2",
    prompt: "How much did the change affect their schedule?",
    options: [
      { code: "little", label: "A little" },
      { code: "some", label: "Somewhat" },
      { code: "much", label: "A lot" },
      preferNotToAnswer,
    ],
  },
} as const;

type Answer = ValidatedRsuSurveySubmission["answers"][number];

function rehearsalAnswer(itemCode: string, selection: string): Answer {
  return {
    itemCode,
    response: selection === "not_applicable" || selection === "prefer_not_to_answer"
      ? { status: selection }
      : { status: "answered", optionCodes: [selection] },
  };
}

function countPracticeAnswers(revision: number, exposure: string, impact: string | null) {
  const noticeVersion = `rehearsal-notice-${revision}`;
  const questionnaireVersion = "rehearsal-questionnaire-v1";
  const questionnaire = prepareRsuQuestionnaire({
    noticeVersion,
    questionnaireVersion,
    items: [
      { code: questions.exposure.code, optionCodes: ["yes", "no"], maxSelections: 1, required: true,
        allowedNonAnswers: ["not_applicable", "prefer_not_to_answer"] },
      { code: questions.impact.code, optionCodes: ["little", "some", "much"], maxSelections: 1, required: false,
        allowedNonAnswers: ["prefer_not_to_answer"], when: { itemCode: questions.exposure.code, anyOf: ["yes"] } },
    ],
  });
  const answers = [rehearsalAnswer(questions.exposure.code, exposure)];
  if (impact !== null) answers.push(rehearsalAnswer(questions.impact.code, impact));

  const result = questionnaire?.validateRecordedSubmission({ noticeVersion, questionnaireVersion, answers });
  return result?.ok ? result.submission.answers.filter(({ response }) => response.status === "answered").length : null;
}

export function QuestionRehearsal({ revision, onReturn }: { revision: number; onReturn: () => void }) {
  const { t } = useUiText();
  const [step, setStep] = useState<"exposure" | "impact" | "feedback">("exposure");
  const [exposure, setExposure] = useState<string | null>(null);
  const [impact, setImpact] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [step]);

  function showFeedback(impactAnswer: string | null) {
    const answered = exposure === null ? null : countPracticeAnswers(revision, exposure, impactAnswer);
    if (answered === null) {
      setInvalid(true);
      return;
    }
    setCount(answered);
    setExposure(null);
    setImpact(null);
    setStep("feedback");
  }

  const question = step === "feedback" ? null : questions[step];
  const selection = step === "exposure" ? exposure : impact;
  return (
    <section aria-labelledby="practice-heading" className="panel space-y-4">
      <h2 id="practice-heading" ref={heading} tabIndex={-1}
        className="rounded text-xl font-semibold focus:outline focus:outline-2 focus:outline-offset-4 focus:outline-teal-700">
        {t(question?.heading ?? "Practice feedback")}
      </h2>
      {question ? (
        <>
          <p className="muted">{t("Use fictional answers. Your choices stay on this page.")}</p>
          <fieldset className="space-y-2">
            <legend className="mb-2 font-semibold">{t(question.prompt)}</legend>
            {question.options.map((option) => (
              <label key={option.code} className="flex min-h-11 items-center gap-3 rounded-lg border px-3 focus-within:ring-2 focus-within:ring-teal-700">
                <input type="radio" name={question.code} value={option.code} checked={selection === option.code} onChange={() => {
                  setInvalid(false);
                  if (step === "exposure") {
                    setExposure(option.code);
                    setImpact(null);
                  } else {
                    setImpact(option.code);
                  }
                }} />
                {t(option.label)}
              </label>
            ))}
          </fieldset>
          {invalid && <p role="alert">{t("Check the practice answer and try again.")}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="button" disabled={selection === null} onClick={() => {
              if (step === "exposure" && exposure === "yes") setStep("impact");
              else showFeedback(step === "impact" ? impact : null);
            }}>
              {t(step === "exposure" && exposure === "yes" ? "Next question" : "Show practice feedback")}
            </button>
            {step === "impact" && (
              <>
                <button type="button" className="min-h-11 rounded-lg border px-4" onClick={() => showFeedback(null)}>
                  {t("Skip this question")}
                </button>
                <button type="button" className="min-h-11 rounded-lg border px-4" onClick={() => setStep("exposure")}>
                  {t("Previous question")}
                </button>
              </>
            )}
            <button type="button" className="min-h-11 rounded-lg border px-4" onClick={onReturn}>{t("End rehearsal")}</button>
          </div>
        </>
      ) : (
        <>
          <dl className="rounded-lg bg-teal-50 p-3">
            <dt className="font-semibold">{t("Practice questions answered")}</dt>
            <dd>{count}</dd>
          </dl>
          <button type="button" className="button" onClick={onReturn}>{t("Finish rehearsal")}</button>
        </>
      )}
    </section>
  );
}
