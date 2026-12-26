import { readBoundedText } from "@/lib/http/bounded-text";
import { assessmentJoinPath, normalizeAssessmentCode, sharedAssessmentPath } from "@/lib/rsu-pilot/collection-link";
import { getHostCollectionServer } from "@/lib/rsu-pilot/collection-server";

export const runtime = "nodejs";

function redirectTo(path: string) {
  return new Response(null, { status: 303, headers: {
    Location: path, "Cache-Control": "private, no-store, max-age=0", "Referrer-Policy": "no-referrer",
  } });
}

export async function POST(request: Request) {
  const mediaType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/x-www-form-urlencoded") return redirectTo(`${assessmentJoinPath}?result=invalid`);
  const body = await readBoundedText(request, 512);
  const fields = "text" in body ? new URLSearchParams(body.text).getAll("code") : [];
  const code = fields.length === 1 ? normalizeAssessmentCode(fields[0]) : null;
  if (!code) return redirectTo(`${assessmentJoinPath}?result=invalid`);
  const reference = await getHostCollectionServer()?.resolveOpenCode(code).catch(() => null);
  return redirectTo(reference ? sharedAssessmentPath(reference) : `${assessmentJoinPath}?result=unavailable`);
}
