import type { Metadata } from "next";
import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { workspaceContext } from "@/lib/workspace";
import { reportId } from "../../rsu-report-data";
import { decideProgrammeSummary } from "../actions";
import { actionSummariesPath, programmeSummaryLabels, summaryRecipient, summaryReview } from "../summary-data";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

const reviewRoles = { PRIVACY_LEAD: "Privacy lead", METHODS_REVIEWER: "Methods reviewer" } as const;
const statuses = {
  recorded: "The summary update was recorded.", already_recorded: "The summary update was already recorded.",
  unavailable: "The summary update is unavailable.", conflict: "The summary no longer matches the copy you reviewed.",
  recipient_unavailable: "An intended recipient does not have the required access.",
} as const;

export default async function ProgrammeSummaryPage({ params, searchParams }: {
  params: Promise<{ summaryId: string }>; searchParams: Promise<{ tenant?: string; result?: string }>;
}) {
  const [{ summaryId }, { tenant, result }] = await Promise.all([params, searchParams]);
  const request = reportId.safeParse(tenant);
  const [{ supabase, membership }, { t, locale }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const reply = request.success && reportId.safeParse(summaryId).success && membership?.tenant_id === request.data ? await supabase.rpc("sweep_rsu_programme_summary_read", {
    p_tenant: request.data, p_summary: summaryId, p_download: false,
  }) : null;
  const value = reply?.error ? null : reply?.data;
  const review = summaryReview.safeParse(value);
  const recipient = summaryRecipient.safeParse(value);
  const detail = review.success ? review.data : null;
  const summary = detail ?? (recipient.success ? recipient.data : null);
  const title = summary ? programmeSummaryLabels[summary.audience] : "Programme summaries";
  const status = result && Object.hasOwn(statuses, result) ? statuses[result as keyof typeof statuses] : null;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });
  const update = request.success ? decideProgrammeSummary.bind(null, request.data, summaryId) : undefined;
  const reviewing = detail && (detail.role === "METHODS_REVIEWER" || detail.role === "PRIVACY_LEAD") && !detail.decisions.some((record) => record.role === detail.role);

  return (
    <WorkspaceShell title={t(title)} supportTenant={membership?.tenant_id}>
      {summary && request.success ? <div className="max-w-3xl space-y-4">
        {detail && <Link className="inline-flex min-h-11 items-center text-teal-800 underline" href={actionSummariesPath(request.data,detail.actionId)}>{t("Programme summaries")}</Link>}
        {status && detail && <p className="panel" role="status">{t(status)}</p>}
        {summary.body ? <article className="panel">
          <pre lang="en" className="whitespace-pre-wrap break-words font-sans leading-7">{summary.body}</pre>
        </article> : <p className="panel">{t("The summary source is unavailable for this copy.")}</p>}
        {summary.downloadable && <a className="button" href={`/reports/programme-summaries/${summaryId}/download?tenant=${request.data}`}>{t("Download approved summary")}</a>}
        {detail && <section className="panel space-y-4">
          <h2 className="text-xl font-semibold">{t("Summary disclosure review")}</h2>
          <p>{t(detail.withdrawn ? "Withdrawn" : detail.released ? "Released" : detail.prepared ? "Awaiting review" : "Ready to prepare")}
            {" · "}{t("Access expires on")} <time dateTime={detail.expiresAt}>{date.format(new Date(detail.expiresAt))}</time></p>
          <h3 className="font-semibold">{t("Proposed report audience")}</h3>
          <ul className="list-disc break-words ps-5">{detail.recipients.map((item) => <li key={item.id}>
            {item.name ?? t("Member")} · {item.id}{!item.active && ` · ${t("Account unavailable")}`}
          </li>)}</ul>
          <dl className="grid gap-2 sm:grid-cols-2">{Object.entries(reviewRoles).map(([role, label]) => {
            const saved = detail.decisions.find((decision) => decision.role === role);
            return <div key={role}><dt className="font-medium">{t(label)}</dt><dd>{t(!saved ? "Awaiting decision" : saved.decision === "APPROVE" ? "Approved" : "Changes requested")}</dd></div>;
          })}</dl>
          {update && ((detail.body && detail.hash && !detail.prepared && detail.canPrepare)
            || (detail.body && detail.hash && detail.prepared && !detail.released && (reviewing || (detail.role === "VICE_CHANCELLOR" && detail.reviewsReady)))
            || (detail.released && !detail.withdrawn && (detail.role === "PRIVACY_LEAD" || detail.role === "VICE_CHANCELLOR"))) && (
            <form action={update} className="space-y-3">
              <input type="hidden" name="expected" value={detail.hash ?? ""} />
              <label className="flex min-h-11 items-start gap-2"><input className="mt-1" type="checkbox" name="confirmed" required />{t("I confirm this update for the exact summary and audience.")}</label>
              <div className="flex flex-wrap gap-3">
                {!detail.prepared ? <button className="button" name="command" value="PREPARE">{t("Save copy for disclosure review")}</button>
                  : detail.released ? <button className="button" name="command" value="WITHDRAW">{t("Withdraw summary access")}</button>
                    : reviewing ? <>
                      <button className="button" name="command" value="APPROVE">{t("Approve summary")}</button>
                      <button className="min-h-11 rounded-lg border border-teal-800 px-4" name="command" value="REQUEST_CHANGES">{t("Request changes")}</button>
                    </> : <button className="button" name="command" value="RELEASE">{t("Release to this audience")}</button>}
              </div>
            </form>
          )}
        </section>}
      </div> : <p className="panel">{t("This programme summary is unavailable.")}</p>}
    </WorkspaceShell>
  );
}
