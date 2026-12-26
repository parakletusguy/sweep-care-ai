import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { WorkspaceShell } from "@/components/workspace-shell";
import { RelatedClimateResources } from "@/components/related-climate-resources";
import { serverLocale } from "@/lib/server-locale";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { scenarios } from "../../organisation-entry-copy";
import { bindHostReviewTool, recordHostReviewSupport, saveHostDraft, saveHostReviewCopy } from "./actions";
import { draftId, draftRow, hostDraftPath, hostDraftRoles, hostPublicationPath, hostReviewTools, hostScenario, reviewCopy, reviewRevision, reviewSupport } from "./draft-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

const columns = "id,created_by,scenario,title,audience_label,privacy_mode,opens_on,closes_on,revision";

export default async function HostDraftWorkspace({ searchParams }: {
  searchParams: Promise<{ tenant?: string; context?: string; draft?: string; result?: string; review?: string; copy?: string; support?: string; tool?: string }>;
}) {
  const { tenant, context, draft, result, review, copy, support, tool } = await searchParams;
  const [{ supabase, memberships, user }, { locale, t }] = await Promise.all([workspaceContext(), serverLocale()]);
  const allowed = memberships.filter((membership) => hostDraftRoles.includes(membership.role));
  const selected = tenant === undefined && allowed.length === 1 ? allowed[0] : allowed.find((membership) => membership.tenant_id === tenant);
  const tenantId = selected?.tenant_id;
  const preview = `/wellbeing-check${tenantId ? `?tenant=${tenantId}` : ""}`;
  const requestedDraft = draftId.safeParse(draft);
  const requestedScenario = hostScenario.safeParse(context);
  const requestedReview = reviewRevision.safeParse(review);

  const [listing, exact, copies, copyReply, supportReply, toolReply] = tenantId ? await Promise.all([
    supabase.from("sweep_host_campaign_drafts").select(columns).eq("tenant_id", tenantId).order("updated_at", { ascending: false }).limit(25),
    requestedDraft.success ? supabase.from("sweep_host_campaign_drafts").select(columns)
      .eq("tenant_id", tenantId).eq("id", requestedDraft.data).maybeSingle() : null,
    requestedDraft.success ? supabase.from("sweep_host_campaign_review_copies").select("revision")
      .eq("tenant_id", tenantId).eq("draft_id", requestedDraft.data).order("revision", { ascending: false }).limit(25) : null,
    requestedDraft.success && requestedReview.success ? supabase.from("sweep_host_campaign_review_copies")
      .select("revision,scenario,title,audience_label,privacy_mode,opens_on,closes_on,saved_at")
      .eq("tenant_id", tenantId).eq("draft_id", requestedDraft.data).eq("revision", requestedReview.data).maybeSingle() : null,
    requestedDraft.success && requestedReview.success ? supabase.rpc("sweep_read_host_review_support", {
      p_tenant: tenantId, p_draft: requestedDraft.data, p_revision: requestedReview.data,
    }) : null,
    requestedDraft.success && requestedReview.success ? supabase.rpc("sweep_read_host_review_tools", {
      p_tenant: tenantId, p_draft: requestedDraft.data, p_revision: requestedReview.data,
    }) : null,
  ]) : [null, null, null, null, null, null];
  const items = z.array(draftRow).safeParse(listing?.data);
  const opened = draftRow.safeParse(exact?.data);
  const saved = opened.success ? opened.data : null;
  const scenario = scenarios.find((item) => item.id === (saved?.scenario ?? (draft === undefined && requestedScenario.success ? requestedScenario.data : null)));
  const edit = tenantId && scenario && (!saved || saved.created_by === user.id)
    ? saveHostDraft.bind(null, { tenant: tenantId, id: saved?.id ?? randomUUID(), scenario: scenario.id, revision: saved?.revision ?? 0 }) : null;
  const scopePath = hostDraftPath(tenantId);
  const savedPath = saved && hostDraftPath(tenantId, { draft: saved.id });
  const selectedCopy = reviewCopy.safeParse(copyReply?.data);
  const fixed = selectedCopy.success ? selectedCopy.data : null;
  const verifiedSupport = reviewSupport.safeParse(supportReply?.data);
  const route = verifiedSupport.success ? verifiedSupport.data : null;
  const toolsResult = hostReviewTools.safeParse(toolReply?.data);
  const tools = toolsResult.success ? toolsResult.data : null;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });
  const seconds = new Intl.NumberFormat(locale, { style: "unit", unit: "second", unitDisplay: "long" });

  return (
    <WorkspaceShell title={t("Wellbeing check drafts")}>
      <Link href={preview} className="mb-4 inline-flex min-h-11 items-center text-teal-900 underline">{t("Preview a tool")}</Link>
      {allowed.length === 0 ? <p className="panel">{t("Draft planning requires a role in an existing organisation workspace.")}</p> : (
        <div className="max-w-3xl space-y-5">
          {(allowed.length > 1 || !selected) && (
            <form method="get" className="panel space-y-3">
              {requestedScenario.success && <input type="hidden" name="context" value={requestedScenario.data} />}
              <label className="block font-medium">{t("Organization")}
                <select className="field" name="tenant" required defaultValue={tenantId ?? ""}>
                  <option value="" disabled>{t("Choose an organization")}</option>
                  {allowed.map((membership) => <option key={membership.tenant_id} value={membership.tenant_id}>{tenantName(membership.sweep_tenants)}</option>)}
                </select>
              </label>
              <button className="button">{t("View wellbeing check drafts")}</button>
            </form>
          )}
          {tenantId && (
            <>
              <section className="panel space-y-3" aria-labelledby="host-drafts-title">
                <h2 id="host-drafts-title" className="text-xl font-semibold">{tenantName(selected?.sweep_tenants)}</h2>
                {items.success && items.data.length > 0 ? <ul className="divide-y">
                  {items.data.map((item) => <li key={item.id}><Link href={hostDraftPath(tenantId, { draft: item.id })}
                    className="inline-flex min-h-11 items-center break-words text-teal-900 underline" aria-current={item.id === saved?.id ? "page" : undefined}>{item.title}</Link></li>)}
                </ul> : <p className="muted">{t(items.success ? "No wellbeing check drafts are available to you." : "Campaign drafts could not be loaded.")}</p>}
              </section>
              {result === "saved" && saved && <p className="panel" role="status">{t("Wellbeing check draft saved.")}</p>}
              {result === "invalid" && <p className="panel" role="alert">{t("Check the title, audience and dates. Enter both dates or leave both blank.")}</p>}
              {result === "conflict" && <p className="panel" role="alert">{t("The draft changed before you saved. Review the latest version and try again.")}</p>}
              {result === "unavailable" && <p className="panel" role="alert">{t("The draft could not be saved. Please try again.")}</p>}
              {draft !== undefined && !saved && <p className="panel">{t("This wellbeing check draft is unavailable.")}</p>}
              {scenario && (
                <section className="panel space-y-4" aria-labelledby="host-draft-title">
                  <h2 id="host-draft-title" className="text-xl font-semibold">{scenario.tool[locale]}</h2>
                  <p>{scenario.purpose[locale]}</p>
                  <p className="muted">{t("This draft records plans for adults. Tool approval, privacy review and verified support are required before publication.")}</p>
                  {saved && <p>{t("Revision")} {saved.revision}</p>}
                  {edit ? (
                    <form action={edit} className="space-y-4">
                      <label className="block">{t("Title")}<input className="field" name="title" minLength={3} maxLength={160} defaultValue={saved?.title ?? scenario.tool[locale]} required /></label>
                      <label className="block">{t("Adult group label")}<input className="field" name="audience" minLength={2} maxLength={160} defaultValue={saved?.audience_label} required aria-describedby="adult-group-help" /></label>
                      <p id="adult-group-help" className="muted">{t("Use a group name without participant names or contact details.")}</p>
                      <label className="block">{t("Proposed privacy mode")}
                        <select className="field" name="privacy" defaultValue={saved?.privacy_mode ?? "anonymous"}>
                          <option value="anonymous">{t("Anonymous")}</option><option value="identified">{t("Identified")}</option>
                        </select>
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block">{t("Proposed opening date (optional)")}<input className="field" name="opensOn" type="date" max="9999-12-31" defaultValue={saved?.opens_on ?? ""} /></label>
                        <label className="block">{t("Proposed closing date")}<input className="field" name="closesOn" type="date" max="9999-12-31" defaultValue={saved?.closes_on ?? ""} /></label>
                      </div>
                      <button className="button">{t("Save wellbeing check draft")}</button>
                    </form>
                  ) : saved && (
                    <dl className="grid gap-3 sm:grid-cols-2">
                      <div><dt className="font-medium">{t("Title")}</dt><dd className="break-words">{saved.title}</dd></div>
                      <div><dt className="font-medium">{t("Adult group label")}</dt><dd className="break-words">{saved.audience_label}</dd></div>
                      <div><dt className="font-medium">{t("Proposed privacy mode")}</dt><dd>{t(saved.privacy_mode === "anonymous" ? "Anonymous" : "Identified")}</dd></div>
                      {saved.opens_on && saved.closes_on && <div><dt className="font-medium">{t("Collection dates")}</dt><dd>{saved.opens_on} – {saved.closes_on}</dd></div>}
                    </dl>
                  )}
                  {saved && <Link href={scopePath} className="inline-flex min-h-11 items-center text-teal-900 underline">{t("View wellbeing check drafts")}</Link>}
                </section>
              )}
              {scenario && <RelatedClimateResources supabase={supabase} tenant={tenantId} locale={locale} context={{ template: scenario.id }} />}
              {saved && savedPath && (
                <section id="host-review-copies" className="panel space-y-4" aria-labelledby="host-review-heading">
                  <h2 id="host-review-heading" className="text-xl font-semibold">{t("Review copies")}</h2>
                  <p className="muted">{t("Save a fixed copy of the campaign details for review.")}</p>
                  {copy === "saved" && fixed && <p role="status">{t("Review copy saved.")}</p>}
                  {copy === "already_saved" && fixed && <p role="status">{t("A review copy already exists for this revision.")}</p>}
                  {copy === "conflict" && <p role="alert">{t("The draft changed. Check the current revision before saving a review copy.")}</p>}
                  {copy === "unavailable" && <p role="alert">{t("The review copy could not be saved. Please try again.")}</p>}
                  {copies?.error ? <p role="alert">{t("Review copies are unavailable.")}</p> : (
                    <form action={saveHostReviewCopy.bind(null, { tenant: tenantId, id: saved.id, scenario: saved.scenario, revision: saved.revision })}>
                      <button className="button">{t("Save review copy")}</button>
                    </form>
                  )}
                  {!!copies?.data?.length && <nav aria-label={t("Recent review copies")} className="flex flex-wrap gap-3">
                    {copies.data.map(({ revision }) => <Link href={`${savedPath}&review=${revision}#host-review-copies`} key={revision}
                      aria-current={fixed?.revision === revision ? "page" : undefined} className="inline-flex min-h-11 items-center text-teal-900 underline">
                      {t("Revision")} {revision}
                    </Link>)}
                  </nav>}
                  {fixed ? (
                    <div className="space-y-3 border-t pt-3">
                      <h3 className="text-lg font-semibold break-words">{fixed.title}</h3>
                      <dl className="grid gap-3 sm:grid-cols-2">
                        <div><dt className="font-medium">{t("Adult group label")}</dt><dd className="break-words">{fixed.audience_label}</dd></div>
                        <div><dt className="font-medium">{t("Proposed privacy mode")}</dt><dd>{t(fixed.privacy_mode === "anonymous" ? "Anonymous" : "Identified")}</dd></div>
                        <div><dt className="font-medium">{t("Collection dates")}</dt><dd>{fixed.opens_on && fixed.closes_on ? `${fixed.opens_on} – ${fixed.closes_on}` : t("Pending")}</dd></div>
                      </dl>
                      <p className="muted">{t("This draft records plans for adults. Tool approval, privacy review and verified support are required before publication.")}</p>
                      <div id="host-review-tool" className="space-y-3 border-t pt-3">
                        <h3 className="font-semibold">{t("Reviewed instrument version")}</h3>
                        {(tool === "tool_unavailable" || tool === "conflict" || tool === "unavailable") && <p role="alert">{t("The tool could not be attached to this review copy.")}</p>}
                        {tools?.selected ? (
                          <>
                            <p className="font-medium break-words">{tools.selected.label} · {t("Version")} {tools.selected.version}</p>
                            <p className="break-words">{tools.selected.purpose}</p>
                            <p className="muted break-words">{tools.selected.limits} · {seconds.format(tools.selected.seconds)}</p>
                            {!tools.selected.current && <p role="alert">{t("The attached tool approval is no longer current. Start a new review copy to attach a current tool.")}</p>}
                          </>
                        ) : tools?.available.length ? (
                          <form action={bindHostReviewTool.bind(null, { tenant: tenantId, id: saved.id, scenario: fixed.scenario, revision: fixed.revision })} className="space-y-3">
                            <fieldset className="space-y-2">
                              <legend className="mb-2">{t("Choose an approved tool for this review copy")}</legend>
                              {tools.available.map((option) => (
                                <label key={option.approvalId} className="flex min-h-11 gap-3 rounded-lg border p-3">
                                  <input className="mt-1 self-start" type="radio" name="approval" value={option.approvalId} required />
                                  <span className="min-w-0 space-y-1 break-words"><span className="block font-medium">{option.label} · {t("Version")} {option.version}</span>
                                    <span className="block">{option.purpose}</span><span className="muted block">{option.limits} · {seconds.format(option.seconds)}</span></span>
                                </label>
                              ))}
                            </fieldset>
                            <button className="button">{t("Attach approved tool")}</button>
                          </form>
                        ) : <p>{t(tools ? "No reviewed tool is available for this scenario." : "Reviewed tool status is unavailable.")}</p>}
                      </div>
                      <div id="host-review-support" className="space-y-3 border-t pt-3">
                        <h3 className="font-semibold">{t("Current public support directory")}</h3>
                        <p>{t(!route ? "Public listing status is unavailable." : route.currentListings > 0 ? "Current public listing available." : "No current public listings.")}</p>
                        {route?.recordedAt && <p>
                          {t(route.recordedRouteAvailable ? "Support route recorded for this revision." : "The recorded support route is currently unavailable.")}{" "}
                          <time dateTime={route.recordedAt}>{date.format(new Date(route.recordedAt))}</time>
                        </p>}
                        {support === "no_listings" && <p role="alert">{t("No current public listings.")}</p>}
                        {(support === "unavailable" || support === "conflict") && <p role="alert">{t("The support route could not be recorded.")}</p>}
                        {route?.directoryId && (
                          <Link href={`/support/public/${route.directoryId}`} prefetch={false} className="inline-flex min-h-11 items-center text-teal-900 underline">
                            {t("Open support directory")}
                          </Link>
                        )}
                        {route?.directoryId && !route.recordedAt && (
                          <form action={recordHostReviewSupport.bind(null, { tenant: tenantId, id: saved.id, scenario: fixed.scenario, revision: fixed.revision })}>
                            <button className="button">{t("Record support route for this revision")}</button>
                          </form>
                        )}
                      </div>
                      <Link href={hostPublicationPath(tenantId, saved.id, fixed.revision)} className="inline-flex min-h-11 items-center text-teal-900 underline">
                        {t("Open publication review")}
                      </Link>
                    </div>
                  ) : review !== undefined && <p>{t("Review copies are unavailable.")}</p>}
                </section>
              )}
            </>
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
