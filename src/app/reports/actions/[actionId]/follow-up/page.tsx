import type { Metadata } from "next";
import type { z } from "zod";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import type { uiText } from "@/lib/ui-copy";
import { workspaceContext } from "@/lib/workspace";
import { reportId } from "../../../rsu-report-data";
import { actionReference } from "../../action-data";
import { decideFollowUpWindow, saveFollowUpDecision, saveFollowUpWindow } from "../../follow-up-actions";
import { followUpPath, followUpWindow, followUpWorkspace, outcomeResult, pairSelection } from "../../follow-up-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

type Review = NonNullable<z.infer<typeof followUpWorkspace>["review"]>;
type Translator = ReturnType<typeof uiText>;
const roles = { PRIVACY_LEAD: "Privacy lead", METHODS_REVIEWER: "Methods reviewer" } as const;

function WaveMeasure({ title, wave, unit, t, number }: {
  title: string; wave: Review["preview"]["baseline"]; unit: string; t: Translator; number: Intl.NumberFormat;
}) {
  const counts = wave.submissionContext;
  return (
    <div>
      <dt className="font-medium">{title}</dt>
      <dd>{number.format(wave.value)} {unit}</dd>
      <dd>{t("Valid submissions")} {number.format(wave.validSubmissions)}</dd>
      {counts ? <>
        <dd>{t("Submissions in this group")} {number.format(counts.submissions)}</dd>
        <dd>{t("Submissions outside the valid base")} {number.format(counts.outsideValidBase)}</dd>
      </> : <dd className="muted">{t("Submission total and missingness are withheld or unavailable.")}</dd>}
    </div>
  );
}

function Outcome({ value, t, locale }: { value: Review["preview"]; t: Translator; locale: string }) {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
  const signedCount = new Intl.NumberFormat(locale, { signDisplay: "exceptZero" });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });
  const differenceUnit = value.unit === "percent" ? t("percentage points") : value.unit;
  const baselineCounts = value.baseline.submissionContext;
  const followUpCounts = value.followUp.submissionContext;
  return (
    <div className="space-y-3">
      <p className="font-medium break-words">{value.measureCode} · {value.measureVersion}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        <WaveMeasure title={t("Baseline")} wave={value.baseline} unit={value.unit} t={t} number={number} />
        <WaveMeasure title={t("Follow-up")} wave={value.followUp} unit={value.unit} t={t} number={number} />
        <div><dt className="font-medium">{t("Observed change")}</dt><dd>{number.format(value.difference)} {differenceUnit}</dd></div>
        <div><dt className="font-medium">{t("Target")}</dt><dd>{number.format(value.targetValue)} {value.unit}</dd></div>
        <div><dt className="font-medium">{t("Change in submission volume")}</dt>
          <dd>{baselineCounts && followUpCounts ? signedCount.format(followUpCounts.submissions - baselineCounts.submissions)
            : t("Withheld or unavailable")}</dd></div>
        <div><dt className="font-medium">{t("Unique staff coverage")}</dt><dd>{t("No approved denominator or method")}</dd></div>
        {value.delivery && <div className="sm:col-span-2">
          <dt className="font-medium">{t("Delivered action")}</dt>
          <dd>{t("Completed on")} <time dateTime={value.delivery.completedOn}>
            {date.format(new Date(`${value.delivery.completedOn}T12:00:00Z`))}</time></dd>
          <dd>{t("Recorded milestone completions")} {number.format(value.delivery.recordedMilestones)}</dd>
        </div>}
      </dl>
      <p className="muted">{t("The waves use the same eligibility definition. A change in eligibility requires separate reporting.")}</p>
      <p className="muted">{t("Submission counts can include repeat attempts. A submission outside the valid base may be incomplete or ineligible for this measure.")}</p>
      <p className="muted">{t(value.interpretation)}</p>
    </div>
  );
}

function ReviewPair({ review, role, save, t, locale }: {
  review: Review; role: keyof typeof roles; save: (form: FormData) => Promise<void>; t: Translator; locale: string;
}) {
  const hasDecided = review.decisions.some((item) => item.current && item.role === role);
  const canRestart = review.decisions.some((item) => !item.current || item.decision === "REQUEST_CHANGES");
  return (
    <section id="follow-up-review" className="panel space-y-4" aria-labelledby="comparison-review-title">
      <h2 id="comparison-review-title" className="text-xl font-semibold">{t("Comparison for review")}</h2>
      <Outcome value={review.preview} t={t} locale={locale} />
      <dl className="grid gap-3 border-t pt-4 sm:grid-cols-2">
        {Object.entries(roles).map(([key, title]) => {
          const saved = review.decisions.find((item) => item.role === key);
          const status = !saved ? "Awaiting decision" : !saved.current ? "Previous assignment" : saved.decision === "APPROVE" ? "Approved" : "Changes requested";
          return <div key={key}><dt className="font-medium">{t(title)}</dt><dd>{t(status)}</dd></div>;
        })}
      </dl>
      {(!hasDecided || canRestart) && (
        <form action={save} className="space-y-3">
          <fieldset>
            <legend className="font-medium">{t("Decision")} · {t(roles[role])}</legend>
            <label className="flex min-h-11 items-center gap-2"><input type="radio" name="decision" value="APPROVE" required />{t("Approve this comparison")}</label>
            <label className="flex min-h-11 items-center gap-2"><input type="radio" name="decision" value="REQUEST_CHANGES" required />{t("Request changes")}</label>
          </fieldset>
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="confirmed" required />{t("I reviewed both findings in this comparison.")}</label>
          <div className="flex flex-wrap gap-3">
            {!hasDecided && <button className="button">{t("Save follow-up decision")}</button>}
            {canRestart && <button className="button" name="restart" value="on">{t("Start a new review with this decision")}</button>}
          </div>
        </form>
      )}
    </section>
  );
}

function CollectionWindow({ schedule, reference, date, result, t }: {
  schedule: z.infer<typeof followUpWindow>; reference: z.infer<typeof actionReference>;
  date: Intl.DateTimeFormat; result?: string; t: Translator;
}) {
  const { window, canPropose, canDecide, earliestOpening } = schedule;
  const status = !window ? "No follow-up dates have been proposed." : window.ended ? "This proposed window has ended."
    : window.decision === "APPROVE" && window.currentDecision ? "Follow-up dates approved."
      : window.decision === "REQUEST_CHANGES" ? "Changes requested"
        : window.decision ? "The previous approval needs a current decision." : "Awaiting decision";
  const error = result === "invalid_window" ? "Choose an opening date after action completion and a closing date after opening."
    : result === "conflict" ? "The follow-up window changed. Review the latest dates." : "The update could not be saved. Check your access and try again.";
  return (
    <section id="follow-up-window" className="panel space-y-3" aria-labelledby="follow-up-window-title">
      <h2 id="follow-up-window-title" className="text-xl font-semibold">{t("Follow-up survey dates")}</h2>
      <p role="status">{t(status)}</p>
      {window && <dl className="grid gap-3 sm:grid-cols-2">
        <div><dt className="font-medium">{t("Proposed opening date")}</dt>
          <dd><time dateTime={window.opensOn}>{date.format(new Date(`${window.opensOn}T12:00:00Z`))}</time></dd></div>
        <div><dt className="font-medium">{t("Proposed closing date")}</dt>
          <dd><time dateTime={window.closesOn}>{date.format(new Date(`${window.closesOn}T12:00:00Z`))}</time></dd></div>
      </dl>}
      {result && <p role="alert">{t(error)}</p>}
      {canPropose && <form action={saveFollowUpWindow.bind(null, reference, window?.revision ?? 0)} className="space-y-3 border-t pt-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">{t("Proposed opening date")}
            <input type="date" className="field" name="opensOn" min={earliestOpening} max="9999-12-30" required /></label>
          <label className="block">{t("Proposed closing date")}
            <input type="date" className="field" name="closesOn" min={earliestOpening} max="9999-12-31" required /></label>
        </div>
        <button className="button">{t("Propose follow-up dates")}</button>
      </form>}
      {canDecide && window && <form action={decideFollowUpWindow.bind(null, reference, window.revision)} className="flex flex-wrap gap-3 border-t pt-3">
        <button className="button" name="decision" value="APPROVE">{t("Approve follow-up dates")}</button>
        <button className="min-h-11 rounded-lg border border-teal-800 px-4 text-sm font-semibold text-teal-900 hover:bg-teal-50" name="decision" value="REQUEST_CHANGES">
          {t("Request changes")}
        </button>
      </form>}
    </section>
  );
}

export default async function RsuFollowUpPage({ params, searchParams }: {
  params: Promise<{ actionId: string }>;
  searchParams: Promise<{ tenant?: string; snapshot?: string; finding?: string; review?: string; result?: string; windowResult?: string }>;
}) {
  const [{ actionId }, { tenant, snapshot, finding, review, result, windowResult }] = await Promise.all([params, searchParams]);
  const reference = actionReference.safeParse({ tenant, action: actionId });
  const pair = pairSelection.safeParse({ snapshot, finding });
  const outcomeId = reportId.safeParse(review);
  const [{ supabase, membership }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const [workspaceReply, outcomeReply, scheduleReply] = reference.success && reference.data.tenant === membership?.tenant_id ? await Promise.all([
    supabase.rpc("sweep_read_rsu_follow_up_workspace", { p_tenant: reference.data.tenant, p_action: actionId,
      p_snapshot: pair.success ? pair.data.snapshot : null, p_finding: pair.success ? pair.data.finding : null }),
    outcomeId.success ? supabase.rpc("sweep_read_rsu_action_outcome", { p_tenant: reference.data.tenant, p_comparison: outcomeId.data }) : null,
    supabase.rpc("sweep_read_rsu_follow_up_window", { p_tenant: reference.data.tenant, p_action: actionId }),
  ]) : [null, null, null];
  const workspace = workspaceReply && !workspaceReply.error ? followUpWorkspace.safeParse(workspaceReply.data) : null;
  const parsedOutcome = outcomeReply && !outcomeReply.error ? outcomeResult.safeParse(outcomeReply.data) : null;
  const outcome = parsedOutcome?.success && parsedOutcome.data.actionId === actionId ? parsedOutcome.data : null;
  const schedule = followUpWindow.safeParse(scheduleReply?.data);
  const actionsPath = reference.success ? `/reports/actions?tenant=${reference.data.tenant}` : "/reports/actions";
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });

  return (
    <WorkspaceShell title={t("Action follow-up")}>
      <a className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline" href={actionsPath}>{t("Return to actions")}</a>
      {workspace?.success && reference.success ? (
        <div className="max-w-3xl space-y-5">
          {schedule.success && <CollectionWindow schedule={schedule.data} reference={reference.data} date={date} result={windowResult} t={t} />}
          <section className="panel space-y-3" aria-labelledby="approved-comparison-heading">
            <h2 id="approved-comparison-heading" className="text-xl font-semibold">{t("Approved follow-up outcomes")}</h2>
            {workspace.data.approved.length ? <ul className="divide-y">
              {workspace.data.approved.map((item) => <li key={item.id} className="py-2">
                <a className="inline-flex min-h-11 items-center gap-x-2 text-teal-800 underline" href={`${followUpPath(reference.data)}&review=${item.id}#approved-outcome`}>
                  {t("Open outcome for wave closed on")} <time dateTime={item.closedOn}>{date.format(new Date(`${item.closedOn}T12:00:00Z`))}</time>
                </a>
              </li>)}
            </ul> : <p className="muted">{t("No approved follow-up outcome is available.")}</p>}
          </section>
          {outcomeId.success && (
            <section id="approved-outcome" className="panel space-y-3" aria-labelledby="outcome-title">
              <h2 id="outcome-title" className="text-xl font-semibold">{t("Approved comparison")}</h2>
              {outcome ? <Outcome value={outcome} t={t} locale={locale} /> : <p>{t("This follow-up outcome is unavailable.")}</p>}
            </section>
          )}
          {workspace.data.role && (
            <section className="panel space-y-3" aria-labelledby="reviewable-follow-up-title">
              <h2 id="reviewable-follow-up-title" className="text-xl font-semibold">{t("Comparable follow-up findings")}</h2>
              {workspace.data.choices.length ? <ul className="divide-y">
                {workspace.data.choices.map((item) => <li key={`${item.snapshotId}/${item.finding}`} className="py-2">
                  <a className="inline-flex min-h-11 flex-wrap items-center gap-x-2 text-teal-800 underline"
                    href={`${followUpPath(reference.data, { snapshot: item.snapshotId, finding: item.finding })}#follow-up-review`}>
                    <span>{item.group} · {item.measure}</span><time dateTime={item.closedOn}>{date.format(new Date(`${item.closedOn}T12:00:00Z`))}</time>
                  </a>
                </li>)}
              </ul> : <p className="muted">{t("No comparable follow-up finding is available for review.")}</p>}
            </section>
          )}
          {result && <p className="panel" role="alert">{t(result === "conflict" ? "This review has changed. Check the current decisions." : result === "invalid" ? "Confirm the pair and choose a decision." : "The update could not be saved. Check your access and try again.")}</p>}
          {workspace.data.role && workspace.data.review && pair.success && (
            <ReviewPair review={workspace.data.review} role={workspace.data.role} t={t} locale={locale}
              save={saveFollowUpDecision.bind(null, reference.data, pair.data, workspace.data.review.id)} />
          )}
        </div>
      ) : <p className="panel">{t("This follow-up outcome is unavailable.")}</p>}
    </WorkspaceShell>
  );
}
