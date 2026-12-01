export type SupportDirectoryDetails = {
  service_name: string;
  service_type: "INTERNAL" | "EXTERNAL" | "COMMUNITY" | "EMERGENCY";
  coverage: string;
  eligibility: string;
  operating_hours: string;
  contact_instructions: string;
  contact_url: string | null;
  phone: string | null;
  email: string | null;
  languages: string[];
  accessibility: string;
  cost_information: string;
  jurisdiction_code: string;
  source_url: string;
  last_verified_on: string;
  review_due_on: string;
};

export type SupportDirectoryRecord = SupportDirectoryDetails & {
  id: string;
  is_active: boolean;
};

/** Participant view is fail-closed: only active, currently reviewed entries. */
export function currentSupportListings(
  entries: SupportDirectoryRecord[],
  today = new Date().toISOString().slice(0, 10),
) {
  return entries
    .filter(
      (entry) =>
        entry.is_active &&
        entry.review_due_on >= today &&
        entry.last_verified_on <= today &&
        Boolean(entry.source_url.startsWith("https://")) &&
        Boolean(entry.service_name.trim()) &&
        (Boolean(entry.contact_url?.startsWith("https://")) ||
          Boolean(entry.phone?.trim()) ||
          Boolean(entry.email?.trim())),
    )
    .sort((a, b) => a.service_name.localeCompare(b.service_name));
}
