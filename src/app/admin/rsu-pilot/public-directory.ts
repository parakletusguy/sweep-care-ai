import type { workspaceContext } from "@/lib/workspace";

export type WorkspaceClient = Awaited<ReturnType<typeof workspaceContext>>["supabase"];

type PublicDirectoryStatus =
  | { state: "unavailable" }
  | { state: "empty" }
  | { state: "available"; path: string };

/** Check a directory for the organization already authorized by the pilot page. */
export async function readCurrentPublicDirectory(
  supabase: WorkspaceClient,
  tenantId: string,
): Promise<PublicDirectoryStatus> {
  const page = await supabase.from("sweep_support_public_pages")
    .select("public_id").eq("tenant_id", tenantId).maybeSingle();
  if (page.error) return { state: "unavailable" };
  if (!page.data) return { state: "empty" };

  const publicId = page.data.public_id;
  const listing = await supabase.rpc("sweep_read_public_support_directory", { p_directory: publicId })
    .select("service_name").limit(1);
  if (listing.error || !Array.isArray(listing.data)) return { state: "unavailable" };
  if (listing.data.length === 0) return { state: "empty" };
  return { state: "available", path: `/support/public/${publicId}` };
}
