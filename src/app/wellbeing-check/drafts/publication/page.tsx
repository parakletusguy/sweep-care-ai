import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace-shell";
import { prepareRsuHostQuestionnaire } from "@/domain/assessment/rsu-host-questionnaire";
import { describeAssessmentDuration } from "@/lib/rsu-pilot/assessment-duration";
import { assessmentInvitationQr } from "@/lib/rsu-pilot/collection-invitation-server";
import { displayAssessmentCode, sharedAssessmentPath } from "@/lib/rsu-pilot/collection-link";
import { collectionPublicationConfigured } from "@/lib/rsu-pilot/collection-server";
import { workspaceSurveyLink } from "@/lib/rsu-pilot/survey-host";
import { serverLocale } from "@/lib/server-locale";
import type { UiPhrase } from "@/lib/ui-copy";
import { workspaceContext } from "@/lib/workspace";
import { bindHostFollowUp, decideHostPublicationReview, setHostCollectionPause, submitHostPublicationReview, updateHostCollection } from "../actions";
import { draftId, hostCollectionStatus, hostDraftPath, hostFollowUp, publicationReference, publicationReview, reviewRevision } from "../draft-data";
import { GroupReportPreview } from "./group-report-preview";
import { QuestionnairePreview } from "./questionnaire-preview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

const errors: Readonly<Record<string, UiPhrase>> = {
  invalid_notice: "Enter a participant privacy notice of up to 8,000 characters.",
  conflict: "This review already has a saved notice or decision. Start a new revision to make changes.",
  not_ready: "The review requirements changed. Check this revision before continuing.",
  unavailable: "The publication review action could not be completed.",
  collection_not_ready: "The collection action is unavailable. Check the current release requirements.",
  collection_state_changed: "The collection status changed. Review it and try again.",
  existing_collection: "Close the earlier collection for this draft before publishing a new revision.",
  follow_up_unavailable: "The follow-up window could not be linked. Check the dates and approved questionnaire.",
};

const retentionStatusCopy = {
  scheduled: "Deletion is scheduled.",
  due: "Deletion is due. Check the scheduled run.",
  verified: "The active database has cleared answers and retry receipts.",
  needs_review: "The active database deletion could not be verified. Contact the release operator.",
} satisfies Record<string, UiPhrase>;

export default async function HostPublicationReviewPage({ searchParams }: {
  searchParams: Promise<{ tenant?: string; draft?: string; review?: string; result?: string }>;
}) {
  const { tenant, draft, review, result } = await searchParams;
  const [{ supabase, membership }, { locale, t }] = await Promise.all([workspaceContext(tenant), serverLocale()]);
  const tenantId = draftId.safeParse(tenant);
  const draftRef = draftId.safeParse(draft);
  const revision = reviewRevision.safeParse(review);
  const reference = publicationReference.safeParse({ tenant: tenantId.data, id: draftRef.data, revision: revision.data });
  const response = membership && reference.success ? await supabase.rpc("sweep_read_host_publication_review", {
    p_tenant: reference.data.tenant, p_draft: reference.data.id, p_revision: reference.data.revision,
  }) : null;
  const data = publicationReview.safeParse(response?.data);
  if (!data.success || !reference.success) return (
    <WorkspaceShell title={t("Campaign publication review")}>
      <p className="panel">{t("This publication review is unavailable.")}</p>
    </WorkspaceShell>
  );

  const { copy, currentRevision, datesReady, tool, supportDirectoryId, notice, decision, ready, canSubmit, canDecide } = data.data;
  const reviewArguments = {
    p_tenant: reference.data.tenant, p_draft: reference.data.id, p_revision: reference.data.revision,
  };
  const canPreview = copy.privacy_mode === "anonymous" && tool?.current;
  const [collectionResponse, followUpResponse, previewResponse] = await Promise.all([
    decision === "approved" ? supabase.rpc("sweep_read_host_collection_status", reviewArguments) : null,
    supabase.rpc("sweep_read_host_rsu_follow_up", reviewArguments),
    canPreview ? supabase.rpc("sweep_read_host_questionnaire_preview", reviewArguments) : null,
  ]);
  const preview = previewResponse?.data ? prepareRsuHostQuestionnaire(previewResponse.data) : null;
  const followUpState = hostFollowUp.safeParse(followUpResponse.data);
  const followUp = followUpState.success ? followUpState.data : null;
  const collectionState = hostCollectionStatus.safeParse(collectionResponse?.data);
  const collection = collectionState.success ? collectionState.data : null;
  const retentionDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Lagos" });
  const intakeConfigured = collectionPublicationConfigured();
  const participantLink = collection?.reference ? workspaceSurveyLink(sharedAssessmentPath(collection.reference)) : null;
  const qr = participantLink && collection?.reference && !collection.closed && !collection.paused && !followUp?.blocked
    ? await assessmentInvitationQr(collection.reference) : null;
  const error = result && Object.hasOwn(errors, result) ? errors[result] : null;
  const draftPath = hostDraftPath(reference.data.tenant, { draft: reference.data.id });
  return (
    <WorkspaceShell title={t("Campaign publication review")}>
      <div className="max-w-3xl space-y-4">
        {canSubmit && <Link href={`${draftPath}&review=${copy.revision}#host-review-copies`} className="inline-flex min-h-11 items-center text-teal-900 underline">
          {t("Back to review copy")}
        </Link>}
        {error && <p className="panel" role="alert">{t(error)}</p>}
        <section className="panel space-y-3" aria-labelledby="publication-revision-title">
          <h2 id="publication-revision-title" className="break-words text-xl font-semibold">{copy.title}</h2>
          <p>{t("Revision")} {copy.revision}</p>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt className="font-medium">{t("Adult group label")}</dt><dd className="break-words">{copy.audience_label}</dd></div>
            <div><dt className="font-medium">{t("Proposed privacy mode")}</dt><dd>{t(copy.privacy_mode === "anonymous" ? "Anonymous" : "Identified")}</dd></div>
            <div><dt className="font-medium">{t("Collection dates")}</dt><dd>{copy.opens_on && copy.closes_on ? `${copy.opens_on} – ${copy.closes_on}` : t("Pending")}</dd></div>
          </dl>
          {!currentRevision && <p>{t("A newer draft revision is available.")}</p>}
          {!datesReady && <p>{t("The collection dates are incomplete or the window has ended.")}</p>}
        </section>
        <section className="panel space-y-3" aria-labelledby="publication-evidence-title">
          <h2 id="publication-evidence-title" className="text-lg font-semibold">{t("Reviewed instrument version")}</h2>
          {tool ? <>
            <p className="break-words font-medium">{tool.label} · {t("Version")} {tool.version}</p>
            <p className="break-words">{tool.purpose}</p>
            <p>{describeAssessmentDuration(tool.seconds, locale)}</p>
            <p className="muted break-words">{tool.limits}</p>
            {!tool.current && <p>{t("The attached tool approval is no longer current. Start a new review copy to attach a current tool.")}</p>}
            {canPreview && (preview ? <>
              <QuestionnairePreview preview={preview} t={t} />
              <GroupReportPreview scenario={copy.scenario} preview={preview} locale={locale} t={t} />
            </> : <p>{t("The questionnaire preview is unavailable.")}</p>)}
          </> : <p>{t("Attach an approved tool to the review copy.")}</p>}
          <h3 className="font-medium">{t("Current public support directory")}</h3>
          {supportDirectoryId ? <Link href={`/support/public/${supportDirectoryId}`} prefetch={false} referrerPolicy="no-referrer" className="inline-flex min-h-11 items-center text-teal-900 underline">
            {t("Open support directory")}
          </Link> : <p>{t("Record a current support route for the review copy.")}</p>}
        </section>
        {followUp && (followUp.linked || followUp.blocked || followUp.choices.length > 0) && (
          <section id="host-follow-up" className="panel space-y-3" aria-labelledby="binding-title">
            <h2 id="binding-title" className="text-lg font-semibold">{t("RSU follow-up window")}</h2>
            {followUp.linked && !followUp.blocked && <p role="status">{t("Approved follow-up window linked to this revision.")}</p>}
            {followUp.blocked && <p role="alert">{t("This revision requires a current approved follow-up window.")}</p>}
            {followUp.choices.length > 0 && (
              <form action={bindHostFollowUp.bind(null, reference.data)} className="space-y-3">
                <label className="block font-medium">{t("Approved follow-up dates")}
                  <select name="window" className="field" defaultValue="" required>
                    <option value="" disabled>{t("Choose a follow-up window")}</option>
                    {followUp.choices.map(({ actionId, revision, title, opensOn, closesOn }) => (
                      <option key={`${actionId}/${revision}`} value={`${actionId}/${revision}`}>{title} · {opensOn} – {closesOn}</option>
                    ))}
                  </select>
                </label>
                <button className="button">{t("Link follow-up window")}</button>
              </form>
            )}
          </section>
        )}
        <section className="panel space-y-3" aria-labelledby="publication-notice-title">
          <h2 id="publication-notice-title" className="text-lg font-semibold">{t("Participant privacy notice")}</h2>
          {notice !== null ? <p className="whitespace-pre-wrap break-words">{notice}</p> : canSubmit && (
            <form action={submitHostPublicationReview.bind(null, reference.data)} className="space-y-3">
              <p id="publication-notice-help">{t("Explain what the check collects, who can see responses, how long they are kept and where participants can ask about their data.")}</p>
              <textarea aria-labelledby="publication-notice-title" aria-describedby="publication-notice-help" className="field" name="notice"
                rows={8} maxLength={8000} required disabled={!ready || followUp?.blocked} />
              <button className="button disabled:opacity-60" disabled={!ready || followUp?.blocked}>{t("Submit for publication review")}</button>
            </form>
          )}
          {notice !== null && canSubmit && decision === null && <p>{t("Share this page link with the appointed publication approver.")}</p>}
        </section>
        {notice !== null && <section className="panel space-y-3" aria-labelledby="publication-decision-title">
          <h2 id="publication-decision-title" className="text-lg font-semibold">{t("Publication decision")}</h2>
          <p role="status">{t(decision === "approved" ? "Publication review approved." : decision === "changes_requested"
            ? "Changes requested. Prepare a new draft revision." : "Awaiting the appointed publication approver.")}</p>
          {decision === "approved" && !ready && !collection?.closed && <p role="alert">{t("The approved revision no longer meets the review requirements.")}</p>}
          {canDecide && decision === null && currentRevision && (
            <form action={decideHostPublicationReview.bind(null, reference.data)} className="flex flex-wrap gap-3">
              <button className="button disabled:opacity-60" name="decision" value="approved" disabled={!ready || followUp?.blocked}>{t("Approve this revision")}</button>
              <button className="button border border-teal-800 bg-white text-teal-900 hover:bg-teal-50" name="decision" value="changes_requested">{t("Request changes")}</button>
            </form>
          )}
          {!collection?.reference && <p className="muted">{t("The participant check stays closed during publication review.")}</p>}
        </section>}
        {collection && <section id="host-collection" className="panel space-y-3" aria-labelledby="host-collection-title">
          <h2 id="host-collection-title" className="text-lg font-semibold">{t("Anonymous collection")}</h2>
          {collection.rsuReviewRevision && <p>{t("RSU pilot review revision on file")} {collection.rsuReviewRevision}</p>}
          {collection.closed ? <p role="status">{t("This collection is closed.")}</p>
            : collection.reference ? (
              <>
                {collection.paused && <p role="status">{t("This collection is paused.")}</p>}
                {!collection.paused && !followUp?.blocked && participantLink && <>
                  <p>{t("The shared link accepts responses during the approved collection dates while the required approvals and support route are current.")}</p>
                  <Link href={participantLink} prefetch={false} referrerPolicy="no-referrer"
                    className="inline-flex min-h-11 items-center text-teal-900 underline">{t("Open participant link")}</Link>
                  {collection.entryCode && <dl>
                    <dt className="font-medium">{t("Assessment code")}</dt>
                    <dd><code className="select-all break-words font-mono text-sm">{displayAssessmentCode(collection.entryCode)}</code></dd>
                  </dl>}
                  {qr ? <div className="space-y-2">
                    <Image unoptimized width={160} height={160} src={qr} alt={t("QR code for the participant link")} className="rounded-lg border bg-white" />
                    <a href={qr} download="wellbeing-check-qr.png"
                      className="inline-flex min-h-11 items-center text-teal-900 underline">{t("Download QR code")}</a>
                  </div> : <p className="muted">{t("The QR code is unavailable. Use the assessment code or participant link.")}</p>}
                </>}
                {!collection.paused && !participantLink && <p>{t("Shared collection publication is unavailable for this review.")}</p>}
                {collection.canPause && <details>
                  <summary className="min-h-11 cursor-pointer py-3 font-medium">{t("Pause collection")}</summary>
                  <p className="mb-2">{t("A pause stops responses and retries. The approved deletion deadline stays in effect.")}</p>
                  <form action={setHostCollectionPause.bind(null, true, reference.data, collection.pauseVersion)}>
                    <button className="button">{t("Confirm pause")}</button>
                  </form>
                </details>}
                {collection.canResume && <details>
                  <summary className="min-h-11 cursor-pointer py-3 font-medium">{t("Resume collection")}</summary>
                  <p className="mb-2">{t("Confirm that recovery checks are complete. Resuming opens the same invitation for the remaining collection dates.")}</p>
                  <form action={setHostCollectionPause.bind(null, false, reference.data, collection.pauseVersion)}>
                    <button className="button">{t("Confirm recovery and resume")}</button>
                  </form>
                </details>}
                {collection.canClose && <details>
                  <summary className="min-h-11 cursor-pointer py-3 font-medium">{t("Close this collection")}</summary>
                  <p className="mb-2">{t("Closing stops new responses and retries for this link.")}</p>
                  <form action={updateHostCollection.bind(null, "close", reference.data)}>
                    <button className="button">{t("Confirm closure")}</button>
                  </form>
                </details>}
              </>
            ) : collection.canPublish && intakeConfigured && !followUp?.blocked ? (
              <form action={updateHostCollection.bind(null, "publish", reference.data)}>
                <button className="button">{t("Publish shared assessment link")}</button>
              </form>
            ) : <p>{t("Shared collection publication is unavailable for this review.")}</p>}
          {collection.rawDeleteOn && <dl className="border-t pt-3">
            <dt className="font-medium">{t("Answers and retry receipts due for deletion")}</dt>
            <dd><time dateTime={collection.rawDeleteOn}>{retentionDate.format(new Date(`${collection.rawDeleteOn}T12:00:00Z`))}</time></dd>
            {collection.rawDeletedAt && <>
              <dt className="mt-2 font-medium">{t("Deletion job recorded completion")}</dt>
              <dd><time dateTime={collection.rawDeletedAt}>{retentionDate.format(new Date(collection.rawDeletedAt))}</time></dd>
            </>}
            {collection.rawRetentionStatus && <>
              <dt className="mt-2 font-medium">{t("Active database deletion status")}</dt>
              <dd><span role="status">{t(retentionStatusCopy[collection.rawRetentionStatus])}</span></dd>
            </>}
          </dl>}
        </section>}
      </div>
    </WorkspaceShell>
  );
}
