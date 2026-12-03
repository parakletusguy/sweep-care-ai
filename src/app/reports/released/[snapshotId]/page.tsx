import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { releasedReport, reportId } from "../../rsu-report-data";
import { RsuReportTables } from "../../rsu-report-tables";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function RsuReleasedReportPage({ params, searchParams }: {
  params: Promise<{ snapshotId: string }>; searchParams: Promise<{ tenant?: string }>;
}) {
  const [{ snapshotId }, { tenant }] = await Promise.all([params, searchParams]);
  const [{ supabase, membership }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const tenantId = reportId.safeParse(tenant);
  const snapshot = reportId.safeParse(snapshotId);
  const reply = tenantId.success && snapshot.success && membership?.tenant_id === tenantId.data
    ? await supabase.rpc("sweep_read_rsu_distributed_report", { p_tenant: tenantId.data, p_snapshot: snapshot.data }) : null;
  const parsed = reply && !reply.error ? releasedReport.safeParse(reply.data) : null;
  const report = parsed?.success && parsed.data.snapshotId === snapshotId ? parsed.data : null;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });

  return (
    <WorkspaceShell title={t("Released RSU report")}>
      <a className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline"
        href={tenantId.success ? `/reports?tenant=${tenantId.data}` : "/reports"}>{t("Return to reports")}</a>
      {report ? (
        <div className="space-y-5">
          <section className="panel space-y-3" aria-labelledby="released-report-title">
            <h2 id="released-report-title" className="text-xl font-semibold">{tenantName(membership?.sweep_tenants)}</h2>
            <p>{t("Counts refer to valid submissions. Withheld cells have no displayed count.")}</p>
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="font-medium">{t("Saved revision")}</dt><dd>{report.reviewRevision}</dd></div>
              <div><dt className="font-medium">{t("Questionnaire version")}</dt><dd className="break-all">{report.questionnaireVersion}</dd></div>
              <div><dt className="font-medium">{t("Reporting policy")}</dt><dd className="break-all">{report.policyVersion}</dd></div>
              <div><dt className="font-medium">{t("Released on")}</dt><dd><time dateTime={report.releasedAt}>{date.format(new Date(report.releasedAt))}</time></dd></div>
            </dl>
          </section>
          <RsuReportTables body={report.body} locale={locale} t={t} />
        </div>
      ) : <p className="panel">{t("This released report is unavailable.")}</p>}
    </WorkspaceShell>
  );
}
