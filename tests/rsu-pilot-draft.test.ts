import { describe, expect, it } from "vitest";
import { pilotDraftInput } from "@/app/admin/rsu-pilot/draft-input";

const input = {
  tenantId: "694a4d22-24ad-4ce5-834c-dbb1f7073c95",
  title: " RSU staff pilot ",
  description: "  ",
  revision: "0",
  opensOn: "",
};

describe("RSU pilot draft input", () => {
  it("allows saving a draft before a date is selected", () => {
    expect(pilotDraftInput.parse(input)).toEqual({
      ...input, title: "RSU staff pilot", description: "", revision: 0, opensOn: null,
    });
  });

  it("accepts a real leap-day date", () => {
    expect(pilotDraftInput.parse({ ...input, opensOn: "2028-02-29" }).opensOn).toBe("2028-02-29");
  });

  it("keeps the notice's internal line breaks and allows an intentional clear", () => {
    const draft = pilotDraftInput.parse({
      ...input, eligibilityText: " ", privacyNotice: " First paragraph.\n\nSecond paragraph. ",
    });
    expect(draft.eligibilityText).toBe("");
    expect(draft.privacyNotice).toBe("First paragraph.\n\nSecond paragraph.");
  });

  it("rejects text beyond the database limits", () => {
    expect(pilotDraftInput.safeParse({ ...input, eligibilityText: "x".repeat(1001) }).success).toBe(false);
    expect(pilotDraftInput.safeParse({ ...input, privacyNotice: "x".repeat(8001) }).success).toBe(false);
  });

  it.each(["2026-02-29", "2026-11-31", "0000-01-01", "9999-12-18", "2028-2-9"])(
    "rejects invalid draft opening date %s",
    (opensOn) => expect(pilotDraftInput.safeParse({ ...input, opensOn }).success).toBe(false),
  );
});
