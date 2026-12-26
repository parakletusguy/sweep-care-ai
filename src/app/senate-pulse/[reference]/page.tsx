import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { senateId } from "@/lib/senate-pulse";
import { senateIntake } from "@/lib/senate-pulse-server";
import { SenatePulseForm } from "./pulse-form";
import { submitSenatePulse } from "./submit";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function SenatePulsePage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const intake = senateIntake();
  const pulse = intake && senateId.safeParse(reference).success ? await intake.open(reference).catch(() => null) : null;
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-5 py-8">
      {pulse ? <SenatePulseForm pulse={pulse} submit={submitSenatePulse.bind(null, reference, randomUUID(), pulse.edition)} /> : <>
        <h1 className="text-3xl font-semibold">Senate Meeting Pulse</h1>
        <p className="panel">This meeting pulse is unavailable.</p>
      </>}
    </main>
  );
}
