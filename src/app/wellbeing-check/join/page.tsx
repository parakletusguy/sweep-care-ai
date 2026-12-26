import type { Metadata } from "next";
import Link from "next/link";
import { serverLocale } from "@/lib/server-locale";
import { assessmentCodePath } from "@/lib/rsu-pilot/collection-link";
import { surveyHostSettings } from "@/lib/rsu-pilot/survey-host";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata: Metadata = {
  title: "Join an assessment | SWEEP Care", robots: { index: false, follow: false }, referrer: "no-referrer",
};

export default async function AssessmentCodeEntry({ searchParams }: {
  searchParams: Promise<{ result?: string }>;
}) {
  const [{ result }, { t }] = await Promise.all([searchParams, serverLocale()]);
  const error = result === "invalid" ? t("Enter all 20 characters of your assessment code.")
    : result === "unavailable" ? t("This assessment code is unavailable. Check the code or ask your organiser for the current link.") : null;
  return (
    <main className="mx-auto max-w-xl space-y-4 px-5 py-8">
      <h1 className="text-3xl font-semibold">{t("Join an assessment")}</h1>
      <form action={assessmentCodePath} method="post" className="panel space-y-4">
        <label className="block font-medium" htmlFor="assessment-code">{t("Assessment code")}</label>
        <p className="muted" id="assessment-code-help">{t("Enter the code from your organiser. Spaces and dashes are optional.")}</p>
        <input id="assessment-code" className="field font-mono" name="code" required autoComplete="off"
          autoCapitalize="characters" spellCheck={false} maxLength={48} aria-invalid={error ? true : undefined}
          aria-describedby={error ? "assessment-code-help assessment-code-error" : "assessment-code-help"} />
        {error && <p id="assessment-code-error" role="alert">{error}</p>}
        <button className="button">{t("Open assessment")}</button>
      </form>
      {!surveyHostSettings().surveyOnly && <Link href="/" className="inline-flex min-h-11 items-center text-teal-900 underline">{t("Return to home")}</Link>}
    </main>
  );
}
