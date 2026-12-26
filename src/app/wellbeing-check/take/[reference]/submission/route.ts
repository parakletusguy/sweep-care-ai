import { privateNoStoreJson } from "@/lib/http/private-response";
import { getHostCollectionServer } from "@/lib/rsu-pilot/collection-server";
import { acceptRsuSurveyRequest } from "@/lib/rsu-pilot/survey-intake";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const intake = getHostCollectionServer();
  if (!intake) return privateNoStoreJson({ error: "intake_unavailable" }, {
    status: 503, headers: { "Referrer-Policy": "no-referrer" },
  });
  return acceptRsuSurveyRequest(request, reference, intake);
}
