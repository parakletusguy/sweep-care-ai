import "server-only";
import { createHmac } from "node:crypto";
import { Pool } from "pg";
import { z } from "zod";
import { senatePulse } from "./senate-pulse";

let pool: Pool | undefined;
const outcomes = z.enum(["accepted", "replayed", "closed", "invalid", "conflict"]);

export function senateIntake() {
  const connectionString = process.env.SWEEP_SENATE_DATABASE_URL;
  const key = process.env.SWEEP_SENATE_RECEIPT_KEY;
  if (!connectionString || !key || !/^[0-9a-f]{64}$/i.test(key)) return null;
  if (!pool) {
    pool = new Pool({ connectionString, max: 3, connectionTimeoutMillis: 3000, query_timeout: 5000, allowExitOnIdle: true });
    pool.on("error", () => {});
  }
  const database = pool;
  const receiptKey = Buffer.from(key, "hex");
  return {
    async open(reference: string) {
      const { rows } = await database.query("select private.sweep_senate_public_pulse($1) as pulse", [reference]);
      const parsed = senatePulse.safeParse(rows[0]?.pulse);
      return parsed.success ? parsed.data : null;
    },
    async submit(reference: string, attempt: string, edition: string, choices: Record<string, string>) {
      const payload = JSON.stringify(choices);
      const locator = createHmac("sha256", receiptKey).update(JSON.stringify(["senate-locator", reference, attempt])).digest();
      const comparison = createHmac("sha256", receiptKey).update(JSON.stringify(["senate-comparison", reference, attempt, edition, payload])).digest();
      const { rows } = await database.query("select private.sweep_senate_submit($1,$2,$3,$4,$5) as result", [reference, edition, locator, comparison, payload]);
      return outcomes.parse(rows[0]?.result);
    },
  };
}

export function senatePublicOrigin() {
  const configured = process.env.SWEEP_SENATE_PUBLIC_ORIGIN;
  if (!configured) return null;
  try {
    const url = new URL(configured);
    const local = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
    return (url.protocol === "https:" || local) && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash ? url.origin : null;
  } catch {
    return null;
  }
}
