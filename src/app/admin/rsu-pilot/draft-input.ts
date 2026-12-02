import { z } from "zod";
import { calendarDate } from "@/lib/validation/calendar-date";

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
  opensOn: z.union([z.literal(""), calendarDate.refine((value) => value <= "9999-12-17")])
    .transform((value) => value || null),
});
