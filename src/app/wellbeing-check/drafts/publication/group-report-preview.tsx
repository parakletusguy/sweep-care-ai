import { scenarios } from "@/app/organisation-entry-copy";
import { CountTable, type ReportCountCell } from "@/app/reports/rsu-report-tables";
import { prepareRsuWaveDisclosureCandidate, type RsuWaveObservation } from "@/domain/analytics/rsu-disclosure-candidate";
import type { prepareRsuHostQuestionnaire } from "@/domain/assessment/rsu-host-questionnaire";
import type { Locale } from "@/lib/locale";
import type { uiText } from "@/lib/ui-copy";

type Preview = NonNullable<ReturnType<typeof prepareRsuHostQuestionnaire>>;

export function GroupReportPreview({ scenario, preview, locale, t }: {
  scenario: string; preview: Preview; locale: Locale; t: ReturnType<typeof uiText>;
}) {
  const minimum = 15;
  const question = preview.items.find((item) => !item.when && item.maxSelections === 1
    && item.options.length >= 2 && item.options.length <= 6);
  const options = question?.options ?? [];
  const choices = options.length || 2;
  const metricCode = question?.code;
  const groups = [
    { code: "A", answered: choices * 20, omitted: 20 },
    { code: "B", answered: choices * 2, omitted: 0 },
    { code: "C", answered: choices * 20, omitted: 0 },
  ];
  // Use only fabricated observations. The smaller group and its complement
  // demonstrate why a report can withhold more than one group.
  const observations = groups.flatMap(({ code, answered, omitted }) =>
    Array.from({ length: answered + omitted }, (_, index): RsuWaveObservation => {
      const option = index < answered ? options[index % choices] : undefined;
      return {
        facultyCode: code,
        validMetricCodes: metricCode && option ? [metricCode] : [],
        metricCategories: metricCode && option ? [{ metricCode, categoryCode: option.code }] : [],
      };
    }));
  const model = prepareRsuWaveDisclosureCandidate(observations, {
    minimumValidSubmissions: minimum,
    faculties: groups.map(({ code }) => ({ code, departmentCodes: [] })),
    metricCodes: metricCode ? [metricCode] : [],
    distributions: metricCode ? [{ metricCode, categoryCodes: options.map(({ code }) => code) }] : [],
  });
  const reportTables = {
    locale, t,
    labelFor: (cell: ReportCountCell) =>
      cell.scope === "faculty" ? `${t("Example group")} ${cell.facultyCode}` : t("All groups"),
  };
  const displayScope = (cell: ReportCountCell) => cell.scope === "rsu" || cell.scope === "faculty";
  const exampleType = scenarios.find(({ id }) => id === scenario)?.tool[locale];

  return (
    <details className="rounded-lg border p-3">
      <summary className="min-h-11 cursor-pointer py-2 font-medium text-teal-900">{t("Group report preview")}</summary>
      <div className="space-y-4 pb-2 pt-2" role="region" aria-label={t("Fictional group report example")}>
        {exampleType && <p className="font-medium">{exampleType}</p>}
        <p>{t("These example counts use fictional submissions and the RSU pilot minimum of {minimum} valid submissions.")
          .replace("{minimum}", new Intl.NumberFormat(locale).format(minimum))}</p>
        <p>{t("Counts may be withheld when they could reveal a small group. Real results require a disclosure review.")}</p>
        <CountTable {...reportTables} title={t("Submission counts")} headings={[t("Submissions")]}
          cells={model.submissionCounts.filter(displayScope)} />
        {question && <>
          <p lang={preview.language} className="font-medium">{question.prompt}</p>
          <CountTable {...reportTables} title={t("Valid submissions")} headings={[t("Submissions")]}
            cells={model.metricCounts[0].cells.filter(displayScope)} />
          <CountTable {...reportTables} title={t("Response distribution")} headingLanguage={preview.language}
            headings={options.map(({ label }) => label)} cells={model.metricDistributions[0].cells.filter(displayScope)} />
        </>}
      </div>
    </details>
  );
}
