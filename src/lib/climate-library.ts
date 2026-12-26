import type { createClient } from "@/lib/supabase/server";
import type { UiPhrase } from "@/lib/ui-copy";

export const climateAudience = "CLIMATE_LIBRARY";
export const climateReviewerRoles = ["ORG_ADMIN", "WELLBEING_PROFESSIONAL"];
export const climateViews = {
  community: "Community",
  "field-teams": "Field Teams",
  "programme-design": "Programme Design",
  policy: "Policy",
  training: "Training",
} as const satisfies Record<string, UiPhrase>;
export const climatePeriods = {
  pre: "Pre-COP31",
  during: "During COP31",
  post: "Post-COP31",
  recent: "New and Updated",
} as const satisfies Record<string, UiPhrase>;

export const climateTemplateContexts = ["classroom", "centre", "training", "recovery"] as const;
export const climateMeasureCode = /^[A-Za-z0-9_.:-]{1,100}$/;
export const cop31 = {
  start: "2026-11-09",
  end: "2026-11-22",
  closingSource: "https://unfccc.int/event/closing-plenary-meetings-of-the-cop/cmp/cma-3",
};
export const climatePageSize = 24;

export function climateLibraryPath(tenant: string, filters: Record<string, string> = {}) {
  return `/resources/climate?${new URLSearchParams({ tenant, ...filters })}`;
}

type ClimateResourceFilters = {
  view?: keyof typeof climateViews;
  period?: keyof typeof climatePeriods;
  template?: (typeof climateTemplateContexts)[number];
  measure?: string;
  offset?: number;
  limit?: number;
};

export function currentClimateResources(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenant: string,
  filters: ClimateResourceFilters = {},
) {
  const today = new Date();
  const offset = filters.offset ?? 0;
  const limit = filters.limit ?? climatePageSize + 1;
  let query = supabase.from("sweep_knowledge_resources").select(
    "id,title,url,excerpt,tags,language_code,approved_at,review_due_on,climate_views,source_publisher,source_region,source_rights,suggested_use,source_published_on,source_updated_on,source_verified_on",
  ).eq("tenant_id", tenant).eq("audience", `{${climateAudience}}`).eq("is_active", true)
    .gte("review_due_on", today.toISOString().slice(0, 10));
  if (filters.view) query = query.contains("climate_views", [filters.view]);
  if (filters.template) query = query.contains("climate_template_contexts", [filters.template]);
  if (filters.measure) query = query.eq("climate_action_measure", filters.measure);

  switch (filters.period) {
    case "pre": query = query.lt("source_published_on", cop31.start); break;
    case "during": query = query.gte("source_published_on", cop31.start).lte("source_published_on", cop31.end); break;
    case "post": query = query.gt("source_published_on", cop31.end); break;
    case "recent": {
      const recent = new Date(today);
      recent.setUTCDate(recent.getUTCDate() - 29);
      const cutoff = recent.toISOString().slice(0, 10);
      query = query.or(`source_published_on.gte.${cutoff},source_updated_on.gte.${cutoff}`);
      break;
    }
  }

  return query.order("source_published_on", { ascending: false, nullsFirst: false })
    .order("id").range(offset, offset + limit - 1);
}
