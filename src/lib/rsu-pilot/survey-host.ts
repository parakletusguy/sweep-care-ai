export function parseWebOrigin(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return url.protocol === "https:" || (loopback && url.protocol === "http:") ? url : null;
  } catch {
    return null;
  }
}

export function surveyHostSettings() {
  const configured = process.env.SWEEP_SURVEY_ORIGIN;
  const profile = process.env.SWEEP_SURVEY_ONLY;
  const workspace = parseWebOrigin(process.env.NEXT_PUBLIC_APP_URL);
  const survey = parseWebOrigin(configured);
  return {
    separate: Boolean(profile || configured),
    surveyOnly: Boolean(profile),
    origin: (!profile || profile === "1") && survey && workspace && survey.hostname !== workspace.hostname
      ? survey.origin : null,
  };
}

export function workspaceSurveyLink(path: string) {
  const { separate, origin } = surveyHostSettings();
  return separate ? origin && new URL(path, origin).href : path;
}
