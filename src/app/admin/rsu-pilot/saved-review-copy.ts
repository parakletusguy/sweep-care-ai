import type { WorkspaceClient } from "./public-directory";

/** Read the immutable participant information for a specific, authorized review copy. */
export function readSavedRsuReviewCopy(supabase: WorkspaceClient, tenantId: string, revision: number) {
  return supabase.from("sweep_rsu_pilot_review_copies")
    .select("title,description,eligibility_text,privacy_notice,opens_on,closes_on,created_at")
    .eq("tenant_id", tenantId)
    .eq("revision", revision)
    .maybeSingle();
}
