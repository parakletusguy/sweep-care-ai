import { z } from "zod";
import type { RsuReportPolicy } from "@/domain/analytics/rsu-wave-report";
import type { RsuSurveyItemDefinition } from "./rsu-survey-submission";

const prompt = z.string().trim().min(1).max(1000);
const label = z.string().trim().min(1).max(500);
const option = z.object({ code: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,109}$/), label }).strict();
const distinctCodes = (items: readonly { code: string }[]) => new Set(items.map(({ code }) => code)).size === items.length;

export const staffClassificationInput = z.object({
  review: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/),
  facultyPrompt: prompt,
  departmentPrompt: prompt,
  staffCategory: z.object({ prompt, academicLabel: label, nonAcademicLabel: label }).strict()
    .refine(({ academicLabel, nonAcademicLabel }) => academicLabel !== nonAcademicLabel),
  faculties: z.array(option.extend({ departments: z.array(option).refine(distinctCodes) })).min(1).refine(distinctCodes),
}).strict();

export function buildRsuStaffClassification(input: z.infer<typeof staffClassificationInput>) {
  const faculty = "rsu-faculty";
  const staffCategory = "rsu-staff-category";
  const { faculties, staffCategory: staff } = input;
  const branches = faculties.filter(({ departments }) => departments.length > 0)
    .map(({ code: facultyCode, departments }) => ({ facultyCode, departments, itemCode: `rsu-dept-${facultyCode}` }));
  const classificationItems = { faculty, staffCategory,
    departmentByFaculty: branches.map(({ facultyCode, itemCode }) => ({ facultyCode, itemCode })),
  } satisfies NonNullable<RsuReportPolicy["classificationItems"]>;
  const questions = [
    { code: faculty, prompt: input.facultyPrompt, options: faculties.map(({ code, label }) => ({ code, label })) },
    ...branches.map(({ facultyCode, departments, itemCode }) => ({
      code: itemCode, prompt: input.departmentPrompt, options: departments, when: { itemCode: faculty, anyOf: [facultyCode] },
    })),
    { code: staffCategory, prompt: staff.prompt, options: [
      { code: "academic", label: staff.academicLabel }, { code: "non-academic", label: staff.nonAcademicLabel },
    ] },
  ];
  return {
    items: questions.map(({ code, options, ...question }): RsuSurveyItemDefinition => ({
      code, optionCodes: options.map((option) => option.code), maxSelections: 1, required: false,
      allowedNonAnswers: ["skipped", "not_applicable", "prefer_not_to_answer"],
      ...("when" in question && { when: question.when }),
    })),
    presentationItems: questions.map(({ code, prompt, options }) => ({ code, prompt, options })),
    reportClassification: { classificationItems, faculties: faculties.map(({ code, departments }) =>
      ({ code, departmentCodes: departments.map((department) => department.code) })) },
  };
}
