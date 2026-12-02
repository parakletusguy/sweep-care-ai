type StaffCategory = "academic" | "non-academic";

type MetricObservation = {
  facultyCode?: string;
  departmentCode?: string;
  staffCategory?: StaffCategory;
};

type FacultyDefinition = {
  code: string;
  departmentCodes: readonly string[];
};

export type RsuReportCountPolicy = {
  minimumValidSubmissions: number;
  faculties: readonly FacultyDefinition[];
};

export type RsuWaveObservation = MetricObservation & {
  validMetricCodes: readonly string[];
  metricCategories?: readonly { metricCode: string; categoryCode: string }[];
};

type ReportCell =
  | { scope: "rsu" }
  | { scope: "faculty"; facultyCode: string }
  | { scope: "department"; facultyCode: string; departmentCode: string }
  | { scope: "staff-category"; staffCategory: StaffCategory };

type CandidateCount = ReportCell & { validSubmissions: number | null };
type DistributionCell = ReportCell & { counts: number[] | null };
type MetricDistribution = { metricCode: string; categoryCodes: readonly string[] };

/**
 * Prepare an isolated view of one metric. For a wave with more than one
 * count table, use prepareRsuWaveDisclosureCandidate to review them together.
 */
export function prepareRsuDisclosureCandidate(
  observations: readonly MetricObservation[],
  policy: RsuReportCountPolicy,
): { status: "REQUIRES_DISCLOSURE_REVIEW"; cells: CandidateCount[] } {
  const { prepareCells } = createCountReview(observations, policy);
  return { status: "REQUIRES_DISCLOSURE_REVIEW", cells: prepareCells(() => true) };
}

/**
 * Prepare the count tables for one closed wave. Pass one observation per
 * accepted submission, with only its classification, valid metric codes and
 * approved grouping codes. Policy order is fixed before the counts are reviewed.
 */
export function prepareRsuWaveDisclosureCandidate(
  observations: readonly RsuWaveObservation[],
  policy: RsuReportCountPolicy & { metricCodes: readonly string[]; distributions?: readonly MetricDistribution[] },
): {
  status: "REQUIRES_DISCLOSURE_REVIEW";
  submissionCounts: CandidateCount[];
  metricCounts: { metricCode: string; cells: CandidateCount[] }[];
  metricDistributions: { metricCode: string; categoryCodes: string[]; cells: DistributionCell[] }[];
} {
  const metrics = new Map<string, Set<RsuWaveObservation>>();
  for (const code of policy.metricCodes) {
    if (!code || metrics.has(code)) throw new Error("Invalid report metric codes.");
    metrics.set(code, new Set());
  }

  const distributions = new Map<string, {
    categoryIndexes: Map<string, number>;
    categoriesByRow: Map<RsuWaveObservation, number>;
  }>();
  for (const { metricCode, categoryCodes } of policy.distributions ?? []) {
    const categoryIndexes = new Map(categoryCodes.map((code, index) => [code, index]));
    if (!metrics.has(metricCode) || distributions.has(metricCode) || categoryCodes.length < 2 ||
        categoryIndexes.size !== categoryCodes.length || categoryIndexes.has("")) {
      throw new Error("Invalid report distribution definition.");
    }
    distributions.set(metricCode, { categoryIndexes, categoriesByRow: new Map() });
  }

  for (const observation of observations) {
    const validCodes = new Set(observation.validMetricCodes);
    if (validCodes.size !== observation.validMetricCodes.length) {
      throw new Error("Duplicate valid metric code in an observation.");
    }
    for (const code of validCodes) {
      const members = metrics.get(code);
      if (!members) throw new Error("An observation has an undeclared report metric.");
      members.add(observation);
    }
    const assignedMetrics = new Set<string>();
    for (const { metricCode, categoryCode } of observation.metricCategories ?? []) {
      const distribution = distributions.get(metricCode);
      const category = distribution?.categoryIndexes.get(categoryCode);
      if (!distribution || category === undefined || !validCodes.has(metricCode) || assignedMetrics.has(metricCode)) {
        throw new Error("A report observation has an invalid distribution category.");
      }
      assignedMetrics.add(metricCode);
      distribution.categoriesByRow.set(observation, category);
    }
    if (observation.validMetricCodes.some((code) => distributions.has(code) && !assignedMetrics.has(code))) {
      throw new Error("A valid submission is missing a distribution category.");
    }
  }

  const { prepareCells, startDistributionReview } = createCountReview(observations, policy);
  const submissionCounts = prepareCells(() => true);
  const prepareDistributionCells = startDistributionReview();
  const metricCounts = Array.from(metrics, ([metricCode, members]) => ({
    metricCode,
    cells: prepareCells((row) => members.has(row), submissionCounts),
  }));
  const metricDistributions = metricCounts.flatMap(({ metricCode, cells }) => {
    const distribution = distributions.get(metricCode);
    if (!distribution) return [];
    const categoryCodes = [...distribution.categoryIndexes.keys()];
    return [{ metricCode, categoryCodes, cells: prepareDistributionCells(
      categoryCodes.length, (row) => distribution.categoriesByRow.get(row), cells,
    ) }];
  });

  // Review inferred suppression states, other waves, external data,
  // percentages and exports alongside these counts before any release.
  return { status: "REQUIRES_DISCLOSURE_REVIEW", submissionCounts, metricCounts, metricDistributions };
}

function matchesScope(scope: ReportCell, observation: MetricObservation): boolean {
  switch (scope.scope) {
    case "rsu": return true;
    case "faculty": return observation.facultyCode === scope.facultyCode;
    case "department": return observation.facultyCode === scope.facultyCode && observation.departmentCode === scope.departmentCode;
    case "staff-category": return observation.staffCategory === scope.staffCategory;
  }
}

function createCountReview<Observation extends MetricObservation>(
  observations: readonly Observation[],
  policy: RsuReportCountPolicy,
) {
  const { minimumValidSubmissions: minimum, faculties } = policy;
  if (!Number.isSafeInteger(minimum) || minimum < 2) {
    throw new Error("An explicit disclosure minimum of at least two is required.");
  }

  const facultyMap = new Map<string, Set<string>>();
  for (const faculty of faculties) {
    const departments = new Set(faculty.departmentCodes);
    if (
      !faculty.code ||
      facultyMap.has(faculty.code) ||
      departments.has("") ||
      departments.size !== faculty.departmentCodes.length
    ) {
      throw new Error("Invalid faculty and department mapping.");
    }
    facultyMap.set(faculty.code, departments);
  }

  for (const observation of observations) {
    const { facultyCode, departmentCode, staffCategory } = observation;
    if (
      (facultyCode !== undefined && !facultyMap.has(facultyCode)) ||
      (departmentCode !== undefined &&
        (facultyCode === undefined || !facultyMap.get(facultyCode)?.has(departmentCode))) ||
      (staffCategory !== undefined && staffCategory !== "academic" && staffCategory !== "non-academic")
    ) {
      throw new Error("An observation does not match the report mapping.");
    }
  }

  // Each block consists of observations with the same membership in every
  // visible cell so far. Adding a cell must preserve the minimum in every
  // nonempty block, including residual groups and intersections of views.
  let blocks: (readonly Observation[])[] = [observations];

  function shareCounts(
    categoryCount: number,
    categoryFor: (row: Observation) => number | undefined,
    knownCohorts?: readonly (readonly Observation[])[],
  ) {
    const counts = Array<number>(categoryCount).fill(0);
    const next: Observation[][] = [];
    for (const block of blocks) {
      const groups: Observation[][] = Array.from({ length: categoryCount + 1 }, () => []);
      for (const row of block) {
        const category = categoryFor(row);
        groups[category ?? categoryCount].push(row);
        if (category !== undefined) counts[category] += 1;
      }
      for (const group of groups) {
        if (group.length === 0) continue;
        if (group.length < minimum) return null;
        next.push(group);
      }
    }
    if (counts.some((count) => count < minimum)) return null;

    // A zero category can be reconstructed by subtracting cohort tables.
    for (const block of knownCohorts ?? []) {
      const present = new Set<number>();
      for (const row of block) {
        const category = categoryFor(row);
        if (category !== undefined) present.add(category);
      }
      if (present.size > 0 && present.size < categoryCount) return null;
    }

    blocks = next;
    return counts;
  }

  // The same scope order is used for submission totals, metric bases, and
  // distributions. Broader scopes are checked before department detail.
  const scopes: ReportCell[] = [{ scope: "rsu" }];
  for (const { code } of faculties) scopes.push({ scope: "faculty", facultyCode: code });
  for (const staffCategory of ["academic", "non-academic"] as const) {
    scopes.push({ scope: "staff-category", staffCategory });
  }
  for (const { code, departmentCodes } of faculties) {
    for (const departmentCode of departmentCodes) scopes.push({ scope: "department", facultyCode: code, departmentCode });
  }

  function prepareScopedCounts(
    categoryCount: number,
    categoryFor: (row: Observation) => number | undefined,
    base?: readonly CandidateCount[],
    knownCohorts?: readonly (readonly Observation[])[],
  ): DistributionCell[] {
    let showTotal = false;
    const visibleFaculties = new Set<string>();
    return scopes.map((scope, index) => {
      const canShow = (scope.scope === "rsu" || showTotal) &&
        (scope.scope !== "department" || visibleFaculties.has(scope.facultyCode)) &&
        (!base || base[index]?.validSubmissions != null);
      const counts = canShow ? shareCounts(
        categoryCount, (row) => matchesScope(scope, row) ? categoryFor(row) : undefined, knownCohorts,
      ) : null;
      if (scope.scope === "rsu") showTotal = counts !== null;
      if (scope.scope === "faculty" && counts) visibleFaculties.add(scope.facultyCode);
      return { ...scope, counts };
    });
  }

  return {
    startDistributionReview() {
      // Capture cohorts before any metric bases split them. Eligibility for a
      // follow-up may already imply a response to its prerequisite question.
      const knownCohorts = blocks;
      return (categoryCount: number, categoryFor: (row: Observation) => number | undefined, base: readonly CandidateCount[]) =>
        prepareScopedCounts(categoryCount, categoryFor, base, knownCohorts);
    },
    prepareCells(isValid: (row: Observation) => boolean, base?: readonly CandidateCount[]): CandidateCount[] {
      return prepareScopedCounts(1, (row) => isValid(row) ? 0 : undefined, base)
        .map(({ counts, ...scope }) => ({ ...scope, validSubmissions: counts?.[0] ?? null }));
    },
  };
}
