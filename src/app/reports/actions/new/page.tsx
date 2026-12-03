import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { workspaceContext } from "@/lib/workspace";
import { draftContext, draftReference } from "../action-data";
import { saveActionDraft } from "../actions";
import { Milestones } from "./milestones";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function NewRsuAction({ searchParams }: {
  searchParams: Promise<{ tenant?: string; snapshot?: string; finding?: string; result?: string }>;
}) {
  const { tenant, snapshot, finding, result } = await searchParams;
  const reference = draftReference.safeParse({ tenant, snapshot, finding });
  const [{ supabase, membership }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const reply = reference.success && membership?.tenant_id === reference.data.tenant
    ? await supabase.rpc("sweep_rsu_action_draft_context", { p_tenant: reference.data.tenant, p_snapshot: reference.data.snapshot, p_finding: reference.data.finding })
    : null;
  const baseline = reply && !reply.error ? draftContext.safeParse(reply.data) : null;
  const actionsPath = reference.success ? `/reports/actions?tenant=${reference.data.tenant}` : "/reports/actions";
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });

  return (
    <WorkspaceShell title={t("New action plan")}>
      <a className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline" href={actionsPath}>{t("Return to actions")}</a>
      {baseline?.success && reference.success ? (
        <div className="max-w-3xl space-y-5">
          <section className="panel space-y-2" aria-labelledby="action-baseline-title">
            <h2 id="action-baseline-title" className="text-xl font-semibold">{baseline.data.group}</h2>
            <p>{baseline.data.measure} · {number.format(baseline.data.baseline)} {baseline.data.unit} · {t("Valid submissions")} {number.format(baseline.data.validSubmissions)}</p>
            <p className="break-words">{baseline.data.evidence}</p>
            <p className="muted break-words">{baseline.data.method}</p>
          </section>
          <form className="panel space-y-4" action={saveActionDraft.bind(null, reference.data, randomUUID())}>
            {result === "invalid" && <p role="alert">{t("Check the plan details. Each milestone must be due by the review date.")}</p>}
            {result === "unavailable" && <p role="alert">{t("The action plan could not be saved. Check that the finding and owner are still available.")}</p>}
            <label className="block font-medium">{t("Proposed change")}
              <textarea className="field" rows={5} name="proposedChange" required maxLength={4000} />
            </label>
            <label className="block font-medium">{t("Action owner")}
              <select className="field" name="owner" defaultValue="" required>
                <option value="" disabled>{t("Choose an owner")}</option>
                {baseline.data.owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name ?? `${t("Member")} · ${owner.id.slice(0, 8)}`}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">{t("Budget currency")}
                <input className="field" name="currency" defaultValue="NGN" required pattern="[A-Za-z]{3}" maxLength={3} />
              </label>
              <label className="block">{t("Budget in minor units")}
                <input className="field" name="amount" type="text" inputMode="numeric" pattern="[0-9]+" maxLength={16} aria-describedby="budget-minor-units" required />
              </label>
              <label className="block">{t("Target")} ({baseline.data.unit})
                <input className="field" name="target" type="number" step="any" required />
              </label>
              <label className="block">{t("Review date")}
                <input className="field" name="reviewOn" type="date" required />
              </label>
            </div>
            <p id="budget-minor-units" className="muted text-sm">{t("For NGN, enter the amount in kobo.")}</p>
            <Milestones heading={t("Milestones")} title={t("Milestone title")} due={t("Due date")}
              add={t("Add a milestone")} remove={t("Remove last milestone")} />
            <button className="button">{t("Save action draft")}</button>
          </form>
        </div>
      ) : <p className="panel">{t("This released finding is unavailable for action planning.")}</p>}
    </WorkspaceShell>
  );
}
