import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { workspaceContext } from "@/lib/workspace";
import { distributionCommand, distributionReference, distributionReviewPath, releaseManifest } from "../../../../rsu-report-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

const resultCopy = {
  decided: "Your distribution decision was saved.", already_decided: "Your distribution decision was already saved.",
  released: "The report is available to the approved audience.", already_released: "The report was already distributed.",
  withdrawn: "Access to the released report was withdrawn.", already_withdrawn: "Access to the released report was already withdrawn.",
  review_pending: "Both current distribution approvals are required.", conflict: "This release already has a different recorded update.",
  invalid: "Confirm the exact release details and choose an action.", unavailable: "The update could not be saved. Check your access and try again.",
  invalid_manifest: "The release dates or audience permissions are invalid.", audience_unavailable: "An account in the proposed audience is unavailable.",
  invalid_findings: "One or more proposed findings cannot be released.",
} as const;
const roles = { PRIVACY_LEAD: "Privacy lead", METHODS_REVIEWER: "Methods reviewer" } as const;

async function updateDistribution(reference: unknown, form: FormData) {
  "use server";
  const parsed = distributionReference.safeParse(reference);
  if (!parsed.success) redirect("/reports");
  const path = distributionReviewPath(parsed.data);
  const input = distributionCommand.safeParse(Object.fromEntries(form));
  const { tenant, snapshot, manifest } = parsed.data;
  const { supabase, membership } = await workspaceContext(tenant);
  if (membership?.tenant_id !== tenant) redirect("/reports");
  if (!input.success) redirect(`${path}&result=invalid`);

  const command = input.data.decision;
  const response = await (command === "PUBLISH"
    ? supabase.rpc("sweep_publish_rsu_report_distribution", { p_tenant: tenant, p_manifest: manifest })
    : command === "WITHDRAW"
      ? supabase.rpc("sweep_withdraw_rsu_report_distribution", { p_tenant: tenant, p_snapshot: snapshot })
      : supabase.rpc("sweep_decide_rsu_report_distribution", { p_tenant: tenant, p_manifest: manifest, p_decision: command }));
  const result = !response.error && typeof response.data === "string" && Object.hasOwn(resultCopy, response.data) ? response.data : "unavailable";
  redirect(`${path}&result=${result}`);
}

export default async function DistributionReviewPage({ params, searchParams }: {
  params: Promise<{ snapshotId: string; manifestId: string }>; searchParams: Promise<{ tenant?: string; result?: string }>;
}) {
  const [{ snapshotId, manifestId }, { tenant, result }] = await Promise.all([params, searchParams]);
  const reference = distributionReference.safeParse({ tenant, snapshot: snapshotId, manifest: manifestId });
  const [{ supabase, membership }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const reply = reference.success && membership?.tenant_id === reference.data.tenant
    ? await supabase.rpc("sweep_read_rsu_release_manifest", { p_tenant: reference.data.tenant, p_manifest: reference.data.manifest }) : null;
  const parsed = releaseManifest.safeParse(reply?.error ? null : reply?.data);
  const data = parsed.success && parsed.data.snapshotId === snapshotId && parsed.data.manifestId === manifestId ? parsed.data : null;
  const returnPath = reference.success ? `/reports/rsu/${snapshotId}?tenant=${reference.data.tenant}` : "/reports";
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 });
  const number = new Intl.NumberFormat(locale);
  const message = result && Object.hasOwn(resultCopy, result) ? resultCopy[result as keyof typeof resultCopy] : null;
  const submit = reference.success ? updateDistribution.bind(null, reference.data) : undefined;
  const reviewable = data && !data.expired && !data.releasedAt && data.configurationValid;
  const canRecord = reviewable && data.role !== "VICE_CHANCELLOR" && !data.decisions.some((decision) => decision.role === data.role);
  const canRelease = reviewable && data.role === "VICE_CHANCELLOR" && data.decisions.filter(({ current, decision }) => current && decision === "APPROVE").length === 2;
  const canWithdraw = data?.releasedAt && !data.anotherManifestReleased && !data.withdrawnAt && data.role !== "METHODS_REVIEWER";

  return (
    <WorkspaceShell title={t("Report distribution review")}>
      <a className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline" href={returnPath}>{t("Return to report review")}</a>
      {message && <p className="panel mb-4" role="status">{t(message)}</p>}
      {data ? (
        <div className="max-w-3xl space-y-5">
          <section className="panel space-y-3" aria-labelledby="release-summary-title">
            <h2 id="release-summary-title" className="text-xl font-semibold">{t("Release details")}</h2>
            <p className="break-all text-sm">{data.manifestId}</p>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div><dt className="font-medium">{t("Collection dates")}</dt><dd><time>{data.openedOn}</time> – <time>{data.closedOn}</time></dd></div>
              <div><dt className="font-medium">{t("Access expires on")}</dt><dd><time dateTime={data.expiresAt}>{date.format(new Date(data.expiresAt))}</time></dd></div>
              <div><dt className="font-medium">{t("Population version")}</dt><dd className="break-words">{data.populationVersion}</dd></div>
            </dl>
            {!data.configurationValid && <p role="alert">{t("This release has invalid audience entries or findings.")}</p>}
            {data.anotherManifestReleased && <p>{t("Another release was used for this snapshot.")}</p>}
            {data.releasedAt && !data.anotherManifestReleased && <p>{t("Released on")} <time dateTime={data.releasedAt}>{date.format(new Date(data.releasedAt))}</time></p>}
            {data.expired && <p>{t("Report access has expired.")}</p>}
            {data.withdrawnAt && <p>{t("Access to the released report was withdrawn.")}</p>}
          </section>
          <section className="panel space-y-3" aria-labelledby="release-audience-title">
            <h2 id="release-audience-title" className="text-xl font-semibold">{t("Proposed report audience")}</h2>
            <ul className="divide-y">
              {data.audience.map((account) => (
                <li key={account.id} className="space-y-1 py-2">
                  <p className="break-words font-medium">{account.name ?? t("Member")}</p>
                  <p className="break-all text-sm">{account.id}</p>
                  <p>{t(account.active ? account.canPlan ? "Read reports and plan actions" : "Read reports" : "Account unavailable")}</p>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel space-y-3" aria-labelledby="release-findings-title">
            <h2 id="release-findings-title" className="text-xl font-semibold">{t("Proposed action findings")}</h2>
            {data.findings.length ? <ul className="divide-y">
              {data.findings.map((finding) => (
                <li key={finding.code} className="space-y-1 py-3">
                  <p className="break-words font-medium">{finding.group} · {finding.metric} / {finding.category}</p>
                  <p>{percent.format(finding.value / 100)} · {t("Valid submissions")} {number.format(finding.validSubmissions)}</p>
                  <p className="break-words">{finding.evidence}</p><p className="muted break-words">{finding.method}</p>
                </li>
              ))}
            </ul> : <p>{t("No action findings are included.")}</p>}
          </section>
          <section className="panel space-y-3" aria-labelledby="release-decision-title">
            <h2 id="release-decision-title" className="text-xl font-semibold">{t("Distribution decisions")}</h2>
            <dl className="grid gap-3 sm:grid-cols-2">
              {Object.entries(roles).map(([key, title]) => {
                const record = data.decisions.find((decision) => decision.role === key);
                return <div key={key}><dt className="font-medium">{t(title)}</dt><dd>{t(!record ? "Awaiting decision" : !record.current ? "Previous assignment" : record.decision === "APPROVE" ? "Approved" : "Changes requested")}</dd></div>;
              })}
            </dl>
            {(canRecord || canRelease || canWithdraw) && (
              <form action={submit} className="space-y-3 border-t pt-3">
                {canRecord ? (
                  <fieldset>
                    <legend className="font-medium">{t("Decision")}</legend>
                    <label className="flex min-h-11 items-center gap-2"><input type="radio" name="decision" value="APPROVE" required />{t("Approve distribution")}</label>
                    <label className="flex min-h-11 items-center gap-2"><input type="radio" name="decision" value="REQUEST_CHANGES" required />{t("Request changes")}</label>
                  </fieldset>
                ) : <input type="hidden" name="decision" value={canRelease ? "PUBLISH" : "WITHDRAW"} />}
                <label className="flex min-h-11 items-center gap-2"><input name="confirmed" type="checkbox" required />{t("I reviewed these exact release details.")}</label>
                <button className="button">{t(canRecord ? "Save distribution decision" : canRelease ? "Release report to this audience" : "Withdraw report access")}</button>
              </form>
            )}
          </section>
        </div>
      ) : <p className="panel">{t("This distribution review is unavailable.")}</p>}
    </WorkspaceShell>
  );
}
