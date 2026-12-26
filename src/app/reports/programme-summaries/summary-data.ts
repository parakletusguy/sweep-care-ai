import { z } from "zod";
import { reportId } from "../rsu-report-data";

const audience = z.enum(["LEADERSHIP", "DONOR", "IMPLEMENTATION", "PARTICIPANT"]);
const stamp = z.string().datetime({ offset: true });
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const role = z.enum(["PRIVACY_LEAD", "METHODS_REVIEWER", "VICE_CHANCELLOR"]);
const decision = z.enum(["APPROVE", "REQUEST_CHANGES"]);

export const programmeSummaryLabels = {
  LEADERSHIP: "Leadership programme brief", DONOR: "Donor programme brief",
  IMPLEMENTATION: "Programme implementation plan", PARTICIPANT: "You said, we did",
} as const;

export const summaryList = z.array(z.object({ id: reportId, audience, expiresAt: stamp,
  prepared: z.boolean(), released: z.boolean(), withdrawn: z.boolean(),
}).strict());
export const summaryReview = z.object({
  audience, body: z.string().nullable(), actionId: reportId, role: role.nullable(), canPrepare: z.boolean(), expiresAt: stamp,
  prepared: z.boolean(), released: z.boolean(), withdrawn: z.boolean(), downloadable: z.boolean(), hash: hash.nullable(), reviewsReady: z.boolean(),
  recipients: z.array(z.object({ id: reportId, name: z.string().nullable(), active: z.boolean() }).strict()).min(1).max(100),
  decisions: z.array(z.object({ role: role.exclude(["VICE_CHANCELLOR"]), decision }).strict()),
}).strict();
export const summaryRecipient = z.object({ audience, body: z.string(), downloadable: z.literal(true) }).strict();
export const summaryDownload = z.object({ audience, body: z.string() }).strict();
export const summaryCommand = z.object({
  command: z.enum(["PREPARE", "APPROVE", "REQUEST_CHANGES", "RELEASE", "WITHDRAW"]),
  expected: hash.or(z.literal("")), confirmed: z.literal("on"),
}).refine(({ command, expected }) => command === "WITHDRAW" || Boolean(expected));

export function summaryPath(tenant: string, summary: string) {
  return `/reports/programme-summaries/${summary}?tenant=${tenant}`;
}

export function actionSummariesPath(tenant: string, action: string) {
  return `/reports/actions/${action}/summaries?tenant=${tenant}`;
}
