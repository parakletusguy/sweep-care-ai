"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { senateActionCodes, senateId, senateWorkspacePath } from "@/lib/senate-pulse";
import { senatePublicOrigin } from "@/lib/senate-pulse-server";
import { workspaceContext } from "@/lib/workspace";

const command = z.discriminatedUnion("command", [
  z.object({ command: z.literal("PUBLISH"), confirmed: z.literal("on") }),
  z.object({ command: z.literal("RELEASE"), confirmed: z.literal("on"), reviewHash: z.string().regex(/^[0-9a-f]{64}$/) }),
  z.object({ command: z.literal("ASSIGN"), change: z.enum(senateActionCodes), due: z.string().date() }),
  z.object({ command: z.literal("COMPLETE") }),
]);

export async function changeSenatePulse(tenant: string, sitting: string, form: FormData) {
  if (!senateId.safeParse(tenant).success || !senateId.safeParse(sitting).success) redirect("/admin/rsu-pilot/senate");
  const path = senateWorkspacePath(tenant, sitting);
  const { supabase, membership } = await workspaceContext(tenant);
  if (membership?.tenant_id !== tenant) redirect("/admin/rsu-pilot/senate");
  const parsed = command.safeParse(Object.fromEntries(form));
  if (!parsed.success || (parsed.data.command === "PUBLISH" && !senatePublicOrigin())) redirect(`${path}&result=unavailable`);
  const value = parsed.data;
  const { data, error } = await supabase.rpc("sweep_senate_transition", { p_tenant: tenant, p_sitting: sitting, p_command: value.command,
    p_change: value.command === "ASSIGN" ? value.change : null, p_due: value.command === "ASSIGN" ? value.due : null,
    p_review_hash: value.command === "RELEASE" ? value.reviewHash : null,
  });
  const result = !error && ["recorded", "already_recorded", "withheld", "conflict"].includes(data) ? data : "unavailable";
  redirect(`${path}&result=${result}`);
}
