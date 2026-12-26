export const assessmentJoinPath = "/wellbeing-check/join";
export const assessmentCodePath = `${assessmentJoinPath}/resolve`;

const entryCodePattern = /^[a-f0-9]{20}$/;

export function normalizeAssessmentCode(value: unknown) {
  if (typeof value !== "string" || value.length > 48) return null;
  const code = value.replace(/[\s-]/g, "").toLowerCase();
  return entryCodePattern.test(code) ? code : null;
}

export function displayAssessmentCode(code: string) {
  return code.toUpperCase().replace(/(.{4})(?=.)/g, "$1-");
}

export function sharedAssessmentPath(reference: string) {
  return `/wellbeing-check/take/${reference}`;
}
