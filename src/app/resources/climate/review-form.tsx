import { randomUUID } from "node:crypto";
import { scenarios } from "@/app/organisation-entry-copy";
import type { Locale } from "@/lib/locale";
import { climateViews } from "@/lib/climate-library";
import { uiText } from "@/lib/ui-copy";
import { approveClimateResource } from "./actions";

export function ClimateReviewForm({ tenant, locale, invalid }: { tenant: string; locale: Locale; invalid: boolean }) {
  const t = uiText(locale);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <details id="review-climate-source" className="panel" open={invalid || undefined}>
      <summary className="cursor-pointer py-2 font-semibold">{t("Review and add a climate source")}</summary>
      <form action={approveClimateResource.bind(null, tenant, randomUUID())} className="mt-4 space-y-4">
        {invalid && <p role="alert">{t("Check the source metadata, dates and selected views.")}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">{t("Title")}<input className="field" name="title" minLength={2} maxLength={200} required /></label>
          <label className="block">{t("Original source URL")}<input className="field" name="url" type="url" placeholder="https://" maxLength={3000} required /></label>
          <label className="block">{t("Publisher")}<input className="field" name="publisher" maxLength={200} required /></label>
          <label className="block">{t("Region covered")}<input className="field" name="region" maxLength={120} required /></label>
          <label className="block">{t("Source language code")}<input className="field" name="language" placeholder={t("For example: en or fr")} maxLength={35} required /></label>
          <label className="block">{t("Topic tags")}<input className="field" name="tags" minLength={2} maxLength={500} required /></label>
        </div>
        <label className="block">{t("Resource summary")}<textarea className="field" name="excerpt" rows={3} minLength={10} maxLength={6000} required /></label>
        <label className="block">{t("Suggested use")}<textarea className="field" name="use" rows={2} maxLength={1000} required /></label>
        <label className="block">{t("Rights and access terms")}<input className="field" name="rights" maxLength={500} required /></label>
        <p className="muted">{t("Link to the publisher or official edition. Enter publication or update dates only when you can verify them.")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">{t("Published on (optional)")}<input className="field" name="published" type="date" max={today} /></label>
          <label className="block">{t("Updated on (optional)")}<input className="field" name="updated" type="date" max={today} /></label>
          <label className="block">{t("Source verified on")}<input className="field" name="verified" type="date" max={today} required /></label>
          <label className="block">{t("Review due date")}<input className="field" name="reviewDue" type="date" min={today} required /></label>
        </div>
        <fieldset className="rounded-xl border p-3">
          <legend className="px-1 font-medium">{t("Library views (select at least one)")}</legend>
          <div className="grid sm:grid-cols-2">
            {Object.entries(climateViews).map(([value, label]) => <label key={value} className="flex min-h-11 items-center gap-2"><input name="views" type="checkbox" value={value} />{t(label)}</label>)}
          </div>
        </fieldset>
        <fieldset className="rounded-xl border p-3">
          <legend className="px-1 font-medium">{t("Related templates (optional)")}</legend>
          <div className="grid sm:grid-cols-2">
            {scenarios.map((scenario) => <label key={scenario.id} className="flex min-h-11 items-center gap-2"><input name="templates" type="checkbox" value={scenario.id} />{scenario.tool[locale]}</label>)}
          </div>
        </fieldset>
        <label className="block">{t("Related action measure code (optional)")}<input className="field" name="measure" maxLength={100} /></label>
        <label className="flex min-h-11 items-start gap-2"><input className="mt-1" name="confirmed" type="checkbox" required />{t("I verified this edition, its rights and its suitability for the selected views.")}</label>
        <button className="button">{t("Approve and add resource")}</button>
      </form>
    </details>
  );
}
