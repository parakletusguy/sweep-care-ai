"use client";

import { useEffect, useRef, useState } from "react";
import { useUiText } from "@/components/locale-context";

type Step = "notice" | "continue" | "decline";

export function ConsentRehearsal({
  eligibility,
  notice,
}: {
  eligibility: string;
  notice: string;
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

  return (
    <section aria-labelledby="consent-rehearsal-heading" className="panel space-y-4">
      <h2
        id="consent-rehearsal-heading"
        ref={heading}
        tabIndex={-1}
        className="rounded text-xl font-semibold focus:outline focus:outline-2 focus:outline-offset-4 focus:outline-teal-700"
      >
        {step === "notice"
          ? t("Before you choose")
          : step === "continue"
            ? t("Consent step complete")
            : t("You chose not to take part")}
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
          {!ready && <p className="muted">{t("Save both the eligibility wording and privacy notice to rehearse consent.")}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="button" disabled={!ready} onClick={() => setStep("continue")}>
              {t("I agree to take part")}
            </button>
            <button type="button" className="min-h-11 rounded-lg border px-4" onClick={() => setStep("decline")}>
              {t("I do not want to take part")}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>{step === "continue" ? t("The approved questionnaire would open here.") : t("The survey ends here when a participant declines.")}</p>
          <button type="button" className="min-h-11 rounded-lg border px-4" onClick={() => setStep("notice")}>
            {t("Return to the notice")}
          </button>
        </>
      )}
    </section>
  );
}
