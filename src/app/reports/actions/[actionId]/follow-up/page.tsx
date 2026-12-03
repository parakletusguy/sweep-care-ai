import type { Metadata } from "next";
import type { z } from "zod";
import { WorkspaceShell } from "@/components/workspace-shell";
import { serverLocale } from "@/lib/server-locale";
import type { uiText } from "@/lib/ui-copy";
import { workspaceContext } from "@/lib/workspace";
import { reportId } from "../../../rsu-report-data";
import { actionReference } from "../../action-data";
import { saveFollowUpDecision } from "../../follow-up-actions";
import { followUpPath, followUpWorkspace, outcomeResult, pairSelection } from "../../follow-up-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

type Review = NonNullable<z.infer<typeof followUpWorkspace>["review"]>;
type Translator = ReturnType<typeof uiText>;
const roles = { PRIVACY_LEAD: "Privacy lead", METHODS_REVIEWER: "Methods reviewer" } as const;

function Outcome({ value, t, locale }: { value: Review["preview"]; t: Translator; locale: string }) {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });
  const differenceUnit = value.unit === "percent" ? t("percentage points") : value.unit;
  return (
    <div className="space-y-3">
      <p className="font-medium break-words">{value.measureCode} · {value.measureVersion}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div><dt className="font-medium">{t("Baseline")}</dt><dd>{number.format(value.baseline.value)} {value.unit}</dd><dd>{t("Valid submissions")} {number.format(value.baseline.validSubmissions)}</dd></div>
        <div><dt className="font-medium">{t("Follow-up")}</dt><dd>{number.format(value.followUp.value)} {value.unit}</dd><dd>{t("Valid submissions")} {number.format(value.followUp.validSubmissions)}</dd></div>
        <div><dt className="font-medium">{t("Observed change")}</dt><dd>{number.format(value.difference)} {differenceUnit}</dd></div>
        <div><dt className="font-medium">{t("Target")}</dt><dd>{number.format(value.targetValue)} {value.unit}</dd></div>
      </dl>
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

export default async function RsuFollowUpPage({ params, searchParams }: {
  params: Promise<{ actionId: string }>;
  searchParams: Promise<{ tenant?: string; snapshot?: string; finding?: string; review?: string; result?: string }>;
}) {
  const [{ actionId }, { tenant, snapshot, finding, review, result }] = await Promise.all([params, searchParams]);
  const reference = actionReference.safeParse({ tenant, action: actionId });
  const pair = pairSelection.safeParse({ snapshot, finding });
  const outcomeId = reportId.safeParse(review);
  const [{ supabase, membership }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const [workspaceReply, outcomeReply] = reference.success && reference.data.tenant === membership?.tenant_id ? await Promise.all([
    supabase.rpc("sweep_read_rsu_follow_up_workspace", { p_tenant: reference.data.tenant, p_action: actionId,
      p_snapshot: pair.success ? pair.data.snapshot : null, p_finding: pair.success ? pair.data.finding : null }),
    outcomeId.success ? supabase.rpc("sweep_read_rsu_action_outcome", { p_tenant: reference.data.tenant, p_comparison: outcomeId.data }) : null,
  ]) : [null, null];
  const workspace = workspaceReply && !workspaceReply.error ? followUpWorkspace.safeParse(workspaceReply.data) : null;
  const parsedOutcome = outcomeReply && !outcomeReply.error ? outcomeResult.safeParse(outcomeReply.data) : null;
  const outcome = parsedOutcome?.success && parsedOutcome.data.actionId === actionId ? parsedOutcome.data : null;
  const actionsPath = reference.success ? `/reports/actions?tenant=${reference.data.tenant}` : "/reports/actions";
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });

  return (
    <WorkspaceShell title={t("Action follow-up")}>
      <a className="mb-4 inline-flex min-h-11 items-center text-teal-800 underline" href={actionsPath}>{t("Return to actions")}</a>
      {workspace?.success && reference.success ? (
        <div className="max-w-3xl space-y-5">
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
