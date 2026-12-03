# SWEEP Care AI implementation plan

- **Reviewed:** 1 December 2026
- **Purpose:** Assess the repository against the pilot specification and define the remaining design and build work.
- **Pilot scope:** Proposed anonymous adult staff wellbeing pilot at Rivers State University (RSU).

## Goal checklist

Check an item when its evidence is verified. Items marked **In progress** are under implementation or verification. Items marked **RSU decision** need institutional input before the dependent work can be released. Update this checklist after each build increment.

### Phase 0 · Decisions and service design

- [x] Record the selected build settings for the shared anonymous link, directory-only support, subgroup reporting, the 15-submission minimum, and proposed collection and retention windows. [Decision register](./docs/RSU_PILOT_PHASE0.md#decision-register)
- [x] Assemble the faculty and department list from RSU's website and identify discrepancies for confirmation. [Faculty and department list](./docs/RSU_FACULTY_DEPARTMENT_LIST.md)
- [x] Record that the Vice-Chancellor will appoint the two instrument reviewers and that the existing Vercel setup will enter privacy review. [Decision register](./docs/RSU_PILOT_PHASE0.md#decision-register) · [Hosting assessment](./docs/RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link)
- [ ] **RSU decision** Confirm eligible staff, faculty and department mappings, staff classifications, collection dates, and the named institutional reviewers and approver.
- [ ] **RSU decision** Approve the exact English WHO-5 wording, rights and attribution, scoring and missingness rules, and feedback. Approve the separate workplace stressor questions.
- [x] Prepare 30 workplace stressor topics for review and verify conditional impact, separate valid submission bases and disclosure for small groups with synthetic data. [Stressor review draft](./docs/RSU_PILOT_PHASE0.md#workplace-stressor-review-draft)
- [ ] **RSU decision** Approve the proposed host boundary and privacy notice. Confirm telemetry and backup retention, deletion evidence, and the authorized report audience. [Hosting metadata review](./docs/RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link)

### Phase 1 · Anonymous campaign and assessment

- [x] Verify administrator drafts, immutable review copies, and a consent and decline rehearsal tied to the selected revision.
- [x] Verify structured answer validation and rehearse atomic retry, conflict, rollback, and closure behavior in isolated PostgreSQL. [Intake and retry design](./docs/RSU_PILOT_PHASE0.md#shared-link-survey-implementation-contract)
- [x] Verify the private synthetic questionnaire and feedback in the browser, including conditional questions, skipping, reset, narrow-screen layout and support navigation without survey data. [Rehearsal design](./docs/RSU_PILOT_PHASE0.md#shared-link-survey-implementation-contract) · [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46958009469)
- [x] Verify anonymous intake and protected retry receipts against the isolated Postgres transaction. Same-answer retries create one answer, changes conflict, and closure blocks further intake. [Intake and retry design](./docs/RSU_PILOT_PHASE0.md#retry-receipt-design-for-review) · [Integration verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46960874085)
- [ ] Build the approved campaign publication and closure controls, shared participant route, and isolated answer and retry storage.
- [ ] Connect the approved questionnaire and stressor bank, deterministic scoring, and session-only feedback. Verify decline, skip, retry, and closure on the intended host.

### Phase 2 · Support directory and Wellbeing Guide

- [x] Verify member and guest directory access, public listing approval and withdrawal, and the support link in the participant rehearsal.
- [ ] **RSU decision** Verify service contacts, hours, eligibility, and accessibility, then approve the exact public listings. [Directory review](./docs/RSU_SUPPORT_DIRECTORY_REVIEW.md)
- [x] Prepare three cited starter Guide drafts. Verify in the isolated app that a draft appears in search only after approval, links to the original source, and is omitted from new searches after withdrawal. [Starter source review](./docs/RSU_PILOT_PHASE0.md#starter-wellbeing-guide-source-review) · [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46908299820)
- [ ] **RSU decision** Confirm the Guide content owner, approve exact starter answers and review dates, and supply the staff policies and service wording for institutional questions. Then add approved entries and verify them on the intended host.

### Phase 3 · Protected reporting and action planning

- [x] Verify subgroup suppression, distinct valid bases for exposure and impact, and disclosure checks across the closed-wave candidate tables.
- [x] Verify the private snapshot reader, independent privacy and methods decisions, audited access, and Vice-Chancellor sign-off in isolated Supabase. [Verified sign-off workflow](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46898911811)
- [x] Validate action drafts against a released finding and an eligible owner, including budget, target, milestones, and review date.
- [x] Verify follow-up comparison rules with synthetic released findings. Check the exact reviewed pair, comparable measures and populations, and each wave's valid submission count. [Action outcome rules](./docs/RSU_PILOT_PHASE0.md#action-planning-from-a-released-finding)
- [x] Generate a report snapshot from synthetic closed-wave submissions and verify its saved totals, withheld cells, and reviewer-to-sponsor handoff in the browser. [Snapshot journey](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46904778849/attempts/2)
- [x] Verify private storage of action drafts, budgets and milestones with synthetic releases. Check the planner, owner and sponsor permissions, and verify that the sponsor decision and audit record survive retries. [Isolated database run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47010501745)
- [x] Verify that the assigned owner can start delivery after sponsor approval, record each milestone once and close the action with the final spend. Preserve the original budget and verify that removing report access blocks delivery writes. [Isolated delivery run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47011047144)
- [x] Verify the two independent decisions on the exact follow-up pair for a completed action. Withhold the outcome when approval or access is missing and preserve each wave's valid base in the authorized result. [Isolated follow-up run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47012339343)
- [x] Verify through Reports that planners draft from a released finding, the Vice-Chancellor decides, and the owner records milestones and spend. Verify denial before release, without audience access, and after access is withdrawn. [Action workspace journey](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47014306452)
- [x] Verify that two reviewers can open the same pair, save separately and give the owner the approved outcome with both valid counts. Verify that withdrawing follow-up report access hides the result. [Follow-up browser journey](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47015878541)
- [x] Verify restricted distribution against a synthetic signed snapshot and its exact reviewed audience. Confirm that withheld cells cannot become action findings, and withdrawal removes report and action access. [Isolated distribution run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47053346011)
- [x] Verify that an expired release closes report access and the corresponding action and follow-up paths, including reviewer decisions and owner writes. Confirm withdrawal removes expired grants. [Isolated expiry run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47054268799)
- [x] Verify that an authorized reader can open a released report in the browser with suppressed cells still withheld. Verify that other administrators cannot read it and withdrawal removes it from the list and direct route. [Released report journey](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47055382473)
- [ ] **In progress** Verify the release review screens, then connect the authorized closed-wave source and manifest preparation. Configure RSU-approved assignments and audience, and verify retention and deletion evidence.
- [ ] Connect authorized report releases to the action workspace and verify scheduling of approved follow-up windows. [Action plan design](./docs/RSU_PILOT_PHASE0.md#action-planning-from-a-released-finding)

### Phase 4 · Pilot readiness and release

- [x] Deploy the pilot administration foundation to Vercel and verify the initial production database migrations. [Production rollout record](./docs/RSU_PILOT_READINESS.md#pilot-administration-production-rollout) · [Live Vercel URL](https://sweep-care-ai.vercel.app)
- [x] Verify the private readiness panel against a saved revision and current public support directory.
- [x] Verify the browser cookie boundary in isolated Chromium. The signed-in session cookie reaches a public path on the app hostname and stays off a different hostname. Review a dedicated survey hostname before launch. [Hosting assessment](./docs/RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link) · [Browser comparison](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47002822950)
- [x] Verify the standalone, read-only rehearsal in isolated Chromium. The separate hostname receives no staff session cookie, sets no cookie and exposes no sign-in or submission route. [Hosting assessment](./docs/RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link) · [Isolation checks](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47004352290)
- [x] Verify the closed rehearsal over HTTPS on a separate, protected Vercel Preview. Check access protection, response headers, crawler directives and submission rejection. [Preview verification](./docs/RSU_PILOT_READINESS.md#protected-vercel-rehearsal)
- [x] Verify that an administrator can download the draft launch review for the exact saved revision, with current directory status and spaces for sign-offs. Verify that signed-out and other-organization requests cannot retrieve it. [Release worksheet](./docs/RSU_PILOT_READINESS.md#release-record) · [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46962572487)
- [x] Verify that saving a second pilot review copy opens the saved revision, preserves the first copy and rejects cross-origin and unauthorized submissions. The full isolated browser and database suite passed. [Verification run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46904778849/attempts/2)
- [ ] Rehearse the complete survey on the intended host with synthetic data. Verify accessibility, privacy and retention, support navigation, reporting, monitoring, and pause and recovery procedures. [Release runbook](./docs/RSU_PILOT_READINESS.md)
- [ ] **RSU decision** Obtain the signed readiness record and Vice-Chancellor authorization before opening the pilot to staff.

### Later releases

- [ ] Phase 5 · Multi-sector expansion. Confirm the access, consent, safeguarding, and content rules for each audience. [Phase 5 plan](#phase-5--multi-sector-expansion)
- [ ] Phase 6 · National survey and publication. Approve the statistical and fieldwork protocol before building offline collection, reproducible estimates, and publication controls. [Phase 6 plan](#phase-6--national-survey-and-publication-workflows)

## Executive summary

The repository is a working, deployed foundation for authenticated adult check-ins, tenant-scoped workflows, professional support cases, trainer sessions and reviewed-resource navigation. It is not yet the anonymous RSU staff-pilot product described in the developer specification. The largest gaps are anonymity-preserving campaign delivery, privacy-safe population reporting, the RSU instrument and stressor bank, a launch-ready support directory and response operation, programme action tracking, and a pilot-specific administrator and participant experience.

Treat [SweepCare_AI_Developer_Specification.docx](./SweepCare_AI_Developer_Specification.docx) as the scope and acceptance reference for the proposed RSU pilot. The existing [PRD.md](./PRD.md) remains the platform-wide requirements and safety baseline. The repository's source-of-truth hierarchy in [GEMINI.md](./GEMINI.md) places the PRD above technical specifications; therefore any conflict below needs an explicit product decision recorded in an approved decision record and reconciled with the PRD before implementation. This plan does not silently change either document's requirements.

The sequence is decision and service design first, then the anonymous assessment and support separation, then protected reporting and action planning, followed by operational readiness and a controlled adult pilot. Multi-sector expansion and national survey methodology are later releases.

## Execution status

| Phase | Status | Evidence / next gate |
| --- | --- | --- |
| 0 — Decisions and service design | The shared link, directory-only support, subgroup reporting, 15-submission minimum, English WHO-5 review, collection and retention settings are recorded. The workplace stressor draft is ready for reviewer selection. | [Approved build settings](./docs/RSU_PILOT_PHASE0.md#approved-build-settings), [RSU website faculty and department list](./docs/RSU_FACULTY_DEPARTMENT_LIST.md). Institutional structure, instrument use, notice and release sign-offs remain pending. |
| 1 — Anonymous campaign and assessment | Organization administrators can draft the proposed window and notice, then rehearse consent, sample questions and feedback against an exact saved revision. The intake boundary checks request size, consent, questionnaire versions and structured answers. | [Implementation contract](./docs/RSU_PILOT_PHASE0.md#shared-link-survey-implementation-contract). The public route and atomic receipt and answer storage require the approved campaign, telemetry and instrument decisions. |
| 2 — Support workflow and Wellbeing Guide | The participant rehearsal links to the guest directory when a current listing has public approval. The reviewer form includes three editable RSU starter drafts with citations. | [Support directory review](./docs/RSU_SUPPORT_DIRECTORY_REVIEW.md) and [Guide content review](./docs/RSU_PILOT_PHASE0.md#starter-wellbeing-guide-source-review). Current service details, public listing approval and editorial sign-off remain pending. |
| 3 — Protected reporting and action planning | The closed-wave writer saves disclosure-checked snapshots. The private Reports workspace supports disclosure and VC decisions. Browser checks verify drafting, approval, delivery, spend and joint follow-up review using synthetic releases. | [Release contract](./docs/RSU_PILOT_PHASE0.md#subgroup-reporting-release-contract). The authorized live data source and worker grant, institutional assignments, report distribution and follow-up scheduling remain open. |
| 4 — RSU pilot readiness and release | The private readiness panel checks the selected review copy and shows current public support availability. Administrators can download a draft launch review for that revision. | [RSU pilot release runbook](./docs/RSU_PILOT_READINESS.md). Institutional sign-offs and shared-link launch rehearsal remain pending. |
| 5 — Multi-sector expansion | Not started. | Requires sector-specific policy and content review. |
| 6 — National survey and publication | Not started. | Requires an approved statistical protocol and fieldwork controls. |

### Verification evidence recorded so far

- Vercel promoted `7357460` on 2 December 2026 after all four pilot administration and guest directory migrations were applied and verified in live Supabase. Both production domains point to the same ready build. See the [production rollout record](./docs/RSU_PILOT_READINESS.md#pilot-administration-production-rollout).
- For `d5aac9b`, GitHub replayed the notice migration and passed the transactional database checks and all 12 browser journeys. The browser reopened an earlier review copy and confirmed it retained the original eligibility and notice after the live draft was edited. [Isolated workflow](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46828351025).
- For `438326e`, GitHub replayed the review-copy migration and passed the transactional database checks and 12 browser journeys. The new checks cover stale copy requests, duplicate prevention, immutable history, restricted access and opening the exact saved revision. [Isolated workflow](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46700322921).
- GitHub replayed the pilot draft migration and passed the transactional database checks and all 12 browser journeys for `22db261`. The draft coverage checks organization access, the proposed closing date, stale edits, audit records and separation from published campaigns. [Isolated workflow](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46698394172).
- The RSU count candidate checks each metric's valid submissions against the configured minimum and considers the other candidate counts in the wave. Synthetic tests cover faculty fallback, unclassified submissions, department and staff-category intersections, missing metric responses and overlapping metric bases. Each candidate still requires disclosure review before any report release.
- `node_modules\\.bin\\tsc.cmd --noEmit`: passed after the Next.js build generated route types.
- `npm test`: 30 test files and 142 tests passed.
- `npm run build`: passed; the new `/admin/support-directory` and `/support/directory` routes are included.
- Check-in submission and draft API responses now set `Cache-Control: private, no-store, max-age=0` through `src/lib/http/private-response.ts`.
- Confidential care API responses use the same private cache policy. Unexpected care failures return a generic message and log a fixed event without raw database error details.
- Check-in and draft answer maps now enforce the publisher’s 50-question maximum and cap question IDs at 128 characters before database work.
- Support-directory empty states and assistant refusal copy no longer imply that an unconfigured/staffed organization team is available; local support is described as an unverified option.
- Signed-in check-ins and guide conversations link to the relevant organization's support directory. The general directory link asks people with several memberships to choose an organization before showing listings.
- Guide-resource authenticated reads now use column grants that omit internal `approved_by`; the SQL integration script asserts that a participant cannot select that reviewer UUID.
- Guide reviewers can withdraw an entry from participant retrieval before its review date. Tenant and role policies preserve the original for reviewers and record the withdrawal in the private audit log. The isolated suites cover reviewer authorization, the unchanged source record, audit evidence and participant retrieval before and after withdrawal.
- GitHub replayed the migrations and passed the transactional database checks and all 10 browser journeys for `ae9651e`. This includes the guide withdrawal journey and draft and submission cache checks. The [isolated workflow](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46662621254) uses synthetic records in a disposable Supabase stack.
- `git diff --check`: no whitespace errors; Git reports only line-ending normalization notices.
- A repository-grounded threat model was added at [SWEEP Care AI-threat-model.md](./SWEEP%20Care%20AI-threat-model.md). It is conditional on documented deployment assumptions; live provider configuration/logging and the unanswered deployment-scope question remain unverified.
- The three guide and directory migrations were applied to the linked live SWEEP database on 1 December 2026 with the user's approval. A separate live query confirmed all three migration versions, forced row level security on both tables, the withdrawal policies and restricted reviewer identity reads. The directory contained zero records. See the [database rollout record](./docs/RSU_PILOT_READINESS.md#guide-and-directory-database-rollout).

Phase 2 includes the [reviewer screen](./src/app/admin/support-directory/page.tsx), [member directory](./src/app/support/directory/page.tsx), and [guest directory](./src/app/support/public/%5BdirectoryId%5D/page.tsx). The directory code and schema are live. Verified RSU listings and approval for public display remain pending. GitHub's [isolated database and browser workflow](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46702992487) passed for the guest directory in `14fca5f`.

## Scope and authority

The uploaded developer specification describes three releases:

1. An RSU adult staff pilot with anonymous participation, private in-session feedback, a separate voluntary support request, stressor reporting, a reviewed starter guide, protected group reporting and follow-up actions.
2. Multi-sector expansion for students, trainers and industry, with confidential supported workflows, localization and growth toward 500 reviewed guide answers.
3. A national survey workflow with offline collection, sampling methods, weighting, uncertainty, geographic disclosure controls and publication review.

For the first release, build only for adults and only after the institution confirms ownership, support staffing, approved content, instrument rights, privacy settings and reporting rules. The proposed RSU pilot and release order in the specification are not evidence of institutional approval.

The specification is not a full technical blueprint: its “Engineering requirements” heading has no body content. Use the current Next.js/TypeScript/Supabase architecture unless a separately approved architecture decision changes it. Do not introduce the alternate services, queues or vector database proposed in the older phased roadmap without a product and engineering decision.

## Current implementation assessment

This assessment uses the repository and its dated delivery notes. The latest completion report is dated 20 October 2026; production settings and live service behavior were not independently rechecked for this assessment.

| Area | Evidence in the repository | Gap against the pilot specification |
| --- | --- | --- |
| Platform foundation | Supabase migrations create `sweep_` tables with forced RLS, tenant and membership checks, immutable submissions and audit controls. Authenticated onboarding, invitations, role management, consent and campaign publishing are described in `docs/COMPLETION_PLAN.md`. | The platform foundation is useful, but the current assessment flow is identified and tied to authenticated members. An anonymous mode needs a separate threat model, data model and database-level access design. |
| Assessments | The admin builder publishes organization-authored numeric assessments. Campaign and draft/submission workflows are persisted. The UI calls these identified campaigns. | No RSU staff baseline instrument, WHO-5 configuration, licensed wording/translation review, separate exposure and impact stressor items, item-level skip rules or anonymous participant journey is evidenced. |
| Anonymity and support | The current release supports identified participants and separate authenticated professional case/referral workflows. The completion report explicitly lists anonymous submission as not implemented. | Survey answers, one-response credentials, invitation denominators, logs and optional support requests must not create an identity link that contradicts the privacy promise. An identifiable support request needs a distinct, explicit opt-in flow. |
| Population reporting | A deterministic in-memory K-suppression engine exists at `src/domain/analytics/privacy-engine.ts`. | `/reports` explicitly says no verified population report is connected. The current helper only suppresses a single cohort below a threshold; it does not establish complete filter, secondary-suppression, differencing, export or anonymous-wave protections. |
| Scoring and outcomes | A deterministic custom scoring engine and in-memory pre/post outcome engine exist. Persistent custom check-ins use stored scoring definitions. | The pilot's instrument-specific scoring, missingness handling, valid bases, respondent-composition changes and comparable-wave methodology need approval and persisted reporting. Do not apply the custom score to WHO-5 or use a score alone to trigger a crisis classification. |
| Wellbeing Guide | Resource administration and tenant-scoped retrieval/navigation exist. The completion report says the assistant is retrieval-only, no external model is connected and no approved content corpus is supplied. | Build the RSU starter knowledge base and verified service directory. Add editorial review, audience/language/jurisdiction metadata, review dates, expiry, search aliases, source links, urgent-help handoff and evaluation. A 500-answer corpus is a later content target, not an initial engineering fixture. |
| Support operations | Persisted case/referral workflows, restricted staff access and audit behavior are implemented and tested per the completion report. | The pilot needs named primary and backup responders, hours, due-time rules, escalation ownership, after-hours behavior and tested queue coverage. Anonymous responses must not silently create identifiable cases. |
| Programmes and action | Trainer sessions and attendance workflows are persisted. Isolated RSU tests verify draft, budget, sponsor decision, delivery, spend and the approved comparison of synthetic findings. | Connect authorized RSU report releases to the action workspace and verify the full user workflow. |
| UI and localization | Responsive Next.js screens, English/French/Spanish interface strings and several participant workflows exist. | The RSU VC approval, campaign setup, privacy preview, share/QR distribution, participant anonymous flow, group insights and action-plan experience need design and implementation. UI translation does not equal validated instrument translation. |
| National fieldwork | No end-to-end national survey implementation is evidenced. | Sampling frames, selection, strata/clusters, weighting, nonresponse, uncertainty, offline capture/sync, assisted participation and publication review are a separate release. |

The existing `docs/PHASED_IMPLEMENTATION_PLAN.md` describes a broad PRD roadmap and labels later capabilities complete, while the newer completion report says population reporting is unavailable and several domain engines remain in-memory. Use the completion report and current persisted routes/migrations for delivered-state claims. Reconcile or date-stamp older status statements as part of documentation cleanup; do not use roadmap labels as release evidence.

## Decisions required before pilot build

Resolve and record these decisions before designing storage or publishing pilot copy:

| Decision | Why it blocks implementation | Safe planning assumption until resolved |
| --- | --- | --- |
| Anonymous model and promise | The proposed open link, one-response controls, eligibility checks, invitation denominator and answer storage can create linkable metadata. | Anonymous survey answers are unlinked from identity. If eligibility or repeat prevention needs a credential, independently review the credential service, logs, timestamps, IP/device metadata, support flow and administrator visibility against the stated promise. |
| Personal feedback versus anonymity | The spec promises private feedback while anonymous participation prevents personal history and later retrieval. | Show feedback only in the active session; do not persist it to an account. Keep longitudinal personal feedback off unless the participant separately chooses an approved identified workflow. |
| Survey consent, notice and withdrawal | Consent must explain what is and is not anonymous, who can view aggregates, retention, optional text, support limits and withdrawal limitations after anonymous submission. | No collection until the participant notice and consent/decline path are approved. Do not imply that an already unlinked anonymous response can be retrieved or withdrawn. |
| WHO-5 rights, language and scoring | Use requires approved wording, population suitability, rights/attribution review and a versioned scoring implementation. Its official two-week recall and six-point response scale must not be changed by the app. | Do not ship WHO-5 content or interpretation until the owner and qualified reviewer approve the exact instrument version and use. Keep custom stressor items distinct from validated instrument items. |
| Interpretation and escalation | Wellbeing feedback and referral copy can be mistaken for diagnosis or emergency monitoring. | No diagnostic labels, score-only crisis flags or unstaffed alert promises. Publish only verified local support information and state staffed hours and response expectations. |
| Reporting disclosure rules | Small-cell suppression alone does not prevent reconstruction across complementary filters, waves, totals and exports. | Keep reporting disabled until a privacy officer approves the threshold, secondary suppression, minimum bases, filters, release policy and tests. Do not reuse an unapproved K value as a product decision. |
| Eligible population and invitation denominator | A reliable denominator is needed for response coverage; identifying invitation data must stay separated from anonymous answers. | Report a denominator only when it is verified and cannot be joined to answers. Otherwise label coverage unavailable and report response counts only under the approved disclosure policy. |
| Human operating model | Optional support requests and urgent disclosures need an actionable, monitored response. | Do not enable urgent escalation until primary/backup ownership, operating hours, route, response SLA and rehearsal are confirmed. |
| Institutional approvals | Pilot timing, eligible staff groups, language and owners are proposed, not confirmed. | Treat the RSU pilot as proposed. Obtain institutional approval before production campaign setup or invitation. |

## Delivery plan

### Phase 0 — Confirm decisions and service design

**Design work**

- Confirm sponsor, pilot population, staff categories, language, recruitment and closure dates, response expectations and release owner.
- Map information flows for anonymous answers, optional credentials, private feedback, support requests, staff cases, audit data and reporting. Produce a privacy threat model and a plain-language participant promise.
- Define the participant journey: campaign landing, consent/privacy notice, support available before participation, assessment, pause/skip behavior, private feedback, optional support request and post-close access.
- Define the VC/delegate journey: campaign draft, audience and instrument, dates, privacy mode, support readiness, preview of participant content, approval, distribution, closure, report and follow-up actions.
- Specify role/permission matrix, field-level data classification, retention and deletion rules, accessibility states, error states, low-bandwidth behavior and event/audit logging.
- Review WHO-5 use, rights, wording and any approved language with qualified reviewers. Review all RSU policies and support listings for reproduction rights and accuracy.

**Build preparation**

- Write decision records for each item above and map approved decisions into PRD amendments or approved pilot requirements.
- Draw the target logical data flow and trust boundaries. Decide whether anonymity can be supported safely within the existing Supabase project and schemas before any migration is designed.
- Create a release acceptance matrix that maps each pilot requirement to an owner, screen/API/database component and verification evidence.

**Exit gate:** institutional owner, privacy promise, anonymity model, instrument approval, support operation and disclosure rules are documented. No unresolved decision is silently converted into application behavior.

### Phase 1 — Anonymous campaign and participant assessment

- Add an explicit campaign privacy mode and lifecycle for Draft, In review, Published, Closed and Archived. Require an authorized VC/sponsor approval after a delegate prepares the campaign.
- Design separate storage and permissions for campaign eligibility/distribution credentials versus answer records. Prove that normal database queries, audit events, email links, application logs, analytics and support workflows cannot join an anonymous answer to a staff identity.
- Implement mobile-first accessible campaign landing and check-in, including privacy mode before start, readable completion estimate, skip/prefer-not-to-answer behavior, pause/save status, failure recovery, and support link before and after submission.
- Add repeat-safe submission handling, immutable instrument versions, and one-response controls only in a way consistent with the approved anonymity promise. If no safe implementation satisfies both requirements, expose the conflict to the sponsor rather than weakening the promise.
- Configure the approved wellbeing instrument as a versioned instrument with exact official text, response labels, recall period, scoring and missing-data rules. Keep local stressor content in a separate module and version.
- Build the stressor bank with separately calculated exposure and impact denominators, conditional impact follow-ups, “Not applicable” and “Prefer not to answer” states, optional change choices and guarded optional comments.
- Calculate scores in deterministic code. Present only approved, non-diagnostic private feedback; do not infer diagnosis or emergency status from an aggregate score.

**Exit gate:** approved consent and privacy copy matches real data paths; anonymous and repeat-safe submission is verified against logs and database access; version immutability and participant failure states are demonstrated.

### Phase 2 — Support workflow and Wellbeing Guide

- Launch the verified service directory as an information path separate from anonymous survey answers. Participants decide whether to contact a service directly. The optional identified support form is deferred by 3A.
- Configure the RSU service directory with eligibility, coverage, hours, contact method, languages, accessibility, cost where known, source and last-verified date. Expired/unverified listings cannot be used for urgent routing.
- Rehearse directory visibility, public viewing approval, current hours and withdrawal. Named responders, platform triage and escalation rehearsal apply if a staffed request workflow is approved later.
- Seed a small RSU starter set of reviewed answers and policies, tagged by audience, jurisdiction, language, source, version, owner and review/expiry date. Add variant queries and exact citations.
- Extend the existing retrieval-first assistant to search approved content by phrasing, cite only verified entries, refuse unsupported or expired content and offer the right human contact. It receives no default access to survey answers or clinical records. External generative synthesis remains disabled unless separately approved and passes the AI governance/evaluation gate.

**Exit gate:** the directory exposes only approved, current entries and has a safe unavailable state. The guide and directory have no survey-answer access, and the survey carries no attempt information when participants open the directory.

### Phase 3 — Protected reporting and action planning

- Implement a persisted reporting pipeline for response counts, approved response coverage, valid score distributions, missingness, stressor exposure/impact, support barriers and comparable survey waves.
- Validate response quality and composition before comparing waves. Clearly show bases, missingness, eligibility changes and method limitations. Keep weighted estimates out of the RSU pilot unless a separate sampling design is approved.
- Build privacy controls across every view, filter, cross-tab, total, map, export and repeated query. Include complementary/secondary suppression and anti-differencing controls. Hide free-text excerpts until an approved disclosure/sanitization workflow exists.
- Connect the reports UI only to verified persisted aggregates. Keep it unavailable if a report fails its validation or privacy gates; never substitute sample data.
- Implement an action plan linked to a finding and evidence reference, affected group, proposed change, accountable owner, budget, sponsor approval, milestones, baseline, target, review date and outcome. Use separate owners for distinct pressures where appropriate.
- Keep programme suggestions grounded in approved sources and in Draft until qualified human review. Track delivery and follow-up data. Report observed changes with non-causal language unless an approved evaluation design supports a stronger claim.

**Exit gate:** report outputs reproduce from persisted source data, pass privacy review over filter/export combinations, and can be audited; actions have human ownership and review dates; reports do not imply causality from simple pre/post differences.

### Phase 4 — RSU pilot readiness and release

- Complete UI design review with sponsor, privacy officer, support team and representative adult staff. Verify WCAG 2.2 AA keyboard, screen reader, contrast, focus and touch behavior on mobile and desktop.
- Confirm pilot configuration: eligible groups, invite/distribution method, dates, approved languages/instrument, support directory, staffing hours, reporting threshold, retention and release approval.
- Rehearse campaign publication/approval/closure, submission retry, duplicate submission, support request, urgent disclosure, unavailable responder, data export, failed notification and rollback/recovery procedures in a non-production environment.
- Complete migration replay, database-level tenant and role tests, anonymity/linkability review, disclosure tests, AI retrieval/refusal evaluations, and end-to-end journeys with synthetic data in an isolated test environment.
- Prepare a launch checklist and monitoring dashboard for submission failures, stuck support requests, notice delivery, data access and operational coverage. Confirm an owner and stop/pause procedure.
- Publish only after the institutional sponsor has approved the pilot and all readiness gates pass. The current deployment or preview status alone is not pilot approval.

**Exit gate:** signed pilot readiness record and demonstrated end-to-end workflows; any unmet gate leaves the affected capability disabled.

### Phase 5 — Multi-sector expansion

- Add student, training and industry modules only after the relevant audience, safeguarding, consent and content policies are reviewed.
- Add confidential identified support workflows as a separately labelled mode, with distinct notice and access rules from anonymous surveys.
- Expand localization with qualified human review of interface copy and instruments. Preserve original approved instrument versions; never imply that interface translation validates a measure.
- Grow the approved Wellbeing Guide toward the 500-entry target through content operations and review, not synthetic placeholder records.
- Add cohort training check-ins and session adjustment records with group-only reporting and private participant feedback.

**Exit gate:** each sector is independently approved for its age groups, language, assessment content, privacy promise and support capacity.

### Phase 6 — National survey and publication workflows

- Design citizen pulse and population survey as different collection modes with accurate respondent labels and data-use notices.
- Implement offline capture and synchronization only after device security, local encryption, queue retry, conflict handling, shared-device privacy and revocation behavior are approved.
- Implement methodological metadata for target population, sampling frame, selection, strata/clusters, weights, nonresponse and uncertainty. Show unweighted bases alongside weighted estimates.
- Restrict geographic detail according to disclosure risk; require methodological/privacy approval and reproducibility checks before publication.

**Exit gate:** approved statistical protocol, documented fieldwork and disclosure review, reproducible estimates and publication sign-off.

## Cross-cutting design and engineering requirements

- **Security and tenancy:** retain the reviewed `sweep_` schema and migration-only workflow unless an approved architecture record changes them. Enforce tenant/role boundaries in Postgres RLS and server authorization. Review views, functions, grants, audit payloads and anonymous routes for privilege bypass or identity linkage.
- **Data minimization:** keep identity, survey answers, support cases and aggregate reporting separated. Exclude raw sensitive answers and tokens from ordinary logs, notifications, analytics and error reports.
- **Accessibility and care:** show whether a campaign is anonymous or identified, explain who can see each data type, offer choice and pause/skip paths, use non-stigmatizing language and support a low-bandwidth mobile flow.
- **Reliability:** make publication, submission, request creation, notifications and synchronization safe to retry. Tell users when an action failed; never show success unless the operation succeeded.
- **AI governance:** approved knowledge only, citation validation, explicit refusal on missing evidence, prompt-injection defenses, provenance for generated artifacts, visible disclosure and qualified human approval. AI does not score assessments, diagnose, or autonomously route emergencies.
- **Assessment integrity:** preserve exact approved versions and scoring rules. Missing, skipped, inapplicable and invalid responses remain distinguishable. No proprietary norms, thresholds, or cutoffs are invented.
- **Evaluation:** use isolated synthetic data for tests. Do not run pilot or production survey data through development tests. Maintain explicit acceptance evidence for privacy, tenancy, scoring, safeguarding, consent, audit and UI workflows.

## Repository work map

Expected work areas (final names depend on approved data-flow design):

- `src/app/admin/` — campaign configuration, review/approval, privacy/support readiness checks and report/action administration.
- `src/app/check-in/` and `src/app/api/check-in/` — campaign mode, participant notice, anonymous submission and repeat-safe behavior.
- `src/app/reports/` — persisted privacy-protected reporting and unavailable/error states.
- `src/app/assistant/`, `src/app/api/assistant/`, `src/domain/ai/` — reviewed RSU guide retrieval, metadata, search variants, citations and refusal behavior.
- `src/domain/assessment/`, `src/domain/scoring/`, `src/domain/analytics/`, `src/domain/outcomes/` — versioned instruments, stressor responses, approved score calculation, protected aggregates and cautious comparisons.
- `src/domain/cases/`, `src/domain/safeguarding/`, `src/domain/notifications/` — separate voluntary support flow and staffed escalation operation.
- `src/domain/programme/`, `src/domain/outcomes/` — persistent action ownership, approval, delivery and follow-up.
- `src/domain/i18n/`, `src/app/globals.css`, `src/components/` — reviewed language, accessible interaction states and responsive pilot screens.
- `supabase/migrations/`, `supabase/tests/`, `tests/` — additive schema changes, RLS/grant/immutability/privacy verification and end-to-end flows after the data model is approved.
- `docs/` — decision records, data-flow/threat model, pilot runbook, content governance, release evidence and refreshed status documentation.

## Definition of done for the RSU pilot

- Sponsor, population, dates, instrument rights/wording, privacy mode, consent, support operation, retention and release approval are recorded.
- Participant and administrator designs are reviewed for accessibility, privacy clarity and failure/recovery states.
- Anonymous answers cannot be linked to identities by application/database roles, administrator views, audit records, logs, exports or support workflows under the approved threat model.
- Assessment versions and scoring are immutable, reproducible and appropriate to the approved instrument; no score alone creates a crisis event.
- Support remains voluntary and separate; urgent routes display only verified services and are enabled only when monitored.
- Reports use persisted data, disclose valid bases and limitations, prevent small-cell and differencing disclosure, and contain no raw sensitive answers.
- Action plans have accountable owners, approval, resources, milestones and review/outcome dates.
- AI Guide answers cite reviewed sources, refuses unsupported/expired material, and has no default access to assessment/case data.
- Database, application, accessibility and isolated end-to-end verification evidence is recorded; production publication follows explicit institutional release approval.

## Evidence and references

- Repository release status: [docs/COMPLETION_PLAN.md](./docs/COMPLETION_PLAN.md) (delivery notes last updated 20 October 2026).
- Platform requirements and authority: [PRD.md](./PRD.md), [GEMINI.md](./GEMINI.md).
- Prior broad roadmap: [docs/PHASED_IMPLEMENTATION_PLAN.md](./docs/PHASED_IMPLEMENTATION_PLAN.md) (reconcile dated status claims with persisted implementation evidence).
- Database baseline: `supabase/migrations/`; current report surface: `src/app/reports/page.tsx`; in-memory domain examples: `src/domain/analytics/privacy-engine.ts`, `src/domain/assessment/assessment-manager.ts`, `src/domain/outcomes/outcome-engine.ts`.
- The WHO-5 publication describes five statements about the past two weeks and a six-point response scale; exact wording, approved version, translation and scoring require review before use: [WHO-5 publication](https://www.who.int/publications/m/item/who-ucn-msd-mhe-2024.01).
- WHO's mental health at work guideline covers organizational interventions and worker/manager interventions: [WHO guidelines on mental health at work](https://www.who.int/publications/i/item/9789240053052).
- WHO mhGAP is guidance for non-specialist health workers and health planners/managers; it is an evidence source for qualified referral workflow design, not an automatic crisis classifier: [mhGAP guideline, third edition](https://www.who.int/publications/i/item/9789240084278).
