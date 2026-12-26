import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/workspace-actions";
import { cookies } from "next/headers";
import { parseLocale, participantCopy } from "@/lib/locale";
import { climateLibraryPath } from "@/lib/climate-library";
import { uiText } from "@/lib/ui-copy";

export async function WorkspaceShell({
  children,
  title,
  supportTenant,
}: {
  children: ReactNode;
  title: string;
  supportTenant?: string;
}) {
  const locale = parseLocale((await cookies()).get("sweep-locale")?.value);
  const t = participantCopy[locale];
  return (
    <div>
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <Link href="/dashboard" className="font-bold text-teal-800">
            SWEEP Care
          </Link>
          <nav
            aria-label="Workspace"
            className="flex flex-wrap items-center gap-4 text-sm"
          >
            <Link href="/dashboard">{t.mySpace}</Link>
            <Link href="/admin">{t.organization}</Link>
            <Link href="/care-team">{t.careTeam}</Link>
            <Link
              href={supportTenant ? `/support/directory?tenant=${supportTenant}` : "/support/directory"}
              className="inline-flex min-h-11 items-center rounded focus-visible:outline focus-visible:outline-2"
            >
              {t.supportDirectory}
            </Link>
            <Link href="/trainer">{t.sessions}</Link>
            <Link href={supportTenant ? climateLibraryPath(supportTenant) : "/resources/climate"} className="inline-flex min-h-11 items-center" prefetch={false}>{uiText(locale)("Climate and environment library")}</Link>
            <form action={signOut}>
              <button className="underline">{t.signOut}</button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">
        <h1 className="mb-6 text-3xl font-semibold tracking-tight">{title}</h1>
        {children}
      </main>
    </div>
  );
}
