import "server-only";
import QRCode from "qrcode";
import { sharedAssessmentPath } from "./collection-link";
import { parseWebOrigin, surveyHostSettings } from "./survey-host";

function invitationOrigin(env: NodeJS.ProcessEnv) {
  const survey = surveyHostSettings();
  if (survey.separate) return survey.origin;
  const domain = env.VERCEL_ENV === "preview" ? env.VERCEL_URL : env.VERCEL_PROJECT_PRODUCTION_URL;
  const configured = env.VERCEL_ENV === "preview" ? undefined : env.NEXT_PUBLIC_APP_URL;
  const candidate = configured || (domain ? `https://${domain}` : undefined);
  return parseWebOrigin(candidate)?.origin ?? null;
}

export async function assessmentInvitationQr(reference: string, env = process.env) {
  const origin = invitationOrigin(env);
  if (!origin) return null;
  return QRCode.toDataURL(new URL(sharedAssessmentPath(reference), origin).href, {
    errorCorrectionLevel: "M", margin: 4, scale: 8,
  }).catch(() => null);
}
