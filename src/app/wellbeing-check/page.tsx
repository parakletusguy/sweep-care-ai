import Link from "next/link";
import { serverLocale } from "@/lib/server-locale";
import { scenarios } from "../organisation-entry-copy";
import { draftId, hostDraftPath } from "./drafts/draft-data";

export default async function WellbeingCheckPage({ searchParams }: {
  searchParams: Promise<{ context?: string; audience?: string; tenant?: string }>;
}) {
  const [{ locale, t }, { context, audience, tenant }] = await Promise.all([serverLocale(), searchParams]);
  const organisation = draftId.safeParse(tenant);
  const tenantId = organisation.success ? organisation.data : undefined;
  const scenario = scenarios.find(({ id }) => id === context);
  const group = audience === "adult" || audience === "under-18" ? audience : null;
  const selected = scenario && group;
  const invalid = (context !== undefined || audience !== undefined) && !selected;

  return (
    <main className="mx-auto min-h-screen max-w-4xl space-y-6 px-5 py-8">
      <Link href="/" className="inline-flex min-h-11 items-center text-teal-900 underline underline-offset-4 focus-visible:outline focus-visible:outline-2">{t("Return to home")}</Link>
      <header className="space-y-3">
        <h1 className="text-4xl font-semibold tracking-tight">{t("Run a Wellbeing Check")}</h1>
        <p className="max-w-2xl leading-7 text-slate-700">{t("Choose a situation and age group to preview a tool for your existing organisation.")}</p>
      </header>
      <form action="/wellbeing-check" method="get" className="panel space-y-4">
        {tenantId && <input type="hidden" name="tenant" value={tenantId} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block font-medium">
            {t("Your role and situation")}
            <select className="field" name="context" defaultValue={scenario?.id ?? ""} required>
              <option value="" disabled>{t("Choose a situation")}</option>
              {scenarios.map((option) => <option key={option.id} value={option.id}>{option.name[locale]}</option>)}
            </select>
          </label>
          <label className="block font-medium">
            {t("Participant age group")}
            <select className="field" name="audience" defaultValue={group ?? ""} required>
              <option value="" disabled>{t("Choose an age group")}</option>
              <option value="adult">{t("Adults aged 18 and over")}</option>
              <option value="under-18">{t("Includes participants under 18")}</option>
            </select>
          </label>
        </div>
        {invalid && <p role="alert">{t("Select a listed situation and age group.")}</p>}
        <button className="button">{t("Preview a tool")}</button>
      </form>
      {selected && (
        <section className="panel space-y-3" aria-labelledby="recommended-tool-title">
          <h2 id="recommended-tool-title" className="text-2xl font-semibold">{scenario.tool[locale]}</h2>
          <p className="leading-7 text-slate-700">{scenario.purpose[locale]}</p>
          {group === "under-18" ? (
            <p className="text-sm leading-6 text-slate-700">{t("Ask your safeguarding lead to approve an age-appropriate tool and participation arrangements before collection.")}</p>
          ) : (
            <>
              <p className="text-sm leading-6 text-slate-700">{t("Confirm the tool, privacy settings and support route before inviting participants. Publication requires approval in your workspace.")}</p>
              <Link href={hostDraftPath(tenantId, { context: scenario.id })} prefetch={false} className="button">{t("Plan in your existing workspace")}</Link>
            </>
          )}
        </section>
      )}
      {group !== "under-18" && <Link href={hostDraftPath(tenantId)} prefetch={false} className="inline-flex min-h-11 items-center text-teal-900 underline">{t("View wellbeing check drafts")}</Link>}
    </main>
  );
}
