import { describe, expect, it } from "vitest";
import { currentSupportListings, type SupportDirectoryRecord } from "../src/domain/support/directory";

const listing: SupportDirectoryRecord = {
  id: "verified-support",
  service_name: "Adult staff support",
  service_type: "INTERNAL",
  coverage: "Eligible staff in the organization.",
  eligibility: "Current staff.",
  operating_hours: "Weekdays; see contact details for current hours.",
  contact_instructions: "Use the verified service page.",
  contact_url: "https://example.org/support",
  phone: null,
  email: null,
  languages: ["en"],
  accessibility: "Ask the service about access needs.",
  cost_information: "Not confirmed.",
  jurisdiction_code: "NG",
  source_url: "https://example.org/source",
  last_verified_on: "2026-11-20",
  review_due_on: "2026-12-20",
  is_active: true,
};

describe("support directory publication filter", () => {
  it("shows only active entries verified within their review window", () => {
    const expired = { ...listing, id: "expired", review_due_on: "2026-11-30" };
    const futureVerified = { ...listing, id: "future", last_verified_on: "2026-12-02" };
    const withdrawn = { ...listing, id: "withdrawn", is_active: false };
    expect(currentSupportListings([expired, futureVerified, withdrawn, listing], "2026-12-01")).toEqual([listing]);
  });

  it("fails closed when source or a contact route is not verifiable", () => {
    expect(currentSupportListings([
      { ...listing, source_url: "http://example.org" },
      { ...listing, contact_url: null },
    ], "2026-12-01")).toEqual([]);
  });
});
