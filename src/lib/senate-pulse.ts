import { z } from "zod";

export const senateId = z.string().uuid();
export const senateActions = {
  "papers-earlier": "Circulate meeting papers earlier",
  "protected-breaks": "Protect meeting breaks",
  "prioritise-items": "Prioritise decision items",
  "written-updates": "Handle routine updates in writing",
  "improve-access": "Improve access arrangements",
} as const;
export const senateActionCodes = Object.keys(senateActions) as [keyof typeof senateActions, ...(keyof typeof senateActions)[]];
const role = z.enum(["SPONSOR", "SECRETARIAT", "DISCLOSURE"]);
const edition = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/);
export const senateItemCodes = ["agenda", "breaks", "contribute", "accessibility", "change"] as const;
export const senateOptionCode = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
const items = z.array(z.object({
  code: z.enum(senateItemCodes), prompt: z.string().min(5).max(300),
  options: z.array(z.object({ code: senateOptionCode, label: z.string().min(1).max(150) }).strict()).min(2).max(8),
}).strict()).length(5);
export const senatePulse = z.object({
  title: z.string().min(5).max(150), edition, language: z.enum(["en", "fr", "es"]),
  notice: z.string().min(25).max(2400), alternative: z.string().min(10).max(500), items,
}).strict();
export const senateWorkspaceList = z.object({ role, sittings: z.array(z.object({ id: senateId, title: z.string() }).strict()) }).strict();
export const senateWorkspaceDetail = senatePulse.extend({
  role, opensAt: z.string().datetime({ offset: true }), closesAt: z.string().datetime({ offset: true }), minimum: z.number().int().min(5),
  published: z.boolean(), closed: z.boolean(), expired: z.boolean(), released: z.boolean(), reference: senateId.nullable(),
  summary: z.array(z.object({ code: z.enum(senateItemCodes), prompt: z.string(),
    counts: z.array(z.object({ label: z.string(), count: z.number().int().nonnegative() }).strict()).nullable(),
  }).strict()).length(5).nullable(),
  reviewHash: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
  action: z.object({ change: z.enum(senateActionCodes), dueOn: z.string().date(), completedAt: z.string().datetime({ offset: true }).nullable() }).strict().nullable(),
}).strict();

export function senateWorkspacePath(tenant: string, sitting?: string) {
  return `/admin/rsu-pilot/senate?${new URLSearchParams({ tenant, ...(sitting && { sitting }) })}`;
}
