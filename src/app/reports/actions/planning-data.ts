import { z } from "zod";
import { programmeOption } from "./action-data";

const finding = z.object({
  group: z.string().min(1), measure: z.string().min(1), measureVersion: z.string().min(1),
  unit: z.string().min(1), baseline: z.number().finite(), validSubmissions: z.number().int().min(15).max(Number.MAX_SAFE_INTEGER),
}).strict();
const options = z.array(programmeOption).max(5).refine((items) => items.every((item) => item.current));

export const planningReply = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("FINDING"), finding }).strict(),
  z.object({ kind: z.literal("OPTIONS"), options }).strict(),
  z.object({ kind: z.literal("DRAFT"), finding, options: options.refine((items) => items.length > 0) }).strict(),
  z.object({ kind: z.literal("NO_SOURCE") }).strict(),
  z.object({ kind: z.literal("UNSUPPORTED") }).strict(),
]);

export type PlanningReply = z.infer<typeof planningReply>;
export const planningAccess = z.object({ kind: z.literal("CHECK_ACCESS") }).strict();
