import { buildRsuStressorReviewModule, rsuWorkplaceStressorDraft } from "@/domain/assessment/rsu-workplace-stressor-draft";
import { privateNoStoreJson } from "@/lib/http/private-response";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { pilotDraftRevisionInput } from "../draft-input";
import { readCurrentPublicDirectory } from "../public-directory";
import { readSavedRsuReviewCopy } from "../saved-review-copy";

const reviewSections = [
  ["Institutional sponsor and Registry release operator", "Record the named Registry delegate, both questionnaire reviewer appointments, the exact collection dates and the invitation channel. The delegate coordinates the rehearsal and arranges invitations after authorization. See D-02, D-10 and D-12."],
  ["RSU privacy or data protection lead", "Record the Vice-Chancellor's designated reviewer, final notice wording and approved survey-only hostname. Attach RSU IT and security evidence on cookie isolation, provider logs, backups and deletion. Review the first report's disclosure rules with the methods reviewer. See D-01, D-04, D-07 and D-10."],
  ["Qualified instrument reviewer", "Review the exact official English WHO-5 edition, wording, use rights, attribution, scoring and participant feedback. Record the approved questionnaire and scoring versions. See D-04 and D-06."],
  ["Research methods reviewer", "Assess the proposal to score only five valid WHO-5 answers, including zero. Review disclosure for incomplete submissions and assess valid workplace answers under their own reporting bases. Confirm the Registry-verified unit mapping and disclosure rules. Record unique staff coverage as unavailable unless the denominator and method are approved under D-08. See D-03, D-06 and D-07."],
  ["Support and safeguarding leads", "Verify the RSU Medical Centre and Guidance and Counselling Unit first. Record the approved public listings, contact and after-hours routes, hours, eligibility and accessibility. Record the named Wellbeing Guide owner, approved starter answers and verified local instructions. See D-05 and D-09."],
  ["Engineering and operations", "Record candidate build, migrations, isolated and host rehearsal results, monitoring, pause and recovery evidence."],
  ["Vice-Chancellor publication decision", "Record the signed readiness record and authorization to open this campaign revision after the required reviews and intended-host rehearsal. Keep the pilot closed until both are recorded."],
] as const;

const approvedPlanningRules = [
  "Approved planning rules",
  "  Invite adults currently employed directly by RSU in academic or non-academic roles, including full-time, part-time and fixed-term appointments.",
  "  The first wave excludes students, retirees without a current appointment and workers employed by outside agencies.",
  "  Use the primary assignment and the Registry-verified mapping, including the Central or non-faculty unit option. Ask academic or non-academic status separately.",
  "  Open on the first Monday after Vice-Chancellor sign-off and a successful rehearsal on the intended host. Use 14 calendar days in West Africa Time through the second Sunday and send one general midpoint reminder.",
  "  Check that the saved dates and eligibility wording match these rules before invitations.",
].join("\n");

function savedText(text: string) {
  return (text.trim() ? text : "Missing from this saved revision.")
    .split(/\r\n?|\n/).map((line) => `  ${line}`).join("\n");
}

function proposedWindow(opensOn: string | null, closesOn: string | null) {
  if (!opensOn || !closesOn) return "Missing from this saved revision.";
  const finalDay = new Date(`${closesOn}T00:00:00Z`);
  finalDay.setUTCDate(finalDay.getUTCDate() - 1);
  return [
    `${opensOn} up to the start of ${closesOn} (West Africa Time)`,
    `Last day to accept responses  ${finalDay.toISOString().slice(0, 10)} (West Africa Time)`,
  ].join("\n  ");
}

function stressorReviewSection() {
  const draft = rsuWorkplaceStressorDraft;
  const { items, presentation } = buildRsuStressorReviewModule();
  const questions = new Map(presentation.items.map((question) => [question.code, question]));
  const entries = items.map(({ code, when, allowedNonAnswers }) => {
    const question = questions.get(code)!;
    const trigger = when ? questions.get(when.itemCode) : null;
    const visible = when && trigger
      ? `  Show after ${trigger.code} is answered with ${trigger.options.filter((option) => when.anyOf.includes(option.code)).map((option) => option.label).join(" or ")}.`
      : "  Shown without a prior answer.";
    return [code, `  ${question.prompt}`, visible,
      `  Choices  ${question.options.map((option) => option.label).join(" · ")}`,
      `  Other responses  ${allowedNonAnswers.map((status) => draft.nonAnswerLabels[status]).join(" · ")}`,
    ].join("\n");
  });
  return [
    `Workplace stressor review draft ${draft.version}`,
    "Optional questions for the proposed English-language staff survey. Select and approve the exact first-wave items, response choices and reporting rules before use.",
    "Marking volume and turnaround are shown only after Yes to marking duty. A valid Never is counted in exposure and ends that branch. Impact requires reported exposure and an answered impact item. A valid Not at all counts in impact. Skipped, inapplicable and declined responses stay outside their corresponding bases. The duty answer has no standalone reporting metric.",
    ...entries,
    "Items, edits and approved reporting bases  ____________________",
  ].join("\n\n");
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const parsed = pilotDraftRevisionInput.safeParse({ tenantId: query.get("tenant"), revision: query.get("revision") });
  if (!parsed.success || parsed.data.revision === 0) {
    return privateNoStoreJson({ error: "Invalid pilot revision." }, { status: 400 });
  }

  const { tenantId, revision } = parsed.data;
  const { supabase, membership } = await workspaceContext(tenantId);
  const unavailable = { error: "This review copy is unavailable." };
  if (membership?.role !== "ORG_ADMIN") return privateNoStoreJson(unavailable, { status: 404 });

  const { data: copy, error } = await readSavedRsuReviewCopy(supabase, tenantId, revision);
  if (error) return privateNoStoreJson(unavailable, { status: 503 });
  if (!copy) return privateNoStoreJson(unavailable, { status: 404 });

  const directory = await readCurrentPublicDirectory(supabase, tenantId);
  const directoryText = {
    unavailable: "The directory could not be checked at download time.",
    empty: "No current public listings at download time.",
    available: "At least one current public listing at download time. Confirm coverage for the proposed dates.",
  }[directory.state];
  const window = proposedWindow(copy.opens_on, copy.closes_on);
  const reviewers = reviewSections.map(([role, instruction]) =>
    `${role}\n  ${instruction}\n  Reviewer, role and date  ____________________\n  Decision and evidence reference  ____________________`,
  );

  const brief = [
    "SWEEP Care AI draft launch review",
    "Review worksheet. Publication approval is pending.",
    `Organization\n${savedText(tenantName(membership.sweep_tenants))}\n  Organization reference ${tenantId}`,
    `Saved revision ${revision}\n  Saved ${copy.created_at}`,
    `Campaign title\n${savedText(copy.title)}`,
    `Campaign description\n${savedText(copy.description)}`,
    `Proposed collection window\n  ${window}`,
    `Who can take part?\n${savedText(copy.eligibility_text)}`,
    approvedPlanningRules,
    `Draft privacy notice\n${savedText(copy.privacy_notice)}`,
    `Public support directory\n  ${directoryText}`,
    "Release candidate\n  Commit and migration range  ____________________\n  Environment and host  ____________________\n  Instrument, notice and report policy versions  ____________________\n  Directory and retention evidence references  ____________________",
    "Instrument registration evidence\n  WHO/UCN/MSD/MHE/2024.1 official English edition  https://www.who.int/publications/m/item/who-ucn-msd-mhe-2024.01\n  Use rights and attribution decision reference  ____________________\n  Saved host draft and revision  ____________________\n  Assessment version, tool approval and registered digest  ____________________\n  Read-only registration check evidence  ____________________",
    "Proposed reporting and retention\n  Faculty with department detail and a separate academic and non-academic view. A minimum of 15 valid submissions applies per subgroup and measure.\n  Report submissions. Unique staff coverage requires an approved denominator and a method that accounts for repeat attempts.\n  The Vice-Chancellor and named RSU leaders responsible for acting on findings may view approved first-wave group results after release approval. Keep aggregate report downloads disabled throughout the first wave.\n  Up to 90 days for raw responses after closure and 12 months for approved aggregates. Record the exact deletion dates and backup expiry.\n  Approved reporting population and policy version  ____________________\n  Approved raw and aggregate deletion dates and evidence  ____________________",
    ...reviewers,
    stressorReviewSection(),
  ].join("\n\n");

  return new Response(`${brief}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="rsu-launch-review-revision-${revision}.txt"`,
      "Cache-Control": "private, no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
