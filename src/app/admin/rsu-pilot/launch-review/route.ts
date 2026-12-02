import { privateNoStoreJson } from "@/lib/http/private-response";
import { tenantName, workspaceContext } from "@/lib/workspace";
import { pilotDraftRevisionInput } from "../draft-input";
import { readCurrentPublicDirectory } from "../public-directory";
import { readSavedRsuReviewCopy } from "../saved-review-copy";

const reviewSections = [
  ["Institutional sponsor and release operator", "Confirm the eligible adult staff groups, dates, distribution channel and named operator."],
  ["Privacy and security owners", "Confirm the notice, host and session boundary, permitted telemetry, retention and deletion evidence, and report audience."],
  ["Instrument and research methods reviewers", "Record the exact approved questionnaire and stressor versions, rights, scoring, missingness, feedback and reporting bases."],
  ["Support and safeguarding leads", "Approve the exact public listings, staff eligibility, service hours, access routes and coverage during the collection window."],
  ["Engineering and operations", "Record candidate build, migrations, isolated and host rehearsal results, monitoring, pause and recovery evidence."],
  ["Vice-Chancellor publication decision", "Record publication approval for this revision and the release candidate after the required reviews."],
] as const;

function savedText(text: string) {
  return (text.trim() ? text : "Missing from this saved revision.")
    .split(/\r\n?|\n/).map((line) => `  ${line}`).join("\n");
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
  const window = copy.opens_on && copy.closes_on
    ? `${copy.opens_on} up to the start of ${copy.closes_on} (West Africa Time)`
    : "Missing from this saved revision.";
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
    `Draft privacy notice\n${savedText(copy.privacy_notice)}`,
    `Public support directory\n  ${directoryText}`,
    "Release candidate\n  Commit and migration range  ____________________\n  Environment and host  ____________________\n  Instrument, notice and report policy versions  ____________________\n  Directory and retention evidence references  ____________________",
    ...reviewers,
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
