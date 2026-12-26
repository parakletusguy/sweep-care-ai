"use server";

import { senateId, senateItemCodes, senateOptionCode } from "@/lib/senate-pulse";
import { senateIntake } from "@/lib/senate-pulse-server";

export type SenateSubmissionState = "ready" | "accepted" | "closed" | "invalid" | "conflict" | "unavailable";

export async function submitSenatePulse(reference: string, attempt: string, edition: string, _state: SenateSubmissionState, form: FormData): Promise<SenateSubmissionState> {
  if (!senateId.safeParse(reference).success || !senateId.safeParse(attempt).success) return "closed";
  if (form.get("confirm") !== "on") return "invalid";
  const choices: Record<string, string> = {};
  for (const code of senateItemCodes) {
    const values = form.getAll(code);
    if (!values.length || (values.length === 1 && values[0] === "")) continue;
    const parsed = senateOptionCode.safeParse(values[0]);
    if (values.length !== 1 || !parsed.success) return "invalid";
    choices[code] = parsed.data;
  }
  if (!Object.keys(choices).length) return "invalid";
  const server = senateIntake();
  if (!server) return "unavailable";
  try {
    const result = await server.submit(reference, attempt, edition, choices);
    return result === "replayed" ? "accepted" : result;
  } catch {
    return "unavailable";
  }
}
