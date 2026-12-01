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

type ReportCell =
  | { scope: "rsu" }
  | { scope: "faculty"; facultyCode: string }
  | { scope: "department"; facultyCode: string; departmentCode: string }
  | { scope: "staff-category"; staffCategory: StaffCategory };

type CandidateCount = ReportCell & { validSubmissions: number | null };

/**
 * Prepare the count cells for review for one metric in one closed wave.
 * Pass one observation for each valid submission for that metric and the
 * versioned category mapping. Don't pass submission IDs or answer values.
 */
export function prepareRsuDisclosureCandidate(
  observations: readonly MetricObservation[],
  policy: {
    minimumValidSubmissions: number;
    faculties: readonly FacultyDefinition[];
  },
): { status: "REQUIRES_DISCLOSURE_REVIEW"; cells: CandidateCount[] } {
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

  const cells: CandidateCount[] = [];
  const showTotal = observations.length >= minimum;
  cells.push({
    scope: "rsu",
    validSubmissions: showTotal ? observations.length : null,
  });

  // Each block consists of observations with the same membership in every
  // visible cell so far. Adding a cell must preserve the minimum in every
  // nonempty block, including residual groups and intersections of views.
  let blocks: (readonly MetricObservation[])[] = [observations];
  function addCell(
    cell: ReportCell,
    canShow: boolean,
    matches: (observation: MetricObservation) => boolean,
  ): boolean {
    const next: MetricObservation[][] = [];
    let validSubmissions = 0;
    if (canShow) {
      for (const block of blocks) {
        const inside: MetricObservation[] = [];
        const outside: MetricObservation[] = [];
        for (const row of block) (matches(row) ? inside : outside).push(row);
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

  // Protect broader views before proposing department detail. The mapping
  // order is fixed for the campaign and independent of the response counts.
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

  // Other metrics, suppressed-value inference, external data, previous
  // releases, percentages and exports require review together.
  return { status: "REQUIRES_DISCLOSURE_REVIEW", cells };
}
