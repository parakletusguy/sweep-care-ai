import { describe, expect, it } from "vitest";
import { prepareRsuActionOutcome } from "@/domain/programme/rsu-action-outcome";

const tenantId = "11111111-1111-4111-a111-111111111111";
const otherTenantId = "22222222-2222-4222-a222-222222222222";
const actionId = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const reviewId = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const baseline = { reportReleaseId: "release-1", findingId: "finding-1" };
const followUp = { reportReleaseId: "release-2", findingId: "finding-2" };
const measure = { code: "workload-exposure", version: "exposure-v1", unit: "percent", baselineValue: 60 };
const baselineWave = {
  campaignId: "cccccccc-cccc-4ccc-accc-cccccccccccc",
  opensOn: "2028-01-01",
  closesOn: "2028-01-15",
  questionnaireVersion: "questionnaire-v1",
  reportPolicyVersion: "rsu-report-v2",
  populationCode: "faculty-example",
  populationVersion: "staff-eligibility-v2",
  finding: {
    ...baseline,
    state: "RELEASED", tenantId, affectedGroup: "Synthetic faculty", validSubmissions: 30, measure,
    evidenceReference: "reviewed-exposure-table", methodNote: "Among submissions with a valid response",
  },
};
const followUpWave = {
  ...baselineWave,
  campaignId: "dddddddd-dddd-4ddd-addd-dddddddddddd",
  opensOn: "2028-04-01",
  closesOn: "2028-04-15",
  finding: {
    ...baselineWave.finding, ...followUp, validSubmissions: 19, measure: { ...measure, baselineValue: 50 },
  },
};
const action = { actionId, tenantId, state: "COMPLETED", baseline, startedOn: "2028-01-15", completedOn: "2028-03-31", targetValue: 45 };
const approvedComparison = { reviewId, tenantId, actionId, state: "APPROVED", baseline, followUp };
const context = { action, baselineWave, followUpWave, approvedComparison };

describe("RSU action follow-up outcomes", () => {
  it("returns the observed difference and preserves each wave's valid base, target and evidence", () => {
    expect(prepareRsuActionOutcome(context)).toEqual({
      ok: true,
      outcome: {
        actionId, comparisonReviewId: reviewId, measureCode: measure.code, measureVersion: measure.version,
        unit: "percent", difference: -10, targetValue: 45,
        baseline: { ...baseline, campaignId: baselineWave.campaignId, value: 60, validSubmissions: 30 },
        followUp: { ...followUp, campaignId: followUpWave.campaignId, value: 50, validSubmissions: 19 },
        interpretation: "Observed difference between survey waves. Staff participation and other circumstances may vary between waves.",
      },
    });
  });

  it("requires a completed action and its exact baseline finding", () => {
    expect(prepareRsuActionOutcome({ ...context, action: { ...action, state: "APPROVED" } }))
      .toEqual({ ok: false, reason: "action_unavailable" });
    expect(prepareRsuActionOutcome({ ...context, action: { ...action, baseline: followUp } }))
      .toEqual({ ok: false, reason: "wave_unavailable" });
  });

  it("withholds results when one wave is unreleased, suppressed or from another organization", () => {
    for (const finding of [
      { ...followUpWave.finding, state: "REQUIRES_DISCLOSURE_REVIEW" },
      { ...followUpWave.finding, tenantId: otherTenantId },
      { ...followUpWave.finding, validSubmissions: null },
      { ...followUpWave.finding, validSubmissions: 14 },
    ]) {
      expect(prepareRsuActionOutcome({ ...context, followUpWave: { ...followUpWave, finding } }))
        .toEqual({ ok: false, reason: "wave_unavailable" });
    }
  });

  it("requires joint review of the exact action, releases and findings in that organization", () => {
    for (const comparison of [
      null,
      { ...approvedComparison, state: "PENDING" },
      { ...approvedComparison, actionId: reviewId },
      { ...approvedComparison, tenantId: otherTenantId },
      { ...approvedComparison, baseline: { ...baseline, findingId: "finding-3" } },
      { ...approvedComparison, followUp: { ...followUp, reportReleaseId: "release-3" } },
    ]) {
      expect(prepareRsuActionOutcome({ ...context, approvedComparison: comparison }))
        .toEqual({ ok: false, reason: "comparison_unapproved" });
    }
  });

  it("requires distinct, ordered waves and the same versioned population, instrument and measure", () => {
    for (const wave of [
      { ...followUpWave, campaignId: baselineWave.campaignId },
      { ...followUpWave, opensOn: action.completedOn },
      { ...followUpWave, closesOn: followUpWave.opensOn },
      { ...followUpWave, populationCode: "other-faculty" },
      { ...followUpWave, populationVersion: "staff-eligibility-v3" },
      { ...followUpWave, questionnaireVersion: "questionnaire-v2" },
      { ...followUpWave, reportPolicyVersion: "rsu-report-v3" },
      ...[{ code: "workload-impact" }, { version: "exposure-v2" }, { unit: "points" }].map((differentMeasure) => ({
        ...followUpWave, finding: { ...followUpWave.finding, measure: { ...followUpWave.finding.measure, ...differentMeasure } },
      })),
    ]) {
      expect(prepareRsuActionOutcome({ ...context, followUpWave: wave }))
        .toEqual({ ok: false, reason: "waves_not_comparable" });
    }
    expect(prepareRsuActionOutcome({ ...context, action: { ...action, startedOn: "2028-01-14" } }))
      .toEqual({ ok: false, reason: "waves_not_comparable" });
  });
});
