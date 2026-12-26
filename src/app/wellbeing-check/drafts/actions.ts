"use server";

import { redirect } from "next/navigation";
import { collectionPublicationConfigured } from "@/lib/rsu-pilot/collection-server";
import { workspaceContext } from "@/lib/workspace";
import { collectionPauseVersion, draftFields, draftId, hostDraftPath, hostDraftRoles, hostPublicationPath, publicationDecision, publicationNotice, publicationReference, reviewRevision, saveDraftReference } from "./draft-data";

export async function saveHostDraft(reference: unknown, form: FormData) {
  const parsed = saveDraftReference.safeParse(reference);
  if (!parsed.success) redirect(hostDraftPath());
  const { id, tenant, scenario, revision } = parsed.data;
  const path = hostDraftPath(tenant, revision === 0 ? { context: scenario } : { draft: id });
  const { supabase, membership, user } = await workspaceContext(tenant);
  if (!membership || !hostDraftRoles.includes(membership.role)) redirect(hostDraftPath());

  const fields = draftFields.safeParse(Object.fromEntries(form));
  if (!fields.success) redirect(`${path}&result=invalid`);
  const values = { title: fields.data.title, audience_label: fields.data.audience, privacy_mode: fields.data.privacy,
    opens_on: fields.data.opensOn, closes_on: fields.data.closesOn };

  const result = revision === 0
    ? await supabase.from("sweep_host_campaign_drafts").insert({ ...values, tenant_id: tenant, id, scenario }).select("id").single()
    : await supabase.from("sweep_host_campaign_drafts").update(values).eq("tenant_id", tenant).eq("id", id)
      .eq("created_by", user.id).eq("revision", revision).select("id").maybeSingle();

  if (!result.error && result.data) redirect(`${hostDraftPath(tenant, { draft: id })}&result=saved`);
  if (result.error?.code === "23505") redirect(`${hostDraftPath(tenant, { draft: id })}&result=conflict`);
  redirect(`${path}&result=${result.error ? "unavailable" : "conflict"}`);
}

export async function saveHostReviewCopy(reference: unknown) {
  const parsed = saveDraftReference.safeParse(reference);
  if (!parsed.success || parsed.data.revision === 0) redirect(hostDraftPath());
  const { id, tenant, revision } = parsed.data;
  const path = hostDraftPath(tenant, { draft: id });
  const { supabase, membership } = await workspaceContext(tenant);
  if (!membership || !hostDraftRoles.includes(membership.role)) redirect(hostDraftPath());

  const { data, error } = await supabase.rpc("sweep_save_host_campaign_review_copy", { p_tenant: tenant, p_draft: id, p_revision: revision });
  if (!error && (data === "saved" || data === "already_saved")) redirect(`${path}&review=${revision}&copy=${data}#host-review-copies`);
  redirect(`${path}&copy=${!error && data === "conflict" ? "conflict" : "unavailable"}#host-review-copies`);
}

export async function recordHostReviewSupport(reference: unknown) {
  const parsed = saveDraftReference.safeParse(reference);
  if (!parsed.success || parsed.data.revision === 0) redirect(hostDraftPath());
  const { id, tenant, revision } = parsed.data;
  const { supabase, membership } = await workspaceContext(tenant);
  if (!membership || !hostDraftRoles.includes(membership.role)) redirect(hostDraftPath());

  const { data, error } = await supabase.rpc("sweep_record_host_review_support", { p_tenant: tenant, p_draft: id, p_revision: revision });
  const status = !error && ["recorded", "already_recorded", "no_listings", "conflict"].includes(data) ? data : "unavailable";
  redirect(`${hostDraftPath(tenant, { draft: id })}&review=${revision}&support=${status}#host-review-support`);
}

export async function bindHostReviewTool(reference: unknown, form: FormData) {
  const parsed = saveDraftReference.safeParse(reference);
  if (!parsed.success || parsed.data.revision === 0) redirect(hostDraftPath());
  const { id, tenant, revision } = parsed.data;
  const { supabase, membership } = await workspaceContext(tenant);
  if (!membership || !hostDraftRoles.includes(membership.role)) redirect(hostDraftPath());
  const path = `${hostDraftPath(tenant, { draft: id })}&review=${revision}`;
  const approval = draftId.safeParse(form.get("approval"));
  if (!approval.success) redirect(`${path}&tool=tool_unavailable#host-review-tool`);

  const { data, error } = await supabase.rpc("sweep_bind_host_review_tool", { p_tenant: tenant, p_draft: id, p_revision: revision, p_approval: approval.data });
  const status = !error && ["bound", "already_bound", "tool_unavailable", "conflict"].includes(data) ? data : "unavailable";
  redirect(`${path}&tool=${status}#host-review-tool`);
}

export async function submitHostPublicationReview(reference: unknown, form: FormData) {
  const parsed = publicationReference.safeParse(reference);
  if (!parsed.success) redirect(hostDraftPath());
  const { tenant, id, revision } = parsed.data;
  const path = hostPublicationPath(tenant, id, revision);
  const notice = publicationNotice.safeParse(form.get("notice"));
  if (!notice.success) redirect(`${path}&result=invalid_notice`);
  const { supabase, membership } = await workspaceContext(tenant);
  if (!membership || !hostDraftRoles.includes(membership.role)) redirect(`${path}&result=unavailable`);

  const { data, error } = await supabase.rpc("sweep_submit_host_publication_review", {
    p_tenant: tenant, p_draft: id, p_revision: revision, p_notice: notice.data,
  });
  const status = !error && ["submitted", "already_submitted", "conflict", "not_ready", "invalid_notice"].includes(data) ? data : "unavailable";
  redirect(`${path}&result=${status}`);
}

export async function decideHostPublicationReview(reference: unknown, form: FormData) {
  const parsed = publicationReference.safeParse(reference);
  if (!parsed.success) redirect(hostDraftPath());
  const { tenant, id, revision } = parsed.data;
  const path = hostPublicationPath(tenant, id, revision);
  const decision = publicationDecision.safeParse(form.get("decision"));
  if (!decision.success) redirect(`${path}&result=unavailable`);
  const { supabase, membership } = await workspaceContext(tenant);
  if (!membership) redirect(`${path}&result=unavailable`);

  const { data, error } = await supabase.rpc("sweep_decide_host_publication_review", {
    p_tenant: tenant, p_draft: id, p_revision: revision, p_decision: decision.data,
  });
  const status = !error && ["decided", "already_decided", "conflict", "not_ready"].includes(data) ? data : "unavailable";
  redirect(`${path}&result=${status}`);
}

export async function updateHostCollection(command: "publish" | "close", reference: unknown) {
  const parsed = publicationReference.safeParse(reference);
  if (!parsed.success) redirect(hostDraftPath());
  const { tenant, id, revision } = parsed.data;
  const path = hostPublicationPath(tenant, id, revision);
  const { supabase, membership } = await workspaceContext(tenant);
  if (!membership || (command !== "publish" && command !== "close")) redirect(`${path}&result=unavailable`);
  if (command === "publish" && !collectionPublicationConfigured()) redirect(`${path}&result=collection_not_ready`);

  const { data, error } = await supabase.rpc(command === "publish" ? "sweep_publish_host_collection" : "sweep_close_host_collection", {
    p_tenant: tenant, p_draft: id, p_revision: revision,
  });
  if (!error && ["published", "already_published", "closed", "already_closed"].includes(data)) {
    redirect(`${path}#host-collection`);
  }
  const status = !error && data === "existing_collection" ? "existing_collection" : "collection_not_ready";
  redirect(`${path}&result=${status}#host-collection`);
}

export async function setHostCollectionPause(pause: boolean, reference: unknown, version: unknown) {
  const parsed = publicationReference.safeParse(reference);
  if (!parsed.success) redirect(hostDraftPath());
  const { tenant, id, revision } = parsed.data;
  const path = hostPublicationPath(tenant, id, revision);
  const expected = collectionPauseVersion.safeParse(version);
  if (!expected.success || typeof pause !== "boolean") redirect(`${path}&result=collection_state_changed#host-collection`);

  const { supabase, membership } = await workspaceContext(tenant);
  if (!membership) redirect(`${path}&result=collection_not_ready#host-collection`);
  const { data, error } = await supabase.rpc("sweep_set_host_collection_pause", {
    p_tenant: tenant, p_draft: id, p_revision: revision, p_expected_version: expected.data, p_pause: pause,
  });
  if (!error && ["paused", "resumed", "already_set"].includes(data)) redirect(`${path}#host-collection`);
  const status = !error && data === "conflict" ? "collection_state_changed" : "collection_not_ready";
  redirect(`${path}&result=${status}#host-collection`);
}

export async function bindHostFollowUp(reference: unknown, form: FormData) {
  const parsed = publicationReference.safeParse(reference);
  if (!parsed.success) redirect(hostDraftPath());
  const { tenant, id, revision } = parsed.data;
  const path = hostPublicationPath(tenant, id, revision);
  const selected = form.get("window");
  const [action, window, extra] = typeof selected === "string" ? selected.split("/") : [];
  const actionId = draftId.safeParse(action);
  const windowRevision = reviewRevision.safeParse(window);
  if (extra !== undefined || !actionId.success || !windowRevision.success) redirect(`${path}&result=follow_up_unavailable#host-follow-up`);
  const { supabase, membership } = await workspaceContext(tenant);
  if (!membership) redirect(hostDraftPath());
  const { data, error } = await supabase.rpc("sweep_bind_host_rsu_follow_up", {
    p_tenant: tenant, p_draft: id, p_revision: revision, p_action: actionId.data, p_window: windowRevision.data,
  });
  if (!error && (data === "bound" || data === "already_bound")) redirect(`${path}#host-follow-up`);
  redirect(`${path}&result=follow_up_unavailable#host-follow-up`);
}
