import { privateNoStoreJson } from "@/lib/http/private-response";
import { workspaceContext } from "@/lib/workspace";
import { reportId } from "../../../rsu-report-data";
import { summaryDownload } from "../../summary-data";

export async function GET(request: Request, { params }: { params: Promise<{ summaryId: string }> }) {
  const { summaryId } = await params;
  const tenant = reportId.safeParse(new URL(request.url).searchParams.get("tenant"));
  const unavailable = () => privateNoStoreJson({ error: "This programme summary is unavailable." }, { status: 404 });
  if (!tenant.success || !reportId.safeParse(summaryId).success) return unavailable();
  const { supabase, membership } = await workspaceContext(tenant.data);
  if (membership?.tenant_id !== tenant.data) return unavailable();
  const { data, error } = await supabase.rpc("sweep_rsu_programme_summary_read", { p_tenant: tenant.data, p_summary: summaryId, p_download: true });
  const summary = summaryDownload.safeParse(error ? null : data);
  if (!summary.success) return unavailable();
  return new Response(summary.data.body, { headers: {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Disposition": `attachment; filename="sweep-programme-${summary.data.audience.toLowerCase()}.txt"`,
    "Cache-Control": "private, no-store, max-age=0",
    "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
  } });
}
