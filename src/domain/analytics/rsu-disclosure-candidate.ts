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
};

type ReportCell =
  | { scope: "rsu" }
  | { scope: "faculty"; facultyCode: string }
  | { scope: "department"; facultyCode: string; departmentCode: string }
  | { scope: "staff-category"; staffCategory: StaffCategory };

type CandidateCount = ReportCell & { validSubmissions: number | null };

/**
 * Prepare an isolated view of one metric. For a wave with more than one
 * count table, use prepareRsuWaveDisclosureCandidate to review them together.
 */
export function prepareRsuDisclosureCandidate(
  observations: readonly MetricObservation[],
  policy: RsuReportCountPolicy,
): { status: "REQUIRES_DISCLOSURE_REVIEW"; cells: CandidateCount[] } {
  const prepareCells = createCountReview(observations, policy);
  return { status: "REQUIRES_DISCLOSURE_REVIEW", cells: prepareCells(() => true) };
}

/**
 * Prepare the count tables for one closed wave. Pass one observation per
 * accepted submission, with only its classification and valid metric codes.
 * The order of metricCodes is fixed by the candidate policy before review.
 */
export function prepareRsuWaveDisclosureCandidate(
  observations: readonly RsuWaveObservation[],
  policy: RsuReportCountPolicy & { metricCodes: readonly string[] },
): {
  status: "REQUIRES_DISCLOSURE_REVIEW";
  submissionCounts: CandidateCount[];
  metricCounts: { metricCode: string; cells: CandidateCount[] }[];
} {
  const metrics = new Map<string, Set<RsuWaveObservation>>();
  for (const code of policy.metricCodes) {
    if (!code || metrics.has(code)) throw new Error("Invalid report metric codes.");
    metrics.set(code, new Set());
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
  }

  const prepareCells = createCountReview(observations, policy);
  const submissionCounts = prepareCells(() => true);
  const metricCounts = Array.from(metrics, ([metricCode, members]) => ({
    metricCode,
    cells: prepareCells((row) => members.has(row), submissionCounts),
  }));

  // Review inferred suppression states, other waves, external data, metric
  // values, percentages and exports alongside these counts before any release.
  return { status: "REQUIRES_DISCLOSURE_REVIEW", submissionCounts, metricCounts };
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

  return function prepareCells(
    isValid: (observation: Observation) => boolean,
    submissionCounts?: readonly CandidateCount[],
  ): CandidateCount[] {
    const cells: CandidateCount[] = [];

    function addCell(
      cell: ReportCell,
      canShow: boolean,
      matches: (observation: Observation) => boolean,
    ): boolean {
      // Both tables visit scopes in the same fixed order. A metric may only
      // add detail for a scope already visible in the submission counts.
      if (submissionCounts && submissionCounts[cells.length]?.validSubmissions == null) canShow = false;

      const next: Observation[][] = [];
      let validSubmissions = 0;
      if (canShow) {
        for (const block of blocks) {
          const inside: Observation[] = [];
          const outside: Observation[] = [];
          for (const row of block) (isValid(row) && matches(row) ? inside : outside).push(row);
          if ([inside, outside].some((part) => part.length > 0 && part.length < minimum)) {
            canShow = false;
            break;
          }
          if (inside.length > 0) next.push(inside);
          if (outside.length > 0) next.push(outside);
          validSubmissions += inside.length;
        }
      }

      const visible = canShow && validSubmissions >= minimum;
      cells.push({ ...cell, validSubmissions: visible ? validSubmissions : null });
      if (visible) blocks = next;
      return visible;
    }

    const showTotal = addCell({ scope: "rsu" }, true, () => true);
    // Check broader views before department detail using the fixed mapping.
    const visibleFaculties = new Set<string>();
    for (const { code } of faculties) {
      if (addCell({ scope: "faculty", facultyCode: code }, showTotal, (row) => row.facultyCode === code)) {
        visibleFaculties.add(code);
      }
    }
    for (const staffCategory of ["academic", "non-academic"] as const) {
      addCell({ scope: "staff-category", staffCategory }, showTotal, (row) => row.staffCategory === staffCategory);
    }
    for (const { code, departmentCodes } of faculties) {
      for (const departmentCode of departmentCodes) {
        addCell(
          { scope: "department", facultyCode: code, departmentCode },
          visibleFaculties.has(code),
          (row) => row.facultyCode === code && row.departmentCode === departmentCode,
        );
      }
    }
    return cells;
  };
}
