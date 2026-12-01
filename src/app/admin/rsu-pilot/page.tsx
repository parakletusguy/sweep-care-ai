import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { requireRole, tenantName, workspaceContext } from "@/lib/workspace";
import { pilotDraftInput } from "./draft-input";

async function saveDraft(form: FormData) {
  "use server";
  const parsed = pilotDraftInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) throw new Error("Invalid pilot draft details.");

  const { tenantId, revision, title, description, opensOn } = parsed.data;
  const { supabase, membership } = await workspaceContext(tenantId);
  requireRole(membership?.role, ["ORG_ADMIN"]);

  const values = { title, description, opens_on: opensOn };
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

export default async function RsuPilotDraftPage({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string; draft?: string }>;
}) {
  const { tenant, draft: result } = await searchParams;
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
  const { data: draft, error } = await supabase.from("sweep_rsu_pilot_drafts")
    .select("title,description,opens_on,closes_on,revision")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });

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
                <time dateTime={draft.closes_on}>{dateFormat.format(new Date(`${draft.closes_on}T00:00:00Z`))}</time>
              </p>
            )}
            <button className="button">{t("Save pilot draft")}</button>
          </form>
          <section className="panel" aria-labelledby="pilot-review">
            <h2 id="pilot-review" className="text-xl font-semibold">{t("Before publication")}</h2>
            <p className="mt-3">{t("This draft is for planning. The Vice-Chancellor approves publication after the required reviews.")}</p>
            <ul className="mt-4 list-disc space-y-2 pl-5">
              <li>{t("Confirm the participants, faculty and department structure, and collection dates.")}</li>
              <li>{t("Approve the privacy notice, instrument and verified support listings.")}</li>
              <li>{t("Review retention and subgroup reporting protections.")}</li>
            </ul>
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}
