import type { Metadata } from "next";
import type { z } from "zod";
import { WorkspaceShell } from "@/components/workspace-shell";
import { RelatedClimateResources } from "@/components/related-climate-resources";
import { serverLocale } from "@/lib/server-locale";
import type { uiText } from "@/lib/ui-copy";
import { workspaceContext } from "@/lib/workspace";
import { actionDetail, actionReference, actionStates } from "../action-data";
import { saveActionDelivery, saveSponsorDecision } from "../actions";
import { followUpPath } from "../follow-up-data";
import { actionSummariesPath } from "../../programme-summaries/summary-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

const errors = {
  conflict: "This action already has a different saved update.",
  owner_unavailable: "The assigned owner no longer has access to this released finding.",
  "invalid-sponsor": "Confirm the decision and give a note if you are requesting changes.",
  "invalid-delivery": "Check the milestone note or the amount spent.",
  milestones_pending: "Record each milestone before completing the action.",
  unavailable: "The update could not be saved. Check your access and try again.",
  "option-unavailable": "The reviewed programme option is unavailable.",
} as const;

function ActionSummary({ detail, t, locale }: { detail: z.infer<typeof actionDetail>; t: ReturnType<typeof uiText>; locale: string }) {
  const { plan, ownerName, completedAt, startedAt } = detail;
  const state = completedAt ? "COMPLETED" : startedAt ? "ACTIVE" : plan.sponsorDecision?.decision === "APPROVE" ? "APPROVED" : plan.sponsorDecision ? "CHANGES_REQUESTED" : "DRAFT";
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
  return (
    <section className="panel space-y-4" aria-labelledby="action-summary-title">
      <h2 id="action-summary-title" className="text-xl font-semibold">{t(actionStates[state])}</h2>
      <p className="whitespace-pre-wrap break-words">{plan.proposedChange}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div><dt className="font-medium">{t("Action owner")}</dt><dd>{ownerName ?? `${t("Member")} · ${plan.ownerUserId.slice(0, 8)}`}</dd></div>
        <div><dt className="font-medium">{t(detail.programme ? "Programme deadline" : "Review date")}</dt><dd><time dateTime={plan.reviewOn}>{plan.reviewOn}</time></dd></div>
        <div><dt className="font-medium">{t("Budget in minor units")}</dt><dd>{plan.budget.currency} {number.format(plan.budget.amountMinorUnits)}</dd></div>
        <div><dt className="font-medium">{t("Final spend in minor units")}</dt><dd>{detail.spentMinorUnits === null ? t("Pending") : `${plan.budget.currency} ${number.format(detail.spentMinorUnits)}`}</dd></div>
        <div><dt className="font-medium">{t("Baseline")}</dt><dd>{number.format(plan.finding.measure.baselineValue)} {plan.finding.measure.unit}</dd></div>
        <div><dt className="font-medium">{t("Target")}</dt><dd>{number.format(plan.targetValue)} {plan.finding.measure.unit}</dd></div>
      </dl>
      <div className="space-y-1 border-t pt-3">
        <h3 className="font-semibold">{t("Released finding")}</h3>
        <p>{plan.finding.affectedGroup} · {plan.finding.measure.code} · {t("Valid submissions")} {number.format(plan.finding.validSubmissions)}</p>
        <p className="break-words">{plan.finding.evidenceReference}</p>
        <p className="muted break-words">{plan.finding.methodNote}</p>
      </div>
    </section>
  );
}

export default async function RsuActionPage({ params, searchParams }: {
  params: Promise<{ actionId: string }>; searchParams: Promise<{ tenant?: string; result?: string }>;
}) {
  const [{ actionId }, { tenant, result }] = await Promise.all([params, searchParams]);
  const reference = actionReference.safeParse({ tenant, action: actionId });
  const [{ supabase, membership }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const reply = reference.success && membership?.tenant_id === reference.data.tenant
    ? await supabase.rpc("sweep_rsu_action_workspace_detail", { p_tenant: reference.data.tenant, p_action: reference.data.action }) : null;
  const parsed = reply && !reply.error ? actionDetail.safeParse(reply.data) : null;
  const detail = parsed?.success && parsed.data.plan.actionId === actionId ? parsed.data : null;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" });
  const actionsPath = reference.success ? `/reports/actions?tenant=${reference.data.tenant}` : "/reports/actions";
  const error = result && Object.hasOwn(errors, result) ? errors[result as keyof typeof errors] : null;
  const sponsorAction = reference.success ? saveSponsorDecision.bind(null, reference.data) : undefined;
  const deliveryAction = reference.success ? saveActionDelivery.bind(null, reference.data) : undefined;

  return (
    <WorkspaceShell title={t(detail?.programme ? "RSU programme plan" : "RSU action plan")}>
      <a className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline" href={actionsPath}>{t("Return to actions")}</a>
      {detail ? (
        <div className="max-w-3xl space-y-5">
          {error && <p className="panel" role="alert">{t(error)}</p>}
          <ActionSummary detail={detail} t={t} locale={locale} />
          {detail.programme && (
            <section className="panel space-y-3" aria-labelledby="programme-description">
              <h2 id="programme-description" className="text-xl font-semibold">{t("Suggested programme approach")}</h2>
              <a href={detail.programme.option.url} rel="noreferrer" className="inline-flex min-h-11 items-center break-words text-teal-800 underline">{detail.programme.option.title}</a>
              <p className="whitespace-pre-wrap break-words">{detail.programme.option.description}</p>
              {!detail.programme.option.current && <p role="status">{t("The reviewed programme option is unavailable.")}</p>}
              <dl className="grid gap-3 break-words sm:grid-cols-2">
                {([
                  ["Responsible role", detail.programme.option.responsibleRole],
                  ["Implementation requirements", detail.programme.option.requirements],
                  ["Delivery partners", detail.programme.partners], ["Delivery plan", detail.programme.deliveryPlan],
                  ["Success criterion", detail.programme.option.successCriterion],
                  ["Comparable follow-up measure", `${detail.plan.finding.measure.code} · ${detail.plan.finding.measure.version}`],
                ] as const).map(([label, value]) => <div key={label}><dt className="font-medium">{t(label)}</dt><dd className="whitespace-pre-wrap">{value}</dd></div>)}
              </dl>
            </section>
          )}
          {reference.success && <RelatedClimateResources supabase={supabase} tenant={reference.data.tenant} locale={locale} context={{ measure: detail.plan.finding.measure.code }} />}
          {detail.programme && reference.success && <a className="inline-flex min-h-11 items-center text-teal-800 underline" href={actionSummariesPath(reference.data.tenant, actionId)}>{t("Programme summaries")}</a>}
          {detail.completedAt && reference.success && (
            <a className="inline-flex min-h-11 items-center text-teal-800 underline" href={followUpPath(reference.data)}>{t("Follow-up outcomes")}</a>
          )}
          <section id="sponsor-decision" className="panel space-y-3" aria-labelledby="action-sponsor-title">
            <h2 id="action-sponsor-title" className="text-xl font-semibold">{t("Vice-Chancellor decision")}</h2>
            {detail.plan.sponsorDecision ? (
              <>
                <p>{t(detail.plan.sponsorDecision.decision === "APPROVE" ? "Approved" : "Changes requested")} · <time dateTime={detail.plan.sponsorDecision.decidedAt}>{date.format(new Date(detail.plan.sponsorDecision.decidedAt))}</time></p>
                {detail.plan.sponsorDecision.note && <p className="whitespace-pre-wrap break-words">{detail.plan.sponsorDecision.note}</p>}
              </>
            ) : detail.canDecide ? (
              <form action={sponsorAction} className="space-y-3">
                <fieldset>
                  <legend className="font-medium">{t("Decision")}</legend>
                  {detail.programme?.option.current !== false && <label className="flex min-h-11 items-center gap-2"><input type="radio" name="decision" value="APPROVE" required />{t(detail.programme ? "Approve programme plan" : "Approve action plan")}</label>}
                  <label className="flex min-h-11 items-center gap-2"><input type="radio" name="decision" value="REQUEST_CHANGES" required />{t("Request changes")}</label>
                </fieldset>
                <label className="block">{t("Decision note (required when requesting changes)")}
                  <textarea className="field" name="note" rows={3} maxLength={2000} defaultValue="" />
                </label>
                <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="confirmed" required />{t(detail.programme ? "I reviewed this exact programme plan." : "I reviewed this exact action plan.")}</label>
                <button className="button">{t("Save sponsor decision")}</button>
              </form>
            ) : <p>{t("Awaiting Vice-Chancellor sign-off.")}</p>}
          </section>
          <section id="action-delivery" className="panel space-y-4" aria-labelledby="action-delivery-title">
            <h2 id="action-delivery-title" className="text-xl font-semibold">{t("Delivery and milestones")}</h2>
            {detail.isOwner && detail.plan.sponsorDecision?.decision === "APPROVE" && !detail.startedAt && detail.programme?.option.current !== false && (
              <form action={deliveryAction}>
                <input type="hidden" name="transition" value="START" />
                <button className="button">{t("Start delivery")}</button>
              </form>
            )}
            {detail.startedAt && <p>{t("Started on")} <time dateTime={detail.startedAt}>{date.format(new Date(detail.startedAt))}</time></p>}
            <ul className="divide-y">
              {detail.plan.milestones.map((milestone) => {
                const completion = detail.completedMilestones.find(({ position }) => position === milestone.position);
                return (
                  <li key={milestone.position} className="space-y-2 py-3">
                    <h3 className="font-medium break-words">{milestone.title}</h3>
                    <p>{t("Due date")} <time dateTime={milestone.dueOn}>{milestone.dueOn}</time></p>
                    {completion ? (
                      <><p>{t("Completed on")} <time dateTime={completion.completedAt}>{date.format(new Date(completion.completedAt))}</time></p>
                        <p className="whitespace-pre-wrap break-words">{completion.note}</p></>
                    ) : detail.isOwner && detail.startedAt && !detail.completedAt && (
                      <form action={deliveryAction} className="space-y-2">
                        <input type="hidden" name="transition" value="COMPLETE_MILESTONE" />
                        <input type="hidden" name="position" value={milestone.position} />
                        <label className="block">{t("Completion note")} <span className="sr-only"> · {milestone.title}</span>
                          <textarea className="field" name="note" rows={2} maxLength={2000} required />
                        </label>
                        <button className="min-h-11 text-teal-800 underline">{t("Record milestone completion")} <span className="sr-only"> · {milestone.title}</span></button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
            {detail.completedAt ? <p>{t("Completed on")} <time dateTime={detail.completedAt}>{date.format(new Date(detail.completedAt))}</time></p>
              : detail.isOwner && detail.startedAt && detail.completedMilestones.length === detail.plan.milestones.length && (
                <form action={deliveryAction} className="space-y-3 border-t pt-4">
                  <input type="hidden" name="transition" value="COMPLETE" />
                  <label className="block">{t("Final spend in minor units")} ({detail.plan.budget.currency})
                    <input className="field" name="spent" type="text" inputMode="numeric" pattern="[0-9]+" maxLength={16} required />
                  </label>
                  <button className="button">{t("Complete action")}</button>
                </form>
              )}
          </section>
        </div>
      ) : <p className="panel">{t("This action plan is unavailable.")}</p>}
    </WorkspaceShell>
  );
}
