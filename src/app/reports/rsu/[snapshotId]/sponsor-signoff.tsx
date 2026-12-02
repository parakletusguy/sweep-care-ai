import { redirect } from "next/navigation";
import type { z } from "zod";
import type { uiText } from "@/lib/ui-copy";
import { workspaceContext } from "@/lib/workspace";
import { sponsorSignoffInput, type sponsorStatus } from "../../rsu-report-data";

async function recordSignoff(form: FormData) {
  "use server";
  const input = sponsorSignoffInput.safeParse(Object.fromEntries(form));
  if (!input.success) throw new Error("Invalid sponsor sign-off.");
  const { tenantId, snapshotId } = input.data;
  const { supabase } = await workspaceContext(tenantId);
  const { data, error } = await supabase.rpc("sweep_record_rsu_report_signoff", {
    p_tenant: tenantId, p_snapshot: snapshotId,
  });
  const result = !error && (data === "signed" || data === "already_signed" || data === "disclosure_pending")
    ? data : "unavailable";
  redirect(`/reports/rsu/${snapshotId}?tenant=${tenantId}&signoff=${result}#sponsor-signoff`);
}

export function SponsorSignoff({ status, tenantId, snapshotId, result, locale, t }: {
  status: z.infer<typeof sponsorStatus> | null;
  tenantId: string; snapshotId: string; result?: string; locale: string; t: ReturnType<typeof uiText>;
}) {
  const approvalDate = status?.approvedAt;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });
  return (
    <section id="sponsor-signoff" className="panel space-y-3" aria-labelledby="sponsor-signoff-title">
      <h2 id="sponsor-signoff-title" className="text-xl font-semibold">{t("Vice-Chancellor sign-off")}</h2>
      {result === "unavailable" && <p role="alert">{t("The sponsor sign-off could not be saved.")}</p>}
      {result === "disclosure_pending" && <p role="alert">{t("Both current disclosure approvals are required.")}</p>}
      {approvalDate ? (
        <>
          <p>{t("The Vice-Chancellor approved this snapshot for release.")}</p>
          <p>{t("Approved on")} <time dateTime={approvalDate}>{date.format(new Date(approvalDate))}</time></p>
        </>
      ) : status?.isSponsor && status.hasCurrentApprovals ? (
        <form action={recordSignoff} className="space-y-4">
          <input type="hidden" name="tenantId" value={tenantId} />
          <input type="hidden" name="snapshotId" value={snapshotId} />
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="confirmed" required />
            {t("I approve the scope and release of this exact aggregate snapshot.")}
          </label>
          <p className="muted">{t("This records your decision. Report distribution is a separate step.")}</p>
          <button className="button">{t("Record sponsor approval")}</button>
        </form>
      ) : (
        <p>{t(status ? "Awaiting Vice-Chancellor sign-off." : "Sponsor sign-off status is unavailable.")}</p>
      )}
      {status?.isSponsor && !status.hasCurrentApprovals && !approvalDate && result !== "disclosure_pending" && (
        <p>{t("Both current disclosure approvals are required.")}</p>
      )}
    </section>
  );
}
