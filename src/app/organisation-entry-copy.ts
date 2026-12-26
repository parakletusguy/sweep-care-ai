import type { Locale } from "@/lib/locale";

type Translation = Record<Locale, string>;
type Sector = {
  id: "company" | "faith" | "community" | "university" | "school" | "training" | "government" | "humanitarian";
  name: Translation;
  templates: Record<Locale, readonly string[]>;
  example: Translation;
};

export const sectors: readonly Sector[] = [
  {
    id: "company",
    name: { en: "Company or Industry", fr: "Entreprise ou industrie", es: "Empresa o industria" },
    templates: {
      en: ["Staff wellbeing baseline", "Workload and pay", "Fatigue and shifts", "Field staff wellbeing", "Post-incident check-in"],
      fr: ["Bilan initial du personnel", "Charge de travail et rémunération", "Fatigue et horaires", "Bien-être des équipes de terrain", "Bilan après un incident"],
      es: ["Evaluación inicial del personal", "Carga de trabajo y remuneración", "Fatiga y turnos", "Bienestar de equipos de campo", "Evaluación tras un incidente"],
    },
    example: { en: "A shift review with a named owner and a follow-up date.", fr: "Une révision des horaires avec une personne responsable et une date de suivi.", es: "Una revisión de turnos con una persona responsable y una fecha de seguimiento." },
  },
  {
    id: "faith",
    name: { en: "Church or Faith Organisation", fr: "Église ou organisation confessionnelle", es: "Iglesia u organización religiosa" },
    templates: {
      en: ["Clergy and volunteer wellbeing", "Caregiver needs", "Congregation needs", "Bereavement support"],
      fr: ["Bien-être du clergé et des bénévoles", "Besoins des aidants", "Besoins de la communauté", "Soutien en cas de deuil"],
      es: ["Bienestar del clero y voluntariado", "Necesidades de cuidadores", "Necesidades de la congregación", "Apoyo en el duelo"],
    },
    example: { en: "A revised volunteer rota and a confidential referral route.", fr: "Un planning des bénévoles révisé et un parcours d’orientation confidentiel.", es: "Turnos de voluntariado revisados y una vía de derivación confidencial." },
  },
  {
    id: "community",
    name: { en: "NGO or Community Organisation", fr: "ONG ou organisation communautaire", es: "ONG u organización comunitaria" },
    templates: {
      en: ["Oil spill and community wellbeing", "Flooding and displacement", "Livelihood disruption", "Service access", "Entry and exit assessment"],
      fr: ["Pollution pétrolière et bien-être communautaire", "Inondations et déplacements", "Perturbation des moyens de subsistance", "Accès aux services", "Évaluation avant et après"],
      es: ["Derrames de petróleo y bienestar comunitario", "Inundaciones y desplazamiento", "Pérdida de medios de vida", "Acceso a servicios", "Evaluación inicial y final"],
    },
    example: { en: "A community brief on priority needs and access to services.", fr: "Une synthèse communautaire des besoins prioritaires et de l’accès aux services.", es: "Un informe comunitario sobre necesidades prioritarias y acceso a servicios." },
  },
  {
    id: "university",
    name: { en: "University or Tertiary Institution", fr: "Université ou établissement supérieur", es: "Universidad o institución de educación superior" },
    templates: {
      en: ["Senate, council or board pulse", "Staff wellbeing baseline", "Marking workload", "Student and practicum wellbeing"],
      fr: ["Bilan rapide du sénat ou du conseil", "Bilan initial du personnel", "Charge de correction", "Bien-être pendant les études et les stages"],
      es: ["Consulta breve del senado o consejo", "Evaluación inicial del personal", "Carga de corrección", "Bienestar estudiantil y en prácticas"],
    },
    example: { en: "A meeting summary with an agreed change for the next sitting.", fr: "Une synthèse de réunion avec une amélioration convenue pour la prochaine séance.", es: "Un resumen de la reunión con un cambio acordado para la próxima sesión." },
  },
  {
    id: "school",
    name: { en: "School", fr: "École", es: "Escuela" },
    templates: {
      en: ["Teacher wellbeing", "Parent and caregiver needs", "Age-appropriate learner wellbeing"],
      fr: ["Bien-être du personnel enseignant", "Besoins des parents et des aidants", "Bien-être des élèves selon leur âge"],
      es: ["Bienestar docente", "Necesidades de familias y cuidadores", "Bienestar del alumnado según la edad"],
    },
    example: { en: "A school improvement plan for staff workload and learning conditions.", fr: "Un plan scolaire pour améliorer la charge de travail et les conditions d’apprentissage.", es: "Un plan escolar para mejorar la carga de trabajo y las condiciones de aprendizaje." },
  },
  {
    id: "training",
    name: { en: "Trainer or Event Organiser", fr: "Formateur ou organisateur d’événements", es: "Formador u organizador de eventos" },
    templates: {
      en: ["Entry readiness", "Daily pulse", "Accessibility check", "Exit assessment"],
      fr: ["État de préparation initial", "Bilan quotidien rapide", "Vérification de l’accessibilité", "Évaluation finale"],
      es: ["Preparación inicial", "Consulta diaria breve", "Revisión de accesibilidad", "Evaluación final"],
    },
    example: { en: "A delivery plan with changes to session length, pace and breaks.", fr: "Un plan de formation qui ajuste la durée, le rythme et les pauses.", es: "Un plan de formación que ajuste la duración, el ritmo y los descansos." },
  },
  {
    id: "government",
    name: { en: "Government or Public Agency", fr: "Administration ou organisme public", es: "Gobierno u organismo público" },
    templates: {
      en: ["Public-service staff wellbeing", "Citizen feedback", "Recovery needs", "Designed population survey"],
      fr: ["Bien-être du personnel public", "Avis des usagers", "Besoins liés au rétablissement", "Enquête de population avec protocole"],
      es: ["Bienestar del personal público", "Opiniones de la ciudadanía", "Necesidades de recuperación", "Encuesta de población con protocolo"],
    },
    example: { en: "A brief describing service barriers reported by participants.", fr: "Une synthèse des obstacles aux services signalés par les participants.", es: "Un informe sobre las barreras de acceso a servicios señaladas por los participantes." },
  },
  {
    id: "humanitarian",
    name: { en: "Health or Humanitarian Organisation", fr: "Organisation de santé ou humanitaire", es: "Organización sanitaria o humanitaria" },
    templates: {
      en: ["Frontline staff wellbeing", "Team recovery", "Community psychosocial needs and access"],
      fr: ["Bien-être du personnel de première ligne", "Rétablissement des équipes", "Besoins psychosociaux et accès dans la communauté"],
      es: ["Bienestar del personal de primera línea", "Recuperación de equipos", "Necesidades psicosociales y acceso comunitario"],
    },
    example: { en: "A team support plan for supervision, recovery time and referral access.", fr: "Un plan d’équipe pour la supervision, le temps de récupération et l’accès aux orientations.", es: "Un plan de equipo sobre supervisión, tiempo de recuperación y acceso a derivaciones." },
  },
];

type Scenario = { id: string; name: Translation; tool: Translation; purpose: Translation };

export const scenarios: readonly Scenario[] = [
  {
    id: "classroom",
    name: { en: "Lecturer with a class", fr: "Enseignant avec une classe", es: "Docente con una clase" },
    tool: { en: "Classroom readiness pulse", fr: "Bilan rapide de préparation en classe", es: "Consulta breve de preparación en clase" },
    purpose: { en: "Ask about concentration, pace and what would help students participate. Use group findings to adjust teaching, with personal answers separate from grades and attendance.", fr: "Interrogez la concentration, le rythme et les aides à la participation. Adaptez l’enseignement selon les résultats du groupe et gardez les réponses personnelles à part des notes et des présences.", es: "Pregunte por la concentración, el ritmo y las ayudas para participar. Adapte la enseñanza con los resultados del grupo y mantenga las respuestas personales separadas de las notas y la asistencia." },
  },
  {
    id: "centre",
    name: { en: "Centre manager with service users", fr: "Responsable de centre avec des usagers", es: "Responsable de un centro con usuarios" },
    tool: { en: "Centre session pulse", fr: "Bilan rapide d’une séance au centre", es: "Consulta breve sobre una sesión en el centro" },
    purpose: { en: "Ask about comfort and barriers during the visit. Offer a private assisted option and use group findings to improve access.", fr: "Interrogez le confort et les obstacles pendant la visite. Proposez une aide confidentielle et utilisez les résultats du groupe pour améliorer l’accès.", es: "Pregunte por la comodidad y las barreras durante la visita. Ofrezca ayuda privada y use los resultados del grupo para mejorar el acceso." },
  },
  {
    id: "training",
    name: { en: "Training coordinator with a cohort", fr: "Responsable de formation avec un groupe", es: "Coordinador de formación con un grupo" },
    tool: { en: "Entry readiness, daily pulse or exit assessment", fr: "Préparation initiale, bilan quotidien ou évaluation finale", es: "Preparación inicial, consulta diaria o evaluación final" },
    purpose: { en: "Ask about pace, breaks and access. Compare eligible group findings across sessions using the same items.", fr: "Interrogez le rythme, les pauses et l’accessibilité. Comparez les résultats admissibles entre les séances avec les mêmes questions.", es: "Pregunte por el ritmo, los descansos y la accesibilidad. Compare los resultados admisibles entre sesiones con las mismas preguntas." },
  },
  {
    id: "recovery",
    name: { en: "Community convenor after disruption", fr: "Responsable communautaire après une perturbation", es: "Representante comunitario tras una emergencia" },
    tool: { en: "Community Recovery Check", fr: "Évaluation du rétablissement communautaire", es: "Evaluación de recuperación comunitaria" },
    purpose: { en: "Identify unmet needs and barriers to reaching support. Keep household needs separate from personal wellbeing, and give convenors a protected community summary.", fr: "Repérez les besoins non couverts et les obstacles à l’accès à l’aide. Séparez les besoins du foyer du bien-être individuel et communiquez une synthèse protégée aux responsables.", es: "Identifique necesidades no cubiertas y barreras para acceder a la ayuda. Separe las necesidades del hogar del bienestar individual y entregue un resumen protegido a los representantes." },
  },
];
