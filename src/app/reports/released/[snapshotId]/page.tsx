import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { releasedReport, reportId } from "../../rsu-report-data";
import { RsuReportTables } from "../../rsu-report-tables";
import { actionWorkspace, draftPath } from "../../actions/action-data";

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
  const actionReply = report && tenantId.success
    ? await supabase.rpc("sweep_list_rsu_action_workspace", { p_tenant: tenantId.data }) : null;
  const actions = actionReply && !actionReply.error ? actionWorkspace.safeParse(actionReply.data) : null;
  const findings = actions?.success ? actions.data.findings.filter((finding) => finding.snapshotId === snapshotId) : [];
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });
  const collection = report?.collection;

  return (
    <WorkspaceShell title={t("Released RSU report")}>
      <a className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline"
        href={tenantId.success ? `/reports?tenant=${tenantId.data}` : "/reports"}>{t("Return to reports")}</a>
      {report ? (
        <div className="space-y-5">
          <section className="panel space-y-3" aria-labelledby="released-report-title">
            <h2 id="released-report-title" className="text-xl font-semibold">{tenantName(membership?.sweep_tenants)}</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              {collection && <>
                <div><dt className="font-medium">{t("Collection dates")}</dt><dd>
                  <time dateTime={collection.openedOn}>{date.format(new Date(collection.openedOn))}</time> –{" "}
                  <time dateTime={collection.closedOn}>{date.format(new Date(collection.closedOn))}</time>
                </dd></div>
                <div><dt className="font-medium">{t("Population version")}</dt><dd className="break-words">{collection.populationVersion}</dd></div>
              </>}
              <div><dt className="font-medium">{t("Saved revision")}</dt><dd>{report.reviewRevision}</dd></div>
              <div><dt className="font-medium">{t("Questionnaire version")}</dt><dd className="break-all">{report.questionnaireVersion}</dd></div>
              <div><dt className="font-medium">{t("Reporting policy")}</dt><dd className="break-all">{report.policyVersion}</dd></div>
              <div><dt className="font-medium">{t("Released on")}</dt><dd><time dateTime={report.releasedAt}>{date.format(new Date(report.releasedAt))}</time></dd></div>
            </dl>
          </section>
          <RsuReportTables body={report.body} groupLabels={report.groupLabels} locale={locale} t={t} />
          {tenantId.success && findings.length > 0 && (
            <section className="panel space-y-3" aria-labelledby="released-programme-findings">
              <h2 id="released-programme-findings" className="text-xl font-semibold">{t("Released findings")}</h2>
              <ul className="divide-y">
                {findings.map((finding) => (
                  <li className="flex flex-wrap items-center justify-between gap-x-4 py-2" key={finding.code}>
                    <span className="break-words">{finding.group} · {finding.measure}</span>
                    <a className="inline-flex min-h-11 items-center text-teal-800 underline" href={draftPath({ tenant: tenantId.data, snapshot: finding.snapshotId, finding: finding.code }, true)}>
                      {t("Build a Programme")}<span className="sr-only"> · {finding.group} · {finding.measure}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : <p className="panel">{t("This released report is unavailable.")}</p>}
    </WorkspaceShell>
  );
}
