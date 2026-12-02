import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { requireRole, tenantName, workspaceContext } from "@/lib/workspace";
import { pilotDraftInput, pilotDraftRevisionInput } from "./draft-input";

async function saveDraft(form: FormData) {
  "use server";
  const parsed = pilotDraftInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) throw new Error("Invalid pilot draft details.");

  const { tenantId, revision, title, description, opensOn, eligibilityText, privacyNotice } = parsed.data;
  const { supabase, membership } = await workspaceContext(tenantId);
  requireRole(membership?.role, ["ORG_ADMIN"]);

  const values = {
    title,
    description,
    opens_on: opensOn,
    ...(eligibilityText !== undefined && { eligibility_text: eligibilityText }),
    ...(privacyNotice !== undefined && { privacy_notice: privacyNotice }),
  };
  const result = revision === 0
    ? await supabase.from("sweep_rsu_pilot_drafts").insert({ ...values, tenant_id: tenantId })
        .select("revision").single()
    : await supabase.from("sweep_rsu_pilot_drafts").update(values)
        .eq("tenant_id", tenantId).eq("revision", revision).select("revision").maybeSingle();

  const status = result.error?.code === "23505" || (!result.error && !result.data)
    ? "conflict"
    : result.error ? "unavailable" : "saved";
  revalidatePath("/admin/rsu-pilot");
  redirect(`/admin/rsu-pilot?tenant=${tenantId}&draft=${status}`);
}

async function saveReviewCopy(form: FormData) {
  "use server";
  const parsed = pilotDraftRevisionInput.safeParse(Object.fromEntries(form));
  if (!parsed.success || parsed.data.revision === 0) throw new Error("Invalid pilot revision.");

  const { tenantId, revision } = parsed.data;
  const { supabase, membership } = await workspaceContext(tenantId);
  requireRole(membership?.role, ["ORG_ADMIN"]);
  const { data, error } = await supabase.rpc("sweep_save_rsu_pilot_review_copy", {
    p_tenant: tenantId,
    p_revision: revision,
  });
  const base = `/admin/rsu-pilot?tenant=${tenantId}`;
  if (error) redirect(`${base}&copy=unavailable`);
  if (data === "conflict") redirect(`${base}&copy=conflict`);
  if (data !== "saved" && data !== "already_saved") redirect(`${base}&copy=unavailable`);
  revalidatePath("/admin/rsu-pilot");
  redirect(`${base}&review=${revision}&copy=${data}`);
}

export default async function RsuPilotDraftPage({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string; draft?: string; review?: string; copy?: string }>;
}) {
  const { tenant, draft: result, review, copy: copyStatus } = await searchParams;
  const { locale, t } = await serverLocale();
  const { supabase, membership } = await workspaceContext(tenant);
  const title = t("RSU staff pilot draft");

  if (membership?.role !== "ORG_ADMIN") {
    return (
      <WorkspaceShell title={title}>
        <p className="panel">{t("An organization administrator role is required to edit pilot drafts.")}</p>
      </WorkspaceShell>
    );
  }

  const tenantId = membership.tenant_id;
  const previewColumns = "title,description,opens_on,closes_on,revision,eligibility_text,privacy_notice";
  const reviewRevision = pilotDraftRevisionInput.safeParse({ tenantId, revision: review });
  const reviewQuery = supabase.from("sweep_rsu_pilot_review_copies")
    .select(previewColumns)
    .eq("tenant_id", tenantId);
  const [{ data: draft, error }, { data: copies, error: copiesError }, selected] =
    await Promise.all([
      supabase.from("sweep_rsu_pilot_drafts")
        .select(previewColumns)
        .eq("tenant_id", tenantId)
        .maybeSingle(),
      supabase.from("sweep_rsu_pilot_review_copies")
        .select("revision")
        .eq("tenant_id", tenantId)
        .order("revision", { ascending: false })
        .limit(10),
      review === undefined
        ? reviewQuery.order("revision", { ascending: false }).limit(1).maybeSingle()
        : reviewRevision.success && reviewRevision.data.revision > 0
          ? reviewQuery.eq("revision", reviewRevision.data.revision).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
    ]);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const formatDate = (date: string) => dateFormat.format(new Date(`${date}T00:00:00Z`));
  const reviewCopy = selected.data;

  return (
    <WorkspaceShell title={title}>
      <Link className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline" href={`/admin?tenant=${tenantId}`}>
        {t("Organization workspace")}
      </Link>
      <p className="mb-4 text-lg font-semibold">{tenantName(membership.sweep_tenants)}</p>
      {error ? (
        <p role="alert" className="panel">{t("Pilot draft storage is unavailable.")}</p>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <form action={saveDraft} className="panel space-y-4">
            <h2 className="text-xl font-semibold">{t("Campaign details")}</h2>
            <input type="hidden" name="tenantId" value={tenantId} />
            <input type="hidden" name="revision" value={draft?.revision ?? 0} />
            {result === "saved" && draft && (
              <p role="status" className="font-medium text-teal-800">{t("Pilot draft saved.")}</p>
            )}
            {result === "conflict" && (
              <p role="alert">{t("The draft changed before you saved. Review the latest version and try again.")}</p>
            )}
            {result === "unavailable" && (
              <p role="alert">{t("The draft could not be saved. Please try again.")}</p>
            )}
            <label className="block text-sm">
              {t("Title")}
              <input className="field" name="title" required minLength={3} maxLength={160} defaultValue={draft?.title} />
            </label>
            <label className="block text-sm">
              {t("Campaign description (optional)")}
              <textarea className="field" name="description" rows={4} maxLength={1000} defaultValue={draft?.description} />
            </label>
            <label className="block text-sm">
              {t("Proposed opening date (optional)")}
              <input className="field" name="opensOn" type="date" min="0001-01-01" max="9999-12-17" defaultValue={draft?.opens_on ?? ""} aria-describedby="pilot-window" />
            </label>
            <p id="pilot-window" className="muted">
              {t("The proposed window lasts 14 calendar days in West Africa Time. It ends at the start of the closing date.")}
            </p>
            {draft?.closes_on && (
              <p>
                {t("Proposed closing date")}{" "}
                <time dateTime={draft.closes_on}>{formatDate(draft.closes_on)}</time>
              </p>
            )}
            <fieldset className="space-y-3 border-t pt-4">
              <legend className="pr-2 font-semibold">{t("Participant information")}</legend>
              <label className="block text-sm">
                {t("Who can take part?")}
                <textarea className="field" name="eligibilityText" rows={3} maxLength={1000} defaultValue={draft?.eligibility_text} />
              </label>
              <label className="block text-sm">
                {t("Draft privacy notice")}
                <textarea className="field" name="privacyNotice" rows={7} maxLength={8000} defaultValue={draft?.privacy_notice} aria-describedby="pilot-notice-guidance" />
              </label>
              <p id="pilot-notice-guidance" className="muted">{t("Explain what the survey collects, who sees the results, how long data is kept, and what happens if someone declines. Use the verified privacy and hosting details.")}</p>
            </fieldset>
            <button className="button">{t("Save pilot draft")}</button>
          </form>
          <div className="space-y-6">
            <section className="panel" aria-labelledby="pilot-review">
              <h2 id="pilot-review" className="text-xl font-semibold">{t("Before publication")}</h2>
              <p className="mt-3">{t("This draft is for planning. The Vice-Chancellor approves publication after the required reviews.")}</p>
              <ul className="mt-4 list-disc space-y-2 pl-5">
                <li>{t("Confirm the participants, faculty and department structure, and collection dates.")}</li>
                <li>{t("Approve the privacy notice, instrument and verified support listings.")}</li>
                <li>{t("Review retention and subgroup reporting protections.")}</li>
              </ul>
            </section>
            <section className="panel space-y-4" aria-labelledby="pilot-copies">
              <h2 id="pilot-copies" className="text-xl font-semibold">{t("Review copies")}</h2>
              {copiesError || selected.error ? (
                <p role="alert">{t("Review copies are unavailable.")}</p>
              ) : (
                <>
                  <p className="muted">{t("Save a fixed copy of the campaign details for review.")}</p>
                  {copyStatus === "saved" && reviewCopy && <p role="status">{t("Review copy saved.")}</p>}
                  {copyStatus === "already_saved" && reviewCopy && <p role="status">{t("A review copy already exists for this revision.")}</p>}
                  {copyStatus === "conflict" && <p role="alert">{t("The draft changed. Check the current revision before saving a review copy.")}</p>}
                  {copyStatus === "unavailable" && <p role="alert">{t("The review copy could not be saved. Please try again.")}</p>}
                  {draft && (
                    <form action={saveReviewCopy}>
                      <input type="hidden" name="tenantId" value={tenantId} />
                      <input type="hidden" name="revision" value={draft.revision} />
                      <button className="button">{t("Save review copy")}</button>
                    </form>
                  )}
                  {copies?.length ? (
                    <nav aria-label={t("Recent review copies")} className="flex flex-wrap gap-2">
                      {copies.map((item) => (
                        <Link
                          key={item.revision}
                          href={`/admin/rsu-pilot?tenant=${tenantId}&review=${item.revision}`}
                          className="inline-flex min-h-11 items-center rounded border px-3 text-sm text-teal-800 underline"
                          aria-current={reviewCopy?.revision === item.revision ? "page" : undefined}
                        >
                          {t("Revision")} {item.revision}
                        </Link>
                      ))}
                    </nav>
                  ) : null}
                  {reviewCopy ? (
                    <article className="rounded-lg border p-4">
                      <p className="muted">{t("Saved revision")} {reviewCopy.revision}</p>
                      <h3 className="mt-1 font-semibold">{reviewCopy.title}</h3>
                      {reviewCopy.description && <p className="mt-2 whitespace-pre-wrap break-words">{reviewCopy.description}</p>}
                      {reviewCopy.opens_on && reviewCopy.closes_on && (
                        <p className="mt-2">
                          {t("Proposed collection window")}{" "}
                          <time dateTime={reviewCopy.opens_on}>{formatDate(reviewCopy.opens_on)}</time>
                          {" – "}
                          <time dateTime={reviewCopy.closes_on}>{formatDate(reviewCopy.closes_on)}</time>
                        </p>
                      )}
                      <section className="mt-5 space-y-3 border-t pt-4">
                        <h4 className="font-semibold">{t("Participant notice preview")}</h4>
                        <p className="muted">{t("Draft wording for institutional review")}</p>
                        <dl className="space-y-3">
                          <div>
                            <dt className="font-medium">{t("Who can take part?")}</dt>
                            <dd className="whitespace-pre-wrap break-words">{reviewCopy.eligibility_text || t("No wording saved in this revision.")}</dd>
                          </div>
                          <div>
                            <dt className="font-medium">{t("Draft privacy notice")}</dt>
                            <dd className="whitespace-pre-wrap break-words">{reviewCopy.privacy_notice || t("No wording saved in this revision.")}</dd>
                          </div>
                        </dl>
                      </section>
                      <Link
                        href={`/admin/rsu-pilot/preview?tenant=${tenantId}&revision=${reviewCopy.revision}`}
                        className="mt-4 inline-flex min-h-11 items-center text-teal-800 underline"
                      >
                        {t("Open participant rehearsal")}
                      </Link>
                    </article>
                  ) : review !== undefined ? (
                    <p>{t("This review copy is unavailable.")}</p>
                  ) : (
                    <p className="muted">{t("There are no review copies yet.")}</p>
                  )}
                </>
              )}
            </section>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
