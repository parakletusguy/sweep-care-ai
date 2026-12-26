import type { Metadata } from "next";
import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace-shell";
import { climateLibraryPath, climatePageSize, climatePeriods, climateReviewerRoles, climateTemplateContexts, climateViews, cop31, currentClimateResources } from "@/lib/climate-library";
import { serverLocale } from "@/lib/server-locale";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { scenarios } from "@/app/organisation-entry-copy";
import { withdrawClimateResource } from "./actions";
import { ClimateReviewForm } from "./review-form";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

function listedKey<T extends Record<string, string>>(values: T, key?: string) {
  return key && Object.hasOwn(values, key) ? key as keyof T & string : undefined;
}

export default async function ClimateLibraryPage({ searchParams }: {
  searchParams: Promise<{ tenant?: string; view?: string; period?: string; template?: string; page?: string; result?: string }>;
}) {
  const params = await searchParams;
  const [{ supabase, membership, memberships }, { locale, t }] = await Promise.all([workspaceContext(params.tenant), serverLocale()]);
  const tenant = membership?.tenant_id;
  const view = listedKey(climateViews, params.view);
  const period = listedKey(climatePeriods, params.period);
  const template = climateTemplateContexts.find((context) => context === params.template);
  const page = Number(params.page);
  const offset = Number.isInteger(page) && page > 1 && page < 10000 ? (page - 1) * climatePageSize : 0;
  const reply = tenant ? await currentClimateResources(supabase, tenant, { view, period, template, offset }) : null;
  const items = reply?.data ?? [];
  const reviewer = membership && climateReviewerRoles.includes(membership.role);
  const activeFilters = { ...(view && { view }), ...(period && { period }), ...(template && { template }) };
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const linkClass = "inline-flex min-h-11 items-center text-teal-800 underline";

  return (
    <WorkspaceShell title={t("Climate and environment library")} supportTenant={tenant}>
      {memberships.length > 1 && <nav className="mb-4 flex flex-wrap gap-x-4" aria-label={t("Organization")}>
        {memberships.map((member) => <Link key={member.tenant_id} href={climateLibraryPath(member.tenant_id)} className={linkClass} aria-current={member.tenant_id === tenant ? "page" : undefined}>{tenantName(member.sweep_tenants)}</Link>)}
      </nav>}
      {tenant ? <div className="space-y-5">
        {params.result === "approved" && <p className="panel" role="status">{t("Climate source approved.")}</p>}
        {params.result === "withdrawn" && <p className="panel" role="status">{t("Climate source withdrawn.")}</p>}
        {params.result === "unavailable" && <p className="panel" role="alert">{t("The climate source update could not be saved.")}</p>}
        <form className="panel space-y-4" action="/resources/climate" method="get">
          <input type="hidden" name="tenant" value={tenant} />
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">{t("Library view")}
              <select className="field" name="view" defaultValue={view ?? ""}>
                <option value="">{t("All views")}</option>
                {Object.entries(climateViews).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
              </select>
            </label>
            <label className="block">{t("Source date")}
              <select className="field" name="period" defaultValue={period ?? ""}>
                <option value="">{t("All dates")}</option>
                {Object.entries(climatePeriods).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
              </select>
            </label>
            <label className="block">{t("Related template")}
              <select className="field" name="template" defaultValue={template ?? ""}>
                <option value="">{t("Any template")}</option>
                {scenarios.map((scenario) => <option key={scenario.id} value={scenario.id}>{scenario.tool[locale]}</option>)}
              </select>
            </label>
          </div>
          <button className="button">{t("Filter resources")}</button>
          {Object.keys(activeFilters).length > 0 && <Link href={climateLibraryPath(tenant)} className={`${linkClass} ms-4`}>{t("Clear filters")}</Link>}
          <p className="muted">{t("COP31 filters use the verified publication date. New and Updated covers the last 30 days.")}{" "}<a href={cop31.closingSource} rel="noreferrer" className="text-teal-800 underline">{t("COP31 closing plenary")}</a></p>
        </form>
        {reviewer && <ClimateReviewForm tenant={tenant} locale={locale} invalid={params.result === "invalid"} />}
        {reply?.error ? <p role="alert" className="panel">{t("Climate resources are unavailable.")}</p> : items.length ? (
          <ul className="grid gap-4 md:grid-cols-2">
            {items.slice(0, climatePageSize).map((item) => (
              <li key={item.id} className="panel min-w-0 space-y-3 break-words">
                <h2 className="text-xl font-semibold"><a href={item.url} className={linkClass} rel="noreferrer" lang={item.language_code}>{item.title}</a></h2>
                <p>{item.source_publisher} · {item.source_region} · {item.language_code}</p>
                <p lang={item.language_code} className="whitespace-pre-wrap">{item.excerpt}</p>
                <dl className="space-y-1 text-sm">
                  {[
                    [t("Suggested use"), item.suggested_use], [t("Rights and access terms"), item.source_rights],
                    [t("Topic tags"), item.tags], [t("Library view"), (item.climate_views as string[]).map((key) => listedKey(climateViews, key)).flatMap((key) => key ? [t(climateViews[key])] : []).join(" · ")],
                  ].map(([label, value]) => <div key={label}><dt className="inline font-medium">{label} </dt><dd className="inline">{value}</dd></div>)}
                  {[
                    [t("Published on"), item.source_published_on], [t("Last updated"), item.source_updated_on],
                    [t("Source verified on"), item.source_verified_on], [t("Review due"), item.review_due_on],
                  ].map(([label, value]) => value && <div key={label}><dt className="inline font-medium">{label} </dt><dd className="inline"><time dateTime={value}>{date.format(new Date(value))}</time></dd></div>)}
                  {!item.source_published_on && <div><dt className="inline font-medium">{t("Published on")} </dt><dd className="inline">{t("Date unverified")}</dd></div>}
                </dl>
                {reviewer && <form action={withdrawClimateResource.bind(null, tenant, item.id)}><button className={linkClass}>{t("Withdraw climate source")}<span className="sr-only"> {item.title}</span></button></form>}
              </li>
            ))}
          </ul>
        ) : <p className="panel">{t("No current approved sources match these filters.")}</p>}
        {(offset > 0 || items.length > climatePageSize) && <nav className="flex gap-4" aria-label={t("Resource pages")}>
          {offset > 0 && <Link href={climateLibraryPath(tenant, { ...activeFilters, page: String(offset / climatePageSize) })} className={linkClass}>{t("Previous page")}</Link>}
          {items.length > climatePageSize && <Link href={climateLibraryPath(tenant, { ...activeFilters, page: String(offset / climatePageSize + 2) })} className={linkClass}>{t("Next page")}</Link>}
        </nav>}
      </div> : <p className="panel">{t("Organization membership is required to view these resources.")}</p>}
    </WorkspaceShell>
  );
}
