"use server";

import { redirect } from "next/navigation";
import { workspaceContext } from "@/lib/workspace";
import { reportId } from "../rsu-report-data";
import { actionReference } from "./action-data";
import { followUpPath, pairSelection, reviewSubmission } from "./follow-up-data";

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
