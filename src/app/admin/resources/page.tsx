import { serverLocale } from "@/lib/server-locale";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { z } from "zod";
import { WorkspaceShell } from "@/components/workspace-shell";
import { climateAudience } from "@/lib/climate-library";
import { programmeAudience } from "@/app/reports/actions/action-data";
import { workspaceContext, requireRole } from "@/lib/workspace";
import { rsuStarterResources } from "./rsu-starter-resources";

async function addResource(form: FormData) {
  "use server";
  const parsed = z
    .object({
      tenantId: z.string().uuid(),
      title: z.string().min(2).max(200),
      url: z.string().url().startsWith("https://"),
      excerpt: z.string().min(10).max(6000),
      tags: z.string().min(2).max(500),
      queryVariants: z
        .string()
        .max(4000)
        .transform((value) => [
          ...new Set(
            value
              .split(/\r?\n/)
              .map((variant) => variant.trim())
              .filter(Boolean),
          ),
        ])
        .refine((variants) => variants.length <= 40),
      audience: z.literal("PARTICIPANT"),
      languageCode: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/),
      jurisdictionCode: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^GLOBAL$|^[A-Z]{2}$/),
      reviewDueOn: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .refine((value) => {
          const date = new Date(`${value}T00:00:00.000Z`);
          return (
            !Number.isNaN(date.valueOf()) &&
            date.toISOString().slice(0, 10) === value &&
            value >= new Date().toISOString().slice(0, 10)
          );
        }),
      referralInstructions: z.string().trim().max(2000).optional(),
      confirmed: z.literal("on"),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) throw new Error("Resource metadata is incomplete or invalid.");
  const values = parsed.data;
  const { supabase, user, membership } = await workspaceContext(
    values.tenantId,
  );
  requireRole(membership?.role, ["ORG_ADMIN", "WELLBEING_PROFESSIONAL"]);
  const { error } = await supabase.from("sweep_knowledge_resources").insert({
    tenant_id: values.tenantId,
    title: values.title,
    url: values.url,
    excerpt: values.excerpt,
    tags: values.tags,
    query_variants: values.queryVariants,
    audience: [values.audience],
    language_code: values.languageCode,
    jurisdiction_code: values.jurisdictionCode,
    review_due_on: values.reviewDueOn,
    referral_instructions: values.referralInstructions || null,
    approved_by: user.id,
  });
  if (error) throw new Error("Unable to save approved resource.");
  revalidatePath("/admin/resources");
}

async function withdrawResource(form: FormData) {
  "use server";
  const parsed = z
    .object({ tenantId: z.string().uuid(), resourceId: z.string().uuid() })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) throw new Error("Invalid guide entry.");

  const { tenantId, resourceId } = parsed.data;
  const { supabase, membership } = await workspaceContext(tenantId);
  requireRole(membership?.role, ["ORG_ADMIN", "WELLBEING_PROFESSIONAL"]);
  const { data, error } = await supabase
    .from("sweep_knowledge_resources")
    .update({ is_active: false })
    .eq("tenant_id", tenantId)
    .eq("id", resourceId)
    .not("audience", "cs", `{${climateAudience}}`)
    .not("audience", "cs", `{${programmeAudience}}`)
    .eq("is_active", true)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("Unable to withdraw guide entry.");
  revalidatePath("/admin/resources");
}

export default async function ResourcePage({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string; starter?: string }>;
}) {
  const { locale, t } = await serverLocale();
  const { tenant, starter } = await searchParams;
  const { supabase, membership } = await workspaceContext(tenant);
  if (
    !membership ||
    !["ORG_ADMIN", "WELLBEING_PROFESSIONAL"].includes(membership.role)
  )
    return (
      <WorkspaceShell title={t("Approved resources")}>
        <p className="panel">{t("Resource-review access is required.")}</p>
      </WorkspaceShell>
    );
  const { data, error } = await supabase
    .from("sweep_knowledge_resources")
    .select(
      "id,title,url,excerpt,query_variants,audience,language_code,jurisdiction_code,approved_at,review_due_on,referral_instructions,is_active",
    )
    .eq("tenant_id", membership.tenant_id)
    .not("audience", "cs", `{${climateAudience}}`)
    .not("audience", "cs", `{${programmeAudience}}`)
    .order("approved_at", { ascending: false });
  if (error) throw new Error("Unable to load approved resources.");
  const today = new Date().toISOString().slice(0, 10);
  const selected = rsuStarterResources.find((resource) => resource.id === starter);
  return (
    <WorkspaceShell title={t("Approved resources")} supportTenant={membership.tenant_id}>
      <Link href={`/admin/resources/programmes?tenant=${membership.tenant_id}`} className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline">{t("Review programme options")}</Link>
      {(starter === "rsu" || selected) && (
        <section className="panel mb-6 space-y-2" aria-labelledby="rsu-starter-resources">
          <h2 className="text-xl font-semibold" id="rsu-starter-resources">{t("RSU Wellbeing Guide starter sources")}</h2>
          <p>{t("Choose a draft to review its wording and original source. Set a review date and confirm approval before adding it for participants.")}</p>
          <ul className="flex flex-wrap gap-x-4">
            {rsuStarterResources.map((resource) => (
              <li key={resource.id}>
                <Link
                  className="inline-flex min-h-11 items-center text-teal-800 underline"
                  href={`/admin/resources?tenant=${membership.tenant_id}&starter=${resource.id}#review-source`}
                  aria-current={selected?.id === resource.id ? "page" : undefined}
                  lang="en"
                >
                  {resource.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-6 md:grid-cols-2">
        <form key={selected?.id ?? "new"} className="panel space-y-4" action={addResource}>
          <h2 className="text-xl font-semibold" id="review-source">
            {t("Review and add a source")}
          </h2>
          {selected && (
            <p>
              <a className="text-teal-800 underline" href={selected.url} target="_blank" rel="noreferrer" lang="en">
                {selected.publisher} · {selected.sourceEdition}
              </a>
            </p>
          )}
          <p className="muted">
            {t(
              "Withdraw entries that need correction. Add a separately reviewed replacement when it is ready.",
            )}
          </p>
          <input type="hidden" name="tenantId" value={membership.tenant_id} />
          <label className="block text-sm">
            {t("Title")}
            <input
              className="field"
              name="title"
              defaultValue={selected?.title}
              required
              minLength={2}
              maxLength={200}
            />
          </label>
          <label className="block text-sm">
            {t("Original source URL")}
            <input
              type="url"
              className="field"
              name="url"
              defaultValue={selected?.url}
              required
              placeholder="https://"
            />
          </label>
          <label className="block text-sm">
            {t("Approved resource text")}
            <textarea
              className="field"
              name="excerpt"
              defaultValue={selected?.excerpt}
              required
              minLength={10}
              maxLength={6000}
              rows={7}
            />
          </label>
          <label className="block text-sm">
            {t("Topic tags")}
            <input
              className="field"
              name="tags"
              defaultValue={selected?.tags}
              required
              placeholder={t("For example: sleep, work, stress")}
            />
          </label>
          <label className="block text-sm">
            {t("Approved answer variants (one per line)")}
            <textarea
              className="field"
              name="queryVariants"
              defaultValue={selected?.queryVariants.join("\n")}
              maxLength={4000}
              rows={4}
              placeholder={t("For example: sleep, work, stress")}
            />
          </label>
          <fieldset className="rounded-xl border p-4">
            <legend className="px-1 text-sm font-semibold">
              {t("Audience")}
            </legend>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                name="audience"
                value="PARTICIPANT"
                defaultChecked
                required
              />
              {t("Participant audience")}
            </label>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              {t("Source language code")}
              <input
                className="field"
                name="languageCode"
                defaultValue={selected ? "en" : undefined}
                required
                maxLength={35}
                placeholder={t("For example: en or fr")}
              />
            </label>
            <label className="block text-sm">
              {t("Jurisdiction code")}
              <input
                className="field"
                name="jurisdictionCode"
                defaultValue={selected ? "GLOBAL" : undefined}
                required
                maxLength={6}
                placeholder={t("For example: NG or GLOBAL")}
              />
            </label>
          </div>
          <label className="block text-sm">
            {t("Review due date")}
            <input
              className="field"
              type="date"
              name="reviewDueOn"
              min={today}
              required
            />
          </label>
          <label className="block text-sm">
            {t("Referral instructions (optional)")}
            <textarea
              className="field"
              name="referralInstructions"
              defaultValue={selected?.referralInstructions}
              maxLength={2000}
              rows={3}
            />
          </label>
          <label className="flex gap-3 text-sm leading-6">
            <input type="checkbox" name="confirmed" required className="mt-1" />
            {t(
              "I have reviewed this answer, audience, language, jurisdiction and review date, and approve this entry for participants.",
            )}
          </label>
          <button className="button">{t("Approve and add resource")}</button>
        </form>
        <div className="space-y-4">
          {data?.map((r) => (
            <article className="panel" key={r.id}>
              <a
                className="font-semibold text-teal-800 underline"
                href={r.url}
                target="_blank"
                rel="noreferrer"
              >
                {r.title}
              </a>
              <p className="mt-2 text-xs text-slate-500">
                {t("Reviewed on")} {new Date(r.approved_at).toLocaleDateString(locale)}
                {" · "}
                {t("Review due")} {r.review_due_on
                  ? new Date(`${r.review_due_on}T00:00:00`).toLocaleDateString(locale)
                  : t("Not set")}
              </p>
              <p className="muted mt-2">
                {t("Audience")}: {r.audience?.join(", ") || t("Not set")} · {t("Language")}: {r.language_code || t("Not set")} · {t("Jurisdiction")}: {r.jurisdiction_code || t("Not set")}
              </p>
              <p className="muted mt-3 whitespace-pre-wrap">{r.excerpt}</p>
              {r.query_variants?.length ? (
                <p className="mt-3 text-xs text-slate-500">
                  {t("Approved answer variants (one per line)")}: {r.query_variants.join(" · ")}
                </p>
              ) : null}
              {r.referral_instructions ? (
                <p className="muted mt-3 whitespace-pre-wrap">
                  <span className="font-semibold">{t("Referral instructions")}:</span>{" "}
                  {r.referral_instructions}
                </p>
              ) : null}
              {!r.is_active ? (
                <p className="mt-4 text-sm font-medium text-slate-700">
                  {t("Withdrawn from the participant guide")}
                </p>
              ) : r.audience?.includes("PARTICIPANT") &&
              r.language_code &&
              r.jurisdiction_code &&
              r.review_due_on &&
              r.review_due_on >= today ? (
                <p className="mt-4 text-sm font-medium text-teal-800">
                  {t("Resource is ready for the participant guide")}
                </p>
              ) : (
                <p className="mt-4 text-sm text-amber-900">
                  {t("Not shown to participants until complete current review metadata is added.")}
                </p>
              )}
              {r.is_active ? (
                <form action={withdrawResource} className="mt-3">
                  <input type="hidden" name="tenantId" value={membership.tenant_id} />
                  <input type="hidden" name="resourceId" value={r.id} />
                  <button className="min-h-11 rounded px-2 text-sm font-medium text-teal-800 underline focus-visible:outline focus-visible:outline-2">
                    {t("Withdraw this guide entry")}
                  </button>
                </form>
              ) : null}
            </article>
          ))}
          {!data?.length ? (
            <p className="panel muted">
              {t("No organization resources are approved yet.")}
            </p>
          ) : null}
        </div>
      </div>
    </WorkspaceShell>
  );
}
