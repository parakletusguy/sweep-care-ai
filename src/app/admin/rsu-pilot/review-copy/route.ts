import { privateNoStoreJson } from "@/lib/http/private-response";
import { createClient } from "@/lib/supabase/server";
import { pilotDraftRevisionInput } from "../draft-input";

function seeOther(location: string) {
  return new Response(null, {
    status: 303,
    headers: { Location: location, "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if ((fetchSite !== null && fetchSite !== "same-origin") ||
      request.headers.get("origin") !== new URL(request.url).origin) {
    return privateNoStoreJson({ error: "Submit the form from the organization workspace." }, { status: 403 });
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return seeOther("/login");

  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/x-www-form-urlencoded") {
    return privateNoStoreJson({ error: "Unsupported form encoding." }, { status: 415 });
  }
  const form = await request.formData().catch(() => null);
  const parsed = pilotDraftRevisionInput.safeParse({ tenantId: form?.get("tenantId"), revision: form?.get("revision") });
  if (!parsed.success || parsed.data.revision === 0) {
    return privateNoStoreJson({ error: "Invalid pilot revision." }, { status: 400 });
  }

  const { tenantId, revision } = parsed.data;
  // The RPC checks active administrator scope before copying the draft or recording an audit event.
  const { data, error } = await supabase.rpc("sweep_save_rsu_pilot_review_copy", {
    p_tenant: tenantId,
    p_revision: revision,
  });
  if (error?.code === "42501") {
    return privateNoStoreJson({ error: "An organization administrator role is required." }, { status: 403 });
  }
  const base = `/admin/rsu-pilot?tenant=${tenantId}`;
  if (data === "conflict") return seeOther(`${base}&copy=conflict`);
  if (data === "saved" || data === "already_saved") return seeOther(`${base}&review=${revision}&copy=${data}`);
  return seeOther(`${base}&copy=unavailable`);
}
