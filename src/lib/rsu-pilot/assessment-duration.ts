import type { Locale } from "@/lib/locale";
import { uiText } from "@/lib/ui-copy";

export function describeAssessmentDuration(seconds: number, locale: Locale) {
  const useMinutes = seconds >= 60;
  const duration = new Intl.NumberFormat(locale, {
    style: "unit", unit: useMinutes ? "minute" : "second", unitDisplay: "long",
  }).format(useMinutes ? Math.ceil(seconds / 60) : seconds);
  return uiText(locale)("Estimated time is about {duration}.").replace("{duration}", duration);
}
