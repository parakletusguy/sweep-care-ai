import { describe, expect, it } from "vitest";
import { prepareRsuActionDraft } from "@/domain/programme/rsu-action-draft";

const tenantId = "11111111-1111-4111-a111-111111111111";
const ownerUserId = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const otherTenantId = "22222222-2222-4222-a222-222222222222";
const releasedFinding = {
  state: "RELEASED", tenantId,
  reportReleaseId: "release-1", findingId: "finding-2", affectedGroup: "Synthetic faculty",
  evidenceReference: "reviewed-exposure-table", methodNote: "Eligible submissions with a valid response",
  validSubmissions: 30,
  measure: { code: "exposure", version: "questionnaire-3", unit: "percent", baselineValue: 60 },
};
const eligibleOwner = { tenantId, userId: ownerUserId, isActive: true };
const context = { tenantId, releasedFinding, eligibleOwner };
const proposal = {
  proposedChange: "  Review workload allocation with faculty staff.  ",
  ownerUserId,
  budget: { currency: "NGN", amountMinorUnits: 0 },
  milestones: [{ title: "Agree the review timetable", dueOn: "2028-02-29" }],
  targetValue: 50,
  reviewOn: "2028-04-01",
};

describe("RSU action drafts from a released finding", () => {
  it("copies the released evidence and measurement with the owner, budget, target and milestones", () => {
    const mutableFinding = { ...releasedFinding, measure: { ...releasedFinding.measure } };
    const result = prepareRsuActionDraft({ ...proposal, ownerUserId: ownerUserId.toUpperCase() }, {
      ...context, releasedFinding: mutableFinding,
    });
    mutableFinding.measure.baselineValue = 10;

    expect(result).toEqual({
      ok: true, draft: {
        ...proposal, proposedChange: proposal.proposedChange.trim(), tenantId,
        state: "DRAFT", finding: releasedFinding,
      },
    });
  });

  it("rejects findings without a release, a visible count or matching organization", () => {
    for (const unavailable of [
      null,
      { ...releasedFinding, state: "REQUIRES_DISCLOSURE_REVIEW" },
      { ...releasedFinding, validSubmissions: null },
      { ...releasedFinding, validSubmissions: 14 },
      { ...releasedFinding, tenantId: otherTenantId },
    ]) {
      expect(prepareRsuActionDraft(proposal, { ...context, releasedFinding: unavailable }))
        .toEqual({ ok: false, reason: "finding_unavailable" });
    }
  });

  it("requires the selected active owner from the same organization", () => {
    for (const owner of [
      null,
      { ...eligibleOwner, isActive: false },
      { ...eligibleOwner, tenantId: otherTenantId },
      { ...eligibleOwner, userId: otherTenantId },
    ]) {
      expect(prepareRsuActionDraft(proposal, { ...context, eligibleOwner: owner }))
        .toEqual({ ok: false, reason: "owner_unavailable" });
    }
  });

  it("rejects client-supplied approval and replacement evidence", () => {
    for (const unsafeProposal of [
      { ...proposal, state: "APPROVED" },
      { ...proposal, approvedBy: ownerUserId },
      { ...proposal, finding: { ...releasedFinding, validSubmissions: 100 } },
      { ...proposal, targetUnit: "people" },
    ]) {
      expect(prepareRsuActionDraft(unsafeProposal, context)).toEqual({ ok: false, reason: "invalid_proposal" });
    }
  });

  it("requires real dates, milestones due by the review and a usable budget and target", () => {
    for (const invalid of [
      { ...proposal, reviewOn: "2028-02-28" },
      { ...proposal, milestones: [{ title: "Invalid date", dueOn: "2027-02-29" }] },
      { ...proposal, milestones: [] },
      { ...proposal, budget: { currency: "NGN", amountMinorUnits: -1 } },
      { ...proposal, budget: { currency: "NGN", amountMinorUnits: 1.25 } },
      { ...proposal, targetValue: Infinity },
    ]) {
      expect(prepareRsuActionDraft(invalid, context)).toEqual({ ok: false, reason: "invalid_proposal" });
    }
  });
});
