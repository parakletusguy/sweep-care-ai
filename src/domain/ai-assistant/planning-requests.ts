import type { Locale } from "@/lib/locale";

export const planningQuestions = {
  FINDING: { en: "Summarize the finding", fr: "Résumer le résultat", es: "Resumir el hallazgo" },
  OPTIONS: { en: "Show reviewed options", fr: "Afficher les options examinées", es: "Mostrar opciones revisadas" },
  DRAFT: { en: "Draft a programme plan", fr: "Préparer un plan de programme", es: "Preparar un plan de programa" },
} as const satisfies Record<string, Record<Locale, string>>;

export type PlanningTask = keyof typeof planningQuestions;

const phrasing: Record<PlanningTask, readonly string[]> = {
  FINDING: ["show the finding", "what does the finding show", "explain the finding", "résumé du résultat", "resumen del hallazgo"],
  OPTIONS: ["what are the reviewed options", "what options are available", "show programme options", "options examinées", "opciones revisadas"],
  DRAFT: ["help me draft a programme plan", "build a programme", "draft a program plan", "brouillon de programme", "borrador de programa"],
};

export function planningTask(question: unknown): PlanningTask | null {
  if (typeof question !== "string" || question.length > 500) return null;
  const normalized = question.normalize("NFKC").trim().toLowerCase().replace(/^[¿¡]+|[.?!]+$/g, "").replace(/\s+/g, " ");
  const tasks = Object.keys(planningQuestions) as PlanningTask[];
  return tasks.find((task) => [...Object.values(planningQuestions[task]), ...phrasing[task]]
    .some((variant) => variant.toLowerCase() === normalized)) ?? null;
}
