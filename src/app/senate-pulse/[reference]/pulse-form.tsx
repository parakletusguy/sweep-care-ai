"use client";

import { useActionState, useState } from "react";
import type { z } from "zod";
import type { senatePulse } from "@/lib/senate-pulse";
import { uiText } from "@/lib/ui-copy";
import type { SenateSubmissionState } from "./submit";

export function SenatePulseForm({ pulse, submit }: { pulse: z.infer<typeof senatePulse>;
  submit: (state: SenateSubmissionState, data: FormData) => Promise<SenateSubmissionState> }) {
  const t = uiText(pulse.language);
  const [state, action, pending] = useActionState(submit, "ready");
  const [started, setStarted] = useState(false);
  const [left, setLeft] = useState(false);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [confirmed, setConfirmed] = useState(false);
  const canAnswer = !left && state !== "accepted" && state !== "closed";
  const linkClass = "inline-flex min-h-11 items-center text-teal-900 underline";

  return (
    <div lang={pulse.language} className="space-y-5">
      <header className="space-y-2">
        <h1 className="break-words text-3xl font-semibold">{pulse.title}</h1>
        {canAnswer && <p>{t("Five questions · about 60–90 seconds")}</p>}
      </header>
      {!started && canAnswer && <section className="panel space-y-4">
        <p className="whitespace-pre-wrap break-words">{pulse.notice}</p>
        <details><summary className="min-h-11 cursor-pointer font-medium">{t("Accessible response option")}</summary><p className="whitespace-pre-wrap break-words">{pulse.alternative}</p></details>
        <div className="flex flex-wrap gap-4">
          <button type="button" className="button" onClick={() => setStarted(true)}>{t("Start meeting pulse")}</button>
          <button type="button" className={linkClass} onClick={() => setLeft(true)}>{t("Leave without submitting")}</button>
        </div>
      </section>}
      {started && canAnswer && <form className="space-y-4" action={action}>
        <p className="muted">{t("Choose the answers you want to share. You can skip any question.")}</p>
        <fieldset className="space-y-4" disabled={pending}>
          <legend className="sr-only">{t("Meeting pulse questions")}</legend>
          {pulse.items.map((item) => <fieldset key={item.code} className="panel space-y-1">
            <legend className="px-1 font-semibold">{item.prompt}</legend>
            {[...item.options, { code: "", label: t("Skip this question") }].map((option) => <label key={option.code} className="flex min-h-11 items-start gap-3 py-2">
              <input className="mt-1" type="radio" name={item.code} value={option.code} checked={(choices[item.code] ?? "") === option.code}
                onChange={() => setChoices({ ...choices, [item.code]: option.code })} />{option.label}
            </label>)}
          </fieldset>)}
        </fieldset>
        <section className="panel space-y-3">
          <label className="flex min-h-11 items-start gap-2"><input className="mt-1" type="checkbox" name="confirm" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} required />{t("I have read the notice and choose to submit.")}</label>
          <div className="flex flex-wrap gap-4">
            <button className="button" disabled={pending}>{t("Submit meeting feedback")}</button>
            <button type="button" className={linkClass} disabled={pending} onClick={() => { setChoices({}); setConfirmed(false); setLeft(true); }}>{t("Leave without submitting")}</button>
          </div>
          {state === "invalid" && <p role="alert">{t("Choose at least one answer and confirm before submitting.")}</p>}
          {state === "unavailable" && <p role="alert">{t("The response could not be saved. You can try again.")}</p>}
          {state === "conflict" && <p role="alert">{t("This attempt already has a saved response.")}</p>}
        </section>
      </form>}
      {state === "accepted" && <p className="panel" role="status">{t("Your meeting feedback was saved.")}</p>}
      {state === "closed" && <p className="panel" role="status">{t("This meeting pulse is unavailable.")}</p>}
      {left && <p className="panel" role="status">{t("You left without submitting feedback.")}</p>}
    </div>
  );
}
