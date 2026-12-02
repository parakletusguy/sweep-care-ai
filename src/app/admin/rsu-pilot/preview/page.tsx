import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { serverLocale } from "@/lib/server-locale";
import type { uiText } from "@/lib/ui-copy";
import { workspaceContext } from "@/lib/workspace";
import { pilotDraftRevisionInput } from "../draft-input";
import { readCurrentPublicDirectory, type WorkspaceClient } from "../public-directory";
import { ConsentRehearsal } from "./consent-rehearsal";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function RehearsalDirectory({ supabase, tenantId, t }: {
  supabase: WorkspaceClient;
  tenantId: string;
  t: ReturnType<typeof uiText>;
}) {
  const directory = await readCurrentPublicDirectory(supabase, tenantId);
  if (directory.state === "unavailable") return <p>{t("The support directory is temporarily unavailable.")}</p>;
  if (directory.state === "empty") return <p>{t("No current public listings.")}</p>;
  return (
    <>
      <p>{t("You can open the directory at any point.")}</p>
      <a href={directory.path} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
        className="inline-flex min-h-11 items-center text-teal-800 underline">
        {t("Open support directory (opens in a new tab)")}
      </a>
    </>
  );
}

export default async function RsuPilotPreview({
  searchParams,
}: {
  searchParams: Promise<{ tenant?: string; revision?: string }>;
}) {
  const { tenant, revision } = await searchParams;
  const { locale, t } = await serverLocale();
  const { supabase, membership } = await workspaceContext(tenant);
  const parsed = pilotDraftRevisionInput.safeParse({ tenantId: tenant, revision });
  const authorized = parsed.success && parsed.data.revision > 0 && membership?.role === "ORG_ADMIN";
  const back = authorized
    ? `/admin/rsu-pilot?tenant=${parsed.data.tenantId}&review=${parsed.data.revision}`
    : "/admin";
  const result = authorized
    ? await supabase.from("sweep_rsu_pilot_review_copies")
      .select("title,description,eligibility_text,privacy_notice,opens_on,closes_on")
      .eq("tenant_id", parsed.data.tenantId)
      .eq("revision", parsed.data.revision)
      .maybeSingle()
    : null;
  const copy = result?.data;
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const formatDate = (date: string) => dates.format(new Date(`${date}T00:00:00Z`));

  return (
    <main className="mx-auto w-full max-w-2xl space-y-5 px-5 pb-10 pt-4">
      <Link href={back} className="inline-flex min-h-11 items-center text-teal-800 underline">
        {t(authorized ? "Back to review copy" : "Organization workspace")}
      </Link>
      <header className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-teal-950">
        <p className="font-semibold">{t("Participant rehearsal")}</p>
        <p className="mt-1">{t("This preview shows a saved revision. Your choices here are for rehearsal only.")}</p>
      </header>
      {authorized && copy ? (
        <>
          <section className="panel space-y-3">
            <p className="text-sm font-semibold text-teal-800">{t("Proposed anonymous survey")}</p>
            <h1 className="break-words text-3xl font-semibold">{copy.title}</h1>
            {copy.description && <p className="whitespace-pre-wrap break-words">{copy.description}</p>}
            {copy.opens_on && copy.closes_on && (
              <p className="muted">
                {t("Proposed collection window")}{" "}
                <time dateTime={copy.opens_on}>{formatDate(copy.opens_on)}</time>
                {" – "}
                <time dateTime={copy.closes_on}>{formatDate(copy.closes_on)}</time>
              </p>
            )}
          </section>
          <aside className="panel space-y-2" aria-labelledby="pilot-rehearsal-support">
            <h2 id="pilot-rehearsal-support" className="text-xl font-semibold">{t("Support during the survey")}</h2>
            <Suspense fallback={<p>{t("Checking public listings…")}</p>}>
              <RehearsalDirectory supabase={supabase} tenantId={parsed.data.tenantId} t={t} />
            </Suspense>
          </aside>
          <ConsentRehearsal
            key={`${tenant}-${revision}`}
            eligibility={copy.eligibility_text}
            notice={copy.privacy_notice}
            revision={parsed.data.revision}
          />
        </>
      ) : (
        <h1 className="panel text-xl font-semibold">{t("This review copy is unavailable.")}</h1>
      )}
    </main>
  );
}
