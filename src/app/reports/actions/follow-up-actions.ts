"use server";

import { redirect } from "next/navigation";
import { workspaceContext } from "@/lib/workspace";
import { reportId } from "../rsu-report-data";
import { actionReference } from "./action-data";
import { followUpPath, followUpWindowDates, followUpWindowDecision, pairSelection, reviewSubmission, windowRevision } from "./follow-up-data";

export async function saveFollowUpDecision(reference: unknown, selection: unknown, reviewId: string | null, form: FormData) {
  const action = actionReference.safeParse(reference);
  const pair = pairSelection.safeParse(selection);
  if (!action.success || !pair.success || !reportId.nullable().safeParse(reviewId).success) redirect("/reports/actions");
  const input = reviewSubmission.safeParse(Object.fromEntries(form));
  const { tenant, action: actionId } = action.data;
  const { supabase, membership } = await workspaceContext(tenant);
  if (membership?.tenant_id !== tenant) redirect("/reports/actions");
  const path = followUpPath(action.data, pair.data);
  if (!input.success) redirect(`${path}&result=invalid#follow-up-review`);

  const { data, error } = await supabase.rpc("sweep_submit_rsu_follow_up_review", {
    p_tenant: tenant, p_action: actionId, p_snapshot: pair.data.snapshot, p_finding: pair.data.finding,
    p_expected: reviewId, p_restart: input.data.restart === "on", p_decision: input.data.decision,
  });
  if (!error && (data === "decided" || data === "already_decided")) redirect(`${path}#follow-up-review`);
  redirect(`${path}&result=${!error && data === "conflict" ? "conflict" : "unavailable"}#follow-up-review`);
}

export async function saveFollowUpWindow(reference: unknown, revision: unknown, form: FormData) {
  const action = actionReference.safeParse(reference);
  const expected = windowRevision.safeParse(revision);
  if (!action.success || !expected.success) redirect("/reports/actions");
  const path = followUpPath(action.data);
  const input = followUpWindowDates.safeParse(Object.fromEntries(form));
  if (!input.success) redirect(`${path}&windowResult=invalid_window#follow-up-window`);
  const { tenant, action: actionId } = action.data;
  const { supabase, membership } = await workspaceContext(tenant);
  if (membership?.tenant_id !== tenant) redirect("/reports/actions");

  const { data, error } = await supabase.rpc("sweep_propose_rsu_follow_up_window", {
    p_tenant: tenant, p_action: actionId, p_expected: expected.data, p_opens: input.data.opensOn, p_closes: input.data.closesOn,
  });
  if (!error && (data === "saved" || data === "already_saved")) redirect(`${path}#follow-up-window`);
  const status = !error && (data === "conflict" || data === "invalid_window") ? data : "unavailable";
  redirect(`${path}&windowResult=${status}#follow-up-window`);
}

export async function decideFollowUpWindow(reference: unknown, revision: unknown, form: FormData) {
  const action = actionReference.safeParse(reference);
  const expected = windowRevision.positive().safeParse(revision);
  if (!action.success || !expected.success) redirect("/reports/actions");
  const path = followUpPath(action.data);
  const input = followUpWindowDecision.safeParse(Object.fromEntries(form));
  if (!input.success) redirect(`${path}&windowResult=unavailable#follow-up-window`);
  const { tenant, action: actionId } = action.data;
  const { supabase, membership } = await workspaceContext(tenant);
  if (membership?.tenant_id !== tenant) redirect("/reports/actions");

  const { data, error } = await supabase.rpc("sweep_decide_rsu_follow_up_window", {
    p_tenant: tenant, p_action: actionId, p_expected: expected.data, p_decision: input.data.decision,
  });
  if (!error && (data === "decided" || data === "already_decided")) redirect(`${path}#follow-up-window`);
  const status = !error && (data === "conflict" || data === "invalid_window") ? data : "unavailable";
  redirect(`${path}&windowResult=${status}#follow-up-window`);
}
