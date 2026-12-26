import Link from "next/link";
import { climateLibraryPath, climateTemplateContexts, currentClimateResources } from "@/lib/climate-library";
import type { Locale } from "@/lib/locale";
import { uiText } from "@/lib/ui-copy";

export async function RelatedClimateResources({ supabase, tenant, locale, context }: {
  supabase: Parameters<typeof currentClimateResources>[0]; tenant: string; locale: Locale;
  context: { template: string } | { measure: string };
}) {
  const template = "template" in context ? climateTemplateContexts.find((key) => key === context.template) : undefined;
  const measure = "measure" in context ? context.measure : undefined;
  if (!template && !measure) return null;

  const { data, error } = await currentClimateResources(supabase, tenant, { template, measure, limit: 4 });
  if (error || !data?.length) return null;

  const t = uiText(locale);
  return (
    <section className="panel space-y-3" aria-label={t("Related climate resources")}>
      <h2 className="text-xl font-semibold">{t("Related climate resources")}</h2>
      <ul className="divide-y">
        {data.map(({ id, title, url, source_publisher, suggested_use, language_code }) => (
          <li key={id} className="break-words py-2">
            <a href={url} rel="noreferrer" lang={language_code} className="inline-flex min-h-11 items-center text-teal-800 underline">{title}</a>
            <p className="muted">{source_publisher} · {suggested_use}</p>
          </li>
        ))}
      </ul>
      {template && <Link href={climateLibraryPath(tenant, { template })} className="inline-flex min-h-11 items-center text-teal-800 underline">{t("Browse related resources")}</Link>}
    </section>
  );
}
