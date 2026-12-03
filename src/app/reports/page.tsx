import Link from "next/link";
import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/workspace-shell";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { serverLocale } from "@/lib/server-locale";
import { releasedReportIndex, reportId, reportIndex } from "./rsu-report-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ tenant?: string }> }) {
  const { tenant } = await searchParams;
  const [{ supabase, memberships, membership }, { locale, t }] = await Promise.all([
    workspaceContext(tenant), serverLocale(),
  ]);
  const selected = membership && (tenant !== undefined || memberships.length === 1) ? membership : null;
  const tenantId = reportId.safeParse(selected?.tenant_id);
  const [candidates, released] = tenantId.success ? await Promise.all([
    supabase.rpc("sweep_list_rsu_report_candidates", { p_tenant: tenantId.data }),
    supabase.rpc("sweep_list_rsu_distributed_reports", { p_tenant: tenantId.data }),
  ]) : [null, null];
  const index = candidates && !candidates.error ? reportIndex.safeParse(candidates.data) : null;
  const releases = released && !released.error ? releasedReportIndex.safeParse(released.data) : null;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });
  return (
    <WorkspaceShell title={t("Reports")}>
      {memberships.length > 1 && (
        <form method="get" className="panel max-w-2xl space-y-3">
          <div>
            <label htmlFor="report-organization" className="block font-medium">{t("Organization")}</label>
            <select id="report-organization" className="field" name="tenant" required defaultValue={selected?.tenant_id ?? ""}>
              <option value="" disabled>{t("Choose an organization")}</option>
              {memberships.map((item) => <option key={item.tenant_id} value={item.tenant_id}>{tenantName(item.sweep_tenants)}</option>)}
            </select>
          </div>
          <button className="button">{t("View reports")}</button>
        </form>
      )}
      {releases?.success && releases.data.length > 0 && tenantId.success ? (
        <section className="panel mt-5 max-w-2xl" aria-labelledby="released-report-index">
          <h2 id="released-report-index" className="text-xl font-semibold">{t("Released reports")}</h2>
          <p className="muted mt-1">{tenantName(selected?.sweep_tenants)}</p>
          <ul className="mt-3 divide-y">
            {releases.data.map((item) => (
              <li key={item.snapshotId} className="py-2">
                <a className="inline-flex min-h-11 flex-wrap items-center gap-x-2 text-teal-800 underline"
                  href={`/reports/released/${item.snapshotId}?tenant=${tenantId.data}`}>
                  <span>{t("Saved revision")} {item.reviewRevision}</span>
                  <span>{t("Released on")} <time dateTime={item.releasedAt}>{date.format(new Date(item.releasedAt))}</time></span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : (selected || memberships.length <= 1) && (
        <section className="panel mt-5 max-w-2xl space-y-3">
          <h2 className="text-xl font-semibold">{t("No released reports are available to you.")}</h2>
          <Link href="/dashboard" className="button">{t("Return to my space")}</Link>
        </section>
      )}
      {tenantId.success && (
        <a className="mt-5 inline-flex min-h-11 items-center text-teal-800 underline" href={`/reports/actions?tenant=${tenantId.data}`}>{t("RSU actions")}</a>
      )}
      {index?.success && index.data.length > 0 && tenantId.success && (
        <section className="panel mt-5 max-w-2xl" aria-labelledby="report-review-index">
          <h2 id="report-review-index" className="text-xl font-semibold">{t("Recent report review copies")}</h2>
          <p className="muted mt-1">{tenantName(selected?.sweep_tenants)}</p>
          <ul className="mt-3 divide-y">
            {index.data.map((item) => (
              <li key={item.snapshot_id} className="py-2">
                <a className="inline-flex min-h-11 flex-wrap items-center gap-x-2 text-teal-800 underline"
                  href={`/reports/rsu/${item.snapshot_id}?tenant=${tenantId.data}`}>
                  <span>{t("Saved revision")} {item.review_revision}</span>
                  <time dateTime={item.created_at}>{date.format(new Date(item.created_at))}</time>
                  <span>{t("Reporting policy")} {item.policy_version}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </WorkspaceShell>
  );
}
