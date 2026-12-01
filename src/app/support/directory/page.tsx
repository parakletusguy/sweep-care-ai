import Link from "next/link";
import { SupportListingDetails } from "@/components/support-listing-details";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { currentSupportListings, type SupportDirectoryRecord } from "@/domain/support/directory";

export default async function SupportDirectoryPage({ searchParams }: { searchParams: Promise<{ tenant?: string }> }) {
  const { t } = await serverLocale();
  const { tenant } = await searchParams;
  const { supabase, membership, memberships } = await workspaceContext(tenant);
  const needsChoice = !tenant && memberships.length > 1;
  const choices = memberships.length > 1 ? (
    <nav aria-label={t("Organization")} className="panel mb-5">
      <p className="mb-3">{t("Choose an organization to view its support directory.")}</p>
      <ul className="flex flex-wrap gap-2">
        {memberships.map((item) => (
          <li key={item.tenant_id}>
            <Link
              href={`/support/directory?tenant=${item.tenant_id}`}
              aria-current={tenant === item.tenant_id ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-lg border px-3 text-sm text-teal-800 underline focus-visible:outline focus-visible:outline-2 aria-[current=page]:bg-teal-50 aria-[current=page]:font-semibold"
            >
              {tenantName(item.sweep_tenants)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  ) : null;
  if (needsChoice || !membership) {
    return (
      <WorkspaceShell title={t("Support directory")}>
        {choices}
        {!needsChoice && (
          <p className="panel">{t("An organization membership is required to view its support directory.")}</p>
        )}
      </WorkspaceShell>
    );
  }
  const { data, error } = await supabase.from("sweep_support_directory").select("id,service_name,service_type,coverage,eligibility,operating_hours,contact_instructions,contact_url,phone,email,languages,accessibility,cost_information,jurisdiction_code,source_url,last_verified_on,review_due_on,is_active").eq("tenant_id", membership.tenant_id).eq("is_active", true);
  if (error) throw new Error("Unable to load your organization support directory.");
  const listings = currentSupportListings((data ?? []) as SupportDirectoryRecord[]);
  return <WorkspaceShell title={t("Support directory")} supportTenant={membership.tenant_id}>
    {choices}
    <h2 className="mb-3 text-xl font-semibold">{tenantName(membership.sweep_tenants)}</h2>
    <p className="panel mb-5">{t("These organization-verified listings are informational. Opening a listing does not send a request or notify a responder. If you are in immediate danger, use your local emergency service.")}</p>
    <div className="grid gap-4 md:grid-cols-2">{listings.map((entry) => <article className="panel" key={entry.id}>
      <h3 className="text-xl font-semibold">{entry.service_name}</h3>
      <SupportListingDetails entry={entry} t={t} />
    </article>)}{listings.length === 0 && <p className="panel muted">{t("No current verified listings are available for this organization yet. If you need support, seek options through a trusted local provider.")}</p>}</div>
  </WorkspaceShell>;
}
