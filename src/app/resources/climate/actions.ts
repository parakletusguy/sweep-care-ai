"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { climateAudience, climateLibraryPath, climateMeasureCode, climateReviewerRoles, climateTemplateContexts, climateViews } from "@/lib/climate-library";
import { requireRole, workspaceContext } from "@/lib/workspace";

const name = (max: number, min = 1) => z.string().trim().min(min).max(max);
const date = z.string().date();
const optionalDate = z.union([date, z.literal("")]).transform((value) => value || null);
const validViews = Object.keys(climateViews);
const resourceInput = z.object({
  title: name(200, 2),
  url: z.string().trim().max(3000).url().startsWith("https://"),
  excerpt: name(6000, 10),
  tags: name(500, 2),
  language: z.string().trim().toLowerCase().max(35).regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/),
  publisher: name(200),
  region: name(120),
  rights: name(500),
  use: name(1000),
  published: optionalDate,
  updated: optionalDate,
  verified: date,
  reviewDue: date,
  views: z.array(z.string().refine((value) => validViews.includes(value))).min(1).max(validViews.length),
  templates: z.array(z.enum(climateTemplateContexts)).max(climateTemplateContexts.length),
  measure: z.string().trim().refine((value) => !value || climateMeasureCode.test(value)),
  confirmed: z.literal("on"),
}).refine(({ published, updated, verified, reviewDue }) => {
  const today = new Date().toISOString().slice(0, 10);
  return verified <= today && reviewDue >= today && (!published || published <= verified)
    && (!updated || (updated <= verified && (!published || updated >= published)));
});

const uuid = z.string().uuid();

async function reviewer(tenant: string) {
  const context = await workspaceContext(tenant);
  requireRole(context.membership?.role, climateReviewerRoles);
  return context;
}

export async function approveClimateResource(tenant: string, resource: string, form: FormData) {
  if (!uuid.safeParse(tenant).success || !uuid.safeParse(resource).success) redirect("/resources/climate");
  const { supabase, user } = await reviewer(tenant);
  const parsed = resourceInput.safeParse({ ...Object.fromEntries(form), views: form.getAll("views"), templates: form.getAll("templates") });
  if (!parsed.success) redirect(climateLibraryPath(tenant, { result: "invalid" }) + "#review-climate-source");

  const value = parsed.data;
  const { error } = await supabase.from("sweep_knowledge_resources").insert({
    id: resource, tenant_id: tenant, approved_by: user.id, audience: [climateAudience],
    title: value.title, url: value.url, excerpt: value.excerpt, tags: value.tags,
    language_code: value.language, jurisdiction_code: "GLOBAL", review_due_on: value.reviewDue,
    climate_views: [...new Set(value.views)], source_publisher: value.publisher, source_region: value.region,
    source_rights: value.rights, suggested_use: value.use, source_published_on: value.published,
    source_updated_on: value.updated, source_verified_on: value.verified,
    climate_template_contexts: [...new Set(value.templates)], climate_action_measure: value.measure || null,
  });
  redirect(climateLibraryPath(tenant, { result: error ? "unavailable" : "approved" }));
}

export async function withdrawClimateResource(tenant: string, resource: string) {
  if (!uuid.safeParse(tenant).success || !uuid.safeParse(resource).success) redirect("/resources/climate");
  const { supabase } = await reviewer(tenant);
  const { data, error } = await supabase.from("sweep_knowledge_resources").update({ is_active: false })
    .eq("tenant_id", tenant).eq("id", resource).eq("audience", `{${climateAudience}}`).eq("is_active", true)
    .select("id").maybeSingle();
  redirect(climateLibraryPath(tenant, { result: error || !data ? "unavailable" : "withdrawn" }));
}
