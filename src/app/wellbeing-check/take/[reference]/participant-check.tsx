"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useUiText } from "@/components/locale-context";
import type { RsuSurveyItemDefinition, ValidatedRsuSurveySubmission } from "@/domain/assessment/rsu-survey-submission";
import { rsuSessionFeedbackSchema, type RsuSessionFeedback } from "@/domain/scoring/rsu-session-feedback";
import { sharedAssessmentPath } from "@/lib/rsu-pilot/collection-link";
import type { UiPhrase } from "@/lib/ui-copy";

type Item = RsuSurveyItemDefinition & { prompt: string; options: { code: string; label: string }[] };
type Response = ValidatedRsuSurveySubmission["answers"][number]["response"];
type Draft = Map<string, Response>;
type Stage = "notice" | "questions" | "exited" | "complete";

const submissionTimeoutMs = 30_000;
const unconfirmedSubmission = "The submission could not be confirmed. You can retry these same responses.";

const nonAnswers: Record<RsuSurveyItemDefinition["allowedNonAnswers"][number], UiPhrase> = {
  skipped: "Skip this question",
  not_applicable: "Not applicable",
  prefer_not_to_answer: "Prefer not to answer",
};

function applies(item: Item, answers: Draft) {
  if (!item.when) return true;
  const parent = answers.get(item.when.itemCode);
  return parent?.status === "answered" && parent.optionCodes.some((option) => item.when?.anyOf.includes(option));
}

export function ParticipantCheck({ id, notice, language, introduction, items, noticeVersion, questionnaireVersion, estimatedTime }: {
  id: string; notice: string; language: string; introduction?: string; items: Item[]; noticeVersion: string; questionnaireVersion: string;
  estimatedTime?: string;
}) {
  const { t } = useUiText();
  const [stage, setStage] = useState<Stage>("notice");
  const [attemptKey, setAttemptKey] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Draft>(() => new Map());
  const [pendingBody, setPendingBody] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<RsuSessionFeedback | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<UiPhrase | null>(null);
  const [unanswered, setUnanswered] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const sessionContent = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const unansweredGroup = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (stage !== "notice") heading.current?.focus();
  }, [stage]);
  useEffect(() => {
    if (unanswered) unansweredGroup.current?.focus();
  }, [unanswered]);
  useEffect(() => {
    const hideSession = (event: PageTransitionEvent) => {
      // Conceal the content before the browser freezes the document.
      if (event.persisted && sessionContent.current) sessionContent.current.hidden = true;
      request.current?.abort();
    };
    const reopenSurvey = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pagehide", hideSession);
    window.addEventListener("pageshow", reopenSurvey);
    return () => {
      window.removeEventListener("pagehide", hideSession);
      window.removeEventListener("pageshow", reopenSurvey);
      request.current?.abort();
    };
  }, []);

  const visible = items.filter((item) => applies(item, answers));
  function update(item: Item, response?: Response) {
    if (item.code === unanswered) setUnanswered(null);
    setAnswers((previous) => {
      const next = new Map(previous);
      if (response) next.set(item.code, response);
      else next.delete(item.code);
      for (const candidate of items) if (!applies(candidate, next)) next.delete(candidate.code);
      return next;
    });
  }

  function clear() {
    request.current?.abort();
    request.current = null;
    setAnswers(new Map());
    setAttemptKey(null);
    setPendingBody(null);
    setSending(false);
    setError(null);
    setUnanswered(null);
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!attemptKey || request.current) return;
    const missing = !pendingBody && visible.find((item) => item.required && !answers.has(item.code));
    if (missing) {
      if (unanswered === missing.code) unansweredGroup.current?.focus();
      else setUnanswered(missing.code);
      return;
    }
    const body = pendingBody ?? JSON.stringify({ consent: true, attemptKey, noticeVersion, questionnaireVersion,
      answers: visible.flatMap(({ code }) => {
        const response = answers.get(code);
        return response ? [{ itemCode: code, response }] : [];
      }),
    });
    const controller = new AbortController();
    request.current = controller;
    setSending(true);
    setPendingBody(body);
    setError(null);
    const deadline = new DOMException("Submission timed out", "TimeoutError");
    const timer = window.setTimeout(() => controller.abort(deadline), submissionTimeoutMs);
    try {
      const result = await fetch(`${sharedAssessmentPath(id)}/submission`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit",
        body, cache: "no-store", referrerPolicy: "no-referrer", signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const confirmation: { accepted?: unknown; feedback?: unknown } | null = result.ok ? await result.json() : null;
      if (confirmation?.accepted === true) {
        if (controller.signal.aborted) return;
        const sessionFeedback = rsuSessionFeedbackSchema.safeParse(confirmation.feedback);
        clear();
        setFeedback(sessionFeedback.success ? sessionFeedback.data : null);
        setStage("complete");
      } else if ([400, 404, 409, 413, 415].includes(result.status)) {
        clear();
        setStage("exited");
        setError("This attempt could not be accepted. Open the current link from your organiser.");
      } else {
        setError(unconfirmedSubmission);
      }
    } catch {
      if (request.current === controller && (!controller.signal.aborted || controller.signal.reason === deadline)) {
        setError(unconfirmedSubmission);
      }
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setSending(false);
      }
    }
  }

  function exit() {
    clear();
    setStage("exited");
  }

  if (stage === "notice") return (
    <section ref={sessionContent} className="panel space-y-4" aria-labelledby="participant-notice">
      <p className="font-medium">{t("Anonymous")}</p>
      <h2 id="participant-notice" className="text-xl font-semibold">{t("Participant privacy notice")}</h2>
      <div className="space-y-1" id="assessment-overview">
        {estimatedTime && <p>{estimatedTime}</p>}
        <p>{items.some(({ when }) => when) ? t("The questions you see depend on your answers.")
          : items.length === 1 ? t("1 question") : t("{count} questions").replace("{count}", String(items.length))}</p>
      </div>
      <p lang={language} className="whitespace-pre-wrap break-words">{notice}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="button" aria-describedby="assessment-overview"
          onClick={() => { setAttemptKey(crypto.randomUUID()); setStage("questions"); }}>
          {t("I agree to take part")}
        </button>
        <button type="button" className="min-h-11 px-2 text-teal-900 underline" onClick={exit}>{t("Decline and exit")}</button>
      </div>
    </section>
  );

  if (stage !== "questions") return (
    <section ref={sessionContent} className="panel space-y-3">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold">
        {t(stage === "complete" ? "Your responses were submitted." : "You have left the wellbeing check.")}
      </h2>
      {error && <p role="alert">{t(error)}</p>}
      {feedback && <section aria-labelledby="session-feedback" className="space-y-3 border-t pt-3">
        <h3 id="session-feedback" className="text-lg font-semibold">{t("Private feedback")}</h3>
        <p>{t("This feedback is available only in this tab.")}</p>
        <dl className="space-y-3">
          <div>
            <dt className="font-semibold">{t("What you reported")}</dt>
            <dd><span className="block break-words" lang={language}>{feedback.measure}</span>
              {feedback.answered} / {feedback.total} {t("questions answered")}</dd>
          </div>
          <div>
            <dt className="font-semibold">{t("Calculation")}</dt>
            <dd>{feedback.score === null ? t("A score requires an answer to every question in this measure.")
              : `${feedback.score} / ${feedback.maximum}`}</dd>
          </div>
          {feedback.interpretation && <div>
            <dt className="font-semibold">{t("Interpretation")}</dt>
            <dd lang={language} className="break-words">{feedback.interpretation}</dd>
          </div>}
          <div>
            <dt className="font-semibold">{t("Optional next step")}</dt>
            <dd lang={language} className="break-words">{feedback.nextStep}</dd>
          </div>
        </dl>
        <button type="button" className="min-h-11 text-teal-900 underline" onClick={() => {
          setFeedback(null);
          heading.current?.focus();
        }}>{t("Clear feedback")}</button>
      </section>}
    </section>
  );

  return (
    <section ref={sessionContent} className="space-y-4" aria-labelledby="participant-questions">
      <div className="panel space-y-2">
        <h2 id="participant-questions" ref={heading} tabIndex={-1} className="text-xl font-semibold">{t("Wellbeing check questions")}</h2>
        {introduction && <p lang={language} className="whitespace-pre-wrap break-words">{introduction}</p>}
        <p>{t("Draft responses stay on this page until you submit. Leaving or refreshing the page clears the draft.")}</p>
        <button type="button" className="min-h-11 text-teal-900 underline" onClick={exit}>{t("Exit and clear this tab")}</button>
      </div>
      <form className="space-y-4" onSubmit={send}>
        {visible.map((item) => {
          const response = answers.get(item.code);
          const selected = response?.status === "answered" ? response.optionCodes : [];
          const invalid = unanswered === item.code && !response;
          const descriptionId = `question-${item.code}-instructions`;
          const errorId = `question-${item.code}-error`;
          return (
            <fieldset key={item.code} ref={invalid ? unansweredGroup : undefined} tabIndex={invalid ? -1 : undefined}
              disabled={Boolean(pendingBody)} aria-invalid={invalid || undefined}
              aria-describedby={invalid ? `${errorId} ${descriptionId}` : descriptionId}
              className="panel min-w-0 space-y-2 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-teal-700">
              <legend className="max-w-full break-words font-semibold" lang={language}>{item.prompt}</legend>
              {invalid && <p id={errorId} className="text-sm font-semibold">{t(item.allowedNonAnswers.length
                ? "Answer this question or choose an available skip option." : "Choose an answer for this question.")}</p>}
              <p id={descriptionId} className="muted">{t(item.required ? "Required question" : "Optional question")}
                {item.maxSelections > 1 && <> · {t("Maximum selections")} {item.maxSelections}</>}
              </p>
              {item.options.map(({ code, label }) => {
                const checked = selected.includes(code);
                return <label key={code} className="flex min-h-11 items-center gap-3 break-words rounded-lg border px-3 py-2 focus-within:outline focus-within:outline-2 focus-within:outline-teal-700">
                  <input name={item.code} type={item.maxSelections === 1 ? "radio" : "checkbox"} checked={checked}
                    disabled={!checked && item.maxSelections > 1 && selected.length >= item.maxSelections}
                    onChange={() => {
                      const values = item.maxSelections === 1 ? [code] : checked ? selected.filter((value) => value !== code) : [...selected, code];
                      update(item, values.length ? { status: "answered", optionCodes: values } : undefined);
                    }} />
                  <span lang={language} className="min-w-0">{label}</span>
                </label>;
              })}
              {item.allowedNonAnswers.map((status) => <button key={status} type="button" aria-pressed={response?.status === status}
                className="mr-2 min-h-11 rounded-lg border px-3 text-sm aria-pressed:border-teal-800 aria-pressed:bg-teal-100"
                onClick={() => update(item, { status })}>{t(nonAnswers[status])}</button>)}
              {!item.required && response && <button type="button" className="min-h-11 px-2 text-sm text-teal-900 underline" onClick={() => update(item)}>
                {t("Clear this answer")}
              </button>}
            </fieldset>
          );
        })}
        {error && <p className="panel" role="alert">{t(error)}</p>}
        <p role="status" className={sending ? "muted" : "sr-only"}>{sending && t("Submitting responses")}</p>
        <button className="button aria-disabled:opacity-60" aria-disabled={sending || undefined}>
          {t(pendingBody && !sending ? "Try again" : "Submit responses")}
        </button>
      </form>
    </section>
  );
}
