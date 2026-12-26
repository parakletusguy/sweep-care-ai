import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { WorkspaceShell } from "@/components/workspace-shell";
import { senateActions, senateId, senateWorkspaceDetail, senateWorkspaceList, senateWorkspacePath } from "@/lib/senate-pulse";
import { senatePublicOrigin } from "@/lib/senate-pulse-server";
import { serverLocale } from "@/lib/server-locale";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { changeSenatePulse } from "./actions";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

const messages = {
  recorded: "Meeting pulse update saved.", already_recorded: "This update is already recorded.",
  unavailable: "The meeting pulse update could not be saved.", withheld: "The disclosure minimum has not been met.",
  conflict: "The meeting pulse changed. Review the current version before continuing.",
} as const;

export default async function SenateWorkspace({ searchParams }: { searchParams: Promise<{ tenant?: string; sitting?: string; result?: string }> }) {
  const { tenant, sitting, result } = await searchParams;
  const [{ supabase, membership, memberships }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const tenantId = membership?.tenant_id;
  const requested = senateId.safeParse(sitting);
  const reply = tenantId && (sitting === undefined || requested.success) ? await supabase.rpc("sweep_senate_workspace", {
    p_tenant: tenantId, p_sitting: requested.success ? requested.data : null,
  }) : null;
  const list = senateWorkspaceList.safeParse(reply?.data);
  const parsed = senateWorkspaceDetail.safeParse(reply?.data);
  const detail = parsed.success ? parsed.data : null;
  const origin = senatePublicOrigin();
  const link = origin && detail?.reference ? `${origin}/senate-pulse/${detail.reference}` : null;
  const qr = link ? await QRCode.toDataURL(link, { width: 200, margin: 3, errorCorrectionLevel: "M" }) : null;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });
  const number = new Intl.NumberFormat(locale);
  const update = tenantId && requested.success ? changeSenatePulse.bind(null, tenantId, requested.data) : undefined;
  const message = result && Object.hasOwn(messages, result) ? messages[result as keyof typeof messages] : null;
  const linkStyle = "inline-flex min-h-11 items-center text-teal-800 underline";

  return (
    <WorkspaceShell title={t("Senate Meeting Pulse")} supportTenant={tenantId}>
      <nav aria-label={t("Governance and Leadership")} className="mb-4 flex flex-wrap items-center gap-x-4">
        <Link className={linkStyle} href={tenantId ? `/admin/rsu-pilot?tenant=${tenantId}` : "/admin/rsu-pilot"}>{t("RSU staff pilot draft")}</Link>
        {tenantId && sitting && <Link className={linkStyle} href={senateWorkspacePath(tenantId)}>{t("View Senate sittings")}</Link>}
        {memberships.length > 1 && memberships.map((item) => <Link key={item.tenant_id} className={linkStyle} href={senateWorkspacePath(item.tenant_id)}>{tenantName(item.sweep_tenants)}</Link>)}
      </nav>
      {message && <p className="panel mb-4" role="status">{t(message)}</p>}
      {tenantId && list.success ? (
        <section className="panel space-y-4">
          <h2 className="text-xl font-semibold">{t("Governance and Leadership")}</h2>
          {list.data.sittings.length ? <ul className="divide-y">{list.data.sittings.map((item) => <li key={item.id}><Link className={linkStyle}
            href={senateWorkspacePath(tenantId,item.id)}>{item.title}</Link></li>)}</ul> : <p>{t("No cleared Senate sitting is available.")}</p>}
        </section>
      ) : detail && update ? (
        <div className="max-w-3xl space-y-4">
          <section className="panel space-y-3">
            <h2 className="text-xl font-semibold" lang={detail.language}>{detail.title}</h2>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div><dt className="font-medium">{t("Version")}</dt><dd>{detail.edition}</dd></div>
              <div><dt className="font-medium">{t("Disclosure minimum")}</dt><dd>{number.format(detail.minimum)}</dd></div>
              <div><dt className="font-medium">{t("Response window opens")}</dt><dd><time dateTime={detail.opensAt}>{date.format(new Date(detail.opensAt))}</time></dd></div>
              <div><dt className="font-medium">{t("Response window closes")}</dt><dd><time dateTime={detail.closesAt}>{date.format(new Date(detail.closesAt))}</time></dd></div>
            </dl>
            <details lang={detail.language}><summary className="min-h-11 cursor-pointer font-medium">{t("Meeting pulse questions")}</summary>
              <p className="whitespace-pre-wrap break-words">{detail.notice}</p>
              <p className="my-3 whitespace-pre-wrap break-words">{detail.alternative}</p>
              <ol className="list-decimal space-y-2 ps-6">{detail.items.map((item) => <li key={item.code}>{item.prompt}<p className="muted">{item.options.map((option) => option.label).join(" · ")}</p></li>)}</ol>
            </details>
            {!detail.published && !detail.closed && ["SPONSOR","SECRETARIAT"].includes(detail.role) && (
              origin ? <form action={update} className="space-y-2">
                <input type="hidden" name="command" value="PUBLISH" />
                <label className="flex min-h-11 items-start gap-3"><input name="confirmed" className="mt-1" type="checkbox" required />{t("I reviewed this exact meeting pulse and response window.")}</label>
                <button className="button">{t("Publish meeting pulse")}</button>
              </form> : <p>{t("The approved participant host is unavailable.")}</p>
            )}
            {qr && link && <div className="space-y-2 border-t pt-3">
              <h3 className="font-semibold">{t("Private response link")}</h3>
              {/* The local QR and the text link encode the same approved URL. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt={t("Meeting pulse QR code")} src={qr} width={200} height={200} />
              <a href={link} rel="noreferrer" className={`${linkStyle} break-all`}>{link}</a>
              <p className="whitespace-pre-wrap break-words">{detail.alternative}</p>
            </div>}
          </section>
          <section className="panel space-y-3" aria-labelledby="senate-summary">
            <h2 id="senate-summary" className="text-xl font-semibold">{t(detail.released ? "Released overall summary" : "Overall summary for review")}</h2>
            {!detail.closed ? <p>{t("Summary available after the response window closes.")}</p> :
              !detail.summary ? <p>{t(detail.expired ? "The meeting pulse summary has expired." : "No meeting pulse summary is available.")}</p> : (
                <>
                  <ul className="divide-y">{detail.summary.map((item) => <li key={item.code} className="space-y-2 py-3" lang={detail.language}>
                    <h3 className="font-medium">{item.prompt}</h3>
                    {item.counts ? <dl>{item.counts.map(({ label, count }, index) => <div key={index} className="flex flex-wrap justify-between gap-2"><dt>{label}</dt><dd>{number.format(count)}</dd></div>)}</dl> : <p>{t("Withheld")}</p>}
                  </li>)}</ul>
                  {!detail.released && detail.role === "DISCLOSURE" && detail.reviewHash && detail.summary.some((item) => item.counts) && (
                    <form action={update} className="space-y-2">
                      <input type="hidden" name="command" value="RELEASE" /><input type="hidden" name="reviewHash" value={detail.reviewHash} />
                      <label className="flex min-h-11 items-start gap-3"><input name="confirmed" type="checkbox" className="mt-1" required />{t("I reviewed these exact overall results for disclosure.")}</label>
                      <button className="button">{t("Release overall summary")}</button>
                    </form>
                  )}
                </>
              )}
          </section>
          {detail.released && <section className="panel space-y-3" aria-labelledby="senate-action">
            <h2 id="senate-action" className="text-xl font-semibold">{t("Secretariat follow-up")}</h2>
            {detail.action ? <>
              <p>{t(senateActions[detail.action.change])} · {t("Due date")} <time dateTime={detail.action.dueOn}>{detail.action.dueOn}</time></p>
              {detail.action.completedAt ? <p>{t("Completed on")} <time dateTime={detail.action.completedAt}>{date.format(new Date(detail.action.completedAt))}</time></p> : detail.role === "SECRETARIAT" && <form action={update}>
                <button className="button" name="command" value="COMPLETE">{t("Mark follow-up complete")}</button>
              </form>}
            </> : detail.role === "SECRETARIAT" ? <form action={update} className="space-y-3">
              <label className="block">{t("Change for the next sitting")}<select className="field" name="change" required>
                {Object.entries(senateActions).map(([key,label]) => <option key={key} value={key}>{t(label)}</option>)}
              </select></label>
              <label className="block">{t("Due date")}<input className="field" name="due" type="date" required /></label>
              <button className="button" name="command" value="ASSIGN">{t("Assign follow-up")}</button>
            </form> : <p>{t("No follow-up action has been assigned.")}</p>}
          </section>}
        </div>
      ) : <p className="panel">{t("Assigned Senate pulse access is required.")}</p>}
    </WorkspaceShell>
  );
}
