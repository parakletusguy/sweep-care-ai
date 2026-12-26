import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { disclosureStatus, distributionReviewPath, releaseManifestIndex, reportId, reportSnapshot, sponsorStatus } from "../../rsu-report-data";
import { RsuReportTables } from "../../rsu-report-tables";
import { DisclosureReview } from "./disclosure-review";
import { SponsorSignoff } from "./sponsor-signoff";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function RsuReportReviewPage({ params, searchParams }: {
  params: Promise<{ snapshotId: string }>;
  searchParams: Promise<{ tenant?: string; decision?: string; signoff?: string }>;
}) {
  const [{ snapshotId }, { tenant, decision, signoff }] = await Promise.all([params, searchParams]);
  const [{ supabase, membership }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const tenantId = reportId.safeParse(tenant);
  const snapshot = reportId.safeParse(snapshotId);
  const [reply, decisionReply, sponsorReply, manifestReply] = tenantId.success && snapshot.success && membership?.tenant_id === tenantId.data
    ? await Promise.all([
        supabase.rpc("sweep_read_rsu_report_candidate", { p_tenant: tenantId.data, p_snapshot: snapshot.data }),
        supabase.rpc("sweep_rsu_disclosure_status", { p_tenant: tenantId.data, p_snapshot: snapshot.data }),
        supabase.rpc("sweep_rsu_sponsor_status", { p_tenant: tenantId.data, p_snapshot: snapshot.data }),
        supabase.rpc("sweep_list_rsu_release_manifests", { p_tenant: tenantId.data, p_snapshot: snapshot.data }),
      ])
    : [null, null, null, null];
  const parsed = reply && !reply.error ? reportSnapshot.safeParse(reply.data) : null;
  const data = parsed?.success && parsed.data.snapshotId === snapshotId && tenantId.success
    ? { ...parsed.data, tenantId: tenantId.data } : null;
  const status = disclosureStatus.safeParse(decisionReply?.error ? null : decisionReply?.data);
  const sponsor = sponsorStatus.safeParse(sponsorReply?.error ? null : sponsorReply?.data);
  const manifests = releaseManifestIndex.safeParse(manifestReply?.error ? null : manifestReply?.data);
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
          <RsuReportTables body={data.body} groupLabels={data.groupLabels} locale={locale} t={t} />
          <DisclosureReview status={status.success ? status.data : null} tenantId={data.tenantId}
            snapshotId={data.snapshotId} result={decision} t={t} />
          <SponsorSignoff status={sponsor.success ? sponsor.data : null} tenantId={data.tenantId}
            snapshotId={data.snapshotId} result={signoff} locale={locale} t={t} />
          {manifests.success && manifests.data.length > 0 && (
            <section className="panel space-y-3" aria-labelledby="distribution-review-title">
              <h2 id="distribution-review-title" className="text-xl font-semibold">{t("Report distribution review")}</h2>
              <ul className="divide-y">
                {manifests.data.map(({ id, expiresAt }) => (
                  <li key={id} className="py-2">
                    <a className="inline-flex min-h-11 flex-wrap items-center gap-x-2 text-teal-800 underline" href={distributionReviewPath({ tenant: data.tenantId, snapshot: data.snapshotId, manifest: id })}>
                      <span>{t("Review release details")} · {id.slice(0, 8)}</span>
                      <span>{t("Access expires on")} <time dateTime={expiresAt}>{date.format(new Date(expiresAt))}</time></span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : <p className="panel">{t("This report review copy is unavailable.")}</p>}
    </WorkspaceShell>
  );
}
