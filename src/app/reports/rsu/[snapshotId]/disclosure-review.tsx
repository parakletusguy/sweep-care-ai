import { redirect } from "next/navigation";
import type { z } from "zod";
import type { uiText } from "@/lib/ui-copy";
import { workspaceContext } from "@/lib/workspace";
import { disclosureDecisionInput, type disclosureStatus } from "../../rsu-report-data";

async function recordDecision(form: FormData) {
  "use server";
  const parsed = disclosureDecisionInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) throw new Error("Invalid report review decision.");
  const { tenantId, snapshotId, role, decision } = parsed.data;
  const { supabase } = await workspaceContext(tenantId);
  const { data, error } = await supabase.rpc("sweep_record_rsu_disclosure_decision", {
    p_tenant: tenantId, p_snapshot: snapshotId, p_review_role: role, p_decision: decision,
  });
  const result = !error && (data === "recorded" || data === "already_recorded" || data === "conflict")
    ? data : "unavailable";
  redirect(`/reports/rsu/${snapshotId}?tenant=${tenantId}&decision=${result}#disclosure-decision`);
}

export function DisclosureReview({ status, tenantId, snapshotId, result, t }: {
  status: z.infer<typeof disclosureStatus> | null;
  tenantId: string;
  snapshotId: string;
  result?: string;
  t: ReturnType<typeof uiText>;
}) {
  const ownDecision = status?.reviewRole === "PRIVACY_LEAD" ? status.privacyDecision : status?.methodsDecision;
  return (
    <section className="panel space-y-4" id="disclosure-decision" aria-labelledby="disclosure-decision-title">
      <h2 id="disclosure-decision-title" className="text-xl font-semibold">{t("Disclosure decisions")}</h2>
      {status ? (
        <>
          <dl className="grid gap-3 sm:grid-cols-2">
            {([
              ["Privacy lead", status.privacyDecision],
              ["Methods reviewer", status.methodsDecision],
            ] as const).map(([label, decision]) => (
              <div key={label}>
                <dt className="font-medium">{t(label)}</dt>
                <dd>{t(decision === "APPROVE" ? "Approved" : decision === "REQUEST_CHANGES" ? "Changes requested" : "Awaiting decision")}</dd>
              </div>
            ))}
          </dl>
          {result === "unavailable" && <p role="alert">{t("The disclosure decision could not be saved.")}</p>}
          {result === "conflict" && <p role="alert">{t("A disclosure decision is already recorded for this review.")}</p>}
          {(status.reviewRole === "PRIVACY_LEAD" || status.reviewRole === "METHODS_REVIEWER") && !status.hasDecided && !ownDecision && (
            <form action={recordDecision} className="space-y-4 border-t pt-4">
              <input type="hidden" name="tenantId" value={tenantId} />
              <input type="hidden" name="snapshotId" value={snapshotId} />
              <input type="hidden" name="role" value={status.reviewRole} />
              <fieldset className="space-y-2">
                <legend className="font-semibold">{t("Your decision on this snapshot")}</legend>
                <label className="flex min-h-11 items-center gap-2"><input type="radio" name="decision" required value="APPROVE" />{t("Approve for sponsor review")}</label>
                <label className="flex min-h-11 items-center gap-2"><input type="radio" name="decision" required value="REQUEST_CHANGES" />{t("Request changes")}</label>
              </fieldset>
              <label className="flex min-h-11 items-center gap-2">
                <input type="checkbox" name="confirmed" required />
                {t("I reviewed this saved snapshot and understand that my decision is final for this copy.")}
              </label>
              <button className="button">{t("Save disclosure decision")}</button>
            </form>
          )}
          <p className="muted">{t("The Vice-Chancellor makes the separate publication decision.")}</p>
        </>
      ) : <p>{t("Disclosure decision status is unavailable.")}</p>}
    </section>
  );
}
