import Link from "next/link";
import { Suspense } from "react";
import type { uiText } from "@/lib/ui-copy";
import { readCurrentPublicDirectory, type WorkspaceClient } from "./public-directory";

type Translator = ReturnType<typeof uiText>;
type ReviewCopy = {
  revision: number;
  opens_on: string | null;
  closes_on: string | null;
  eligibility_text: string;
  privacy_notice: string;
};

async function PublicListingStatus({ supabase, tenantId, t }: {
  supabase: WorkspaceClient;
  tenantId: string;
  t: Translator;
}) {
  const directory = await readCurrentPublicDirectory(supabase, tenantId);
  if (directory.state === "unavailable") return <dd>{t("Public listing status is unavailable.")}</dd>;
  return <dd>{t(directory.state === "available" ? "Current public listing available." : "No current public listings.")}</dd>;
}

export function PilotReviewReadiness({ copy, supabase, tenantId, t }: {
  copy: ReviewCopy | null;
  supabase: WorkspaceClient;
  tenantId: string;
  t: Translator;
}) {
  const savedFields = copy && [
    ["Proposed collection window", Boolean(copy.opens_on && copy.closes_on)],
    ["Who can take part?", Boolean(copy.eligibility_text.trim())],
    ["Draft privacy notice", Boolean(copy.privacy_notice.trim())],
  ] as const;

  return (
    <section className="panel space-y-3" aria-labelledby="pilot-review">
      <h2 id="pilot-review" className="text-xl font-semibold">{t("Before publication")}</h2>
      {copy && savedFields ? (
        <>
          <h3 className="font-semibold">{t("Saved revision")} {copy.revision}</h3>
          <dl className="space-y-2 text-sm">
            {savedFields.map(([label, saved]) => (
              <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b pb-2">
                <dt className="font-medium">{t(label)}</dt>
                <dd>{t(saved ? "Saved in this revision" : "Missing from this revision")}</dd>
              </div>
            ))}
          </dl>
          <dl className="text-sm">
            <dt className="font-medium">{t("Current public support directory")}</dt>
            <Suspense fallback={<dd>{t("Checking public listings…")}</dd>}>
              <PublicListingStatus supabase={supabase} tenantId={tenantId} t={t} />
            </Suspense>
          </dl>
          <Link className="inline-flex min-h-11 items-center text-teal-800 underline" href={`/admin/support-directory?tenant=${tenantId}`}>
            {t("Support directory review")}
          </Link>
          <a className="block w-fit py-3 text-teal-800 underline" href={`/admin/rsu-pilot/launch-review?tenant=${tenantId}&revision=${copy.revision}`}>
            {t("Download draft launch review")}
          </a>
        </>
      ) : (
        <p className="muted">{t("Select a saved review copy to check its dates and wording.")}</p>
      )}
      <h3 className="font-semibold">{t("Institutional review")}</h3>
      <ul className="list-disc space-y-2 pl-5">
        <li>{t("Confirm the participants, faculty and department structure, and collection dates.")}</li>
        <li>{t("Approve the privacy notice, instrument and verified support listings.")}</li>
        <li>{t("Review retention and subgroup reporting protections.")}</li>
      </ul>
      <Link className="inline-flex min-h-11 items-center text-teal-800 underline" href={`/admin/resources?tenant=${tenantId}&starter=rsu`}>
        {t("RSU Wellbeing Guide starter sources")}
      </Link>
      <p>{t("This draft is for planning. The Vice-Chancellor approves publication after the required reviews.")}</p>
    </section>
  );
}
