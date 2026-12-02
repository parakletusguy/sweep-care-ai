import { z } from "zod";

const calendarDate = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "0001-01-01" || value > "9999-12-17") {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
});

export const pilotDraftRevisionInput = z.object({
  tenantId: z.string().uuid(),
  revision: z.string().regex(/^(0|[1-9]\d{0,9})$/).transform(Number).pipe(
    z.number().int().min(0).max(2_147_483_647),
  ),
});

export const pilotDraftInput = pilotDraftRevisionInput.extend({
  title: z.string().trim().min(3).max(160).regex(/^[^\x00-\x1f\x7f]+$/),
  description: z.string().trim().max(1000),
  eligibilityText: z.string().trim().max(1000).optional(),
  privacyNotice: z.string().trim().max(8000).optional(),
  opensOn: z.union([z.literal(""), calendarDate]).transform((value) => value || null),
});
