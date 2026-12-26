import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { findingCode, programmeAudience } from "@/app/reports/actions/action-data";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { calendarDate } from "@/lib/validation/calendar-date";
import { requireRole, workspaceContext } from "@/lib/workspace";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

const reviewerRoles = ["ORG_ADMIN", "WELLBEING_PROFESSIONAL"];
const uuid = z.string().uuid();
const text = (limit: number, min = 1) => z.string().trim().min(min).max(limit);
const optionFields = z.object({
  title: text(200, 2), url: z.string().trim().max(3000).url().startsWith("https://"), description: text(6000, 10),
  measure: findingCode, responsibleRole: text(200), requirements: text(2000), successCriterion: text(1000),
  language: z.string().trim().toLowerCase().max(35).regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/),
  reviewDueOn: calendarDate.refine((value) => value >= new Date().toISOString().slice(0, 10)), confirmed: z.literal("on"),
});

function reviewPath(tenant: string, result: string) {
  return `/admin/resources/programmes?${new URLSearchParams({ tenant, result })}`;
}

async function approveOption(tenant: string, id: string, form: FormData) {
  "use server";
  if (!uuid.safeParse(tenant).success || !uuid.safeParse(id).success) redirect("/admin/resources/programmes");
  const { supabase, user, membership } = await workspaceContext(tenant);
  requireRole(membership?.role, reviewerRoles);
  const parsed = optionFields.safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect(reviewPath(tenant, "invalid"));
  const value = parsed.data;
  const { error } = await supabase.from("sweep_knowledge_resources").insert({
    id, tenant_id: tenant, approved_by: user.id, title: value.title, url: value.url, excerpt: value.description,
    tags: "programme", audience: [programmeAudience], language_code: value.language, jurisdiction_code: "NG",
    review_due_on: value.reviewDueOn, programme_measure: value.measure, programme_responsible_role: value.responsibleRole,
    programme_requirements: value.requirements, programme_success_criterion: value.successCriterion,
  });
  redirect(reviewPath(tenant, error ? "unavailable" : "approved"));
}

async function withdrawOption(tenant: string, id: string) {
  "use server";
  if (!uuid.safeParse(tenant).success || !uuid.safeParse(id).success) redirect("/admin/resources/programmes");
  const { supabase, membership } = await workspaceContext(tenant);
  requireRole(membership?.role, reviewerRoles);
  const { data, error } = await supabase.from("sweep_knowledge_resources").update({ is_active: false })
    .eq("id", id).eq("tenant_id", tenant).eq("audience", `{${programmeAudience}}`).eq("is_active", true).select("id").maybeSingle();
  redirect(reviewPath(tenant, error || !data ? "unavailable" : "withdrawn"));
}

export default async function ProgrammeOptionsPage({ searchParams }: { searchParams: Promise<{ tenant?: string; result?: string }> }) {
  const { tenant, result } = await searchParams;
  const [{ supabase, membership }, { t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const title = t("Review programme options");
  if (!membership || !reviewerRoles.includes(membership.role)) {
    return <WorkspaceShell title={title}><p className="panel">{t("Resource-review access is required.")}</p></WorkspaceShell>;
  }
  const tenantId = membership.tenant_id;
  const { data: options, error } = await supabase.from("sweep_knowledge_resources").select(
    "id,title,url,excerpt,programme_measure,programme_responsible_role,programme_requirements,programme_success_criterion,review_due_on,is_active",
  ).eq("tenant_id", tenantId).eq("audience", `{${programmeAudience}}`).order("approved_at", { ascending: false }).limit(100);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <WorkspaceShell title={title} supportTenant={tenantId}>
      <Link href={`/admin/resources?tenant=${tenantId}`} className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline">{t("Approved resources")}</Link>
      <div className="grid gap-5 lg:grid-cols-2">
        <form className="panel space-y-4" action={approveOption.bind(null, tenantId, randomUUID())}>
          <h2 className="text-xl font-semibold">{t("Approve a programme option")}</h2>
          {result === "invalid" && <p role="alert">{t("Check the source, finding measure and review details.")}</p>}
          {result === "unavailable" && <p role="alert">{t("The programme option could not be saved.")}</p>}
          {result === "approved" && <p role="status">{t("Programme option approved.")}</p>}
          {result === "withdrawn" && <p role="status">{t("Programme option withdrawn.")}</p>}
          <label className="block">{t("Title")}<input className="field" name="title" minLength={2} maxLength={200} required /></label>
          <label className="block">{t("Original source URL")}<input className="field" name="url" type="url" placeholder="https://" maxLength={3000} required /></label>
          <label className="block">{t("Suggested programme approach")}<textarea className="field" name="description" rows={3} minLength={10} maxLength={6000} required /></label>
          <label className="block">{t("Finding measure code")}<input className="field" name="measure" aria-describedby="programme-measure-help" maxLength={128} required /></label>
          <p id="programme-measure-help" className="muted text-sm">{t("Use the exact measure code shown for the released finding.")}</p>
          <label className="block">{t("Responsible role")}<input className="field" name="responsibleRole" maxLength={200} required /></label>
          <label className="block">{t("Implementation requirements")}<textarea className="field" rows={3} name="requirements" maxLength={2000} required /></label>
          <label className="block">{t("Success criterion")}<textarea className="field" rows={2} name="successCriterion" maxLength={1000} required /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">{t("Source language code")}<input className="field" name="language" defaultValue="en" maxLength={35} required /></label>
            <label className="block">{t("Review due date")}<input className="field" type="date" name="reviewDueOn" min={today} required /></label>
          </div>
          <label className="flex min-h-11 items-start gap-2"><input className="mt-1" name="confirmed" type="checkbox" required />{t("I reviewed the source and suitability of this option for the named measure.")}</label>
          <button className="button">{t("Approve programme option")}</button>
        </form>
        <div className="space-y-4">
          {error ? <p className="panel" role="alert">{t("Programme options are unavailable.")}</p> : options?.length ? options.map((option) => (
            <article className="panel min-w-0 space-y-2 break-words" key={option.id}>
              <h2 className="font-semibold"><a className="inline-flex min-h-11 items-center text-teal-800 underline" href={option.url} rel="noreferrer">{option.title}</a></h2>
              <p>{option.programme_measure} · {t("Review due")} <time dateTime={option.review_due_on}>{option.review_due_on}</time></p>
              <p>{option.excerpt}</p>
              <dl className="space-y-2">
                <div><dt className="font-medium">{t("Responsible role")}</dt><dd>{option.programme_responsible_role}</dd></div>
                <div><dt className="font-medium">{t("Implementation requirements")}</dt><dd>{option.programme_requirements}</dd></div>
                <div><dt className="font-medium">{t("Success criterion")}</dt><dd>{option.programme_success_criterion}</dd></div>
              </dl>
              {option.is_active ? <form action={withdrawOption.bind(null, tenantId, option.id)}>
                <button className="min-h-11 text-teal-800 underline">{t("Withdraw programme option")}<span className="sr-only"> {option.title}</span></button>
              </form> : <p>{t("Programme option withdrawn.")}</p>}
            </article>
          )) : <p className="panel">{t("No programme options have been approved.")}</p>}
        </div>
      </div>
    </WorkspaceShell>
  );
}
