import type { prepareRsuHostQuestionnaire } from "@/domain/assessment/rsu-host-questionnaire";
import type { uiText } from "@/lib/ui-copy";

type Preview = NonNullable<ReturnType<typeof prepareRsuHostQuestionnaire>>;

const nonAnswerLabel = {
  skipped: "Skip this question",
  not_applicable: "Not applicable",
  prefer_not_to_answer: "Prefer not to answer",
} as const;

export function QuestionnairePreview({ preview, t }: { preview: Preview; t: ReturnType<typeof uiText> }) {
  const { items, language, introduction, attribution, sessionFeedback, invalidFeedback } = preview;
  const byCode = new Map(items.map((item) => [item.code, item]));
  const feedback = sessionFeedback?.configuration;
  const pointsByItem = new Map(feedback?.items.map((item) => [item.code, new Map(item.options.map((option) => [option.code, option.points]))]));

  return (
    <details className="rounded-lg border p-3">
      <summary className="min-h-11 cursor-pointer py-2 font-medium text-teal-900">{t("Questionnaire and feedback preview")}</summary>
      <div className="space-y-5 pb-2 pt-2">
        {introduction && <p lang={language} className="whitespace-pre-wrap break-words">{introduction}</p>}
        {attribution && <p lang={language} className="muted whitespace-pre-wrap break-words">{attribution}</p>}
        <ol className="list-decimal space-y-4 pl-5">
          {items.map((item) => {
            const trigger = item.when ? byCode.get(item.when.itemCode) : undefined;
            const choices = trigger?.options.filter((option) => item.when?.anyOf.includes(option.code));
            const points = pointsByItem.get(item.code);
            return (
              <li key={item.code} className="space-y-1 break-words">
                <p lang={language} className="font-semibold">{item.prompt}</p>
                <p>{t(item.required ? "Required question" : "Optional question")}
                  {item.maxSelections > 1 && <> · {t("Maximum selections")} {item.maxSelections}</>}
                </p>
                {trigger && <div>
                  <p>{t("Shown after a matching answer")}</p>
                  <p lang={language}>{trigger.prompt} · {choices?.map(({ label }) => label).join(" / ")}</p>
                </div>}
                <ul className="list-disc pl-5">
                  {item.options.map(({ code, label }) => <li key={code}>
                    <span lang={language}>{label}</span>{points && <> · {t("Points")} {points.get(code)}</>}
                  </li>)}
                  {item.allowedNonAnswers.map((status) => <li key={status}>{t(nonAnswerLabel[status])}</li>)}
                </ul>
              </li>
            );
          })}
        </ol>
        <section aria-labelledby="preview-feedback" className="space-y-2 border-t pt-4">
          <h3 id="preview-feedback" className="font-semibold">{t("Private feedback")}</h3>
          {feedback ? <>
            <p lang={language} className="break-words font-medium">{feedback.measure}</p>
            <p>{t("The score adds the points shown above and applies this multiplier.")} <strong>× {feedback.multiplier}</strong></p>
            <p>{t("A score requires an answer to every question in this measure.")}</p>
            <dl className="space-y-2">
              <div><dt className="font-medium">{t("Interpretation")}</dt><dd lang={language} className="break-words">{feedback.interpretation}</dd></div>
              <div><dt className="font-medium">{t("Optional next step")}</dt><dd lang={language} className="break-words">{feedback.nextStep}</dd></div>
            </dl>
          </> : <p>{t(invalidFeedback ? "The attached feedback rules could not be validated." : "Participants receive a submission confirmation.")}</p>}
        </section>
      </div>
    </details>
  );
}
