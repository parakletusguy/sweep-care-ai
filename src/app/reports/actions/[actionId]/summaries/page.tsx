import type { Metadata } from "next";
import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { workspaceContext } from "@/lib/workspace";
import { programmeSummaryLabels, summaryList, summaryPath } from "../../../programme-summaries/summary-data";
import { actionReference, detailPath } from "../../action-data";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ActionSummariesPage({ params, searchParams }: {
  params: Promise<{ actionId: string }>; searchParams: Promise<{ tenant?: string }>;
}) {
  const [{ actionId }, { tenant }] = await Promise.all([params, searchParams]);
  const reference = actionReference.safeParse({ tenant, action: actionId });
  const [{ supabase, membership }, { t, locale }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const reply = reference.success && membership?.tenant_id === reference.data.tenant ? await supabase.rpc("sweep_rsu_programme_summary_list", {
    p_tenant: reference.data.tenant, p_action: actionId,
  }) : null;
  const summaries = summaryList.safeParse(reply?.error ? null : reply?.data);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });
  const linkClass = "inline-flex min-h-11 items-center text-teal-800 underline";
  return (
    <WorkspaceShell title={t("Programme summaries")} supportTenant={membership?.tenant_id}>
      <Link className={`mb-4 ${linkClass}`} href={reference.success ? detailPath(reference.data) : "/reports/actions"}>{t("Return to programme")}</Link>
      {reference.success && summaries.success ? (
        <section className="panel max-w-3xl space-y-3">
          {summaries.data.length ? <ul className="divide-y">
            {summaries.data.map((summary) => <li key={summary.id} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
              <Link className={linkClass} href={summaryPath(reference.data.tenant, summary.id)}>{t(programmeSummaryLabels[summary.audience])}</Link>
              <p className="text-sm">{t(summary.withdrawn ? "Withdrawn" : summary.released ? "Released" : summary.prepared ? "Awaiting review" : "Ready to prepare")}
                {" · "}{t("Access expires on")} <time dateTime={summary.expiresAt}>{date.format(new Date(summary.expiresAt))}</time></p>
            </li>)}
          </ul> : <p>{t("No recipient list has been registered for this programme.")}</p>}
        </section>
      ) : <p className="panel">{t("Programme summaries are unavailable.")}</p>}
    </WorkspaceShell>
  );
}
