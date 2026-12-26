"use server";

import { redirect } from "next/navigation";
import { workspaceContext } from "@/lib/workspace";
import { reportId } from "../rsu-report-data";
import { summaryCommand, summaryPath } from "./summary-data";

export async function decideProgrammeSummary(tenant: string, summary: string, form: FormData) {
  if (!reportId.safeParse(tenant).success || !reportId.safeParse(summary).success) redirect("/reports");
  const path = summaryPath(tenant, summary);
  const { supabase, membership } = await workspaceContext(tenant);
  if (membership?.tenant_id !== tenant) redirect("/reports");
  const input = summaryCommand.safeParse(Object.fromEntries(form));
  if (!input.success) redirect(`${path}&result=unavailable`);
  const { data, error } = await supabase.rpc("sweep_rsu_programme_summary_transition", {
    p_tenant: tenant, p_summary: summary, p_command: input.data.command, p_expected: input.data.expected || null,
  });
  const result = !error && ["recorded", "already_recorded", "conflict", "recipient_unavailable"].includes(data) ? data : "unavailable";
  redirect(`${path}&result=${result}`);
}
