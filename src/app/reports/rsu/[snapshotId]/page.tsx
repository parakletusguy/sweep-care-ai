import type { Metadata } from "next";
import type { z } from "zod";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import type { uiText } from "@/lib/ui-copy";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { disclosureStatus, reportId, reportSnapshot, sponsorStatus } from "../../rsu-report-data";
import { DisclosureReview } from "./disclosure-review";
import { SponsorSignoff } from "./sponsor-signoff";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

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

export default async function RsuReportReviewPage({ params, searchParams }: {
  params: Promise<{ snapshotId: string }>;
  searchParams: Promise<{ tenant?: string; decision?: string; signoff?: string }>;
}) {
  const [{ snapshotId }, { tenant, decision, signoff }] = await Promise.all([params, searchParams]);
  const [{ supabase, membership }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const tenantId = reportId.safeParse(tenant);
  const snapshot = reportId.safeParse(snapshotId);
  const [reply, decisionReply, sponsorReply] = tenantId.success && snapshot.success && membership?.tenant_id === tenantId.data
    ? await Promise.all([
        supabase.rpc("sweep_read_rsu_report_candidate", { p_tenant: tenantId.data, p_snapshot: snapshot.data }),
        supabase.rpc("sweep_rsu_disclosure_status", { p_tenant: tenantId.data, p_snapshot: snapshot.data }),
        supabase.rpc("sweep_rsu_sponsor_status", { p_tenant: tenantId.data, p_snapshot: snapshot.data }),
      ])
    : [null, null, null];
  const parsed = reply && !reply.error ? reportSnapshot.safeParse(reply.data) : null;
  const data = parsed?.success && parsed.data.snapshotId === snapshotId && tenantId.success
    ? { ...parsed.data, tenantId: tenantId.data } : null;
  const status = disclosureStatus.safeParse(decisionReply?.error ? null : decisionReply?.data);
  const sponsor = sponsorStatus.safeParse(sponsorReply?.error ? null : sponsorReply?.data);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });

  return (
    <WorkspaceShell title={t("RSU report review")}>
      <a className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline"
        href={tenantId.success ? `/reports?tenant=${tenantId.data}` : "/reports"}>{t("Return to reports")}</a>
      {data ? (
        <div className="space-y-5">
          <section className="panel space-y-3" aria-labelledby="report-review-status">
            <h2 id="report-review-status" className="text-xl font-semibold">{t(sponsor.success && sponsor.data.hasCurrentApprovals
              ? "Disclosure review complete" : "Disclosure review required")}</h2>
            <p className="font-medium">{tenantName(membership?.sweep_tenants)}</p>
            <p>{t("Review these aggregate counts before any release. Withheld cells have no displayed count.")}</p>
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="font-medium">{t("Saved revision")}</dt><dd>{data.reviewRevision}</dd></div>
              <div><dt className="font-medium">{t("Notice version")}</dt><dd className="break-all">{data.noticeVersion}</dd></div>
              <div><dt className="font-medium">{t("Questionnaire version")}</dt><dd className="break-all">{data.questionnaireVersion}</dd></div>
              <div><dt className="font-medium">{t("Reporting policy")}</dt><dd className="break-all">{data.policyVersion}</dd></div>
              <div><dt className="font-medium">{t("Saved on")}</dt>
                <dd><time dateTime={data.createdAt}>{date.format(new Date(data.createdAt))}</time></dd>
              </div>
            </dl>
          </section>
          <CountTable title={t("Submission counts")} headings={[t("Submissions")]} cells={data.body.submissionCounts} t={t} locale={locale} />
          {data.body.metricCounts.map(({ metricCode, cells }) => (
            <CountTable key={metricCode} title={`${t("Valid submissions")} · ${metricCode}`}
              headings={[t("Submissions")]} cells={cells} t={t} locale={locale} />
          ))}
          {data.body.metricDistributions.map(({ metricCode, categoryCodes, cells }) => (
            <CountTable key={metricCode} title={`${t("Response distribution")} · ${metricCode}`}
              headings={categoryCodes} cells={cells} t={t} locale={locale} />
          ))}
          <DisclosureReview status={status.success ? status.data : null} tenantId={data.tenantId}
            snapshotId={data.snapshotId} result={decision} t={t} />
          <SponsorSignoff status={sponsor.success ? sponsor.data : null} tenantId={data.tenantId}
            snapshotId={data.snapshotId} result={signoff} locale={locale} t={t} />
        </div>
      ) : <p className="panel">{t("This report review copy is unavailable.")}</p>}
    </WorkspaceShell>
  );
}
