import type { z } from "zod";
import type { uiText } from "@/lib/ui-copy";
import type { reportSnapshot } from "./rsu-report-data";

type Snapshot = z.infer<typeof reportSnapshot>;
type Cell = Snapshot["body"]["submissionCounts"][number] | Snapshot["body"]["metricDistributions"][number]["cells"][number];
type Translator = ReturnType<typeof uiText>;

function scopeLabel(cell: Cell, t: Translator) {
  switch (cell.scope) {
    case "rsu": return t("RSU-wide");
    case "faculty": return `${t("Faculty")} · ${cell.facultyCode}`;
    case "department": return `${t("Department")} · ${cell.facultyCode} / ${cell.departmentCode}`;
    case "staff-category": return t(cell.staffCategory === "academic" ? "Academic staff" : "Non-academic staff");
  }
}

function CountTable({ title, headings, cells, t, locale }: {
  title: string; headings: readonly string[]; cells: readonly Cell[]; t: Translator; locale: string;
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
            {headings.map((label) => <th key={label} scope="col" className="px-3 py-2 text-right">{label}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y">
          {cells.map((cell) => {
            const label = scopeLabel(cell, t);
            const values = "counts" in cell ? cell.counts : cell.validSubmissions === null ? null : [cell.validSubmissions];
            return (
              <tr key={label}>
                <th scope="row" className="px-3 py-2 font-medium">{label}</th>
                {values === null ? (
                  <td className="px-3 py-2 text-right text-slate-600" colSpan={headings.length}>{t("Withheld")}</td>
                ) : values.map((value, index) => (
                  <td key={headings[index]} className="px-3 py-2 text-right tabular-nums">{integer.format(value)}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function RsuReportTables({ body, locale, t }: { body: Snapshot["body"]; locale: string; t: Translator }) {
  return (
    <>
      <CountTable title={t("Submission counts")} headings={[t("Submissions")]} cells={body.submissionCounts} t={t} locale={locale} />
      {body.metricCounts.map(({ metricCode, cells }) => (
        <CountTable key={metricCode} title={`${t("Valid submissions")} · ${metricCode}`}
          headings={[t("Submissions")]} cells={cells} t={t} locale={locale} />
      ))}
      {body.metricDistributions.map(({ metricCode, categoryCodes, cells }) => (
        <CountTable key={metricCode} title={`${t("Response distribution")} · ${metricCode}`}
          headings={categoryCodes} cells={cells} t={t} locale={locale} />
      ))}
    </>
  );
}
