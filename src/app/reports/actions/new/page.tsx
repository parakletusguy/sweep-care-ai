import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import { workspaceContext } from "@/lib/workspace";
import { draftContext, draftReference, planningAssistantPath, programmeContext } from "../action-data";
import { saveActionDraft } from "../actions";
import { Milestones } from "./milestones";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function NewRsuAction({ searchParams }: {
  searchParams: Promise<{ tenant?: string; snapshot?: string; finding?: string; result?: string; programme?: string; option?: string }>;
}) {
  const { tenant, snapshot, finding, result, programme, option } = await searchParams;
  const buildingProgramme = programme === "1";
  const reference = draftReference.safeParse({ tenant, snapshot, finding });
  const [{ supabase, membership }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const reply = reference.success && membership?.tenant_id === reference.data.tenant
    ? await supabase.rpc(buildingProgramme ? "sweep_rsu_programme_context" : "sweep_rsu_action_draft_context", { p_tenant: reference.data.tenant, p_snapshot: reference.data.snapshot, p_finding: reference.data.finding })
    : null;
  const programmeDraft = buildingProgramme && reply && !reply.error ? programmeContext.safeParse(reply.data) : null;
  const baseline = buildingProgramme ? programmeDraft : reply && !reply.error ? draftContext.safeParse(reply.data) : null;
  const options = programmeDraft?.success ? programmeDraft.data.programmeOptions : [];
  const selectedOption = options.find((item) => item.id === option);
  const proposedChange = selectedOption && selectedOption.description.length <= 4000 ? selectedOption.description : undefined;
  const actionsPath = reference.success ? `/reports/actions?tenant=${reference.data.tenant}` : "/reports/actions";
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });

  return (
    <WorkspaceShell title={t(buildingProgramme ? "Build a Programme" : "New action plan")}>
      <a className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline" href={actionsPath}>{t("Return to actions")}</a>
      {baseline?.success && reference.success ? (
        <div className="max-w-3xl space-y-5">
          <section className="panel space-y-2" aria-labelledby="action-baseline-title">
            <h2 id="action-baseline-title" className="text-xl font-semibold">{baseline.data.group}</h2>
            <p>{baseline.data.measure} · {number.format(baseline.data.baseline)} {baseline.data.unit} · {t("Valid submissions")} {number.format(baseline.data.validSubmissions)}</p>
            <p className="break-words">{baseline.data.evidence}</p>
            <p className="muted break-words">{baseline.data.method}</p>
            {buildingProgramme && <a className="inline-flex min-h-11 items-center text-teal-800 underline" href={planningAssistantPath(reference.data)}>{t("Organisation planning assistant")}</a>}
          </section>
          {result === "option-unavailable" && <p className="panel" role="alert">{t("The reviewed programme option is unavailable.")}</p>}
          {buildingProgramme && options.length === 0 ? (
            <p className="panel">{t("No current reviewed programme options match this finding.")}</p>
          ) : <form className="panel space-y-4" action={saveActionDraft.bind(null, reference.data, randomUUID(), buildingProgramme)}>
            {result === "invalid" && <p role="alert">{t("Check the plan details. Each milestone must be due by the review date.")}</p>}
            {result === "unavailable" && <p role="alert">{t("The action plan could not be saved. Check that the finding and owner are still available.")}</p>}
            {buildingProgramme && (
              <fieldset className="space-y-3">
                <legend className="mb-3 text-lg font-semibold">{t("Reviewed programme options")}</legend>
                {options.map((option) => (
                  <div key={option.id} className="space-y-2 rounded-lg border p-3">
                    <label className="flex min-h-11 items-start gap-3 font-medium">
                      <input className="mt-1" type="radio" name="option" value={option.id} defaultChecked={selectedOption?.id === option.id} aria-describedby={`option-${option.id}`} required />
                      <span>{option.title}</span>
                    </label>
                    <div id={`option-${option.id}`} className="space-y-2 break-words text-sm">
                      <p>{option.description}</p>
                      <dl className="space-y-2">
                        <div><dt className="font-medium">{t("Responsible role")}</dt><dd>{option.responsibleRole}</dd></div>
                        <div><dt className="font-medium">{t("Implementation requirements")}</dt><dd>{option.requirements}</dd></div>
                        <div><dt className="font-medium">{t("Success criterion")}</dt><dd>{option.successCriterion}</dd></div>
                      </dl>
                    </div>
                    <a href={option.url} rel="noreferrer" className="inline-flex min-h-11 items-center text-teal-800 underline">{t("Original source")}<span className="sr-only"> · {option.title}</span></a>
                  </div>
                ))}
              </fieldset>
            )}
            <label className="block font-medium">{t("Proposed change")}
              <textarea className="field" rows={5} name="proposedChange" defaultValue={proposedChange} required maxLength={4000} />
            </label>
            {buildingProgramme && (
              <>
                <label className="block">{t("Delivery partners")}
                  <textarea className="field" name="partners" rows={2} maxLength={2000} aria-describedby="partners-help" required />
                </label>
                <p id="partners-help" className="muted text-sm">{t("List partner organisations or teams and their roles.")}</p>
                <label className="block">{t("Delivery plan")}
                  <textarea className="field" name="deliveryPlan" rows={4} maxLength={4000} aria-describedby="delivery-plan-help" required />
                </label>
                <p id="delivery-plan-help" className="muted text-sm">{t("Record delivery dates, facilitators, capacity and arrangements for access.")}</p>
              </>
            )}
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
              <label className="block">{t(buildingProgramme ? "Programme deadline" : "Review date")}
                <input className="field" name="reviewOn" type="date" required />
              </label>
            </div>
            <p id="budget-minor-units" className="muted text-sm">{t("For NGN, enter the amount in kobo.")}</p>
            <Milestones heading={t("Milestones")} title={t("Milestone title")} due={t("Due date")}
              add={t("Add a milestone")} remove={t("Remove last milestone")} />
            <button className="button">{t(buildingProgramme ? "Save programme draft" : "Save action draft")}</button>
          </form>}
        </div>
      ) : <p className="panel">{t("This released finding is unavailable for action planning.")}</p>}
    </WorkspaceShell>
  );
}
