"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useUiText } from "@/components/locale-context";
import { planningQuestions } from "@/domain/ai-assistant/planning-requests";
import { planningReply, type PlanningReply } from "../planning-data";

export function PlanningAssistant({ reference, programmeHref }: {
  reference: { tenant: string; snapshot: string; finding: string }; programmeHref: string;
}) {
  const { locale, t } = useUiText();
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState<PlanningReply | null>(null);
  const [failure, setFailure] = useState<"access" | "request" | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });

  async function ask(value: string) {
    if (inFlight.current || value.trim().length < 2) return;
    inFlight.current = true;
    setPending(true);
    setReply(null);
    setFailure(null);
    try {
      const result = await fetch("/api/planning-assistant", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...reference, question: value }),
      });
      if (result.status === 401 || result.status === 403) {
        setFailure("access");
      } else if (!result.ok) {
        setFailure("request");
      } else {
        setReply(planningReply.parse(await result.json()));
        setQuestion("");
      }
    } catch {
      setFailure("request");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-4">
      <form className="panel space-y-4" onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
        <p>{t("Use the released finding and reviewed options to prepare a programme draft for human review.")}</p>
        <div className="flex flex-wrap gap-2">
          {Object.values(planningQuestions).map((item) => (
            <button key={item.en} type="button" disabled={pending} className="min-h-11 rounded-lg border px-3 text-teal-800" onClick={() => void ask(item[locale])}>{item[locale]}</button>
          ))}
        </div>
        <label className="block font-medium">{t("Planning question")}
          <input className="field" value={question} onChange={(event) => setQuestion(event.target.value)} minLength={2} maxLength={500} required />
        </label>
        <button className="button" disabled={pending}>{t("Send message")}</button>
      </form>
      <section className="space-y-4" aria-label={t("Planning response")} aria-live="polite" aria-busy={pending}>
        {failure && <p className="panel" role="alert">{t(failure === "access" ? "Planning access is unavailable for this finding." : "The planning assistant is temporarily unavailable.")}</p>}
        {reply?.kind === "UNSUPPORTED" && <p className="panel">{t("I do not have enough verified information to support that request. Choose one of the planning questions above.")}</p>}
        {reply?.kind === "NO_SOURCE" && <p className="panel">{t("No current reviewed programme options match this finding.")}</p>}
        {reply && "finding" in reply && (
          <article className="panel space-y-2">
            <h2 className="text-xl font-semibold">{t("Released finding")}</h2>
            <p className="break-words">{reply.finding.group} · {reply.finding.measure} · {reply.finding.measureVersion}</p>
            <p>{t("Baseline")} {number.format(reply.finding.baseline)} {reply.finding.unit} · {t("Valid submissions")} {number.format(reply.finding.validSubmissions)}</p>
          </article>
        )}
        {reply && "options" in reply && (
          <article className="panel space-y-4">
            <h2 className="text-xl font-semibold">{t(reply.kind === "DRAFT" ? "Suggested programme approach" : "Reviewed programme options")}</h2>
            {reply.options.length ? <ul className="divide-y">
              {reply.options.map((option) => <li key={option.id} className="space-y-2 break-words py-3">
                <h3 className="font-semibold"><a href={option.url} rel="noreferrer" className="inline-flex min-h-11 items-center text-teal-800 underline">{option.title}</a></h3>
                <p className="whitespace-pre-wrap">{option.description}</p>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div><dt className="font-medium">{t("Responsible role")}</dt><dd>{option.responsibleRole}</dd></div>
                  <div><dt className="font-medium">{t("Implementation requirements")}</dt><dd>{option.requirements}</dd></div>
                  <div><dt className="font-medium">{t("Success criterion")}</dt><dd>{option.successCriterion}</dd></div>
                  <div><dt className="font-medium">{t("Review due")}</dt><dd><time dateTime={option.reviewDueOn}>{option.reviewDueOn}</time></dd></div>
                </dl>
                {reply.kind === "DRAFT" && <Link href={`${programmeHref}&option=${option.id}`} className="inline-flex min-h-11 items-center text-teal-800 underline">{t("Use this option in the draft")}<span className="sr-only"> · {option.title}</span></Link>}
              </li>)}
            </ul> : <p>{t("No current reviewed programme options match this finding.")}</p>}
            {reply.kind === "DRAFT" && <p>{t("Choose an option in the Programme Builder and complete the owner, budget, milestones and follow-up target for review.")}</p>}
          </article>
        )}
      </section>
    </div>
  );
}
