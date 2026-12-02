"use client";

import { useEffect, useRef, useState } from "react";
import { useUiText } from "@/components/locale-context";
import { QuestionRehearsal } from "./question-rehearsal";

type Step = "notice" | "questions" | "decline";

export function ConsentRehearsal({
  eligibility,
  notice,
  revision,
}: {
  eligibility: string;
  notice: string;
  revision: number;
}) {
  const { t } = useUiText();
  const [step, setStep] = useState<Step>("notice");
  const heading = useRef<HTMLHeadingElement>(null);
  const ready = Boolean(eligibility.trim() && notice.trim());

  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    heading.current?.focus();
  }, [step]);

  if (step === "questions") {
    return <QuestionRehearsal revision={revision} onReturn={() => setStep("notice")} />;
  }

  return (
    <section aria-labelledby="consent-rehearsal-heading" className="panel space-y-4">
      <h2
        id="consent-rehearsal-heading"
        ref={heading}
        tabIndex={-1}
        className="rounded text-xl font-semibold focus:outline focus:outline-2 focus:outline-offset-4 focus:outline-teal-700"
      >
        {t(step === "notice" ? "Before you choose" : "You chose not to take part")}
      </h2>
      {step === "notice" ? (
        <>
          <dl className="space-y-4">
            <div>
              <dt className="font-semibold">{t("Who can take part?")}</dt>
              <dd className="whitespace-pre-wrap break-words">{eligibility || t("No wording saved in this revision.")}</dd>
            </div>
            <div>
              <dt className="font-semibold">{t("Draft privacy notice")}</dt>
              <dd className="whitespace-pre-wrap break-words">{notice || t("No wording saved in this revision.")}</dd>
            </div>
          </dl>
          <p className="muted">{t(ready
            ? "The rehearsal has up to two practice questions."
            : "Save both the eligibility wording and privacy notice to rehearse consent.")}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="button" disabled={!ready} onClick={() => setStep("questions")}>
              {t("I agree to take part")}
            </button>
            <button type="button" className="min-h-11 rounded-lg border px-4" onClick={() => setStep("decline")}>
              {t("I do not want to take part")}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>{t("The survey ends here when a participant declines.")}</p>
          <button type="button" className="min-h-11 rounded-lg border px-4" onClick={() => setStep("notice")}>
            {t("Return to the notice")}
          </button>
        </>
      )}
    </section>
  );
}
