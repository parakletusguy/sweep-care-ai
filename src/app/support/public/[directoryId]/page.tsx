import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { SupportListingDetails } from "@/components/support-listing-details";
import type { SupportDirectoryDetails } from "@/domain/support/directory";
import { serverLocale } from "@/lib/server-locale";
import { getSupabasePublicConfig } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Support directory | SWEEP Care",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function readDirectory(directoryId: string): Promise<{
  listings: SupportDirectoryDetails[];
  unavailable: boolean;
}> {
  if (!z.string().uuid().safeParse(directoryId).success) {
    return { listings: [], unavailable: false };
  }

  const { url, key } = getSupabasePublicConfig();
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.rpc("sweep_read_public_support_directory", {
    p_directory: directoryId,
  });
  return { listings: data ?? [], unavailable: Boolean(error) };
}

export default async function PublicSupportDirectoryPage({
  params,
}: {
  params: Promise<{ directoryId: string }>;
}) {
  const { directoryId } = await params;
  const [{ t }, { listings, unavailable }] = await Promise.all([
    serverLocale(),
    readDirectory(directoryId),
  ]);
  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 px-5 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">{t("Support directory")}</h1>
      <p className="panel">{t("These organization-verified listings are informational. Opening a listing does not send a request or notify a responder. If you are in immediate danger, use your local emergency service.")}</p>
      {unavailable ? (
        <p className="panel" role="status">{t("The support directory is temporarily unavailable.")}</p>
      ) : listings.length === 0 ? (
        <p className="panel">{t("No current verified listings are available for this organization yet. If you need support, seek options through a trusted local provider.")}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {listings.map((entry, index) => (
            <article className="panel" key={`${entry.service_name}-${index}`}>
              <h2 className="text-xl font-semibold">{entry.service_name}</h2>
              <SupportListingDetails entry={entry} t={t} />
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
