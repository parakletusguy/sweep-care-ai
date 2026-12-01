import type { SupportDirectoryDetails } from "@/domain/support/directory";
import type { uiText } from "@/lib/ui-copy";

export function SupportListingDetails({
  entry,
  t,
}: {
  entry: SupportDirectoryDetails;
  t: ReturnType<typeof uiText>;
}) {
  const details = [
    [t("Coverage"), entry.coverage],
    [t("Eligibility"), entry.eligibility],
    [t("Hours and response expectations"), entry.operating_hours],
    [t("How to contact"), entry.contact_instructions],
    [t("Accessibility"), entry.accessibility],
    [t("Cost"), entry.cost_information],
  ];
  return (
    <>
      <p className="muted mt-1">
        {entry.service_type} · {entry.jurisdiction_code} · {t("Languages")}: {entry.languages.join(", ")}
      </p>
      <dl className="mt-4 space-y-3 text-sm">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="font-semibold">{label}</dt>
            <dd className="whitespace-pre-wrap break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-4 text-sm">
        {entry.contact_url && <a className="underline" href={entry.contact_url} target="_blank" rel="noreferrer">{t("Contact service")}</a>}
        {entry.phone && <a className="underline" href={`tel:${entry.phone}`}>{entry.phone}</a>}
        {entry.email && <a className="underline" href={`mailto:${entry.email}`}>{entry.email}</a>}
      </div>
      <p className="mt-4 text-xs text-slate-600">
        {t("Verified")} {entry.last_verified_on} · {t("Review due")} {entry.review_due_on} ·{" "}
        <a className="underline" href={entry.source_url} target="_blank" rel="noreferrer">{t("Verification source")}</a>
      </p>
    </>
  );
}
