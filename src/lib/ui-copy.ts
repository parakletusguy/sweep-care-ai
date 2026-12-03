import type { Locale } from "./locale";

/** Reviewed interface copy only. Assessment questions and source excerpts are
 * intentionally excluded: translating them does not validate an instrument. */
export const uiTranslations = {
  "Disclosure review complete": ["Examen de la confidentialité terminé", "Revisión del riesgo de divulgación completada"],
  "Vice-Chancellor sign-off": ["Approbation du vice-chancelier", "Aprobación del vicerrector"],
  "The sponsor sign-off could not be saved.": ["L’approbation du commanditaire n’a pas pu être enregistrée.", "No se pudo guardar la aprobación del patrocinador."],
  "Both current disclosure approvals are required.": ["Les deux approbations en vigueur sont requises.", "Se requieren las dos aprobaciones vigentes."],
  "The Vice-Chancellor approved this snapshot for release.": ["Le vice-chancelier a approuvé la diffusion de cette copie.", "El vicerrector aprobó la publicación de esta copia."],
  "Approved on": ["Approuvé le", "Aprobado el"],
  "I approve the scope and release of this exact aggregate snapshot.": [
    "J’approuve le périmètre et la diffusion de cette copie exacte des résultats agrégés.",
    "Apruebo el alcance y la publicación de esta copia exacta de los resultados agregados.",
  ],
  "This records your decision. Report distribution is a separate step.": [
    "Cette action enregistre votre décision. La diffusion du rapport se fait lors d’une étape distincte.",
    "Esta acción registra tu decisión. El informe se distribuye en un paso aparte.",
  ],
  "Record sponsor approval": ["Enregistrer l’approbation du commanditaire", "Registrar la aprobación del patrocinador"],
  "Awaiting Vice-Chancellor sign-off.": ["En attente de l’approbation du vice-chancelier.", "Pendiente de la aprobación del vicerrector."],
  "Sponsor sign-off status is unavailable.": ["L’état de l’approbation est indisponible.", "El estado de la aprobación no está disponible."],
  "Disclosure decisions": ["Décisions sur la confidentialité", "Decisiones sobre la divulgación"],
  "Privacy lead": ["Responsable de la confidentialité", "Responsable de privacidad"],
  "Methods reviewer": ["Responsable de la révision méthodologique", "Revisor de metodología"],
  "Awaiting decision": ["Décision en attente", "Decisión pendiente"],
  "Changes requested": ["Modifications demandées", "Cambios solicitados"],
  "The disclosure decision could not be saved.": ["La décision n’a pas pu être enregistrée.", "No se pudo guardar la decisión."],
  "A disclosure decision is already recorded for this review.": [
    "Une décision est déjà enregistrée pour cet examen.",
    "Ya se registró una decisión para esta revisión.",
  ],
  "Your decision on this snapshot": ["Votre décision concernant cette copie", "Tu decisión sobre esta copia"],
  "Approve for sponsor review": ["Approuver pour examen par le commanditaire", "Aprobar para revisión del patrocinador"],
  "Request changes": ["Demander des modifications", "Solicitar cambios"],
  "I reviewed this saved snapshot and understand that my decision is final for this copy.": [
    "J’ai examiné cette copie et je comprends que ma décision est définitive pour cette copie.",
    "Revisé esta copia y entiendo que mi decisión es definitiva para esta versión.",
  ],
  "Save disclosure decision": ["Enregistrer la décision sur la confidentialité", "Guardar la decisión sobre la divulgación"],
  "The Vice-Chancellor makes the separate publication decision.": [
    "Le vice-chancelier prend la décision de publier lors d’une étape distincte.",
    "El vicerrector toma la decisión de publicar en una etapa aparte.",
  ],
  "Disclosure decision status is unavailable.": ["L’état de la décision est indisponible.", "El estado de la decisión no está disponible."],
  "Choose an organization": ["Choisir une organisation", "Elige una organización"],
  "View reports": ["Voir les rapports", "Ver los informes"],
  "Released reports": ["Rapports diffusés", "Informes publicados"],
  "Released RSU report": ["Rapport diffusé de RSU", "Informe publicado de RSU"],
  "Released on": ["Diffusé le", "Publicado el"],
  "Report distribution review": ["Examen de la diffusion du rapport", "Revisión de la distribución del informe"],
  "Review release details": ["Examiner les détails de diffusion", "Revisar los detalles de publicación"],
  "Return to report review": ["Retour à l’examen du rapport", "Volver a la revisión del informe"],
  "Release details": ["Détails de diffusion", "Detalles de publicación"],
  "Collection dates": ["Dates de collecte", "Fechas de recopilación"],
  "Access expires on": ["L’accès expire le", "El acceso caduca el"],
  "Report access has expired.": ["L’accès au rapport a expiré.", "El acceso al informe ha caducado."],
  "Population version": ["Version de la population", "Versión de la población"],
  "Proposed report audience": ["Public proposé pour le rapport", "Destinatarios propuestos del informe"],
  "Read reports and plan actions": ["Lire les rapports et planifier des actions", "Leer informes y planificar acciones"],
  "Read reports": ["Lire les rapports", "Leer informes"],
  "Account unavailable": ["Compte indisponible", "Cuenta no disponible"],
  "Proposed action findings": ["Résultats proposés pour les actions", "Resultados propuestos para acciones"],
  "No action findings are included.": ["Aucun résultat pour les actions n’est inclus.", "No se incluyen resultados para acciones."],
  "Distribution decisions": ["Décisions de diffusion", "Decisiones de distribución"],
  "I reviewed these exact release details.": ["J’ai examiné ces détails précis de diffusion.", "He revisado estos detalles exactos de publicación."],
  "Approve distribution": ["Approuver la diffusion", "Aprobar la distribución"],
  "Save distribution decision": ["Enregistrer la décision de diffusion", "Guardar la decisión de distribución"],
  "Release report to this audience": ["Diffuser le rapport à ce public", "Publicar el informe para estos destinatarios"],
  "Withdraw report access": ["Retirer l’accès au rapport", "Retirar el acceso al informe"],
  "This distribution review is unavailable.": ["Cet examen de diffusion est indisponible.", "Esta revisión de distribución no está disponible."],
  "This release has invalid audience entries or findings.": ["Cette diffusion contient des destinataires ou des résultats invalides.", "Esta publicación contiene destinatarios o resultados no válidos."],
  "Another release was used for this snapshot.": ["Une autre diffusion a été utilisée pour cet instantané.", "Se usó otra publicación para esta versión."],
  "Your distribution decision was saved.": ["Votre décision de diffusion a été enregistrée.", "Se guardó su decisión de distribución."],
  "Your distribution decision was already saved.": ["Votre décision de diffusion avait déjà été enregistrée.", "Su decisión de distribución ya estaba guardada."],
  "The report is available to the approved audience.": ["Le rapport est accessible au public autorisé.", "El informe está disponible para los destinatarios autorizados."],
  "The report was already distributed.": ["Le rapport a déjà été diffusé.", "El informe ya se distribuyó."],
  "Access to the released report was withdrawn.": ["L’accès au rapport diffusé a été retiré.", "Se retiró el acceso al informe publicado."],
  "Access to the released report was already withdrawn.": ["L’accès au rapport avait déjà été retiré.", "Ya se había retirado el acceso al informe."],
  "Both current distribution approvals are required.": ["Les deux approbations de diffusion en cours sont requises.", "Se necesitan las dos aprobaciones de distribución vigentes."],
  "This release already has a different recorded update.": ["Une autre mise à jour est déjà enregistrée pour cette diffusion.", "Esta publicación ya tiene una actualización diferente registrada."],
  "Confirm the exact release details and choose an action.": ["Confirmez les détails précis de diffusion et choisissez une action.", "Confirme los detalles exactos de publicación y elija una acción."],
  "The release dates or audience permissions are invalid.": ["Les dates de diffusion ou les autorisations du public sont invalides.", "Las fechas de publicación o los permisos de los destinatarios no son válidos."],
  "An account in the proposed audience is unavailable.": ["Un compte du public proposé est indisponible.", "Una cuenta entre los destinatarios propuestos no está disponible."],
  "One or more proposed findings cannot be released.": ["Un ou plusieurs résultats proposés ne peuvent pas être diffusés.", "Uno o más de los resultados propuestos no se pueden publicar."],
  "No released reports are available to you.": ["Aucun rapport diffusé ne vous est accessible.", "No hay informes publicados disponibles para usted."],
  "This released report is unavailable.": ["Ce rapport diffusé est indisponible.", "Este informe publicado no está disponible."],
  "Counts refer to valid submissions. Withheld cells have no displayed count.": ["Les nombres correspondent aux réponses valides. Les cellules masquées n’affichent aucun nombre.", "Las cifras corresponden a envíos válidos. Las celdas suprimidas no muestran su cifra."],
  "Recent report review copies": ["Copies récentes de rapports à examiner", "Copias recientes de informes para revisión"],
  "RSU report review": ["Examen du rapport de RSU", "Revisión del informe de RSU"],
  "Return to reports": ["Retour aux rapports", "Volver a los informes"],
  "Disclosure review required": ["Examen de la confidentialité requis", "Revisión del riesgo de divulgación requerida"],
  "Review these aggregate counts before any release. Withheld cells have no displayed count.": [
    "Examinez ces décomptes agrégés avant toute diffusion. Les cellules masquées n’affichent aucun nombre.",
    "Revisa estos recuentos agregados antes de publicarlos. Las celdas ocultas no muestran cifras.",
  ],
  "Saved on": ["Enregistré le", "Guardado el"],
  "Notice version": ["Version de l’avis", "Versión del aviso"],
  "Questionnaire version": ["Version du questionnaire", "Versión del cuestionario"],
  "Reporting policy": ["Politique de publication", "Política de publicación"],
  "Submission counts": ["Nombre de soumissions", "Recuento de envíos"],
  Submissions: ["Soumissions", "Envíos"],
  "Valid submissions": ["Soumissions valides", "Envíos válidos"],
  "Response distribution": ["Répartition des réponses", "Distribución de respuestas"],
  "RSU-wide": ["Ensemble de RSU", "Toda la RSU"],
  Faculty: ["Faculté", "Facultad"],
  Department: ["Département", "Departamento"],
  Group: ["Groupe", "Grupo"],
  "Academic staff": ["Personnel académique", "Personal académico"],
  "Non-academic staff": ["Personnel non académique", "Personal no académico"],
  Withheld: ["Masqué", "Oculto"],
  "This report review copy is unavailable.": ["Cette copie de rapport est indisponible.", "Esta copia del informe no está disponible."],
  "RSU actions": ["Actions de RSU", "Acciones de RSU"],
  "View actions": ["Voir les actions", "Ver las acciones"],
  "Action plans": ["Plans d’action", "Planes de acción"],
  "RSU action plan": ["Plan d’action de RSU", "Plan de acción de RSU"],
  "New action plan": ["Nouveau plan d’action", "Nuevo plan de acción"],
  "Return to actions": ["Retour aux actions", "Volver a las acciones"],
  "You have no action plans in this organization.": ["Vous n’avez aucun plan d’action dans cette organisation.", "No tiene planes de acción en esta organización."],
  "Released findings": ["Résultats diffusés", "Resultados publicados"],
  "Released finding": ["Résultat diffusé", "Resultado publicado"],
  "Plan an action": ["Planifier une action", "Planificar una acción"],
  "The action workspace is unavailable.": ["L’espace des actions est indisponible.", "El espacio de acciones no está disponible."],
  "Check the plan details. Each milestone must be due by the review date.": ["Vérifiez le plan. Chaque jalon doit arriver à échéance au plus tard à la date de révision.", "Revise el plan. Cada hito debe vencer a más tardar en la fecha de revisión."],
  "The action plan could not be saved. Check that the finding and owner are still available.": ["Impossible d’enregistrer le plan d’action. Vérifiez que le résultat et la personne responsable sont toujours disponibles.", "No se pudo guardar el plan. Compruebe que el resultado y la persona responsable siguen disponibles."],
  "Proposed change": ["Changement proposé", "Cambio propuesto"],
  "Action owner": ["Responsable de l’action", "Responsable de la acción"],
  "Choose an owner": ["Choisir une personne responsable", "Elegir a una persona responsable"],
  "Member": ["Membre", "Miembro"],
  "Budget currency": ["Devise du budget", "Moneda del presupuesto"],
  "Budget in minor units": ["Budget en unités monétaires mineures", "Presupuesto en unidades monetarias menores"],
  "Final spend in minor units": ["Dépenses finales en unités monétaires mineures", "Gasto final en unidades monetarias menores"],
  "For NGN, enter the amount in kobo.": ["Pour le NGN, saisissez le montant en kobo.", "Para NGN, introduzca el importe en kobo."],
  "Target": ["Objectif", "Meta"],
  "Baseline": ["Valeur de référence", "Valor de referencia"],
  "Review date": ["Date de révision", "Fecha de revisión"],
  "Milestones": ["Jalons", "Hitos"],
  "Milestone title": ["Intitulé du jalon", "Nombre del hito"],
  "Due date": ["Date d’échéance", "Fecha de vencimiento"],
  "Add a milestone": ["Ajouter un jalon", "Añadir un hito"],
  "Remove last milestone": ["Retirer le dernier jalon", "Quitar el último hito"],
  "Save action draft": ["Enregistrer le brouillon du plan", "Guardar el borrador del plan"],
  "This released finding is unavailable for action planning.": ["Ce résultat diffusé est indisponible pour la planification.", "Este resultado publicado no está disponible para la planificación."],
  "In delivery": ["En cours de mise en œuvre", "En ejecución"],
  "Pending": ["En attente", "Pendiente"],
  "Vice-Chancellor decision": ["Décision de la vice-chancellerie", "Decisión del vicerrectorado"],
  "Decision": ["Décision", "Decisión"],
  "Approve action plan": ["Approuver le plan d’action", "Aprobar el plan de acción"],
  "Decision note (required when requesting changes)": ["Note de décision (obligatoire pour demander des modifications)", "Nota sobre la decisión (obligatoria si solicita cambios)"],
  "I reviewed this exact action plan.": ["J’ai examiné cette version du plan d’action.", "He revisado esta versión del plan de acción."],
  "Save sponsor decision": ["Enregistrer la décision de la vice-chancellerie", "Guardar la decisión del vicerrectorado"],
  "Delivery and milestones": ["Mise en œuvre et jalons", "Ejecución e hitos"],
  "Start delivery": ["Démarrer la mise en œuvre", "Iniciar la ejecución"],
  "Started on": ["Début le", "Comenzó el"],
  "Completed on": ["Terminé le", "Finalizó el"],
  "Completion note": ["Note de réalisation", "Nota de finalización"],
  "Record milestone completion": ["Enregistrer la réalisation du jalon", "Registrar la finalización del hito"],
  "Complete action": ["Clore l’action", "Completar la acción"],
  "This action plan is unavailable.": ["Ce plan d’action est indisponible.", "Este plan de acción no está disponible."],
  "This action already has a different saved update.": ["Une mise à jour différente est déjà enregistrée pour cette action.", "Esta acción ya tiene guardada una actualización diferente."],
  "The assigned owner no longer has access to this released finding.": ["La personne responsable n’a plus accès à ce résultat diffusé.", "La persona responsable ya no tiene acceso a este resultado publicado."],
  "Confirm the decision and give a note if you are requesting changes.": ["Confirmez la décision et ajoutez une note si vous demandez des modifications.", "Confirme la decisión y añada una nota si solicita cambios."],
  "Check the milestone note or the amount spent.": ["Vérifiez la note du jalon ou le montant dépensé.", "Compruebe la nota del hito o el importe gastado."],
  "Record each milestone before completing the action.": ["Enregistrez chaque jalon avant de clore l’action.", "Registre cada hito antes de completar la acción."],
  "The update could not be saved. Check your access and try again.": ["Impossible d’enregistrer la mise à jour. Vérifiez vos droits d’accès et réessayez.", "No se pudo guardar la actualización. Compruebe su acceso e inténtelo de nuevo."],
  "Follow-up reviews": ["Examens de suivi", "Revisiones de seguimiento"],
  "Follow-up outcomes": ["Résultats du suivi", "Resultados de seguimiento"],
  "Action follow-up": ["Suivi de l’action", "Seguimiento de la acción"],
  "Follow-up": ["Suivi", "Seguimiento"],
  "Observed change": ["Variation observée", "Cambio observado"],
  "percentage points": ["points de pourcentage", "puntos porcentuales"],
  "Observed difference between survey waves. Staff participation and other circumstances may vary between waves.": ["Écart observé entre les vagues d’enquête. La participation du personnel et d’autres circonstances peuvent varier entre les vagues.", "Diferencia observada entre las rondas de la encuesta. La participación del personal y otras circunstancias pueden variar entre rondas."],
  "Comparison for review": ["Comparaison à examiner", "Comparación para revisión"],
  "Previous assignment": ["Mandat antérieur", "Asignación anterior"],
  "Approve this comparison": ["Approuver cette comparaison", "Aprobar esta comparación"],
  "I reviewed both findings in this comparison.": ["J’ai examiné les deux résultats de cette comparaison.", "He revisado los dos resultados de esta comparación."],
  "Save follow-up decision": ["Enregistrer la décision de suivi", "Guardar la decisión de seguimiento"],
  "Start a new review with this decision": ["Ouvrir un nouvel examen avec cette décision", "Abrir una nueva revisión con esta decisión"],
  "Approved follow-up outcomes": ["Résultats de suivi approuvés", "Resultados de seguimiento aprobados"],
  "Open outcome for wave closed on": ["Ouvrir le résultat de la vague close le", "Abrir resultado de la ronda cerrada el"],
  "No approved follow-up outcome is available.": ["Aucun résultat de suivi approuvé n’est disponible.", "No hay resultados de seguimiento aprobados disponibles."],
  "Approved comparison": ["Comparaison approuvée", "Comparación aprobada"],
  "This follow-up outcome is unavailable.": ["Ce résultat de suivi est indisponible.", "Este resultado de seguimiento no está disponible."],
  "Comparable follow-up findings": ["Résultats de suivi comparables", "Resultados de seguimiento comparables"],
  "No comparable follow-up finding is available for review.": ["Aucun résultat de suivi comparable n’est disponible pour examen.", "No hay resultados de seguimiento comparables disponibles para revisión."],
  "This review has changed. Check the current decisions.": ["Cet examen a changé. Vérifiez les décisions en cours.", "Esta revisión ha cambiado. Compruebe las decisiones vigentes."],
  "Confirm the pair and choose a decision.": ["Confirmez les deux résultats et choisissez une décision.", "Confirme los dos resultados y elija una decisión."],
  "Open participant rehearsal": ["Ouvrir la simulation du parcours", "Abrir el ensayo para participantes"],
  "Back to review copy": ["Retour à la copie pour examen", "Volver a la copia para revisión"],
  "Participant rehearsal": ["Simulation du parcours participant", "Ensayo para participantes"],
  "Support during the survey": ["Soutien pendant l’enquête", "Apoyo durante la encuesta"],
  "You can open the directory at any point.": [
    "Vous pouvez ouvrir l’annuaire à tout moment.",
    "Puedes abrir el directorio en cualquier momento.",
  ],
  "Open support directory (opens in a new tab)": [
    "Ouvrir l’annuaire de soutien dans un nouvel onglet",
    "Abrir el directorio de apoyo en una pestaña nueva",
  ],
  "This preview shows a saved revision. Your choices here are for rehearsal only.": [
    "Cet aperçu présente une révision enregistrée. Vos choix servent uniquement à la simulation.",
    "Esta vista muestra una versión guardada. Tus elecciones solo sirven para el ensayo.",
  ],
  "Proposed anonymous survey": ["Enquête anonyme proposée", "Encuesta anónima propuesta"],
  "Before you choose": ["Avant de choisir", "Antes de elegir"],
  "The rehearsal has up to two practice questions.": [
    "La simulation comporte jusqu’à deux questions d’essai.",
    "El ensayo incluye hasta dos preguntas de práctica.",
  ],
  "You chose not to take part": ["Vous avez choisi de ne pas participer", "Elegiste no participar"],
  "Save both the eligibility wording and privacy notice to rehearse consent.": [
    "Enregistrez les conditions d’admissibilité et l’avis de confidentialité pour simuler le consentement.",
    "Guarda los requisitos de participación y el aviso de privacidad para ensayar el consentimiento.",
  ],
  "I agree to take part": ["J’accepte de participer", "Acepto participar"],
  "I do not want to take part": ["Je ne souhaite pas participer", "No quiero participar"],
  "Practice question 1": ["Question d’essai 1", "Pregunta de práctica 1"],
  "Practice question 2": ["Question d’essai 2", "Pregunta de práctica 2"],
  "Did the fictional staff member face a change to their work plan?": [
    "Le membre fictif du personnel a-t-il dû modifier son plan de travail ?",
    "¿Hubo algún cambio en el plan de trabajo de la persona del ejemplo?",
  ],
  "How much did the change affect their schedule?": [
    "Dans quelle mesure ce changement a-t-il affecté son emploi du temps ?",
    "¿Cuánto afectó el cambio a su horario?",
  ],
  Yes: ["Oui", "Sí"],
  No: ["Non", "No"],
  "Not applicable": ["Sans objet", "No aplica"],
  "Prefer not to answer": ["Je préfère ne pas répondre", "Prefiero no responder"],
  "A little": ["Un peu", "Un poco"],
  Somewhat: ["Dans une certaine mesure", "Algo"],
  "A lot": ["Beaucoup", "Mucho"],
  "Use fictional answers. Your choices stay on this page.": [
    "Utilisez des réponses fictives. Vos choix restent sur cette page.",
    "Usa respuestas ficticias. Tus elecciones se quedan en esta página.",
  ],
  "Next question": ["Question suivante", "Siguiente pregunta"],
  "Previous question": ["Question précédente", "Pregunta anterior"],
  "Skip this question": ["Passer cette question", "Omitir esta pregunta"],
  "Show practice feedback": ["Afficher le retour d’essai", "Ver el resultado de práctica"],
  "Practice feedback": ["Retour d’essai", "Resultado de práctica"],
  "Practice questions answered": ["Questions d’essai auxquelles vous avez répondu", "Preguntas de práctica respondidas"],
  "Check the practice answer and try again.": [
    "Vérifiez la réponse d’essai et réessayez.",
    "Revisa la respuesta de práctica y vuelve a intentarlo.",
  ],
  "End rehearsal": ["Terminer la simulation", "Terminar el ensayo"],
  "Finish rehearsal": ["Quitter la simulation", "Salir del ensayo"],
  "The survey ends here when a participant declines.": [
    "L’enquête s’arrête ici si la personne refuse de participer.",
    "La encuesta termina aquí si la persona decide no participar.",
  ],
  "Return to the notice": ["Revenir à l’avis", "Volver al aviso"],
  "Participant information": ["Informations pour les participants", "Información para participantes"],
  "Who can take part?": ["Qui peut participer ?", "¿Quién puede participar?"],
  "Draft privacy notice": ["Projet d’avis de confidentialité", "Borrador del aviso de privacidad"],
  "Explain what the survey collects, who sees the results, how long data is kept, and what happens if someone declines. Use the verified privacy and hosting details.": [
    "Expliquez quelles données sont collectées, qui voit les résultats, la durée de conservation et ce qui se passe en cas de refus. Utilisez les informations vérifiées sur la confidentialité et l’hébergement.",
    "Explica qué recoge la encuesta, quién ve los resultados, cuánto tiempo se conservan los datos y qué sucede si alguien decide no participar. Usa los datos verificados sobre privacidad y alojamiento.",
  ],
  "Participant notice preview": ["Aperçu de l’avis aux participants", "Vista previa del aviso para participantes"],
  "Draft wording for institutional review": ["Texte provisoire pour examen institutionnel", "Texto provisional para revisión institucional"],
  "No wording saved in this revision.": ["Aucun texte enregistré dans cette révision.", "No se guardó texto en esta versión."],
  "RSU staff pilot draft": ["Brouillon du pilote pour le personnel de RSU", "Borrador del piloto para el personal de RSU"],
  "An organization administrator role is required to edit pilot drafts.": [
    "Le rôle d’administrateur de l’organisation est requis pour modifier les brouillons du pilote.",
    "Se requiere el rol de administrador de la organización para editar los borradores del piloto.",
  ],
  "Pilot draft storage is unavailable.": [
    "Le stockage des brouillons du pilote est indisponible.",
    "El almacenamiento de borradores del piloto no está disponible.",
  ],
  "Campaign details": ["Détails de la campagne", "Detalles de la campaña"],
  "Pilot draft saved.": ["Brouillon du pilote enregistré.", "Borrador del piloto guardado."],
  "The draft changed before you saved. Review the latest version and try again.": [
    "Le brouillon a changé avant votre enregistrement. Consultez la dernière version et réessayez.",
    "El borrador cambió antes de que lo guardaras. Revisa la última versión e inténtalo de nuevo.",
  ],
  "The draft could not be saved. Please try again.": [
    "Le brouillon n’a pas pu être enregistré. Réessayez.",
    "No se pudo guardar el borrador. Inténtalo de nuevo.",
  ],
  "Campaign description (optional)": ["Description de la campagne (facultative)", "Descripción de la campaña (opcional)"],
  "Proposed opening date (optional)": ["Date d’ouverture proposée (facultative)", "Fecha de apertura propuesta (opcional)"],
  "The proposed window lasts 14 calendar days in West Africa Time. It ends at the start of the closing date.": [
    "La période proposée dure 14 jours calendaires, heure d’Afrique de l’Ouest. Elle se termine au début de la date de clôture.",
    "El periodo propuesto dura 14 días naturales, en horario de África Occidental. Termina al comienzo de la fecha de cierre.",
  ],
  "Proposed closing date": ["Date de clôture proposée", "Fecha de cierre propuesta"],
  "Save pilot draft": ["Enregistrer le brouillon du pilote", "Guardar borrador del piloto"],
  "Review copies": ["Copies pour examen", "Copias para revisión"],
  "Review copies are unavailable.": ["Les copies pour examen sont indisponibles.", "Las copias para revisión no están disponibles."],
  "Save a fixed copy of the campaign details for review.": [
    "Enregistrez une copie fixe des détails de la campagne pour examen.",
    "Guarda una copia fija de los detalles de la campaña para su revisión.",
  ],
  "Review copy saved.": ["Copie pour examen enregistrée.", "Copia para revisión guardada."],
  "A review copy already exists for this revision.": [
    "Une copie pour examen existe déjà pour cette révision.",
    "Ya existe una copia para revisión de esta versión.",
  ],
  "The draft changed. Check the current revision before saving a review copy.": [
    "Le brouillon a changé. Vérifiez la révision actuelle avant d’enregistrer une copie pour examen.",
    "El borrador cambió. Consulta la versión actual antes de guardar una copia para revisión.",
  ],
  "The review copy could not be saved. Please try again.": [
    "La copie pour examen n’a pas pu être enregistrée. Réessayez.",
    "No se pudo guardar la copia para revisión. Inténtalo de nuevo.",
  ],
  "Save review copy": ["Enregistrer une copie pour examen", "Guardar copia para revisión"],
  "Recent review copies": ["Copies récentes pour examen", "Copias recientes para revisión"],
  Revision: ["Révision", "Versión"],
  "Saved revision": ["Révision enregistrée", "Versión guardada"],
  "Proposed collection window": ["Période de collecte proposée", "Periodo de recopilación propuesto"],
  "This review copy is unavailable.": ["Cette copie pour examen est indisponible.", "Esta copia para revisión no está disponible."],
  "There are no review copies yet.": ["Aucune copie pour examen pour le moment.", "Todavía no hay copias para revisión."],
  "Before publication": ["Avant la publication", "Antes de la publicación"],
  "Saved in this revision": ["Enregistré dans cette révision", "Guardado en esta versión"],
  "Missing from this revision": ["Absent de cette révision", "Falta en esta versión"],
  "Current public support directory": ["État actuel de l’annuaire public de soutien", "Estado actual del directorio público de apoyo"],
  "Checking public listings…": ["Vérification des fiches publiques…", "Comprobando los listados públicos…"],
  "Public listing status is unavailable.": ["L’état des fiches publiques est indisponible.", "El estado de los listados públicos no está disponible."],
  "No current public listings.": ["Aucune fiche publique à jour.", "No hay listados públicos vigentes."],
  "Current public listing available.": ["Une fiche publique à jour est disponible.", "Hay un listado público vigente."],
  "Select a saved review copy to check its dates and wording.": [
    "Sélectionnez une copie enregistrée pour vérifier les dates et le texte.",
    "Selecciona una copia guardada para comprobar las fechas y el texto.",
  ],
  "Institutional review": ["Examen institutionnel", "Revisión institucional"],
  "This draft is for planning. The Vice-Chancellor approves publication after the required reviews.": [
    "Ce brouillon sert à la planification. Le vice-chancelier approuve la publication après les examens requis.",
    "Este borrador sirve para planificar. El vicerrector aprueba la publicación tras las revisiones requeridas.",
  ],
  "Confirm the participants, faculty and department structure, and collection dates.": [
    "Confirmez les participants, la structure des facultés et des départements, et les dates de collecte.",
    "Confirma los participantes, la estructura de facultades y departamentos y las fechas de recopilación.",
  ],
  "Approve the privacy notice, instrument and verified support listings.": [
    "Approuvez l’avis de confidentialité, l’instrument et les services de soutien vérifiés.",
    "Aprueba el aviso de privacidad, el instrumento y los servicios de apoyo verificados.",
  ],
  "Review retention and subgroup reporting protections.": [
    "Examinez la conservation des données et les protections des rapports par sous-groupe.",
    "Revisa la retención de datos y las protecciones de los informes por subgrupos.",
  ],
  "Review the organization support directory": [
    "Examiner l’annuaire de soutien de l’organisation",
    "Revisar el directorio de apoyo de la organización",
  ],
  "Support directory": ["Annuaire de soutien", "Directorio de apoyo"],
  "Public support directory": ["Annuaire public de soutien", "Directorio público de apoyo"],
  "Public directory controls are unavailable.": [
    "Les commandes de l’annuaire public sont indisponibles.",
    "Los controles del directorio público no están disponibles.",
  ],
  "The support directory is temporarily unavailable.": [
    "L’annuaire de soutien est temporairement indisponible.",
    "El directorio de apoyo no está disponible temporalmente.",
  ],
  "The shared link shows only current listings approved for public display.": [
    "Le lien partagé affiche uniquement les fiches à jour approuvées pour publication.",
    "El enlace compartido muestra solo fichas vigentes aprobadas para el público.",
  ],
  "Approved for public display.": ["Publication approuvée.", "Publicación aprobada."],
  "Removed from the public directory.": ["Retiré de l’annuaire public.", "Retirado del directorio público."],
  "The public listing could not be updated.": ["Impossible de mettre à jour la fiche publique.", "No se pudo actualizar la ficha pública."],
  "Open public directory": ["Ouvrir l’annuaire public", "Abrir directorio público"],
  "Remove from public directory": ["Retirer de l’annuaire public", "Retirar del directorio público"],
  "Preview public listing details": ["Prévisualiser la fiche publique", "Ver la ficha pública antes de publicarla"],
  "The organization has approved these exact details for anyone with the directory link.": [
    "L’organisation a approuvé ces informations pour toutes les personnes disposant du lien de l’annuaire.",
    "La organización ha aprobado estos datos exactos para cualquier persona que tenga el enlace al directorio.",
  ],
  "Approve public display": ["Approuver la publication", "Aprobar publicación"],
  "Choose an organization to view its support directory.": [
    "Choisissez une organisation pour consulter son annuaire de soutien.",
    "Elija una organización para consultar su directorio de apoyo.",
  ],
  "View this organization’s support directory": [
    "Consulter l’annuaire de soutien de cette organisation",
    "Consultar el directorio de apoyo de esta organización",
  ],
  "Support directory review": [
    "Révision de l’annuaire de soutien",
    "Revisión del directorio de apoyo",
  ],
  "Download draft launch review": [
    "Télécharger le projet de dossier de lancement",
    "Descargar el borrador de revisión del lanzamiento",
  ],
  "Support-directory reviewer access is required.": [
    "Un rôle de réviseur de l’annuaire de soutien est requis.",
    "Se requiere acceso de revisor del directorio de apoyo.",
  ],
  "An organization membership is required to view its support directory.": [
    "Une adhésion à l’organisation est requise pour consulter son annuaire de soutien.",
    "Se requiere pertenecer a la organización para consultar su directorio de apoyo.",
  ],
  "Add a verified service": ["Ajouter un service vérifié", "Añadir un servicio verificado"],
  "Enter only organization-verified details. This listing will be visible to signed-in members of this organization after review. It does not create a support request or notify a responder.": [
    "Saisissez uniquement des informations vérifiées par l’organisation. Cette fiche sera visible aux membres connectés après examen. Elle ne crée pas de demande et ne prévient aucun intervenant.",
    "Introduce solo datos verificados por la organización. La ficha será visible para miembros con sesión iniciada tras su revisión. No crea una solicitud ni avisa a un profesional.",
  ],
  "Service name": ["Nom du service", "Nombre del servicio"],
  "Service type": ["Type de service", "Tipo de servicio"],
  Internal: ["Interne", "Interno"],
  External: ["Externe", "Externo"],
  Community: ["Communautaire", "Comunitario"],
  Emergency: ["Urgence", "Emergencia"],
  Coverage: ["Couverture", "Cobertura"],
  Eligibility: ["Admissibilité", "Elegibilidad"],
  "Operating hours and response expectations": [
    "Horaires et délais de réponse attendus",
    "Horario y expectativas de respuesta",
  ],
  "How to contact this service": [
    "Comment contacter ce service",
    "Cómo contactar con este servicio",
  ],
  "Contact page (optional)": ["Page de contact (facultative)", "Página de contacto (opcional)"],
  "Phone (optional)": ["Téléphone (facultatif)", "Teléfono (opcional)"],
  "Email (optional)": ["E-mail (facultatif)", "Correo (opcional)"],
  "Languages (comma separated)": ["Langues (séparées par des virgules)", "Idiomas (separados por comas)"],
  "Accessibility information": ["Informations d’accessibilité", "Información de accesibilidad"],
  "Cost information; state unknown when unverified": [
    "Informations sur le coût ; indiquez s’il est inconnu",
    "Información sobre el costo; indique si se desconoce",
  ],
  "Verification source URL": ["URL de la source de vérification", "URL de la fuente de verificación"],
  "Last verified on": ["Dernière vérification le", "Última verificación el"],
  "Review due on": ["Révision prévue le", "Revisión prevista el"],
  "I verified the service, contact route, eligibility, hours, languages and source. I will withdraw this entry if any detail becomes unsafe or inaccurate.": [
    "J’ai vérifié le service, le contact, l’admissibilité, les horaires, les langues et la source. Je retirerai cette fiche si une information devient risquée ou inexacte.",
    "He verificado el servicio, el contacto, la elegibilidad, el horario, los idiomas y la fuente. Retiraré esta ficha si algún dato deja de ser seguro o correcto.",
  ],
  "Save verified listing": ["Enregistrer le service vérifié", "Guardar servicio verificado"],
  "Current review": ["Vérification à jour", "Revisión vigente"],
  "Expired or withdrawn": ["Expiré ou retiré", "Vencido o retirado"],
  Verified: ["Vérifié", "Verificado"],
  Hours: ["Horaires", "Horario"],
  "Withdraw listing": ["Retirer la fiche", "Retirar ficha"],
  "No verified support listings are recorded for this organization.": [
    "Aucun service de soutien vérifié n’est enregistré pour cette organisation.",
    "No hay servicios de apoyo verificados registrados para esta organización.",
  ],
  "These organization-verified listings are informational. Opening a listing does not send a request or notify a responder. If you are in immediate danger, use your local emergency service.": [
    "Ces fiches vérifiées par l’organisation sont informatives. Leur ouverture n’envoie aucune demande et ne prévient aucun intervenant. En cas de danger immédiat, contactez les services d’urgence locaux.",
    "Estos listados verificados por la organización son informativos. Abrir uno no envía una solicitud ni avisa a nadie. Si existe peligro inmediato, usa el servicio local de emergencias.",
  ],
  Languages: ["Langues", "Idiomas"],
  "Hours and response expectations": ["Horaires et délais de réponse", "Horario y expectativas de respuesta"],
  "How to contact": ["Comment contacter", "Cómo contactar"],
  Accessibility: ["Accessibilité", "Accesibilidad"],
  Cost: ["Coût", "Costo"],
  "Contact service": ["Contacter le service", "Contactar servicio"],
  "Verification source": ["Source de vérification", "Fuente de verificación"],
  "No current verified listings are available for this organization yet. If you need support, seek options through a trusted local provider.": [
    "Aucune fiche vérifiée à jour n’est disponible pour cette organisation. Si vous avez besoin de soutien, recherchez un service local de confiance.",
    "Esta organización aún no tiene listados verificados vigentes. Si necesitas apoyo, busca opciones a través de un proveedor local de confianza.",
  ],
  Home: ["Accueil", "Inicio"],
  "Care workspace": ["Espace de soutien", "Espacio de apoyo"],
  "Need-to-know access": [
    "Accès selon le besoin d’en connaître",
    "Acceso según necesidad",
  ],
  "Confidential care records": [
    "Dossiers de soutien confidentiels",
    "Expedientes de apoyo confidenciales",
  ],
  "This workspace only displays records your signed-in care role is permitted to access. Case notes are append-only, and every read or change is recorded for audit.":
    [
      "Cet espace affiche uniquement les dossiers autorisés pour votre rôle. Les notes ne peuvent pas être modifiées après ajout ; chaque lecture ou changement est journalisé.",
      "Este espacio muestra solo los expedientes permitidos para tu rol. Las notas no se modifican tras guardarse y cada lectura o cambio queda registrado.",
    ],
  "Go to sign in": ["Aller à la connexion", "Ir al acceso"],
  "Loading your permitted care workspace…": [
    "Chargement de votre espace autorisé…",
    "Cargando tu espacio autorizado…",
  ],
  "No confidential-care access is assigned": [
    "Aucun accès confidentiel attribué",
    "No tienes acceso confidencial asignado",
  ],
  "Your account does not currently hold a wellbeing-professional or safeguarding-officer role. Individual case records remain unavailable by design.":
    [
      "Votre compte ne dispose pas d’un rôle de professionnel du bien-être ou de responsable de protection. Les dossiers individuels restent inaccessibles.",
      "Tu cuenta no tiene el rol de profesional de bienestar ni de responsable de protección. Los expedientes individuales permanecen inaccesibles.",
    ],
  "Permitted cases": ["Dossiers autorisés", "Casos permitidos"],
  "Actual records only": [
    "Dossiers réels uniquement",
    "Solo expedientes reales",
  ],
  "No cases are currently available to your role in this organization. New cases will appear here once assigned through the protected workflow.":
    [
      "Aucun dossier n’est disponible pour votre rôle dans cette organisation. Les nouveaux dossiers apparaîtront après attribution par le parcours protégé.",
      "No hay casos disponibles para tu rol en esta organización. Aparecerán cuando se asignen mediante el proceso protegido.",
    ],
  Updated: ["Mis à jour", "Actualizado"],
  "Opening protected record…": [
    "Ouverture du dossier protégé…",
    "Abriendo expediente protegido…",
  ],
  priority: ["priorité", "prioridad"],
  "Case status": ["État du dossier", "Estado del caso"],
  "Last updated": ["Dernière modification", "Última actualización"],
  "Case notes": ["Notes du dossier", "Notas del caso"],
  "Notes are permanent once saved.": [
    "Les notes sont définitives une fois enregistrées.",
    "Las notas son permanentes una vez guardadas.",
  ],
  "No case notes have been added.": [
    "Aucune note ajoutée.",
    "No se han añadido notas.",
  ],
  Added: ["Ajouté", "Añadido"],
  "Add case note": ["Ajouter une note", "Añadir nota del caso"],
  "Add immutable note": [
    "Ajouter une note définitive",
    "Añadir nota inmutable",
  ],
  Referrals: ["Orientations", "Derivaciones"],
  "Saving a referral does not contact a provider.": [
    "Enregistrer une orientation ne contacte pas le prestataire.",
    "Guardar una derivación no contacta con un proveedor.",
  ],
  "New referral": ["Nouvelle orientation", "Nueva derivación"],
  "Referral type": ["Type d’orientation", "Tipo de derivación"],
  "Internal programme": ["Programme interne", "Programa interno"],
  "Internal specialist": ["Spécialiste interne", "Especialista interno"],
  "External EAP": [
    "Programme d’aide externe",
    "Programa de asistencia externo",
  ],
  "External clinical provider": [
    "Prestataire clinique externe",
    "Proveedor clínico externo",
  ],
  "Community support": ["Soutien communautaire", "Apoyo comunitario"],
  "Provider or destination": [
    "Prestataire ou destination",
    "Proveedor o destino",
  ],
  "Contact reference (optional)": [
    "Référence de contact (facultative)",
    "Referencia de contacto (opcional)",
  ],
  "Reason for referral": ["Motif de l’orientation", "Motivo de derivación"],
  "Save referral": ["Enregistrer l’orientation", "Guardar derivación"],
  Cancel: ["Annuler", "Cancelar"],
  "No referrals have been saved for this case.": [
    "Aucune orientation enregistrée pour ce dossier.",
    "No hay derivaciones guardadas para este caso.",
  ],
  "For an immediate safety concern, follow your organization’s safeguarding process or local emergency procedure. This record system does not replace emergency response.":
    [
      "En cas de danger immédiat, suivez la procédure de protection de votre organisation ou les procédures d’urgence locales. Ce système ne remplace pas les secours.",
      "Ante un peligro inmediato, sigue el protocolo de protección de tu organización o el procedimiento de emergencia local. Este sistema no sustituye a los servicios de emergencia.",
    ],
  "Select a permitted case": [
    "Sélectionnez un dossier autorisé",
    "Selecciona un caso permitido",
  ],
  "Select a case from the protected list to view its confidential workflow, notes, and referrals.":
    [
      "Sélectionnez un dossier dans la liste protégée pour consulter son suivi, ses notes et ses orientations.",
      "Selecciona un caso de la lista protegida para ver su seguimiento, notas y derivaciones.",
    ],
  "Safeguarding record": ["Dossier de protection", "Expediente de protección"],
  "Confidential wellbeing record": [
    "Dossier confidentiel de bien-être",
    "Expediente confidencial de bienestar",
  ],
  "The note was added to the immutable case history.": [
    "La note a été ajoutée à l’historique immuable.",
    "La nota se ha añadido al historial inmutable.",
  ],
  "Case status updated.": [
    "État du dossier mis à jour.",
    "Estado del caso actualizado.",
  ],
  "Referral status updated.": [
    "État de l’orientation mis à jour.",
    "Estado de derivación actualizado.",
  ],
  "Referral saved to the case workflow. No external provider was contacted automatically.":
    [
      "Orientation enregistrée. Aucun prestataire externe n’a été contacté automatiquement.",
      "Derivación guardada. No se ha contactado automáticamente con ningún proveedor externo.",
    ],
  "The secure care workflow is unavailable right now.": [
    "Le parcours sécurisé est indisponible actuellement.",
    "El proceso seguro no está disponible en este momento.",
  ],
  "Unable to load care records.": [
    "Impossible de charger les dossiers.",
    "No se pudieron cargar los expedientes.",
  ],
  "Unable to open this care record.": [
    "Impossible d’ouvrir ce dossier.",
    "No se pudo abrir este expediente.",
  ],
  "Unable to load your care access.": [
    "Impossible de charger votre accès.",
    "No se pudo cargar tu acceso.",
  ],
  "Unable to add the case note.": [
    "Impossible d’ajouter la note.",
    "No se pudo añadir la nota.",
  ],
  "Unable to update the case status.": [
    "Impossible de modifier l’état du dossier.",
    "No se pudo actualizar el estado del caso.",
  ],
  "Unable to create this referral.": [
    "Impossible de créer cette orientation.",
    "No se pudo crear esta derivación.",
  ],
  "Unable to update the referral status.": [
    "Impossible de modifier l’état de l’orientation.",
    "No se pudo actualizar el estado de derivación.",
  ],
  Open: ["Ouvert", "Abierto"],
  "In Review": ["En cours d’examen", "En revisión"],
  "Active Support": ["Soutien actif", "Apoyo activo"],
  Referred: ["Orienté", "Derivado"],
  Escalated: ["Transmis au niveau supérieur", "Escalado"],
  Resolved: ["Résolu", "Resuelto"],
  "Pending Review": ["En attente d’examen", "Pendiente de revisión"],
  Assigned: ["Attribué", "Asignado"],
  "In Progress": ["En cours", "En curso"],
  "Referred External": ["Orienté vers l’externe", "Derivado al exterior"],
  Declined: ["Refusé", "Rechazado"],
  Cancelled: ["Annulé", "Cancelado"],
  Routine: ["Courante", "Habitual"],
  Elevated: ["Élevée", "Elevada"],
  Urgent: ["Urgente", "Urgente"],
  Crisis: ["Crise", "Crisis"],
  "You are signed in as": [
    "Vous êtes connecté en tant que",
    "Has iniciado sesión como",
  ],
  "Open your staff workspace": [
    "Ouvrir votre espace professionnel",
    "Abrir tu espacio de personal",
  ],
  "Sign in": ["Se connecter", "Iniciar sesión"],
  "A little space for better care.": [
    "Un espace pour mieux prendre soin.",
    "Un espacio para cuidar mejor.",
  ],
  "Listen. Understand.": ["Écouter. Comprendre.", "Escuchar. Comprender."],
  "Care together.": ["Prendre soin ensemble.", "Cuidar juntos."],
  "Private wellbeing check-ins and practical follow-through for the people in your organization.":
    [
      "Des bilans privés de bien-être et un suivi concret pour les personnes de votre organisation.",
      "Cuestionarios privados de bienestar y seguimiento práctico para las personas de tu organización.",
    ],
  "Enter your care space": [
    "Entrer dans votre espace",
    "Entrar en tu espacio de apoyo",
  ],
  "For workplaces, schools, faith communities and learning groups.": [
    "Pour les entreprises, établissements, communautés de foi et groupes d’apprentissage.",
    "Para empresas, centros educativos, comunidades de fe y grupos de aprendizaje.",
  ],
  "Small check-ins.": ["De petits bilans.", "Pequeños cuestionarios."],
  "Thoughtful support.": ["Un soutien attentif.", "Apoyo atento."],
  "Check in at your own pace": [
    "Répondez à votre rythme",
    "Responde a tu ritmo",
  ],
  "Keep your personal results private": [
    "Gardez vos résultats privés",
    "Mantén privados tus resultados",
  ],
  "Connect with human care": [
    "Accédez à un soutien humain",
    "Conecta con apoyo humano",
  ],
  "How care works": ["Comment fonctionne le soutien", "Cómo funciona el apoyo"],
  "Your voice, your choice": ["Votre voix, votre choix", "Tu voz, tu elección"],
  "Choose whether to take part. Save your progress and come back when you are ready.":
    [
      "Choisissez de participer ou non. Enregistrez votre progression et revenez à votre rythme.",
      "Elige si quieres participar. Guarda tu progreso y vuelve cuando estés preparado.",
    ],
  "Clear privacy boundaries": [
    "Des limites de confidentialité claires",
    "Límites de privacidad claros",
  ],
  "Managers and HR do not receive your personal check-in answers or confidential care notes.":
    [
      "Les responsables et les RH ne reçoivent ni vos réponses personnelles ni les notes confidentielles.",
      "Los responsables y RR. HH. no reciben tus respuestas personales ni las notas confidenciales.",
    ],
  "People at the centre": [
    "La personne au centre",
    "Las personas en el centro",
  ],
  "Care professionals and facilitators manage support with human review and clear responsibilities.":
    [
      "Les professionnels et animateurs gèrent le soutien avec un examen humain et des responsabilités claires.",
      "Los profesionales y facilitadores gestionan el apoyo con revisión humana y responsabilidades claras.",
    ],
  "A few things to know before you begin": [
    "Quelques informations avant de commencer",
    "Información antes de empezar",
  ],
  "Your organization invitation determines your workspace access. Personal results are calculated from the check-in’s published scoring rules and are not a medical diagnosis.":
    [
      "L’invitation de votre organisation détermine votre accès. Les résultats personnels suivent les règles de calcul publiées et ne constituent pas un diagnostic médical.",
      "La invitación de tu organización determina el acceso. Los resultados se calculan con las reglas publicadas y no constituyen un diagnóstico médico.",
    ],
  "The resource assistant displays organization-reviewed excerpts with source links. It cannot provide emergency assistance. If you are in immediate danger, contact local emergency services or a healthcare professional.":
    [
      "L’assistant affiche des extraits examinés avec leurs sources. Il ne fournit pas d’aide d’urgence. En cas de danger immédiat, contactez les urgences locales ou un professionnel de santé.",
      "El asistente muestra extractos revisados y sus fuentes. No presta asistencia de emergencia. Si estás en peligro inmediato, contacta con emergencias locales o un profesional de salud.",
    ],
  "You can manage assessment consent and language preferences from your personal space. Withdrawing consent stops future submissions; it does not erase submitted history.":
    [
      "Gérez le consentement et la langue dans votre espace personnel. Le retrait du consentement bloque les prochains envois, sans effacer l’historique soumis.",
      "Gestiona el consentimiento y el idioma en tu espacio personal. Retirar el consentimiento impide nuevos envíos, pero no borra el historial enviado.",
    ],
  "Care with privacy and human judgement.": [
    "Un soutien confidentiel avec jugement humain.",
    "Apoyo con privacidad y criterio humano.",
  ],
  "Your invitation is needed": [
    "Votre invitation est nécessaire",
    "Necesitas una invitación",
  ],
  "You are signed in, but your email has no active organization access yet. Ask your organization administrator to invite this exact email address, then sign in again.":
    [
      "Vous êtes connecté, mais sans accès actif à une organisation. Demandez à l’administrateur d’inviter cette adresse e-mail exacte, puis reconnectez-vous.",
      "Has iniciado sesión, pero tu correo no tiene acceso activo a una organización. Pide al administrador que invite esta dirección exacta y vuelve a iniciar sesión.",
    ],
  "Return to sign in": ["Retour à la connexion", "Volver al acceso"],
  "Welcome to SWEEP Care": [
    "Bienvenue dans SWEEP Care",
    "Te damos la bienvenida a SWEEP Care",
  ],
  "Set up your organisation": [
    "Configurer votre organisation",
    "Configurar tu organización",
  ],
  "This takes about a minute. You will be the first organisation administrator and can invite others later.":
    [
      "Cela prend environ une minute. Vous serez le premier administrateur et pourrez inviter d’autres personnes ensuite.",
      "Tardarás aproximadamente un minuto. Serás el primer administrador y podrás invitar a otros después.",
    ],
  "Your name": ["Votre nom", "Tu nombre"],
  "Organisation name": ["Nom de l’organisation", "Nombre de la organización"],
  "Short address": ["Adresse courte", "Dirección corta"],
  "Lower-case letters, numbers, and hyphens only. Example: calm-harbour-school.":
    [
      "Lettres minuscules, chiffres et tirets uniquement. Exemple : calm-harbour-school.",
      "Solo letras minúsculas, números y guiones. Ejemplo: calm-harbour-school.",
    ],
  "Your sector": ["Votre secteur", "Tu sector"],
  "Workplace or organisation": [
    "Entreprise ou organisation",
    "Empresa u organización",
  ],
  "School or university": ["École ou université", "Escuela o universidad"],
  "Church or faith community": [
    "Église ou communauté de foi",
    "Iglesia o comunidad de fe",
  ],
  "Training provider or programme": [
    "Organisme ou programme de formation",
    "Entidad o programa de formación",
  ],
  "Saving your organisation…": [
    "Enregistrement de l’organisation…",
    "Guardando tu organización…",
  ],
  "Finish setup": ["Terminer la configuration", "Finalizar configuración"],
  "Your organization access could not be loaded. Please try again.": [
    "Votre accès n’a pas pu être chargé. Réessayez.",
    "No se pudo cargar tu acceso. Inténtalo de nuevo.",
  ],
  "Setup is temporarily unavailable. Please try again.": [
    "La configuration est temporairement indisponible. Réessayez.",
    "La configuración no está disponible temporalmente. Inténtalo de nuevo.",
  ],
  "We could not complete the setup. Check the details and try again.": [
    "Impossible de terminer la configuration. Vérifiez les informations et réessayez.",
    "No se pudo completar la configuración. Revisa los datos e inténtalo de nuevo.",
  ],
  "Checking your organization access…": [
    "Vérification de votre accès…",
    "Comprobando tu acceso…",
  ],
  "Organization-administrator access is required.": [
    "Un accès administrateur est nécessaire.",
    "Se requiere acceso de administrador.",
  ],
  "No enterprise identity or learning provider has been selected for this organization. Email sign-in remains available.":
    [
      "Aucun fournisseur d’identité ou d’apprentissage n’a été choisi. La connexion par e-mail reste disponible.",
      "No se ha elegido proveedor de identidad ni de aprendizaje. El acceso por correo sigue disponible.",
    ],
  "Not connected": ["Non connecté", "Sin conectar"],
  "Single sign-on (SAML)": [
    "Authentification unique (SAML)",
    "Inicio de sesión único (SAML)",
  ],
  "Directory provisioning (SCIM)": [
    "Provisionnement d’annuaire (SCIM)",
    "Aprovisionamiento de directorio (SCIM)",
  ],
  "Learning management system": [
    "Plateforme d’apprentissage",
    "Sistema de gestión del aprendizaje",
  ],
  "Inactive. Activation requires the identity provider’s metadata URL or signed metadata document, verified domains, a Supabase plan supporting SAML, and a live sign-in test.":
    [
      "Inactif. L’activation nécessite les métadonnées du fournisseur, des domaines vérifiés, une offre Supabase compatible SAML et un test de connexion réel.",
      "Inactivo. Se requieren metadatos del proveedor, dominios verificados, un plan Supabase compatible con SAML y una prueba real de acceso.",
    ],
  "Inactive. Activation requires a chosen directory provider, a narrowly scoped provisioning credential, role-mapping review, and tests for provisioning and deactivation.":
    [
      "Inactif. Un fournisseur d’annuaire, un identifiant à accès limité, un examen des rôles et des tests de création et désactivation sont nécessaires.",
      "Inactivo. Se requiere un proveedor de directorio, credenciales de alcance limitado, revisión de roles y pruebas de altas y desactivaciones.",
    ],
  "Inactive. Activation requires the LMS vendor, its base URL, a scoped API credential, the courses to synchronize, and an approved participant-data mapping.":
    [
      "Inactif. Le fournisseur, son URL, un identifiant API limité, les cours à synchroniser et une correspondance des données approuvée sont nécessaires.",
      "Inactivo. Se requiere el proveedor, su URL, credenciales API limitadas, los cursos y una correspondencia aprobada de datos de participantes.",
    ],
  "We could not complete that request": [
    "Impossible de terminer cette demande",
    "No se pudo completar la solicitud",
  ],
  "Your action may not have been saved. Check your connection and access, then try again.":
    [
      "Votre action n’a peut-être pas été enregistrée. Vérifiez votre connexion et votre accès, puis réessayez.",
      "Es posible que tu acción no se haya guardado. Comprueba la conexión y el acceso e inténtalo de nuevo.",
    ],
  "Try again": ["Réessayer", "Intentar de nuevo"],
  Language: ["Langue", "Idioma"],
  "Apply language": ["Appliquer la langue", "Aplicar idioma"],
  "Sign in securely": ["Connexion sécurisée", "Inicia sesión de forma segura"],
  "We will send a one-time link to your email. There is no password to remember.":
    [
      "Nous vous enverrons un lien à usage unique par e-mail. Aucun mot de passe à retenir.",
      "Te enviaremos un enlace de un solo uso por correo. No necesitas recordar una contraseña.",
    ],
  "Email address": ["Adresse e-mail", "Correo electrónico"],
  "Sending your link…": ["Envoi du lien…", "Enviando tu enlace…"],
  "Send secure sign-in link": [
    "Envoyer un lien de connexion sécurisé",
    "Enviar enlace de acceso seguro",
  ],
  "Return to SWEEP Care": ["Retour à SWEEP Care", "Volver a SWEEP Care"],
  "We could not send a sign-in link. Please check the address and try again.": [
    "Impossible d’envoyer le lien. Vérifiez l’adresse et réessayez.",
    "No se pudo enviar el enlace. Comprueba la dirección e inténtalo de nuevo.",
  ],
  "Your sign-in request was accepted. Check your inbox and spam folder for the one-time link. Your organization invitation determines workspace access.":
    [
      "Votre demande a été acceptée. Consultez votre boîte de réception et les indésirables. L’invitation de votre organisation détermine l’accès à votre espace.",
      "Tu solicitud se ha aceptado. Busca el enlace en tu bandeja de entrada y en correo no deseado. La invitación de tu organización determina el acceso.",
    ],
  "This sign-in link is expired or invalid. Request a new one below.": [
    "Ce lien est expiré ou invalide. Demandez-en un nouveau ci-dessous.",
    "Este enlace ha caducado o no es válido. Solicita uno nuevo.",
  ],
  "Your access could not be confirmed. Please try signing in again.": [
    "Votre accès n’a pas pu être confirmé. Essayez de vous reconnecter.",
    "No se pudo confirmar tu acceso. Intenta iniciar sesión de nuevo.",
  ],
  "Resource assistant": ["Assistant de ressources", "Asistente de recursos"],
  "A participant role is required to open this workspace.": [
    "Un rôle de participant est nécessaire pour ouvrir cet espace.",
    "Necesitas el rol de participante para abrir este espacio.",
  ],
  "Guided resource conversation": [
    "Conversation guidée sur les ressources",
    "Conversación guiada sobre recursos",
  ],
  "This automated assistant uses reviewed excerpts, not generated medical advice. Messages stay within SWEEP Care and are not sent to an external AI provider. Conversation text is kept only in this open page, not in the response audit.":
    [
      "Cet assistant utilise des extraits examinés, pas des conseils médicaux générés. Les messages restent dans SWEEP Care, sans envoi à un fournisseur d’IA externe. La conversation reste uniquement dans cette page ouverte, pas dans le journal des réponses.",
      "Este asistente utiliza extractos revisados, no consejos médicos generados. Los mensajes permanecen en SWEEP Care y no se envían a un proveedor externo de IA. La conversación se conserva solo en esta página abierta, no en el registro de respuestas.",
    ],
  Organization: ["Organisation", "Organización"],
  "What would you like resources about?": [
    "Sur quel sujet cherchez-vous des ressources ?",
    "¿Sobre qué tema buscas recursos?",
  ],
  "Finding reviewed resources…": [
    "Recherche de ressources examinées…",
    "Buscando recursos revisados…",
  ],
  "Send message": ["Envoyer le message", "Enviar mensaje"],
  "Unable to find resources. Please try again.": [
    "Impossible de trouver des ressources. Réessayez.",
    "No se pudieron buscar recursos. Inténtalo de nuevo.",
  ],
  "New conversation": ["Nouvelle conversation", "Nueva conversación"],
  "Tell me more": ["En savoir plus", "Dime más"],
  You: ["Vous", "Tú"],
  Assistant: ["Assistant", "Asistente"],
  "Reviewed resource text": [
    "Texte de ressource vérifié",
    "Texto de recurso revisado",
  ],
  Approved: ["Approuvé", "Aprobado"],
  Source: ["Source", "Fuente"],
  Conversation: ["Conversation", "Conversación"],
  "Organization workspace": [
    "Espace de l’organisation",
    "Espacio de la organización",
  ],
  "This workspace requires an organization administrator or wellbeing professional role.":
    [
      "Cet espace nécessite un rôle d’administrateur ou de professionnel du bien-être.",
      "Este espacio requiere el rol de administrador o profesional de bienestar.",
    ],
  "Approved resources": ["Ressources approuvées", "Recursos aprobados"],
  "Enterprise connections": [
    "Connexions d’entreprise",
    "Conexiones empresariales",
  ],
  "Invite a member": ["Inviter un membre", "Invitar a un miembro"],
  "The invitation is bound to their verified email. Staff roles grant access to the named workflow; choose carefully.":
    [
      "L’invitation est liée à l’e-mail vérifié. Les rôles du personnel donnent accès aux fonctions correspondantes ; choisissez avec soin.",
      "La invitación está vinculada al correo verificado. Los roles del personal dan acceso a sus funciones; elige con cuidado.",
    ],
  Email: ["E-mail", "Correo"],
  Role: ["Rôle", "Rol"],
  "Save invitation and request email": [
    "Enregistrer l’invitation et demander l’e-mail",
    "Guardar invitación y solicitar correo",
  ],
  Members: ["Membres", "Miembros"],
  "Active access": ["Accès actif", "Acceso activo"],
  "Update access": ["Mettre à jour l’accès", "Actualizar acceso"],
  Invitations: ["Invitations", "Invitaciones"],
  Accepted: ["Acceptée", "Aceptada"],
  Expired: ["Expirée", "Caducada"],
  "Awaiting acceptance": [
    "En attente d’acceptation",
    "Pendiente de aceptación",
  ],
  "No invitations yet.": [
    "Aucune invitation pour le moment.",
    "Todavía no hay invitaciones.",
  ],
  "Published campaigns": ["Campagnes publiées", "Campañas publicadas"],
  Closes: ["Clôture", "Cierre"],
  "Create your first reviewed check-in above.": [
    "Créez votre premier bilan examiné ci-dessus.",
    "Crea tu primer cuestionario revisado arriba.",
  ],
  "Invitation saved. The email provider accepted the sign-in request; delivery is not yet confirmed.":
    [
      "Invitation enregistrée. Le fournisseur a accepté la demande de connexion ; la réception n’est pas encore confirmée.",
      "Invitación guardada. El proveedor aceptó la solicitud de acceso; la entrega aún no está confirmada.",
    ],
  "Invitation saved, but the sign-in email could not be sent. Share the sign-in page with the invitee and retry when email service is available.":
    [
      "Invitation enregistrée, mais l’e-mail n’a pas pu être envoyé. Partagez la page de connexion et réessayez lorsque le service sera disponible.",
      "Invitación guardada, pero no se pudo enviar el correo. Comparte la página de acceso e inténtalo cuando el servicio esté disponible.",
    ],
  Participant: ["Participant", "Participante"],
  "Organization administrator": [
    "Administrateur de l’organisation",
    "Administrador de la organización",
  ],
  "Wellbeing professional": [
    "Professionnel du bien-être",
    "Profesional de bienestar",
  ],
  "Safeguarding officer": [
    "Responsable de protection",
    "Responsable de protección",
  ],
  "HR manager": ["Responsable RH", "Responsable de RR. HH."],
  "Trainer / facilitator": ["Formateur / animateur", "Formador / facilitador"],
  "Programme sessions": ["Séances du programme", "Sesiones del programa"],
  "You need a facilitator, professional, or organization-administrator role.": [
    "Un rôle d’animateur, de professionnel ou d’administrateur est nécessaire.",
    "Necesitas el rol de facilitador, profesional o administrador.",
  ],
  "Facilitators see their assigned approved sessions and attendance records. Personal assessment answers and care notes are not included.":
    [
      "Les animateurs voient leurs séances approuvées et les présences. Les réponses personnelles et notes de soutien ne sont pas incluses.",
      "Los facilitadores ven sus sesiones aprobadas y las asistencias. No se incluyen respuestas personales ni notas de apoyo.",
    ],
  "Prepare a session": ["Préparer une séance", "Preparar una sesión"],
  Title: ["Titre", "Título"],
  Facilitator: ["Animateur", "Facilitador"],
  "Select an active facilitator": [
    "Sélectionnez un animateur actif",
    "Selecciona un facilitador activo",
  ],
  "Scheduled time": ["Date et heure prévues", "Fecha y hora programadas"],
  "Reviewed session materials": [
    "Supports de séance examinés",
    "Materiales de sesión revisados",
  ],
  "Save session for review": [
    "Enregistrer pour examen",
    "Guardar para revisión",
  ],
  "Approve reviewed session": [
    "Approuver la séance examinée",
    "Aprobar la sesión revisada",
  ],
  "Participant to enroll": [
    "Participant à inscrire",
    "Participante que inscribir",
  ],
  "Enroll a participant": [
    "Inscrire un participant",
    "Inscribir a un participante",
  ],
  Enroll: ["Inscrire", "Inscribir"],
  Attendance: ["Présences", "Asistencia"],
  Present: ["Présent", "Presente"],
  "Not marked present": ["Présence non confirmée", "Sin marcar como presente"],
  "Mark absent": ["Marquer absent", "Marcar ausente"],
  "Mark present": ["Marquer présent", "Marcar presente"],
  "Mark session completed": [
    "Marquer la séance terminée",
    "Marcar sesión completada",
  ],
  "No sessions are available to your role yet.": [
    "Aucune séance disponible pour votre rôle.",
    "Todavía no hay sesiones disponibles para tu rol.",
  ],
  Draft: ["Brouillon", "Borrador"],
  Completed: ["Terminée", "Completada"],
  Active: ["Active", "Activa"],
  Closed: ["Fermée", "Cerrada"],
  Scheduled: ["Planifiée", "Programada"],
  "Publish a custom check-in": [
    "Publier un bilan personnalisé",
    "Publicar un cuestionario personalizado",
  ],
  "Enter your own reviewed questions. This creates an immutable instrument and an identified campaign for the organization’s participants. Custom scores are non-diagnostic.":
    [
      "Saisissez vos questions examinées. Cela crée un instrument immuable et une campagne identifiée pour les participants. Les scores personnalisés ne sont pas diagnostiques.",
      "Introduce tus preguntas revisadas. Se creará un instrumento inmutable y una campaña identificada para los participantes. Las puntuaciones personalizadas no son diagnósticas.",
    ],
  "Participant introduction": [
    "Introduction pour les participants",
    "Introducción para participantes",
  ],
  "Closes at (your local time)": [
    "Clôture (heure locale)",
    "Cierre (tu hora local)",
  ],
  Question: ["Question", "Pregunta"],
  "Question text": ["Texte de la question", "Texto de la pregunta"],
  "Domain name": ["Nom du domaine", "Nombre del ámbito"],
  Minimum: ["Minimum", "Mínimo"],
  Maximum: ["Maximum", "Máximo"],
  "Reverse scoring: lower answers contribute higher scores": [
    "Calcul inversé : les réponses basses contribuent à des scores plus élevés",
    "Puntuación inversa: las respuestas bajas contribuyen a puntuaciones más altas",
  ],
  "Remove question": ["Supprimer la question", "Quitar pregunta"],
  "Add question": ["Ajouter une question", "Añadir pregunta"],
  "Publishing…": ["Publication…", "Publicando…"],
  "Publish and open campaign": [
    "Publier et ouvrir la campagne",
    "Publicar y abrir campaña",
  ],
  "Check-in published and available to adult participants with consent.": [
    "Bilan publié et disponible pour les participants adultes ayant consenti.",
    "Cuestionario publicado y disponible para adultos que hayan dado su consentimiento.",
  ],
  "Unable to publish. Check every question, domain, scale and closing date.": [
    "Publication impossible. Vérifiez les questions, domaines, échelles et la date de clôture.",
    "No se pudo publicar. Revisa las preguntas, ámbitos, escalas y fecha de cierre.",
  ],
  "Resource-review access is required.": [
    "Un accès à l’examen des ressources est nécessaire.",
    "Se requiere acceso para revisar recursos.",
  ],
  "Review and add a source": [
    "Examiner et ajouter une source",
    "Revisar y añadir una fuente",
  ],
  "RSU Wellbeing Guide starter sources": [
    "Premières sources du guide de bien-être de RSU",
    "Fuentes iniciales de la guía de bienestar de RSU",
  ],
  "Choose a draft to review its wording and original source. Set a review date and confirm approval before adding it for participants.": [
    "Choisissez un brouillon pour examiner son texte et sa source originale. Fixez une date de révision et confirmez votre approbation avant de l’ajouter pour les participants.",
    "Elige un borrador para revisar su texto y su fuente original. Fija una fecha de revisión y confirma la aprobación antes de añadirlo para los participantes.",
  ],
  "Only add content you have reviewed and have permission to share. The assistant displays your exact excerpt with its source link. It does not infer additional claims.":
    [
      "Ajoutez uniquement du contenu examiné que vous avez le droit de partager. L’assistant affiche l’extrait exact avec son lien, sans ajouter d’affirmations.",
      "Añade solo contenido revisado que tengas permiso para compartir. El asistente muestra el extracto exacto y su enlace, sin inferir otras afirmaciones.",
    ],
  "Add an approved answer with its audience, language, jurisdiction and review deadline. Resources without complete, current review metadata are not shown to participants. Existing records remain unchanged; add a reviewed replacement instead of editing history.": [
    "Ajoutez une réponse approuvée avec son public, sa langue, sa juridiction et sa date de révision. Les ressources sans métadonnées complètes et à jour ne sont pas présentées aux participants. Les entrées existantes restent inchangées ; ajoutez une version révisée au lieu de modifier l’historique.",
    "Añade una respuesta aprobada con su público, idioma, jurisdicción y fecha límite de revisión. Los recursos sin metadatos de revisión completos y vigentes no se muestran a los participantes. Los registros existentes no cambian; añade una versión revisada en lugar de modificar el historial.",
  ],
  "Approved answer variants (one per line)": [
    "Variantes de recherche approuvées (une par ligne)",
    "Variantes de búsqueda aprobadas (una por línea)",
  ],
  "Participant audience": [
    "Public participant",
    "Público participante",
  ],
  "Source language code": [
    "Code de langue de la source",
    "Código de idioma de la fuente",
  ],
  "For example: en or fr": ["Par exemple : en ou fr", "Por ejemplo: en o fr"],
  "Jurisdiction code": [
    "Code de juridiction",
    "Código de jurisdicción",
  ],
  "For example: NG or GLOBAL": [
    "Par exemple : NG ou GLOBAL",
    "Por ejemplo: NG o GLOBAL",
  ],
  "Review due date": [
    "Date limite de révision",
    "Fecha límite de revisión",
  ],
  "Referral instructions (optional)": [
    "Instructions d’orientation (facultatif)",
    "Instrucciones de derivación (opcional)",
  ],
  "I have reviewed this answer, audience, language, jurisdiction and review date, and approve this entry for participants.": [
    "J’ai vérifié cette réponse, son public, sa langue, sa juridiction et sa date de révision, et j’approuve cette entrée pour les participants.",
    "He revisado esta respuesta, su público, idioma, jurisdicción y fecha de revisión, y apruebo esta entrada para participantes.",
  ],
  "Resource is ready for the participant guide": [
    "La ressource peut être présentée dans le guide des participants",
    "El recurso está listo para la guía de participantes",
  ],
  "Not shown to participants until complete current review metadata is added.": [
    "Non présentée aux participants tant que les métadonnées de révision complètes et à jour ne sont pas ajoutées.",
    "No se muestra a los participantes hasta añadir metadatos de revisión completos y vigentes.",
  ],
  "Reviewed on": ["Révisé le", "Revisado el"],
  "Review due": ["Révision prévue", "Revisión prevista"],
  "Not set": ["Non renseigné", "Sin especificar"],
  "Audience": ["Public", "Público"],
  "Jurisdiction": ["Juridiction", "Jurisdicción"],
  "Referral instructions": [
    "Instructions d’orientation",
    "Instrucciones de derivación",
  ],
  "Review date must be today or later.": [
    "La date de révision doit être aujourd’hui ou ultérieure.",
    "La fecha de revisión debe ser hoy o posterior.",
  ],
  "Resource metadata is incomplete or invalid.": [
    "Les métadonnées de la ressource sont incomplètes ou invalides.",
    "Los metadatos del recurso están incompletos o no son válidos.",
  ],
  "Unable to save approved resource.": [
    "Impossible d’enregistrer la ressource approuvée.",
    "No se pudo guardar el recurso aprobado.",
  ],
  "Unable to load approved resources.": [
    "Impossible de charger les ressources approuvées.",
    "No se pudieron cargar los recursos aprobados.",
  ],
  "Original source URL": [
    "URL de la source originale",
    "URL de la fuente original",
  ],
  "Approved resource text": ["Texte de ressource approuvé", "Texto de recurso aprobado"],
  "Topic tags": ["Mots-clés", "Etiquetas del tema"],
  "For example: sleep, work, stress": [
    "Par exemple : sommeil, travail, stress",
    "Por ejemplo: sueño, trabajo, estrés",
  ],
  "I have reviewed this source and approve this excerpt for participants.": [
    "J’ai examiné cette source et j’approuve cet extrait pour les participants.",
    "He revisado esta fuente y apruebo este extracto para los participantes.",
  ],
  "Approve and add resource": [
    "Approuver et ajouter la ressource",
    "Aprobar y añadir recurso",
  ],
  "Withdraw entries that need correction. Add a separately reviewed replacement when it is ready.": [
    "Retirez les entrées qui nécessitent une correction. Ajoutez une nouvelle entrée après l’avoir examinée.",
    "Retira las entradas que deban corregirse. Añade un reemplazo después de revisarlo.",
  ],
  "Withdrawn from the participant guide": [
    "Retirée du guide des participants",
    "Retirada de la guía de participantes",
  ],
  "Withdraw this guide entry": [
    "Retirer cette entrée du guide",
    "Retirar esta entrada de la guía",
  ],
  "No organization resources are approved yet.": [
    "Aucune ressource de l’organisation n’est encore approuvée.",
    "Todavía no hay recursos aprobados de la organización.",
  ],
  "Participant check-in": [
    "Bilan du participant",
    "Cuestionario del participante",
  ],
  "This check-in requires a participant account in the organization.": [
    "Ce bilan nécessite un compte de participant dans l’organisation.",
    "Este cuestionario requiere una cuenta de participante en la organización.",
  ],
  "Before your check-in": ["Avant votre bilan", "Antes de tu cuestionario"],
  "Complete your participant profile and make your consent choice before starting.":
    [
      "Complétez votre profil et choisissez votre consentement avant de commencer.",
      "Completa tu perfil y decide sobre el consentimiento antes de empezar.",
    ],
  "Open profile and consent": [
    "Ouvrir le profil et le consentement",
    "Abrir perfil y consentimiento",
  ],
  "Check-in unavailable": ["Bilan indisponible", "Cuestionario no disponible"],
  "This check-in is not currently open in the supported identified campaign mode.":
    [
      "Ce bilan n’est pas ouvert dans le mode de campagne identifiée pris en charge.",
      "Este cuestionario no está abierto en el modo de campaña identificada disponible.",
    ],
  "Unable to submit. Please check your connection, consent and campaign availability.":
    [
      "Envoi impossible. Vérifiez votre connexion, votre consentement et la disponibilité du bilan.",
      "No se pudo enviar. Comprueba tu conexión, consentimiento y disponibilidad del cuestionario.",
    ],
  Reports: ["Rapports", "Informes"],
  "Return to my space": ["Retour à mon espace", "Volver a mi espacio"],
} as const satisfies Record<string, readonly [string, string]>;

export type UiPhrase = keyof typeof uiTranslations;
export function uiText(locale: Locale) {
  return (phrase: UiPhrase): string =>
    locale === "en" ? phrase : uiTranslations[phrase][locale === "fr" ? 0 : 1];
}

const rolePhrases: Record<string, UiPhrase> = {
  PARTICIPANT: "Participant",
  ORG_ADMIN: "Organization administrator",
  WELLBEING_PROFESSIONAL: "Wellbeing professional",
  SAFEGUARDING_OFFICER: "Safeguarding officer",
  HR_MANAGER: "HR manager",
  TRAINER_FACILITATOR: "Trainer / facilitator",
};
export function roleLabel(role: string, locale: Locale) {
  const phrase = rolePhrases[role];
  return phrase ? uiText(locale)(phrase) : role.replaceAll("_", " ");
}

export function workflowLabel(status: string, locale: Locale) {
  const phrases: Record<string, UiPhrase> = {
    DRAFT: "Draft",
    APPROVED: "Approved",
    COMPLETED: "Completed",
    ACTIVE: "Active",
    CLOSED: "Closed",
    SCHEDULED: "Scheduled",
  };
  return phrases[status] ? uiText(locale)(phrases[status]) : status;
}
