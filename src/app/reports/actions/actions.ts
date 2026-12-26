"use server";

import { redirect } from "next/navigation";
import { workspaceContext } from "@/lib/workspace";
import { reportId } from "../rsu-report-data";
import { actionReference, deliveryInput, detailPath, draftPath, draftProposal, draftReference, programmeProposal, sponsorDecisionInput } from "./action-data";

export async function saveActionDraft(reference: unknown, actionId: string, programme: boolean, form: FormData) {
  const parsed = draftReference.safeParse(reference);
  if (!parsed.success || !reportId.safeParse(actionId).success) redirect("/reports/actions");
  const source = parsed.data;
  const path = draftPath(source, programme);
  const titles = form.getAll("milestoneTitle");
  const dates = form.getAll("milestoneDueOn");
  const input = draftProposal.safeParse({
    proposedChange: form.get("proposedChange"), owner: form.get("owner"), currency: form.get("currency"),
    amount: form.get("amount"), target: form.get("target"), reviewOn: form.get("reviewOn"),
    milestones: titles.map((title, index) => ({ title, dueOn: dates[index] })),
  });
  const { supabase, membership } = await workspaceContext(source.tenant);
  if (membership?.tenant_id !== source.tenant) redirect("/reports/actions");
  const programmeInput = programme ? programmeProposal.safeParse({ option: form.get("option"), partners: form.get("partners"), deliveryPlan: form.get("deliveryPlan") }) : null;
  if (!input.success || titles.length !== dates.length || programmeInput?.success === false) redirect(`${path}&result=invalid`);

  const draft = input.data;
  const parameters = {
    p_tenant: source.tenant, p_action: actionId, p_snapshot: source.snapshot, p_finding: source.finding,
    p_proposed_change: draft.proposedChange, p_owner: draft.owner, p_currency: draft.currency, p_minor_units: draft.amount,
    p_target: draft.target, p_review_on: draft.reviewOn, p_milestones: draft.milestones,
  };
  const { data, error } = programmeInput?.success ? await supabase.rpc("sweep_save_rsu_programme_draft", {
    ...parameters, p_option: programmeInput.data.option, p_partners: programmeInput.data.partners, p_delivery_plan: programmeInput.data.deliveryPlan,
  }) : await supabase.rpc("sweep_save_rsu_action_draft", parameters);
  if (!error && (data === "saved" || data === "already_saved")) redirect(detailPath({ tenant: source.tenant, action: actionId }));
  if (!error && data === "conflict") redirect(`${detailPath({ tenant: source.tenant, action: actionId })}&result=conflict`);
  redirect(`${path}&result=${data === "invalid_proposal" ? "invalid" : data === "option_unavailable" ? "option-unavailable" : "unavailable"}`);
}

export async function saveSponsorDecision(reference: unknown, form: FormData) {
  const parsed = actionReference.safeParse(reference);
  if (!parsed.success) redirect("/reports/actions");
  const { tenant, action } = parsed.data;
  const input = sponsorDecisionInput.safeParse(Object.fromEntries(form));
  const { supabase, membership } = await workspaceContext(tenant);
  if (membership?.tenant_id !== tenant) redirect("/reports/actions");
  const path = detailPath(parsed.data);
  if (!input.success) redirect(`${path}&result=invalid-sponsor#sponsor-decision`);
  const { data, error } = await supabase.rpc("sweep_decide_rsu_action_plan", {
    p_tenant: tenant, p_action: action, p_decision: input.data.decision, p_note: input.data.note,
  });
  if (!error && (data === "decided" || data === "already_decided")) redirect(`${path}#sponsor-decision`);
  const result = error?.code === "PPR01" ? "option-unavailable" : !error && (data === "conflict" || data === "owner_unavailable") ? data : "unavailable";
  redirect(`${path}&result=${result}#sponsor-decision`);
}

export async function saveActionDelivery(reference: unknown, form: FormData) {
  const parsed = actionReference.safeParse(reference);
  if (!parsed.success) redirect("/reports/actions");
  const { tenant, action } = parsed.data;
  const input = deliveryInput.safeParse(Object.fromEntries(form));
  const { supabase, membership } = await workspaceContext(tenant);
  if (membership?.tenant_id !== tenant) redirect("/reports/actions");
  const path = detailPath(parsed.data);
  if (!input.success) redirect(`${path}&result=invalid-delivery#action-delivery`);

  const command = input.data;
  const { data, error } = await supabase.rpc("sweep_record_rsu_action_delivery", {
    p_tenant: tenant, p_action: action, p_transition: command.transition,
    p_position: command.transition === "COMPLETE_MILESTONE" ? command.position : null,
    p_note: command.transition === "COMPLETE_MILESTONE" ? command.note : null,
    p_spent_minor_units: command.transition === "COMPLETE" ? command.spent : null,
  });
  if (!error && (data === "recorded" || data === "already_recorded")) redirect(`${path}#action-delivery`);
  const result = error?.code === "PPR01" ? "option-unavailable" : !error && (data === "conflict" || data === "milestones_pending") ? data : "unavailable";
  redirect(`${path}&result=${result}#action-delivery`);
}
