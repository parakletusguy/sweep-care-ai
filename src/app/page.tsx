import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BookOpen, BriefcaseBusiness, GraduationCap, HandHeart, HeartHandshake, House, Landmark, School, Users } from "lucide-react";
import { serverLocale } from "@/lib/server-locale";
import { assessmentJoinPath } from "@/lib/rsu-pilot/collection-link";
import { surveyHostSettings, workspaceSurveyLink } from "@/lib/rsu-pilot/survey-host";
import { sectors } from "./organisation-entry-copy";

const sectorIcons = {
  company: BriefcaseBusiness, faith: House, community: HandHeart, university: GraduationCap,
  school: School, training: Users, government: Landmark, humanitarian: HeartHandshake,
};

const focus = "rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800";
const secondary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-teal-800 px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-800";

export default async function HomePage() {
  if (surveyHostSettings().surveyOnly) redirect(assessmentJoinPath);
  const { locale, t } = await serverLocale();
  const join = workspaceSurveyLink(assessmentJoinPath);
  return (
    <div className="min-h-screen bg-[#f7f9f6] text-slate-900">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:bg-white focus:p-3">
        {t("Skip to content")}
      </a>
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-5 gap-y-2 px-5 py-4">
        <Link href="/" className={`flex min-h-11 items-center gap-2 font-semibold ${focus}`}>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-900 text-white" aria-hidden="true">S</span>
          SWEEP Care AI
        </Link>
        <nav aria-label={t("Public navigation")} className="flex flex-wrap gap-x-3 text-sm font-semibold text-teal-900 sm:gap-x-5">
          <a className={`inline-flex min-h-11 items-center ${focus}`} href="#resource-library">{t("Resource library")}</a>
          <a className={`inline-flex min-h-11 items-center ${focus}`} href="#find-support">{t("Find support")}</a>
          <Link className={`inline-flex min-h-11 items-center ${focus}`} href="/login" prefetch={false}>{t("Organisation sign-in")}</Link>
        </nav>
      </header>
      <main id="main-content" tabIndex={-1}>
        <section className="mx-auto grid max-w-6xl items-center gap-6 px-5 pb-12 pt-4 sm:gap-8 sm:pt-12 lg:grid-cols-[1.55fr_1fr] lg:gap-14 lg:pb-16">
          <div>
            <h1 className="max-w-3xl text-4xl font-semibold leading-[1.12] tracking-[-0.04em] sm:text-5xl lg:text-6xl">
              {t("Assess wellbeing and plan support for your organisation or community.")}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-700 sm:text-lg">
              {t("Choose a template for your setting, review group findings and agree on practical actions to follow up.")}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a className="button gap-2" href="#choose-organisation">{t("Choose your organisation")}<ArrowRight className="h-4 w-4" aria-hidden="true" /></a>
              <Link className={secondary} href="/wellbeing-check">{t("Run a Wellbeing Check")}</Link>
            </div>
          </div>
          <aside className="rounded-3xl bg-teal-950 p-6 text-white sm:p-8" aria-labelledby="assessment-entry-title">
            <BookOpen className="mb-4 h-7 w-7 text-teal-200" aria-hidden="true" />
            <h2 id="assessment-entry-title" className="text-2xl font-semibold">{t("Taking an assessment?")}</h2>
            <p className="mt-3 leading-7 text-teal-100">{t("Open the assessment link or scan the QR code from your organiser.")}</p>
            {join && <Link href={join} prefetch={false} referrerPolicy="no-referrer" className="mt-3 inline-flex min-h-11 items-center rounded-sm font-semibold text-white underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">
              {t("Join an assessment with a code")}
            </Link>}
          </aside>
        </section>
        <section id="choose-organisation" tabIndex={-1} className="scroll-mt-4 border-y border-slate-200 bg-white" aria-labelledby="organisation-title">
          <div className="mx-auto max-w-6xl px-5 py-10 sm:py-12">
            <h2 id="organisation-title" className="text-3xl font-semibold tracking-tight">{t("Choose your organisation")}</h2>
            <p className="mt-2 max-w-3xl leading-7 text-slate-700">{t("Preview templates and example outputs. Use your existing workspace when you are ready to plan a campaign.")}</p>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {sectors.map((sector) => {
                const Icon = sectorIcons[sector.id];
                const name = sector.name[locale];
                return (
                  <li key={sector.id} className="rounded-2xl border border-slate-200 bg-[#fbfcfa] p-5">
                    <Icon className="mb-3 h-6 w-6 text-teal-800" aria-hidden="true" />
                    <h3 className="text-base font-semibold">{name}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-700">{sector.templates[locale][0]}</p>
                    <details className="mt-2 text-sm">
                      <summary className={`min-h-11 cursor-pointer py-3 font-semibold text-teal-900 ${focus}`} aria-label={`${t("Preview templates for")} ${name}`}>
                        {t("Preview templates")}
                      </summary>
                      <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-5">
                        {sector.templates[locale].slice(1).map((template) => <li key={template}>{template}</li>)}
                      </ul>
                      <p className="mt-4 font-semibold">{t("Example output")}</p>
                      <p className="mt-1 leading-6 text-slate-700">{sector.example[locale]}</p>
                      {sector.id === "university" && <Link href="/admin/rsu-pilot/senate" prefetch={false} className={`inline-flex min-h-11 items-center text-teal-900 underline ${focus}`}>{t("Governance and Leadership")} · {t("Senate Meeting Pulse")}</Link>}
                    </details>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
        <div className="mx-auto grid max-w-6xl gap-4 px-5 py-10 sm:grid-cols-2">
          <section id="resource-library" tabIndex={-1} className="scroll-mt-4 rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="resource-library-title">
            <h2 id="resource-library-title" className="text-lg font-semibold">{t("Resource library")}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-700">{t("Find resources reviewed for your organisation in your signed-in workspace.")}</p>
            <Link href="/assistant" prefetch={false} className={`mt-1 inline-flex min-h-11 items-center font-semibold text-teal-900 underline ${focus}`}>{t("Open resource guide")}</Link>
          </section>
          <section id="find-support" tabIndex={-1} className="scroll-mt-4 rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="find-support-title">
            <h2 id="find-support-title" className="text-lg font-semibold">{t("Find support")}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-700">{t("Use the directory link from your organiser or open the directory in your signed-in workspace.")}</p>
            <Link href="/support/directory" prefetch={false} className={`mt-1 inline-flex min-h-11 items-center font-semibold text-teal-900 underline ${focus}`}>{t("Open support directory")}</Link>
          </section>
        </div>
      </main>
      <footer className="mx-auto max-w-6xl px-5 pb-7 text-xs text-slate-600">© {new Date().getFullYear()} SWEEP Care AI</footer>
    </div>
  );
}
