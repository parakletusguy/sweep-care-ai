import type { Metadata } from "next";
import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { workspaceContext } from "@/lib/workspace";
import { draftPath, draftReference } from "../action-data";
import { planningAccess } from "../planning-data";
import { PlanningAssistant } from "./planning-assistant";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function PlanningAssistantPage({ searchParams }: {
  searchParams: Promise<{ tenant?: string; snapshot?: string; finding?: string }>;
}) {
  const { tenant, snapshot, finding } = await searchParams;
  const reference = draftReference.safeParse({ tenant, snapshot, finding });
  const [{ supabase, membership }, { t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const reply = reference.success && membership?.tenant_id === reference.data.tenant
    ? await supabase.rpc("sweep_read_rsu_planning_assistant", {
      p_tenant: reference.data.tenant, p_snapshot: reference.data.snapshot, p_finding: reference.data.finding, p_task: "CHECK_ACCESS",
    }) : null;
  const allowed = reply && !reply.error && planningAccess.safeParse(reply.data).success;

  return (
    <WorkspaceShell title={t("Organisation planning assistant")} supportTenant={membership?.tenant_id}>
      <Link className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline" href={reference.success ? `/reports/actions?tenant=${reference.data.tenant}` : "/reports/actions"}>{t("Return to actions")}</Link>
      {reference.success && allowed ? (
        <PlanningAssistant key={`${reference.data.tenant}/${reference.data.snapshot}/${reference.data.finding}`} reference={reference.data} programmeHref={draftPath(reference.data, true)} />
      ) : <p className="panel">{t("Planning access is unavailable for this finding.")}</p>}
    </WorkspaceShell>
  );
}
