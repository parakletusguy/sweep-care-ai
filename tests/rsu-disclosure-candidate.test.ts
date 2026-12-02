import { describe, expect, it } from "vitest";
import {
  prepareRsuDisclosureCandidate,
  prepareRsuWaveDisclosureCandidate,
} from "@/domain/analytics/rsu-disclosure-candidate";

type Observation = Parameters<typeof prepareRsuDisclosureCandidate>[0][number];
const policy = {
  minimumValidSubmissions: 15,
  faculties: [
    { code: "engineering", departmentCodes: ["civil", "marine"] },
    { code: "science", departmentCodes: ["physics"] },
  ],
};
const observations = (count: number, value: Observation = {}): Observation[] =>
  Array.from({ length: count }, () => ({ ...value }));

describe("RSU subgroup count candidates", () => {
  it("withholds the count for a metric with fewer than 15 valid submissions", () => {
    const result = prepareRsuDisclosureCandidate(observations(14), policy);
    expect(result.status).toBe("REQUIRES_DISCLOSURE_REVIEW");
    expect(result.cells.every((cell) => cell.validSubmissions === null)).toBe(true);
  });

  it("shows the faculty but withholds its departments when a split isolates a small department", () => {
    const result = prepareRsuDisclosureCandidate([
      ...observations(28, { facultyCode: "engineering", departmentCode: "civil" }),
      ...observations(2, { facultyCode: "engineering", departmentCode: "marine" }),
      ...observations(30, { facultyCode: "science", departmentCode: "physics" }),
    ], policy);
    expect(result.cells).toContainEqual({
      scope: "faculty", facultyCode: "engineering", validSubmissions: 30,
    });
    for (const departmentCode of ["civil", "marine"]) {
      expect(result.cells).toContainEqual({
        scope: "department", facultyCode: "engineering", departmentCode, validSubmissions: null,
      });
    }
    expect(result.cells).toContainEqual({
      scope: "department", facultyCode: "science", departmentCode: "physics", validSubmissions: 30,
    });
  });

  it("keeps both broad views and hides department detail that would split a small intersection", () => {
    const result = prepareRsuDisclosureCandidate([
      ...observations(20, { facultyCode: "engineering", departmentCode: "civil", staffCategory: "academic" }),
      ...observations(20, { facultyCode: "engineering", departmentCode: "marine", staffCategory: "non-academic" }),
      ...observations(1, { facultyCode: "engineering", departmentCode: "civil", staffCategory: "non-academic" }),
    ], policy);
    expect(result.cells).toContainEqual({
      scope: "staff-category", staffCategory: "non-academic", validSubmissions: 21,
    });
    expect(result.cells).toContainEqual({
      scope: "department", facultyCode: "engineering", departmentCode: "civil", validSubmissions: null,
    });
  });

  it("keeps coexistence of compatible faculty, department and staff category cells", () => {
    const result = prepareRsuDisclosureCandidate([
      ...observations(15, { facultyCode: "engineering", departmentCode: "civil", staffCategory: "academic" }),
      ...observations(15, { facultyCode: "engineering", departmentCode: "marine", staffCategory: "non-academic" }),
      ...observations(15, { facultyCode: "science", departmentCode: "physics", staffCategory: "academic" }),
    ], policy);
    expect(result.cells.map((cell) => cell.validSubmissions)).toEqual([45, 30, 15, 30, 15, 15, 15, 15]);
  });

  it("includes unclassified submissions in the total while guarding a small residual", () => {
    const result = prepareRsuDisclosureCandidate([
      ...observations(20, { facultyCode: "engineering", staffCategory: "academic" }),
      ...observations(1),
    ], policy);
    expect(result.cells[0].validSubmissions).toBe(21);
    expect(result.cells.slice(1).every((cell) => cell.validSubmissions === null)).toBe(true);
  });

  it("rejects a department outside its parent mapping and rejects an invalid minimum", () => {
    expect(() => prepareRsuDisclosureCandidate(
      [{ facultyCode: "science", departmentCode: "marine" }],
      policy,
    )).toThrow("does not match the report mapping");
    expect(() => prepareRsuDisclosureCandidate([], { ...policy, minimumValidSubmissions: 0 }))
      .toThrow("explicit disclosure minimum");
  });
});

describe("RSU candidate response distributions", () => {
  const distributionPolicy = {
    ...policy,
    metricCodes: ["first", "second"],
    distributions: [
      { metricCode: "first", categoryCodes: ["left", "right"] },
      { metricCode: "second", categoryCodes: ["left", "right"] },
    ],
  };

  it("withholds a second distribution when it would split an already visible group", () => {
    const rows = (count: number, first: string, second: string) => observations(count).map((row) => ({
      ...row,
      validMetricCodes: ["first", "second"],
      metricCategories: [{ metricCode: "first", categoryCode: first }, { metricCode: "second", categoryCode: second }],
    }));
    const result = prepareRsuWaveDisclosureCandidate([
      ...rows(29, "left", "left"), ...rows(1, "left", "right"),
      ...rows(1, "right", "left"), ...rows(29, "right", "right"),
    ], distributionPolicy);

    expect(result.metricCounts.map(({ cells }) => cells[0].validSubmissions)).toEqual([60, 60]);
    expect(result.metricDistributions.map(({ cells }) => cells[0].counts)).toEqual([[30, 30], null]);
  });

  it.each([0, 1, 14])("withholds all categories when one count is %i", (smallCount) => {
    const rows = (count: number, categoryCode: string) => observations(count).map((row) => ({
      ...row,
      validMetricCodes: ["first"],
      metricCategories: [{ metricCode: "first", categoryCode }],
    }));
    const result = prepareRsuWaveDisclosureCandidate([
      ...rows(30, "left"), ...rows(smallCount, "right"),
    ], distributionPolicy);
    expect(result.metricCounts[0].cells[0].validSubmissions).toBe(30 + smallCount);
    expect(result.metricDistributions[0].cells[0]).toEqual({ scope: "rsu", counts: null });
  });

  it("protects a faculty's zero category from subtraction across the other scopes", () => {
    const rows = (count: number, facultyCode: string, categoryCode: string) => observations(count, { facultyCode }).map((row) => ({
      ...row,
      validMetricCodes: ["first"],
      metricCategories: [{ metricCode: "first", categoryCode }],
    }));
    const result = prepareRsuWaveDisclosureCandidate([
      ...rows(15, "engineering", "left"), ...rows(15, "science", "left"), ...rows(30, "science", "right"),
    ], distributionPolicy);

    expect(result.metricCounts[0].cells.slice(0, 3).map((cell) => cell.validSubmissions)).toEqual([60, 15, 45]);
    expect(result.metricDistributions[0].cells.every((cell) => cell.counts === null)).toBe(true);
  });

  it("fails closed if a category is absent, duplicated or attached to an invalid metric base", () => {
    expect(() => prepareRsuWaveDisclosureCandidate([{ validMetricCodes: ["first"] }], distributionPolicy))
      .toThrow("missing a distribution category");
    const assigned = { metricCode: "first", categoryCode: "left" };
    expect(() => prepareRsuWaveDisclosureCandidate([{
      validMetricCodes: ["first"], metricCategories: [assigned, assigned],
    }], distributionPolicy)).toThrow("invalid distribution category");
    expect(() => prepareRsuWaveDisclosureCandidate([{
      validMetricCodes: [], metricCategories: [assigned],
    }], distributionPolicy)).toThrow("invalid distribution category");
  });
});

describe("RSU closed-wave count candidates", () => {
  const wavePolicy = { ...policy, metricCodes: ["exposure", "impact"] };

  it("withholds a valid base that would expose a small incomplete group beside the total", () => {
    const result = prepareRsuWaveDisclosureCandidate([
      ...observations(29).map((row) => ({ ...row, validMetricCodes: ["exposure"] })),
      { validMetricCodes: [] },
    ], wavePolicy);

    expect(result.status).toBe("REQUIRES_DISCLOSURE_REVIEW");
    expect(result.submissionCounts[0]).toEqual({ scope: "rsu", validSubmissions: 30 });
    expect(result.metricCounts[0].cells[0]).toEqual({ scope: "rsu", validSubmissions: null });
  });

  it("withholds a second eligible base when the two metrics isolate small complements", () => {
    const wave = [
      ...observations(29).map((row) => ({ ...row, validMetricCodes: ["exposure", "impact"] })),
      { validMetricCodes: ["exposure"] },
      { validMetricCodes: ["impact"] },
      ...observations(29).map((row) => ({ ...row, validMetricCodes: [] })),
    ];

    const exposureFirst = prepareRsuWaveDisclosureCandidate(wave, wavePolicy);
    expect(exposureFirst.metricCounts.map(({ metricCode, cells }) => [metricCode, cells[0].validSubmissions]))
      .toEqual([["exposure", 30], ["impact", null]]);

    const impactFirst = prepareRsuWaveDisclosureCandidate(wave, {
      ...wavePolicy, metricCodes: ["impact", "exposure"],
    });
    expect(impactFirst.metricCounts.map(({ metricCode, cells }) => [metricCode, cells[0].validSubmissions]))
      .toEqual([["impact", 30], ["exposure", null]]);
  });

  it("preserves separate counts for compatible valid bases and their approved scopes", () => {
    const result = prepareRsuWaveDisclosureCandidate([
      ...observations(15, { facultyCode: "engineering", departmentCode: "civil", staffCategory: "academic" })
        .map((row) => ({ ...row, validMetricCodes: ["exposure", "impact"] })),
      ...observations(15, { facultyCode: "engineering", departmentCode: "marine", staffCategory: "non-academic" })
        .map((row) => ({ ...row, validMetricCodes: ["exposure"] })),
      ...observations(15, { facultyCode: "science", departmentCode: "physics", staffCategory: "academic" })
        .map((row) => ({ ...row, validMetricCodes: [] })),
    ], wavePolicy);

    expect(result.submissionCounts[0].validSubmissions).toBe(45);
    expect(result.metricCounts[0].cells[0].validSubmissions).toBe(30);
    expect(result.metricCounts[1].cells[0].validSubmissions).toBe(15);
    expect(result.metricCounts[1].cells).toContainEqual({
      scope: "department", facultyCode: "engineering", departmentCode: "civil", validSubmissions: 15,
    });
    expect(result.metricCounts[1].cells).toContainEqual({
      scope: "department", facultyCode: "engineering", departmentCode: "marine", validSubmissions: null,
    });
  });

  it("rejects ambiguous or undeclared metric codes before returning any counts", () => {
    expect(() => prepareRsuWaveDisclosureCandidate([], { ...policy, metricCodes: ["impact", "impact"] }))
      .toThrow("Invalid report metric codes");
    expect(() => prepareRsuWaveDisclosureCandidate([{ validMetricCodes: ["exposure", "exposure"] }], wavePolicy))
      .toThrow("Duplicate valid metric code");
    expect(() => prepareRsuWaveDisclosureCandidate([{ validMetricCodes: ["unknown"] }], wavePolicy))
      .toThrow("undeclared report metric");
  });
});
