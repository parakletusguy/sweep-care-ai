import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { reportId } from "../rsu-report-data";
import { actionStates, actionWorkspace, detailPath, draftPath } from "./action-data";
import { followUpPath, reviewQueue } from "./follow-up-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function RsuActionWorkspace({ searchParams }: { searchParams: Promise<{ tenant?: string }> }) {
  const { tenant } = await searchParams;
  const [{ supabase, memberships, membership }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const selected = membership && (tenant || memberships.length === 1) ? membership : null;
  const tenantId = reportId.safeParse(selected?.tenant_id);
  const [reply, reviewReply] = tenantId.success ? await Promise.all([
    supabase.rpc("sweep_list_rsu_action_workspace", { p_tenant: tenantId.data }),
    supabase.rpc("sweep_list_rsu_follow_up_reviews", { p_tenant: tenantId.data }),
  ]) : [null, null];
  const workspace = reply && !reply.error ? actionWorkspace.safeParse(reply.data) : null;
  const reviews = reviewReply && !reviewReply.error ? reviewQueue.safeParse(reviewReply.data) : null;
  const reportsPath = tenantId.success ? `/reports?tenant=${tenantId.data}` : "/reports";
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });

  return (
    <WorkspaceShell title={t("RSU actions")}>
      <a className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline" href={reportsPath}>{t("Return to reports")}</a>
      {memberships.length > 1 && (
        <form method="get" className="panel mb-5 max-w-xl space-y-3">
          <label htmlFor="action-organization" className="block font-medium">{t("Organization")}</label>
          <select id="action-organization" className="field" name="tenant" required defaultValue={selected?.tenant_id ?? ""}>
            <option value="" disabled>{t("Choose an organization")}</option>
            {memberships.map((item) => <option key={item.tenant_id} value={item.tenant_id}>{tenantName(item.sweep_tenants)}</option>)}
          </select>
          <button className="button">{t("View actions")}</button>
        </form>
      )}
      {workspace?.success && tenantId.success ? (
        <div className="space-y-5">
          {reviews?.success && reviews.data.length > 0 && (
            <section className="panel space-y-3" aria-labelledby="follow-up-queue-title">
              <h2 id="follow-up-queue-title" className="text-xl font-semibold">{t("Follow-up reviews")}</h2>
              <ul className="divide-y">
                {reviews.data.map((item) => (
                  <li key={item.actionId} className="py-2">
                    <a className="inline-flex min-h-11 flex-wrap items-center gap-x-2 text-teal-800 underline"
                      href={followUpPath({ tenant: tenantId.data, action: item.actionId })}>
                      <span>{item.group} · {item.measure}</span><time dateTime={item.completedAt}>{date.format(new Date(item.completedAt))}</time>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="panel space-y-3" aria-labelledby="action-plans-title">
            <h2 id="action-plans-title" className="text-xl font-semibold">{t("Action plans")}</h2>
            {workspace.data.actions.length === 0 ? <p className="muted">{t("You have no action plans in this organization.")}</p> : (
              <ul className="divide-y">
                {workspace.data.actions.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-5 py-2">
                    <a className="inline-flex min-h-11 items-center break-words text-teal-800 underline" href={detailPath({ tenant: tenantId.data, action: item.id })}>
                      {item.proposal}
                    </a>
                    <span className="text-sm">{item.group} · {t(actionStates[item.state])}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {workspace.data.findings.length > 0 && (
            <section className="panel space-y-3" aria-labelledby="released-findings-title">
              <h2 id="released-findings-title" className="text-xl font-semibold">{t("Released findings")}</h2>
              <ul className="divide-y">
                {workspace.data.findings.map((item) => (
                  <li key={`${item.snapshotId}/${item.code}`} className="grid gap-y-1 py-3 sm:flex sm:items-center sm:justify-between sm:gap-4">
                    <span className="break-words">{item.group} · {item.measure}</span>
                    <div className="flex flex-wrap gap-x-4">
                      <a className="inline-flex min-h-11 items-center font-semibold text-teal-800 underline" href={draftPath({ tenant: tenantId.data, snapshot: item.snapshotId, finding: item.code }, true)}>
                        {t("Build a Programme")} <span className="sr-only"> · {item.group} · {item.measure}</span>
                      </a>
                      <a className="inline-flex min-h-11 items-center text-teal-800 underline" href={draftPath({ tenant: tenantId.data, snapshot: item.snapshotId, finding: item.code })}>
                        {t("Plan an action")} <span className="sr-only"> · {item.group} · {item.measure}</span>
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : tenant || memberships.length <= 1 ? <p className="panel">{t("The action workspace is unavailable.")}</p> : null}
    </WorkspaceShell>
  );
}
