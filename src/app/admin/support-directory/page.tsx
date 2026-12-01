import { revalidatePath } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { SupportListingDetails } from "@/components/support-listing-details";
import { WorkspaceShell } from "@/components/workspace-shell";
import { workspaceContext, requireRole } from "@/lib/workspace";
import { serverLocale } from "@/lib/server-locale";

const httpsOrBlank = z.union([z.literal(""), z.string().url().startsWith("https://")]);
const optionalContact = z.union([z.literal(""), z.string().trim().min(3).max(80)]);

async function addListing(form: FormData) {
  "use server";
  const parsed = z.object({
    tenantId: z.string().uuid(),
    serviceName: z.string().trim().min(2).max(200),
    serviceType: z.enum(["INTERNAL", "EXTERNAL", "COMMUNITY", "EMERGENCY"]),
    coverage: z.string().trim().min(2).max(1500),
    eligibility: z.string().trim().min(2).max(1500),
    operatingHours: z.string().trim().min(2).max(1000),
    contactInstructions: z.string().trim().min(2).max(2000),
    contactUrl: httpsOrBlank,
    phone: optionalContact,
    email: z.union([z.literal(""), z.string().trim().email().max(254)]),
    languages: z.string().trim().min(2).max(300),
    accessibility: z.string().trim().min(2).max(1500),
    costInformation: z.string().trim().min(2).max(1000),
    jurisdictionCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
    sourceUrl: z.string().url().startsWith("https://"),
    lastVerifiedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    reviewDueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    confirmed: z.literal("on"),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) throw new Error("Support listing is incomplete or invalid.");
  const values = parsed.data;
  if (!values.contactUrl && !values.phone && !values.email)
    throw new Error("Add at least one service contact method.");
  const today = new Date().toISOString().slice(0, 10);
  if (values.lastVerifiedOn > today || values.reviewDueOn < today || values.reviewDueOn < values.lastVerifiedOn)
    throw new Error("Verification and review dates are invalid or expired.");

  const { supabase, membership } = await workspaceContext(values.tenantId);
  requireRole(membership?.role, ["ORG_ADMIN", "WELLBEING_PROFESSIONAL"]);
  const { error } = await supabase.from("sweep_support_directory").insert({
    tenant_id: values.tenantId,
    service_name: values.serviceName,
    service_type: values.serviceType,
    coverage: values.coverage,
    eligibility: values.eligibility,
    operating_hours: values.operatingHours,
    contact_instructions: values.contactInstructions,
    contact_url: values.contactUrl || null,
    phone: values.phone || null,
    email: values.email ? values.email.toLowerCase() : null,
    languages: [...new Set(values.languages.split(/[,\n]/).map((value) => value.trim()).filter(Boolean))],
    accessibility: values.accessibility,
    cost_information: values.costInformation,
    jurisdiction_code: values.jurisdictionCode,
    source_url: values.sourceUrl,
    last_verified_on: values.lastVerifiedOn,
    review_due_on: values.reviewDueOn,
  });
  if (error) throw new Error("Unable to save reviewed support listing.");
  revalidatePath("/admin/support-directory");
  revalidatePath("/support/directory");
}

async function withdrawListing(form: FormData) {
  "use server";
  const parsed = z.object({ tenantId: z.string().uuid(), listingId: z.string().uuid() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) throw new Error("Invalid support listing.");
  const { supabase, membership } = await workspaceContext(parsed.data.tenantId);
  requireRole(membership?.role, ["ORG_ADMIN", "WELLBEING_PROFESSIONAL"]);
  const { error } = await supabase.from("sweep_support_directory").update({ is_active: false }).eq("id", parsed.data.listingId).eq("tenant_id", parsed.data.tenantId).eq("is_active", true);
  if (error) throw new Error("Unable to withdraw support listing.");
  revalidatePath("/admin/support-directory");
  revalidatePath("/support/directory");
  revalidatePath("/support/public/[directoryId]", "page");
}

async function setPublicListing(form: FormData) {
  "use server";
  const parsed = z.object({
    tenantId: z.string().uuid(),
    listingId: z.string().uuid(),
    operation: z.enum(["approve", "withdraw"]),
    publicConfirmed: z.literal("on").optional(),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success || (parsed.data.operation === "approve" && !parsed.data.publicConfirmed)) {
    throw new Error("Public display confirmation is required.");
  }
  const { tenantId, listingId, operation } = parsed.data;
  const { supabase, membership } = await workspaceContext(tenantId);
  requireRole(membership?.role, ["ORG_ADMIN"]);
  const { data, error } = await supabase.rpc("sweep_set_support_listing_public", {
    p_tenant: tenantId,
    p_listing: listingId,
    p_show: operation === "approve",
  });
  revalidatePath("/admin/support-directory");
  revalidatePath("/support/public/[directoryId]", "page");
  const status = !error && data === true ? operation : "unavailable";
  redirect(`/admin/support-directory?tenant=${tenantId}&publicUpdate=${status}`);
}

export default async function SupportDirectoryAdminPage({ searchParams }: { searchParams: Promise<{ tenant?: string; publicUpdate?: string }> }) {
  const { locale, t } = await serverLocale();
  const { tenant, publicUpdate } = await searchParams;
  const { supabase, membership } = await workspaceContext(tenant);
  if (!membership || !["ORG_ADMIN", "WELLBEING_PROFESSIONAL"].includes(membership.role))
    return <WorkspaceShell title={t("Support directory review")}><p className="panel">{t("Support-directory reviewer access is required.")}</p></WorkspaceShell>;
  const tenantId = membership.tenant_id;
  const canApprovePublic = membership.role === "ORG_ADMIN";
  const [{ data, error }, publicPage, approvals] = await Promise.all([
    supabase.from("sweep_support_directory").select("*").eq("tenant_id", tenantId).order("created_at", { ascending: false }),
    canApprovePublic
      ? supabase.from("sweep_support_public_pages").select("public_id").eq("tenant_id", tenantId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    canApprovePublic
      ? supabase.from("sweep_support_public_approvals").select("listing_id").eq("tenant_id", tenantId).eq("is_public", true)
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (error) throw new Error("Unable to load support listings.");
  const publicApprovals = new Set((approvals.data ?? []).map((item) => item.listing_id));
  const publicControlsUnavailable = Boolean(publicPage.error || approvals.error);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  return <WorkspaceShell title={t("Support directory review")}>
    {canApprovePublic && (
      <section className="panel mb-6 space-y-2" aria-labelledby="public-support">
        <h2 id="public-support" className="text-xl font-semibold">{t("Public support directory")}</h2>
        {publicControlsUnavailable ? (
          <p role="status">{t("Public directory controls are unavailable.")}</p>
        ) : (
          <>
            <p className="muted">{t("The shared link shows only current listings approved for public display.")}</p>
            {publicUpdate === "approve" && <p role="status">{t("Approved for public display.")}</p>}
            {publicUpdate === "withdraw" && <p role="status">{t("Removed from the public directory.")}</p>}
            {publicUpdate === "unavailable" && <p role="alert">{t("The public listing could not be updated.")}</p>}
            {publicPage.data && (
              <Link prefetch={false} className="inline-flex min-h-11 items-center text-teal-800 underline" href={`/support/public/${publicPage.data.public_id}`}>
                {t("Open public directory")}
              </Link>
            )}
          </>
        )}
      </section>
    )}
    <div className="grid gap-6 lg:grid-cols-2">
      <form className="panel space-y-4" action={addListing}>
        <h2 className="text-xl font-semibold">{t("Add a verified service")}</h2>
        <p className="muted">{t("Enter only organization-verified details. This listing will be visible to signed-in members of this organization after review. It does not create a support request or notify a responder.")}</p>
        <input type="hidden" name="tenantId" value={membership.tenant_id} />
        <label className="block text-sm">{t("Service name")}<input name="serviceName" className="field" required maxLength={200} /></label>
        <label className="block text-sm">{t("Service type")}<select className="field" name="serviceType" defaultValue="INTERNAL"><option value="INTERNAL">{t("Internal")}</option><option value="EXTERNAL">{t("External")}</option><option value="COMMUNITY">{t("Community")}</option><option value="EMERGENCY">{t("Emergency")}</option></select></label>
        <label className="block text-sm">{t("Coverage")}<textarea className="field" name="coverage" required maxLength={1500} /></label>
        <label className="block text-sm">{t("Eligibility")}<textarea className="field" name="eligibility" required maxLength={1500} /></label>
        <label className="block text-sm">{t("Operating hours and response expectations")}<textarea className="field" name="operatingHours" required maxLength={1000} /></label>
        <label className="block text-sm">{t("How to contact this service")}<textarea className="field" name="contactInstructions" required maxLength={2000} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">{t("Contact page (optional)")}<input type="url" className="field" name="contactUrl" placeholder="https://" /></label>
          <label className="block text-sm">{t("Phone (optional)")}<input className="field" name="phone" maxLength={80} /></label>
          <label className="block text-sm">{t("Email (optional)")}<input type="email" className="field" name="email" maxLength={254} /></label>
          <label className="block text-sm">{t("Languages (comma separated)")}<input className="field" name="languages" required maxLength={300} /></label>
        </div>
        <label className="block text-sm">{t("Accessibility information")}<textarea className="field" name="accessibility" required maxLength={1500} /></label>
        <label className="block text-sm">{t("Cost information; state unknown when unverified")}<textarea className="field" name="costInformation" required maxLength={1000} /></label>
        <label className="block text-sm">{t("Jurisdiction code")}<input className="field" name="jurisdictionCode" required maxLength={2} placeholder="NG" /></label>
        <label className="block text-sm">{t("Verification source URL")}<input type="url" className="field" name="sourceUrl" required placeholder="https://" /></label>
        <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm">{t("Last verified on")}<input type="date" className="field" name="lastVerifiedOn" max={today} required /></label><label className="block text-sm">{t("Review due on")}<input type="date" className="field" name="reviewDueOn" min={today} required /></label></div>
        <label className="flex gap-3 text-sm leading-6"><input className="mt-1" type="checkbox" name="confirmed" required />{t("I verified the service, contact route, eligibility, hours, languages and source. I will withdraw this entry if any detail becomes unsafe or inaccurate.")}</label>
        <button className="button">{t("Save verified listing")}</button>
      </form>
      <div className="space-y-4">
        {data?.map((entry) => {
          const current = entry.is_active && entry.last_verified_on <= today && entry.review_due_on >= today;
          const isPublic = publicApprovals.has(entry.id);
          return <article className="panel" key={entry.id}>
            <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="text-lg font-semibold">{entry.service_name}</h2><span className={current ? "text-sm text-teal-800" : "text-sm text-amber-900"}>{current ? t("Current review") : t("Expired or withdrawn")}</span></div>
            <p className="muted mt-2">{entry.service_type} · {entry.jurisdiction_code} · {t("Verified")} {new Date(`${entry.last_verified_on}T00:00:00`).toLocaleDateString(locale)} · {t("Review due")} {new Date(`${entry.review_due_on}T00:00:00`).toLocaleDateString(locale)}</p>
            <p className="mt-3 text-sm">{entry.coverage}</p><p className="mt-2 text-sm"><strong>{t("Eligibility")}:</strong> {entry.eligibility}</p><p className="mt-2 text-sm"><strong>{t("Hours")}:</strong> {entry.operating_hours}</p>
            {entry.is_active && <form action={withdrawListing} className="mt-4"><input type="hidden" name="tenantId" value={membership.tenant_id} /><input type="hidden" name="listingId" value={entry.id} /><button className="text-sm underline">{t("Withdraw listing")}</button></form>}
            {canApprovePublic && !publicControlsUnavailable && (current || isPublic) && (
              <form action={setPublicListing} className="mt-4 space-y-3 border-t pt-4">
                <input type="hidden" name="tenantId" value={tenantId} />
                <input type="hidden" name="listingId" value={entry.id} />
                <input type="hidden" name="operation" value={isPublic ? "withdraw" : "approve"} />
                {isPublic ? (
                  <button className="min-h-11 text-sm text-teal-800 underline">{t("Remove from public directory")}</button>
                ) : (
                  <>
                    <details>
                      <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-teal-800 underline">
                        {t("Preview public listing details")}
                      </summary>
                      <SupportListingDetails entry={entry} t={t} />
                    </details>
                    <label className="flex min-h-11 items-start gap-3 text-sm">
                      <input type="checkbox" name="publicConfirmed" required className="mt-1" />
                      {t("The organization has approved these exact details for anyone with the directory link.")}
                    </label>
                    <button className="button">{t("Approve public display")}</button>
                  </>
                )}
              </form>
            )}
          </article>;
        })}
        {!data?.length && <p className="panel muted">{t("No verified support listings are recorded for this organization.")}</p>}
      </div>
    </div>
  </WorkspaceShell>;
}
