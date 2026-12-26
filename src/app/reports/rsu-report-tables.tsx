import type { z } from "zod";
import type { uiText } from "@/lib/ui-copy";
import type { reportSnapshot } from "./rsu-report-data";

type Snapshot = z.infer<typeof reportSnapshot>;
export type ReportCountCell = Snapshot["body"]["submissionCounts"][number] | Snapshot["body"]["metricDistributions"][number]["cells"][number];
type Translator = ReturnType<typeof uiText>;

function scopeLabel(cell: ReportCountCell, t: Translator, labels?: ReadonlyMap<string, string>) {
  switch (cell.scope) {
    case "rsu": return t("RSU-wide");
    case "faculty": return `${t("Faculty")} · ${labels?.get(cell.facultyCode) ?? cell.facultyCode}`;
    case "department": return `${t("Department")} · ${labels?.get(cell.facultyCode) ?? cell.facultyCode} / ${
      labels?.get(`${cell.facultyCode}/${cell.departmentCode}`) ?? cell.departmentCode}`;
    case "staff-category": return t(cell.staffCategory === "academic" ? "Academic staff" : "Non-academic staff");
  }
}

export function CountTable({ title, headings, cells, t, locale, labelFor = scopeLabel, headingLanguage }: {
  title: string; headings: readonly string[]; cells: readonly ReportCountCell[]; t: Translator; locale: string;
  labelFor?: (cell: ReportCountCell, t: Translator) => string; headingLanguage?: string;
}) {
  const integer = new Intl.NumberFormat(locale);
  return (
    <div className="overflow-x-auto rounded-lg border focus-visible:outline focus-visible:outline-2"
      tabIndex={0} role="region" aria-label={title}>
      <table className="w-full text-left text-sm">
        <caption className="px-3 py-3 text-left text-base font-semibold">{title}</caption>
        <thead className="bg-slate-50">
          <tr>
            <th scope="col" className="px-3 py-2">{t("Group")}</th>
            {headings.map((label, index) => <th key={index} scope="col" lang={headingLanguage} className="px-3 py-2 text-right">{label}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y">
          {cells.map((cell) => {
            const label = labelFor(cell, t);
            const values = "counts" in cell ? cell.counts : cell.validSubmissions === null ? null : [cell.validSubmissions];
            return (
              <tr key={scopeLabel(cell, t)}>
                <th scope="row" className="px-3 py-2 font-medium">{label}</th>
                {values === null ? (
                  <td className="px-3 py-2 text-right text-slate-600" colSpan={headings.length}>{t("Withheld")}</td>
                ) : values.map((value, index) => (
                  <td key={index} className="px-3 py-2 text-right tabular-nums">{integer.format(value)}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function RsuReportTables({ body, groupLabels = [], locale, t }: {
  body: Snapshot["body"]; groupLabels?: Snapshot["groupLabels"]; locale: string; t: Translator;
}) {
  const integer = new Intl.NumberFormat(locale);
  const labels = new Map(groupLabels.map((group) => [
    group.scope === "faculty" ? group.facultyCode : `${group.facultyCode}/${group.departmentCode}`, group.label,
  ]));
  const labelFor = (cell: ReportCountCell, translate: Translator) => scopeLabel(cell, translate, labels);
  return (
    <>
      <section className="panel space-y-2" aria-labelledby="rsu-report-counts-context">
        <h2 id="rsu-report-counts-context" className="text-lg font-semibold">{t("How to read these counts")}</h2>
        <p>{t("Submission counts include all accepted submissions and can include repeat attempts. Each measure shows its own count of valid submissions.")}</p>
        <p>{t("A submission outside a measure’s valid base may be incomplete or ineligible for that measure. Withheld cells have no displayed count.")}</p>
        <dl><div><dt className="font-medium">{t("Unique staff coverage")}</dt><dd>{t("No approved denominator or method")}</dd></div></dl>
      </section>
      <CountTable title={t("Submission counts")} headings={[t("Submissions")]} cells={body.submissionCounts} t={t} locale={locale} labelFor={labelFor} />
      {body.metricCounts.map(({ metricCode, cells }) => (
        <CountTable key={metricCode} title={`${t("Valid submissions")} · ${metricCode}`}
          headings={[t("Submissions")]} cells={cells} t={t} locale={locale} labelFor={labelFor} />
      ))}
      {body.metricDistributions.map(({ metricCode, categoryCodes, cells }) => {
        const ranges = categoryCodes.map((code) => /^score-(\d+)-to-(\d+)$/.exec(code));
        const scores = ranges.every((range) => range !== null);
        const headings = scores ? ranges.map(([, minimum, maximum]) =>
          `${integer.format(Number(minimum))}–${integer.format(Number(maximum))}`) : categoryCodes;
        return <CountTable key={metricCode} title={`${t(scores ? "Score distribution" : "Response distribution")} · ${metricCode}`}
          headings={headings} cells={cells} t={t} locale={locale} labelFor={labelFor} />;
      })}
    </>
  );
}
