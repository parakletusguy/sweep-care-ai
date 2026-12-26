import type { Metadata } from "next";
import Link from "next/link";
import { serverLocale } from "@/lib/server-locale";
import { describeAssessmentDuration } from "@/lib/rsu-pilot/assessment-duration";
import { getHostCollectionServer } from "@/lib/rsu-pilot/collection-server";
import { ParticipantCheck } from "./participant-check";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata: Metadata = {
  title: "Wellbeing check | SWEEP Care", robots: { index: false, follow: false }, referrer: "no-referrer",
};

export default async function SharedWellbeingCheck({ params }: { params: Promise<{ reference: string }> }) {
  const [{ reference }, { locale, t }] = await Promise.all([params, serverLocale()]);
  const server = getHostCollectionServer();
  const campaign = await server?.loadOpenCampaign(reference).catch(() => null);
  const supportDirectoryId = campaign?.supportDirectoryId ?? await server?.loadClosedSupportDirectory(reference).catch(() => null);
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      {campaign ? <>
        <h1 className="break-words text-3xl font-semibold" lang={campaign.language}>{campaign.title}</h1>
        <ParticipantCheck key={campaign.id} id={campaign.id} notice={campaign.notice} language={campaign.language}
          introduction={campaign.introduction} items={campaign.items} noticeVersion={campaign.noticeVersion}
          questionnaireVersion={campaign.questionnaireVersion}
          estimatedTime={campaign.estimatedSeconds === undefined ? undefined : describeAssessmentDuration(campaign.estimatedSeconds, locale)} />
        {campaign.attribution && <p lang={campaign.language} className="muted break-words whitespace-pre-wrap">{campaign.attribution}</p>}
      </> : <>
        <h1 className="text-3xl font-semibold">{t("This wellbeing check is unavailable.")}</h1>
        <p>{t("Ask your organiser for the current assessment link.")}</p>
      </>}
      {supportDirectoryId && <>
        <Link href={`/support/public/${supportDirectoryId}`} className="inline-flex min-h-11 items-center text-teal-900 underline"
          aria-describedby="support-new-tab" target="_blank" rel="noreferrer noopener" prefetch={false}>{t("Open support directory")}</Link>
        <span id="support-new-tab" className="sr-only">{t("Opens in a new tab.")}</span>
      </>}
    </main>
  );
}
