# RSU pilot Phase 0 design and decision register

- **Status:** Pilot direction recorded. Institutional approvals and remaining policy details are pending.
- **Date:** 1 December 2026
- **Applies to:** Proposed RSU adult staff pilot in `SweepCare_AI_Developer_Specification.docx`

## Purpose

The specification describes an anonymous adult staff survey, private feedback, a voluntary support form, protected group results and institution-owned follow-up actions. The user's pilot decision starts with a verified directory and defers the support form. The identified platform check-in remains a separate workflow.

The current PRD permits anonymous or identified campaigns but leaves the minimum reportable group size unresolved (TBD-PRIV-001). This proposal separates the anonymous pathway from the existing authenticated pathway. It does not treat anonymous answers as eligible for a participant account, case queue, or personal history.

## Current flow and required boundary

The identified flow uses a verified Supabase user, active membership, adult confirmation, consent, campaign access, scoring, and a submission row containing `participant_id`. Drafts also key on `participant_id`. The database rejects anonymous campaigns in `private.sweep_submit_checkin`.

The anonymous pilot uses a separately reviewed submission path and response store with no user ID, membership ID, invitation email or lookup key back to an individual. The verified service directory is a separate information path. Survey answers stay outside directory navigation and any existing case or support workflow.

```mermaid
flowchart TD
    Admin[Campaign author and VC approver] -->|approved configuration| Campaign[Published anonymous campaign]
    Staff[Adult staff member] -->|shared campaign link| Notice[Privacy notice and consent]
    Notice -->|consents| Survey[Anonymous survey]
    Survey -->|answers without identity fields| Intake[Constrained anonymous intake]
    Intake --> AnswerStore[(Separate answer store)]
    AnswerStore -->|validated aggregates only| Report[Disclosure reviewed group report]
    Notice -->|optional| Directory[Verified service directory]
    Survey -->|optional| Directory
    Admin -->|approved aggregate finding| Action[Owned and budgeted action plan]
    Report --> Action
```

The diagram is a proposed design boundary, not an approved implementation architecture. In particular, deployment logs, request metadata, rate limiting, one-response tokens, and any denominator source must be included in the anonymity review.

## Decision register

The user selected **1A, 2B and 3A** on 1 December 2026. These are product decisions for the pilot design. The required owners still sign off on the policy and release evidence listed below.

| ID | Decision | Recommended pilot default | Required owner(s) | Status |
| --- | --- | --- | --- | --- |
| D-01 | What does “anonymous” promise cover? | Use a dedicated survey-only hostname within the existing Vercel setup. Staff use one shared link without signing in or providing a staff roster. The Vice-Chancellor designates RSU's privacy or data protection lead to lead the review. RSU IT and security supply evidence on cookie isolation, provider logs, backups, retention and deletion. | RSU sponsor, privacy or data protection lead, RSU IT and security | Hosting approach, draft notice requirements and privacy review assignment approved. The named reviewer, exact hostname, review findings and final wording are pending. [Hosting assessment](./RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link) · [Draft notice](#draft-participant-notice-for-rsu-review) |
| D-02 | Who is eligible and how do they access the pilot? | Share one campaign link with adults currently employed directly by RSU in academic or non-academic roles, including full-time, part-time and fixed-term appointments. Staff with multiple RSU appointments use their primary assignment to select a faculty or department. Students, retirees without a current appointment and workers employed by outside agencies are outside the first wave. The link can be forwarded and does not verify eligibility. | RSU sponsor, privacy owner | Eligibility and primary assignment rule approved for the pilot design. The signed release record and Vice-Chancellor authorization are pending. |
| D-03 | What counts as a duplicate? | Count retries of the same submitted attempt once. A participant can start another attempt. Report counts as submissions rather than unique staff. | RSU sponsor, research/methods owner | 1A selected. |
| D-04 | Is personal feedback retained? | Show feedback in the active browser session. Keep it out of account history and public result retrieval. | RSU sponsor, privacy owner | 1A selected. Feedback interpretation awaits the instrument decision. |
| D-05 | How is help requested? | Offer a verified directory. A participant can contact the listed service directly. | RSU support lead, privacy owner | 3A selected. A staffed request form is deferred. |
| D-06 | Which measure and language ship? | Prepare the official English WHO-5 for formal review. Keep local stressors separate. | Qualified instrument reviewer, research methods reviewer, sponsor | Reviewer profiles and the scoring proposal are approved for formal review. Named appointments and formal decisions on wording, rights, feedback and scoring remain pending. [Reviewer profiles and scoring proposal](#who-5-instrument-review-handoff) |
| D-07 | What reporting minimum and dimensions are allowed? | Ask RSU Registry to verify the website-derived faculty and department mapping. Staff use their primary assignment and select one Central or non-faculty unit option if assigned outside faculties. Keep academic and non-academic status as a separate question and reporting view. Require at least 15 valid submissions per published subgroup and per metric, subject to disclosure review. | RSU Registry, privacy officer, research/methods owner | Organisational unit approach and reporting minimum approved. Registry verification of the exact mapping and disclosure review are pending. [Classification approach](./RSU_FACULTY_DEPARTMENT_LIST.md#approved-organisational-unit-approach) |
| D-08 | What denominator supports coverage? | Report approved counts of submissions. Coverage remains unavailable until reviewers approve a denominator and a method that accounts for possible repeat submissions. | RSU sponsor, research/methods owner | Pending. A staff count alone cannot establish a unique-person response rate. |
| D-09 | Who handles support and when? | Verify the RSU Medical Centre and the Guidance and Counselling Unit first. Ask each service owner to confirm adult staff eligibility, contact routes, hours, after-hours instructions and accessibility. Staff contact each service directly through the directory. | RSU support lead, safeguarding lead | First candidates approved for verification. Service details, named owners and approval of exact public listings are pending. [Directory review](./RSU_SUPPORT_DIRECTORY_REVIEW.md) |
| D-10 | What are collection, retention and closure dates? | Open on the first Monday after both Vice-Chancellor sign-off and a successful rehearsal on the intended host. Collect for 14 calendar days in West Africa Time through the second Sunday and send one general reminder at the midpoint. Retain raw answers for up to 90 days after closure and approved aggregates for 12 months. | RSU sponsor, privacy owner | Scheduling rule and retention caps approved. Record the exact dates before sending invitations. Deletion verification is pending. |
| D-11 | Is optional free text enabled? | Accept structured options only in this pilot. | RSU sponsor, privacy owner | 1A selected. |
| D-12 | Who approves launch and reports, and who receives the first report? | The Vice-Chancellor appoints a named Registry delegate as pilot release operator. The delegate prepares the campaign, gathers sign-offs, coordinates rehearsal with engineering and arranges invitations after the Vice-Chancellor authorizes opening. The Vice-Chancellor also approves report release after the privacy lead and appointed methods reviewer review the exact report and recipient list. Only the Vice-Chancellor and named RSU leaders responsible for acting on the findings can receive approved group results in the workspace. Keep aggregate report downloads disabled throughout the first wave. | RSU Vice-Chancellor, Registry delegate, privacy lead, methods reviewer, platform product owner | Release operator role, launch authority and first-wave audience policy approved. The named Registry appointment, readiness sign-off, named report recipients and exact release approvals are pending. |

### Approved build settings

The user approved these recommendations on 1 December 2026 for implementation. The dates, named reviewers, privacy notice, verified support listings and actual release remain subject to institutional approval.

| Area | Approved build setting |
| --- | --- |
| Audience and language | Use the approved staff eligibility and primary assignment rule in D-02. Start with the official English WHO-5 and English notices. Add a language when RSU confirms the need and a qualified reviewer approves the exact available version. |
| Instrument review | Use the October 2024 WHO-5 publication as the review candidate. The Vice-Chancellor will appoint a qualified wellbeing instrument reviewer and a research methods reviewer to check population fit, exact wording, missingness, scoring and non-diagnostic feedback. Have the product owner confirm usage rights and attribution for this deployment before reproducing any item text. [WHO-5 publication](https://www.who.int/publications/m/item/who-ucn-msd-mhe-2024.01) |
| Subgroup reporting | Require at least 15 valid submissions for every published subgroup and every metric. Fall back to the faculty aggregate when the full release can safely include it. Review totals, percentages, overlapping views and complementary suppression before publication. Keep faculty/department and staff category as separate views for the first wave. [ONS guidance on complementary suppression and differencing](https://www.ons.gov.uk/methodology/methodologytopicsandstatisticalconcepts/disclosurecontrol/policyonprotectingconfidentialityintablesofbirthanddeathstatistics) |
| Report approval | Apply the approved recipient and review policy in D-12. The workspace shows approved group results only to named recipients. Keep aggregate report downloads disabled throughout the first wave. |
| Collection | Use one shared link and the approved 14-day schedule in D-10. Record the exact dates in the release record before sending invitations. |
| Retention | Retain raw anonymous answers for up to 90 days after campaign closure for verification and corrections. Retain the approved disclosure-reviewed aggregates for 12 months for follow-up review. Verify deletion timing, backup expiry and telemetry retention before publishing the notice. |

### WHO-5 instrument review handoff

**Candidate for D-06:** WHO/UCN/MSD/MHE/2024.1, official English edition, published 2 October 2024. The instrument uses five items about the prior two weeks and six ordered response options scored 0–5. The official instructions sum all five values and multiply the total by four for a 0–100 score. The source includes interpretation commentary. [WHO publication](https://www.who.int/publications/m/item/who-ucn-msd-mhe-2024.01) · [Official English edition and scoring instructions](https://cdn.who.int/media/docs/default-source/mental-health/who-5_english-original4da539d6ed4b49389e3afe47cda2326a.pdf?download=true)

The approved proposal for formal review calculates a WHO-5 score only when all five items have valid answers. A valid zero counts as an answer. A skipped or declined item leaves the submission without a WHO-5 score. Count incomplete submissions separately where disclosure rules allow. Valid workplace answers may still contribute to their separate measures, using each measure's own eligibility rules. The appointed reviewers must approve the exact scoring, reporting bases and feedback before use.

| Reviewer | Decision or evidence to return |
| --- | --- |
| Wellbeing instrument reviewer | The Vice-Chancellor appoints a qualified wellbeing professional with experience evaluating assessment tools. Review the English WHO-5 for suitability for eligible adult RSU staff, exact wording, option labels, ordering and recall period. Review the participant feedback and identify the source reference for the approved configuration. |
| Research methods reviewer | The Vice-Chancellor appoints a separate reviewer with survey measurement experience. Assess the scoring and incomplete-response proposal, each measure's eligible responses and how to compare results across waves. |
| Wellbeing and privacy reviewers | Approve the exact private feedback, support directory wording, access to submitted rows and the notice that describes it. The approved pilot calls for non-diagnostic feedback and a support directory without automated triage. |
| Platform product owner or appointed rights reviewer | Record whether the intended hosted pilot fits the edition's CC BY-NC-SA 3.0 IGO terms, whether separate permission is needed, and the attribution approved for the interface. WHO provides a route for commercial use and rights enquiries. [WHO rights and licensing](https://www.who.int/copyright) |

For scoring verification after approval, compare complete input vectors against the official formula. Five zeros produce 0, five fives produce 100, and values of 0, 1, 2, 3 and 4 produce 40 on the percentage scale. Check skipped items against the approved missingness decision. Confirm that workplace stressor responses never enter the WHO-5 sum.

#### Prepare the exact questionnaire for registration

After the reviewers record their decisions, prepare a restricted JSON input for [the local questionnaire assembler](../scripts/prepare-rsu-staff-questionnaire.mjs). It uses the reviewer-supplied text and produces a version definition for technical verification. Keep the input and output with the restricted release materials.

| JSON field | Value from the review record |
| --- | --- |
| `edition`, `language` | `WHO/UCN/MSD/MHE/2024.1` and `en`. |
| `introduction`, `attribution` | Approved participant instructions, including the recall period, and the exact approved credit line. |
| `statements`, `responseLabelsHighestToLowest` | Five reviewed statements in their official order and six reviewed labels ordered from 5 to 0. |
| `feedback.interpretation`, `feedback.nextStep` | Exact approved private feedback and optional next step. |
| `workplace.version`, `workplace.topicCodes`, `workplace.includeChangePriority` | `rsu-workplace-stressors-draft-v2`, selected codes from the saved draft, and a Boolean for the change-priority item. A selected marking topic includes the duty branch. |
| `reviews.instrument`, `reviews.rights`, `reviews.methods`, `reviews.feedback`, `reviews.workplace` | Opaque reference IDs from the restricted sign-off record. Use identifiers without names, links, credentials or participant data. |
| `classification` | Supply after approval of the staff grouping. Include `review`, `facultyPrompt`, `departmentPrompt`, and `staffCategory` with `prompt`, `academicLabel` and `nonAcademicLabel`. `faculties` is an ordered list of `{code, label, departments}`. Each `departments` list contains `{code, label}` entries and can be empty. Use the codes and labels recorded in the reviewed mapping. |

Run `node scripts/prepare-rsu-staff-questionnaire.mjs <review-input.json>` with Node.js 24. The result contains the `definition` and `scoringRules` for the assessment version and `proposedWorkplaceMetrics` for the methods and disclosure reviewers. With a classification supplied, the definition includes optional faculty, department and staff category questions. The accompanying `reportClassification` contains the `faculties` and `classificationItems` fields for the exact wave policy. The assembler checks the input shape and deterministic score. The deployment operator must still verify the sign-offs, compare the artifact with the approved source and eligibility wording, and register the approved host tool with the digest of the final stored definition and scoring rules. The command makes no database changes.

After the operator registers the institutionally approved tool, run the command below from the authorized operations host. Supply `SWEEP_RSU_TOOL_REVIEW_DATABASE_URL` through the approved secret handling for an operations connection permitted to read the registration and its digest. Use the exact saved host revision, tool approval ID and assessment version ID listed on the release record. [Questionnaire command](../scripts/prepare-rsu-staff-questionnaire.mjs)

```text
node scripts/prepare-rsu-staff-questionnaire.mjs REVIEW_INPUT.json --verify-registration TENANT_UUID HOST_DRAFT_UUID HOST_REVISION TOOL_APPROVAL_UUID ASSESSMENT_VERSION_UUID
```

The read-only check compares the stored definition and scoring rules with the assembled review input, verifies the registration digest and tool status, and checks availability for the exact anonymous host review. If the matching tool is available and the saved review has no binding, bind it through the host review workspace and rerun to confirm `bound_to_review` is `true`. Attach the output to the restricted worksheet. A passing check verifies the database registration. The institution's signed decision remains the authority for wording, rights and participant use.

### Workplace stressor review draft

The English review bank contains 30 proposed topics for eligible adult RSU staff and one optional question on which workplace change to prioritize. It includes marking volume and turnaround as separate topics, alongside work demands, training, pay, schedules, management, safety, accessibility and selected pressures outside work. The local prompts use the pilot specification and occupational risk topics as references. [Exact draft prompts and response choices](../src/domain/assessment/rsu-workplace-stressor-draft.ts) · [WHO mental health at work](https://www.who.int/news-room/fact-sheets/detail/mental-health-at-work) · [HSE Management Standards](https://www.hse.gov.uk/stress/standards/overview.htm)

Each exposure question starts with “In the past four weeks, how often did you” and asks about one experience. Respondents can choose Never, Rarely, Sometimes, Often or Very often, or use the offered nonanswer controls. When an experience was reported, the optional impact question asks how much it affected the respondent’s wellbeing. Both questions are optional, and the survey accepts structured responses only. The stressor questions, impact responses and optional change choice are separate from the WHO-5 score.

Draft v2 starts with an optional question about marking or grading student work during the same four weeks. Yes opens the separate marking volume and turnaround questions for staff of any category. No, a skipped or declined response, and an omitted duty answer keep both branches closed. The duty question has no standalone report metric. The administrator's **Download draft launch review** includes the exact current draft wording, options, branch rules and bases for the appointed reviewers to record their decisions.

| Proposed report measure | Valid submission base | Proposed display categories |
| --- | --- | --- |
| Exposure frequency | Submissions with an answered exposure item. Marking items also require Yes to marking duty. A valid Never counts. | Never, Rarely or Sometimes, Often or Very often |
| Impact | Submissions reporting exposure with an answered impact item. Marking items also require Yes to marking duty. A valid Not at all counts. | Not at all, A little or Moderately, A lot or Extremely |

Omitted, skipped, inapplicable and declined responses stay outside the corresponding valid base. The existing disclosure checks apply to each base and proposed distribution, then RSU reviews the combined candidate for release. Review the change-priority measure separately before publishing any counts. Individual answers and selection histories are outside leadership reporting.

The appointed reviewers need to choose the exact first-wave questions, confirm the four-week recall period and response wording, and rehearse comprehension and completion time with eligible academic and non-academic staff. Include staff whose roles make marking, training or shift questions inapplicable. Check that marking volume and turnaround lead to distinct interpretations. Review the sensitive workplace items with the privacy and safeguarding leads and confirm the support route before activating them. Use a new version if the reviewed wording, options or reporting rules change.

## UX design outline

### Participant journey

1. Open a campaign link or code without requiring a participant account.
2. Read the purpose, eligibility, anonymity promise, data collected, who sees what, retention, limitations, support contacts and consent/decline options before starting.
3. Keep a visible “Get support” route before the first question and after completion/closure.
4. Complete the instrument and optional local stressor items with explicit skip, not-applicable and prefer-not-to-answer states. Use a short section count and progress label, autosave state only if the approved design can do so without creating a linkable draft, and a safe retry after failure.
5. Show private session feedback and interpretation limitations. Do not show personal history or imply monitoring.
6. Let the participant open the verified directory and choose whether to contact a service directly.

In the administration workspace, **Open participant rehearsal** shows the title, eligibility and privacy notice from an exact review copy. Administrators can try the consent and decline choices with keyboard focus moving to each outcome. The rehearsal keeps the current choice in memory and resets on reload. A copy with missing wording blocks practice consent. The questionnaire and live consent event will use the approved participant flow.

The rehearsal shows the current public support directory before consent and after either choice. The link opens a separate tab and uses only the directory's shared reference. Browser checks cover request method, referrer, URL, and preservation of the rehearsal state. The hosting review still needs to check which cookies and provider telemetry the eventual survey host receives.

### Draft participant notice for RSU review

The approved drafting requirements are to state that participation is voluntary and the survey asks for no name, staff number or sign-in. Explain who may access individual submissions, what group results RSU may share, and the approved retention periods of up to 90 days for raw responses after closure and 12 months for approved aggregates. Disclose any technical records that the privacy review confirms providers retain, including IP addresses or request logs where applicable.

The sponsor and privacy owner can use this wording to prepare the review copy. Resolve the bracketed fields and check the claims against the implemented intake, provider telemetry, data access and deletion procedures. Final wording is subject to RSU privacy review and must be recorded on the approved campaign copy before publication.

> RSU invites adults it currently employs directly in academic and non-academic roles, including full-time, part-time and fixed-term appointments, to take part in a voluntary wellbeing survey. Students, retirees without a current appointment and workers employed by outside agencies are outside this first wave. If you hold more than one RSU appointment, use your primary assignment when selecting your faculty or department. The survey helps the university understand workplace wellbeing and plan improvements.
>
> Everyone receives the same survey link. We do not ask for your name, staff number or sign-in. The survey asks about wellbeing and workplace conditions. It also asks which staff category and part of RSU you work in so we can see where support may be needed. [Confirm the fields, which questions can be skipped, and any hosting metadata collected and retained.]
>
> [Identify the roles allowed to handle individual submissions.] RSU leadership receives group results. Results for small groups are withheld where there is a risk someone could be identified. Your individual feedback is available only in your active survey session.
>
> If you decline or leave before submitting, [confirm what is cleared and what technical records may remain]. After submission we cannot retrieve your answers by name, so we cannot identify and remove your individual submission. We plan to keep raw responses for up to 90 days after the survey closes and approved group results for 12 months. [Confirm deletion and backup arrangements.]
>
> The survey does not monitor responses for urgent help. You can use the service directory whether or not you take part. Opening it does not send a request. [Add the verified directory and privacy enquiry routes.]

**Review checks**

- Compare every claim about sign-in, IP or request logs, storage, retries, session feedback and support navigation to the behavior of the deployed candidate.
- Confirm who can handle individual submissions and which approved aggregate report each role can see. Confirm that group reporting uses reviewed faculty and department categories.
- Record the approved notice revision, collection dates and service contacts in the release record. Test that the displayed notice and the accepted submission refer to the same approved revision.

### Administrator and sponsor journey

The organization administrator's draft screen is available at `/admin/rsu-pilot` after its migrations are applied. It saves the title, description, proposed opening date, participant eligibility text and draft privacy notice. The closing date is 14 calendar days later in West Africa Time. Each save advances the revision, and competing edits get a conflict message. **Save review copy** preserves the planning details and notice wording for authorized administrators to review by revision. On earlier copies the notice fields are empty. The eventual VC approval needs the remaining review evidence associated with the exact revision.

The **Before publication** panel checks the dates, eligibility wording and notice on the selected saved revision. It reads the current approved public directory separately, using the same database function as the guest view. A current listing is evidence of availability today. The support lead still confirms service coverage during collection. The institutional review list identifies approvals that must be obtained for publication.

1. Choose the adult staff pilot template and configure eligible population description, dates, languages, instrument version, support directory, privacy mode and reporting policy.
2. Prepare the campaign as a delegate; preview the participant notice, questions, private feedback, group report fields and QR/share screen.
3. Complete system readiness checks for the instrument, directory verification, privacy model, reporting policy, retention and owner assignments.
4. Route the draft to a named sponsor for approval. Publish only after all readiness checks pass.
5. Review validated group results with visible bases, missingness, coverage limitations, suppression explanations and method notes.
6. Create action records with finding/evidence, affected group, owner, budget, approval, milestones, baseline, target and review date.
7. Close the campaign and schedule follow-up only with an approved comparable measure and collection window.

### Visual and interaction requirements

- Make “Anonymous” or “Identified” visible before a participant starts and repeat it at the consent decision.
- Show the estimate from the exact approved tool before consent. Display values under a minute in seconds and round longer estimates up to whole minutes. Give the exact question count for a fixed questionnaire and explain when questions depend on answers.
- Use a calm, plain-language, mobile-first layout; use semantic form labels, fieldsets for response scales, visible keyboard focus, accessible status announcements, sufficient contrast and large touch targets.
- Pair any color state with a text label. Avoid alarming score colors or diagnostic framing.
- Provide sending, unavailable, submit-failed, retry and closed-campaign states. Keep unsent answers in the active tab and confirm submission only after successful intake.
- Do not use hidden attendance tracking, employee rankings or individual appraisal surfaces.

## Screen-level design specification

Use the existing visual foundation in `src/app/globals.css`: teal for primary actions, slate text, pale neutral page background, white rounded panels, visible borders and strong keyboard focus. Keep the current type scale and spacing rhythm, but avoid placing the participant disclosure in a tooltip; the privacy mode and summary must be visible without interaction. The copy below is draft UI language and must be reconciled with the approved notice before release.

| Screen | Layout and content | Main actions and states |
| --- | --- | --- |
| Campaign start | Narrow centered column; campaign title; prominent “Anonymous survey” or “Identified check-in” badge; purpose, eligibility, time estimate, notice summary, “Who can see what?” disclosure and support link. | Continue to consent; decline and exit; open support directory. Expired/closed campaign shows closure and support links without an enabled start action. |
| Consent and privacy | Plain-language summary first, expandable full notice, separate optional items, clear yes/no controls and a link back to support. Never preselect consent. | Continue only after required acknowledgement; decline ends the collection flow. Explain limits on withdrawal where unlinked anonymous submissions cannot be found after submission. |
| Assessment | Single-column question card with section label, progress text and optional progress bar; question and recall period; accessible fieldset/radio controls; visible “Prefer not to answer” and “Not applicable” where the item allows them. | Previous/Next; skip optional item; save/retry status if persistence is approved. Block next only for an explicitly required item. Confirm before leaving if locally stored work could be lost. |
| Submit and feedback | Show confirmation after the server accepts the attempt. Present approved feedback in DATA / CALCULATION / INTERPRETATION / NEXT STEP order. | Retry an uncertain send with the same attempt key. Offer the directory after submission. Clear temporary answer state when the participant finishes. |
| Support directory | Show only verified services separately from survey answers and feedback. Explain how to contact each service and when the service is available. | Open the directory from the start, feedback or closed screen without carrying the attempt key or answers. |
| Campaign setup | Admin wizard with persistent step list: Scope → Measure → Support → Privacy → Preview → Approval. Show readiness checklist and explain why each item is required. Keep draft fields separate from existing identified campaign creation until anonymous mode is implemented and reviewed. | Save draft, preview participant view, request approval. Publish is unavailable while a required decision or configuration is missing. No live send from a preview. |
| Sponsor preview and approval | Participant preview beside an admin summary of campaign dates, audience, instrument version, support coverage, privacy mode, report rules and distribution. Present a single explicit approval decision and named approver. | Return for edits or approve publication. Approval record includes actor, time and campaign version; editing after approval returns campaign to draft/review. |
| Group report | Start with response base and coverage status, then instrument results and exposure/impact blocks with separate valid bases and missingness; suppression notices occupy the cell location and explain which rule applies without revealing suppressed values. | Filters only from approved dimensions; no raw rows. Download/export remains disabled until the same disclosure rules are applied and independently checked on the exported file. |
| Action plan | Link each action to a selected report finding, its supporting base/method note and affected group. Provide fields for proposed change, owner, budget, sponsor approval, milestones, baseline, target and review date. | Save draft; route for approval; mark milestone complete with a timestamp and note; schedule follow-up measurement only against a reviewed comparable instrument. |
| Wellbeing Guide and directory | Search field with common phrasing suggestions; approved answer excerpt; source and review date; audience/language/jurisdiction tags; visible “contact a person” route. Directory listings show coverage, hours, eligibility, accessibility and verification date. | Cite approved sources. Expired/missing results show a safe no-answer state and human contact route; they never become urgent instructions automatically. |

### Responsive behavior

- At narrow widths, use a single content column, keep the privacy badge and support link above the first scroll, and place one primary action per step. Avoid side-by-side comparisons for participant flows.
- On admin screens, stack the wizard and readiness checklist on mobile. Do not require horizontal scrolling to compare approval or privacy settings.
- Report charts must also have a text summary and accessible data table; suppression must be represented in the table and export as well as visually.
- Keep navigation consistent with the signed-in shell for staff. Anonymous participant screens do not show member navigation, account history, staff links or tenant switch controls.

### Design handoff checklist

- Each screen has desktop and narrow-mobile layouts, content hierarchy, control labels, focus order, accessible names and empty/loading/error/closed states.
- Privacy disclosures remain visible at decision points and match the data model and server behavior.
- High-risk support language and any instrument wording are reviewed by the named human owners; designers do not invent clinical cutoffs or local helplines.
- Final copy is translated only after the English source is approved, then reviewed by qualified speakers; assessment instruments retain the exact approved language version.
- Developer handoff names each route, server action/API, schema field, permission, audit event and acceptance criterion; UI controls are not treated as access control.

## Candidate implementation architecture

This is the proposed boundary to validate in the threat model before migrations or routes are implemented:

- Retain the existing authenticated check-in API and `sweep_assessment_submissions` table for identified campaigns.
- For anonymous campaigns, use a separate response table or schema with only campaign/version references, response payload, deterministic score snapshot if approved, and submission timestamp. No `participant_id`, email, membership, case ID or reusable person-level token belongs in that answer record.
- Expose no direct anonymous table reads or writes through the Supabase Data API. Use a narrowly scoped server/database operation that validates campaign state, campaign mode, instrument version, answer schema and repeat-safe request key. Review any privileged database function and its grants, `search_path`, input validation and ownership carefully.
- Avoid storing respondent drafts server-side until the privacy review establishes whether draft recovery can satisfy the anonymity promise. An in-browser draft is a separate UX/storage decision because shared-device retention has privacy implications.
- Give the pilot a separate directory read path for entries explicitly approved for public viewing. Keep the signed-in directory and case workflow separate from anonymous survey traffic.
- Treat IP address, user-agent, request IDs, error tracing, cookies, analytics, QR referrers and support links as possible linkability channels. Review what the host and monitoring providers retain; minimize, redact or disclose these fields according to approved policy.
- Build aggregate reporting as a separate read path. Do not provide report users a raw-answer query or combine identity rosters with anonymous records. Apply approved primary/secondary suppression and query controls before dashboards and exports.
- Keep reporting disabled while threshold and allowed segmentation remain unresolved. A schema default is not sponsor approval.

### Shared-link survey implementation contract

This is a candidate interface for privacy and engineering review. It follows the 1A and 3A decisions and leaves policy values to the named owners.

| Step | Developer handoff | Evidence |
| --- | --- | --- |
| Start | Resolve a campaign by a shared opaque reference. Return only its public presentation, availability, approved notice, structured questionnaire version and directory link. Do not read the signed-in Supabase session on the public survey path. | The same shared link works in a fresh browser and a signed-in browser without creating an account, personalized campaign URL or identity-bearing event. |
| Consent | Present the approved notice and require an explicit choice before showing questions. Bind the submission to the approved notice and instrument versions. | Decline leaves no answer row. A changed or mismatched notice or instrument blocks the submit and prompts a fresh review. |
| Compose | Keep the attempt and draft in browser memory for the active session. Use a strict answer schema and explicit structured states for answered, skipped, not applicable and prefer not to answer where allowed. Apply the approved instrument and stressor rules separately. | Refresh or exit clears unsubmitted answers. Conceal private content when the browser retains a document for Back or Forward, then request a fresh page on return. Unknown item keys, invalid option codes and text fields fail validation. No answers appear in storage, navigation or unrelated requests. |
| Accept | Use one private database operation to check campaign state, validate the versions, and insert the answer and retry receipt atomically. Limit the receipt to the campaign and attempt. A repeated request with the same attempt and same payload acknowledges the prior write. A conflicting payload fails without replacing the answer. | Simultaneous retries produce one submission, a failed transaction leaves neither record, and an uncertain response can be retried without adding a row. A new attempt remains possible. Closing or pausing the campaign prevents new writes. |
| Feedback | Return approved feedback only with successful submission or its allowed retry. Bind it to the in-memory attempt and omit a public result lookup. The server can calculate it from the validated request instead of exposing a saved answer or sending an answer identifier. | The response uses private no-store caching. A browser that opens only the campaign link cannot recover anyone's feedback, even if the user has an existing account. |
| Directory | Link to an information page serving only current entries reviewed for public viewing. Keep source/contact links free of survey state and configure a no-referrer policy on the survey path. | Opening a listing sends no answer, score, attempt key, case data or survey identifier to a provider. Withdrawn listings disappear from the public path. Contacting a service is the participant's choice. |

Use a random attempt key for one in-memory attempt and keep it out of URLs, logs and reports. Review a campaign-scoped receipt with protected request comparison material and no identity foreign keys. The privacy owner must approve any retry retention, collection timestamp granularity and deletion schedule. Prefer the least precise timestamps that meet the verified retention and reporting needs. A separate host review must verify cookies, real request logging, proxy metadata and monitoring retention before the partner can approve the public notice.

The [structured answer validator](../src/domain/assessment/rsu-survey-submission.ts) checks decoded requests against the notice and questionnaire versions selected by the server. It requires explicit consent and a version-four attempt key. The questionnaire defines choice codes, selection limits, explicit nonanswers and conditions for follow-up items. An omitted optional answer remains absent. The validator orders accepted items and choices by the questionnaire and returns the attempt key separately from the answer data.

The private [question and feedback rehearsal](../src/app/admin/rsu-pilot/preview/question-rehearsal.tsx) opens from the consent preview for a saved review copy. It uses two fictional structured questions to exercise a conditional follow-up, the option to skip it, nonanswers and a count of answered practice questions. The same answer validator checks the recorded-answer shape locally. Practice selections stay in page memory. Finishing or reloading clears the rehearsal, and support opens separately without the selections or the review URL.

In **Campaign publication review**, open **Questionnaire and feedback preview** under **Reviewed instrument version**. It shows the exact attached anonymous questions and ordered options, including branches, offered nonanswers, and points and multiplier when private feedback is configured. The host can review the wording before submitting the notice. The appointed publication approver can review it after submission. A withdrawn or mismatched tool approval makes the preview unavailable. [Review screen](../src/app/wellbeing-check/drafts/publication/page.tsx) · [Database permissions](../supabase/migrations/20261205102000_host_questionnaire_preview.sql)

The anonymous route can return feedback from `anonymousQuestionnaire.presentation.feedback` on the approved assessment version. The version digest covers the measure label, item and option point mappings, whole-number multiplier, interpretation and optional next step. The `complete-sum-v1` method scores only its explicitly listed, single-choice items. If any listed question was left unanswered, the participant sees the number answered and the completion requirement in place of a score. Reviewers still need to approve the RSU item mapping, missing-data rule and exact feedback wording for the edition they will use. Verify the complete, incomplete and zero-score states with that edition before launch.

The [intake boundary](../src/lib/rsu-pilot/survey-intake.ts) limits streamed UTF-8 JSON before loading the campaign and returns private, no-store responses. The [shared collection migration](../supabase/migrations/20261203130849_host_shared_collection.sql) resolves a private, opaque reference to the approved notice and tool, checks Lagos collection dates and current support, then uses one transaction to store the protected retry receipt and validated answer. Each answer records the campaign and its submission date in Lagos. The [participant page](../src/app/wellbeing-check/take/%5Breference%5D/page.tsx) serves the shared link without reading an account session, requires a consent choice and keeps draft responses in memory.

The release review stores the approved answer deletion date for the exact revision. Publishing requires a separate action by the appointed approver after that review is recorded. The server adapter uses a dedicated database login granted `sweep_survey_intake`. The role can resolve one open link and submit an answer without reading the answer or receipt tables. The deployment uses the server-only `SWEEP_ANONYMOUS_DATABASE_URL`, `SWEEP_ANONYMOUS_LOCATOR_KEY` and `SWEEP_ANONYMOUS_COMPARISON_KEY`. The two keys use distinct 32-byte values encoded as hex. Confirm the credential, encryption, key lifetime and due-date deletion procedure as part of the host review before live use. [Retention runbook](./RSU_PILOT_READINESS.md#anonymous-answer-retention)

The publication review presents the direct participant link, a grouped 20-character code and a downloadable QR image for a published collection. Code entry sends the code in a POST and routes to the same participant page after checking that collection is open. The QR image encodes that page's direct URL. The server generates the image from the configured public app origin for production or the deployment origin for a Vercel preview. The local Chromium rehearsal opened the named synthetic assessment through code entry and a decoded QR image, then verified both became unavailable after closure. Verify the actual public origin before distributing an RSU invitation. [Code entry](../src/app/wellbeing-check/join/page.tsx) · [Publication review](../src/app/wellbeing-check/drafts/publication/page.tsx)

The [hosting metadata baseline and rehearsal](./RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link) records the observed Vercel, Supabase and guest-route boundaries and the evidence still needed for the survey candidate.

#### Retry receipt design for review

Use one database transaction for the open-campaign check, approval and version checks, receipt, and answer write. Closing or pausing a campaign and accepting a submission must use the same campaign state boundary so they have a definite order. A uniqueness constraint on the campaign-scoped receipt should let simultaneous requests settle on one original write. Return success only after commit. The first receipt and the anonymous answer commit or roll back together. [PostgreSQL transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)

| Area | Candidate for privacy and database review |
| --- | --- |
| Receipt locator and comparison | Derive the locator from the campaign and random attempt key using a keyed message authentication code. Use a separate keyed comparison value over the campaign, the attempt and the canonical submission, including both approved versions. Separate the keys by purpose. The receipt contains the protected locator and comparison value. Including the attempt in the comparison prevents two attempts with identical answers from producing the same comparison value. [HMAC specification](https://www.rfc-editor.org/rfc/rfc2104.html) |
| Store boundaries | The receipt and anonymous answer share the campaign association. The answer excludes the retry key and locator. The receipt excludes the answer row ID, raw answers, user identifiers, session information and support context. Use approved time granularity for any retained records to minimize correlation through timestamps. |
| Retry outcome | The same key and canonical submission acknowledge the prior accepted write. The same key with changed data returns a conflict. A transaction failure leaves the attempt eligible to retry while the campaign is open. Once the campaign stops accepting submissions, the intake returns the unavailable outcome. |
| Expiry and key handling | Keep replay recognition effective for the whole time an issued attempt can submit. Removing a receipt while that attempt remains eligible could count its retry as a new submission. Approve a deletion cutoff or an independently enforced attempt expiry, and keep the receipt keys available for their approved lifetime. Record the authorized operators, key rotation and disposal procedure, backup expiry, and permitted telemetry. |

The design review must establish whether the receipt, timestamps or provider metadata can link an attempt to an individual. The isolated database rehearsal must use separate connections and cover simultaneous same-key requests, conflicting data, closing during a submission, and failure between the receipt and answer inserts. Verify that only the intended roles can read either store and that receipt data never reaches the reporting or support paths.

The [isolated retry rehearsal](../scripts/rsu-retry-rehearsal.mjs) runs in the local Supabase browser and database workflow. It checks actual lock contention with two connections, atomic rollback, campaign-scoped receipts, stale versions and the guest and authenticated database grants. Its synthetic schema is removed after the run. Production roles, key management, retention, and request telemetry remain open for review.

The [intake integration test](../tests/e2e/rsu-intake.spec.ts) also passes real request objects through the same bounded validator and the synthetic transaction on separate database connections. The [receipt derivation](../src/lib/rsu-pilot/retry-receipt.ts) uses two distinct server keys. The lookup value binds the campaign and attempt, and the comparison value also binds the versions and ordered structured answers. The request acknowledgement contains only acceptance. The database receives only protected receipt values and canonical answers alongside the campaign and version references. Verify production key storage and rotation with the approved intake lifetime. [HMAC specification](https://www.rfc-editor.org/rfc/rfc2104)

### Subgroup reporting release contract

The first report design supports preapproved subgroups under 2B. Review a fixed set of outputs for each closed wave rather than giving report viewers unrestricted query access. Record the approved dimensions and category mappings before adding any subgroup field to the survey. Use broad category codes and offer an approved nonresponse option where appropriate. Keep the underlying rows outside the report access path.

- Document the valid base for each metric, including missing questionnaire items and the different stressor exposure and impact bases. Gate each value and its base separately. A published cohort count does not authorize each metric inside it.
- Review the full release together, including totals, category rows, percentages, missingness, overlapping dimensions, other waves and any export. Suppress additional values when the remaining releases could expose a withheld small group. Represent withheld values and bases as unavailable in the released data and accessible table.
- Version the policy and release snapshot with the evidence and reviewer. Test the candidate output against previous releases and the actual downloadable content if exports are authorized. Show observed differences with comparable-wave limitations.
- Label repeatable submissions as submissions throughout. Leave unique-person coverage unavailable unless a reviewed method can support that claim without breaking the shared-link privacy promise.

The [closed-wave count candidate](../src/domain/analytics/rsu-disclosure-candidate.ts) takes a fixed category mapping and metric order, plus one classification and set of valid metric codes per accepted submission. It proposes submission counts first, then valid bases in that order. A proposed count is withheld if it would split a group defined by the other visible counts and leave a nonempty part below the minimum. A metric base is also withheld when its corresponding submission count is withheld. The order can affect which bases are available, so the privacy and methods reviewers must approve it with the candidate output. Review metric values, percentages, inferences from withheld cells, earlier releases and external data before approval. [ONS guidance on linked tables and differencing](https://www.ons.gov.uk/methodology/methodologytopicsandstatisticalconcepts/disclosurecontrol/policyonprotectingconfidentialityintablesofbirthanddeathstatistics)

The [wave report calculation](../src/domain/analytics/rsu-wave-report.ts) uses the same answer rules as intake to validate records from the closed campaign, without needing receipt data. The supplied policy defines the required answered items and any qualifying choices for each metric. Omission, skip, inapplicability and declining an item leave it outside that metric's valid base. The candidate binds the output to the campaign, notice, questionnaire and report policy versions. The restricted reader supplies one stored record per accepted submission and checks the worker's tenant assignment.

When the reviewed wave policy includes `scoreDistribution`, the worker uses the exact bound scoring configuration and the same calculation as in-session feedback. The policy supplies an ordered set of inclusive ranges that cover the scale without gaps or overlap. Each complete score contributes to one range, including a valid score of zero. Incomplete submissions stay outside the score base. The candidate retains only the applicable aggregate counts and range boundaries, with the same small-cell and complementary suppression checks used for the other tables.

A metric can also define a distribution for a single-choice item in its valid base. The policy assigns each eligible choice to exactly one ordered category, so reviewers can approve categories that combine choices. The candidate checks the complete distribution after the submission counts and all metric bases. It withholds the whole distribution in a scope when a category has fewer than 15 submissions, its metric base is withheld, or its counts would expose a small group when combined with other visible counts. It also checks for zero categories in the cohorts distinguished by the submission count tables, since subtraction can reveal an absent response. Department detail requires a visible faculty distribution. Reviewers still check inferences across conditional metrics, other releases and external data. [ONS guidance on linked tables](https://www.ons.gov.uk/methodology/methodologytopicsandstatisticalconcepts/disclosurecontrol/policyonprotectingconfidentialityintablesofbirthanddeathstatistics)

The [candidate storage migration](../supabase/migrations/20261202132105_rsu_report_candidates.sql) preserves an immutable aggregate snapshot tied to an existing pilot review copy and the campaign, notice, questionnaire and policy versions. The database accepts the three aggregate tables and checks their fields, count floor, matching scopes and bases. A repeat write with the same snapshot ID must match the saved contents. Assigned reviewers can open their organization's 20 latest review copies from Reports. Opening a copy requires an active membership and records an audit event without report contents. The review screen displays withheld cells without a count and identifies the exact saved revision and versions.

The [snapshot writer](../src/lib/rsu-pilot/report-snapshot-writer.ts) checks the source organisation and pilot revision, validates the stored answer versions, and writes the three disclosure-checked aggregate tables with their version references. A restricted worker can now read an authorised closed wave from the separate intake store. The source binds one published collection to an exact RSU review copy and the approved reporting policy. The worker checks the notice and dates against that copy, processes one record per accepted submission, and records the actual collection dates and population version with the snapshot. The existing privacy, methods and sponsor review still applies before release. [Closed-wave source and provenance](../supabase/migrations/20261203135225_rsu_closed_wave_reporting.sql)

The [disclosure decision migration](../supabase/migrations/20261202135240_rsu_disclosure_decisions.sql) lets the assigned privacy lead and methods reviewer each record an approval for sponsor review or a request for changes on that snapshot. Decisions are fixed for each copy. A revised snapshot starts with fresh decisions. Retries of the same decision return the saved outcome, and a changed decision cannot replace the original.

The [sponsor sign-off migration](../supabase/migrations/20261202140032_rsu_report_sponsor_signoff.sql) records the active Vice-Chancellor's approval of the full saved snapshot after verifying the two current disclosure approvals. The approval is timestamped and audited. The signed snapshot stays in the private review workspace. RSU still needs to appoint the named reviewers and sponsor and approve the exact report and named recipient list under D-12.

The [private distribution transaction](../supabase/migrations/20261203064825_rsu_report_distribution.sql) ties distribution to an immutable manifest for one signed snapshot. The manifest fixes the audience, action-planning permission, actual collection dates, reporting expiry and selected findings. The privacy and methods reviewers must approve the same manifest before the Vice-Chancellor can distribute it. Action findings are calculated from visible distribution cells in the approved snapshot. The transaction creates the findings and audience together. The isolated test verified that withdrawal removes the audience entries used by both reporting and actions. [Verification run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47053346011)

The [shared audience access view](../supabase/migrations/20261203065630_rsu_release_access_expiry.sql) checks on each request that the report is distributed, has time remaining and has not been withdrawn. The isolated test verified expiry at the exact deadline for the report, action and comparison. It also verified that withdrawal removed the expired grants from private storage. A designated delegate can now prepare a proposed manifest from a signed snapshot using its recorded actual collection dates and population version. The manifest enters the existing release review workflow. The institutional audience and delegate assignments and aggregate deletion evidence remain open. [Expiry verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47054268799) · [Manifest preparation runbook](./RSU_PILOT_READINESS.md#prepare-the-release-manifest)

The [released report viewer](../src/app/reports/released/%5BsnapshotId%5D/page.tsx) appears under Reports for the approved audience. It uses the same table renderer as the review copy, including withheld cells. The browser run verified that sign-off alone does not enable reading, that a signed-in administrator outside the audience cannot open the report, and that withdrawal removes it from Reports and denies direct access. [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47055382473)

Validate the [RSU faculty and department list](./RSU_FACULTY_DEPARTMENT_LIST.md) with the institution, including the handling of administrative departments and nonresponses. Confirm wave comparison rules and the named disclosure reviewers. Keep the separate academic and non-academic release in the disclosure review because combining it with another table can expose small groups.

The questionnaire asks only for departments in the selected faculty. Changing faculty clears the earlier department response. Skipped or declined classifications leave an accepted submission in the university-wide base and in any separately answered grouping. The worker checks that the locked faculty options and department branches match the approved policy before counting. A legacy report policy with a single department item still uses its saved mapping. [Questionnaire assembly](../src/domain/assessment/rsu-staff-classification.ts) · [Reporting checks](../tests/rsu-staff-questionnaire.test.ts)

Chromium verified the branch change and the accepted answer payload using fictional faculties. In isolated PostgreSQL the assigned reporting login saved and replayed a snapshot for the branched classification and withheld both department counts that would expose a small group. RSU confirmation of the actual mapping, report audiences and release rules remains open. [Browser scenario](../tests/e2e/workflows.spec.ts)

### Action planning from a released finding

The [action draft validation](../src/domain/programme/rsu-action-draft.ts) requires a released finding and an active eligible owner resolved by an authorized server read for the same organization. The draft keeps the report release, finding, affected group, evidence reference, method note, valid submission count, and baseline measure together. It takes the proposed change, owner, budget with currency and integer minor units, milestones, target value and review date. The target uses the baseline's unit and measure version. Milestones must be due by the review date.

The [private draft migration](../supabase/migrations/20261203011202_rsu_action_drafts.sql) requires a separately released finding linked to a signed snapshot. The planner must have explicit action-planning access for that snapshot, and the proposed owner must belong to its audience. Both memberships must be active in the same organization. One transaction records the plan, its ordered milestones and an audit event. An identical retry returns the saved status, while changed input conflicts.

The [private sponsor review](../supabase/migrations/20261203011626_rsu_action_sponsor_review.sql) lets the current Vice-Chancellor approve the saved draft or return it with a note. The sponsor, owner and planner need current access to the released snapshot for their respective actions. Owner eligibility is checked again at approval. A decision is fixed to the saved draft, and revisions after a request for changes require a new draft.

The [private action delivery migration](../supabase/migrations/20261203011958_rsu_action_delivery.sql) lets the assigned owner start delivery after sponsor approval, record the completion time and note for each agreed milestone, and close delivery with the final amount spent in the budget currency. The approved amount stays available alongside the actual spend. The [database checks](../supabase/tests/rsu_action_drafts.sql) passed on isolated Supabase with synthetic releases and access assignments. [Verification run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47011047144)

The [follow-up outcome validator](../src/domain/programme/rsu-action-outcome.ts) compares two released findings for a completed action in the same organization. The baseline closes before action delivery, and follow-up opens on a later calendar date than completion. The campaigns use the same versions of the population definition, questionnaire, report policy and measure, with the same measurement unit. A methods and disclosure review must cover the exact action and pair of findings. The validator takes these records from an authorized server read and returns each wave's valid submission base, the recorded target and the observed difference. For a measure expressed as a percentage, the difference is in percentage points. Staff participation and other circumstances can vary between waves.

The [follow-up report context](../supabase/migrations/20261205113000_rsu_follow_up_report_context.sql) uses the same group as the released finding. It shows the released submission total and the number outside the valid base only when the exact measure base also appears in the approved snapshot and the remainder passes the disclosure minimum. The outside-base count may include skipped, incomplete or ineligible submissions depending on the measure. Subtract the two totals to show change in submission volume only when both waves can show those totals. The comparison records the action's completion date and number of recorded milestone completions. Unique staff coverage remains pending under D-08 because the link permits repeat attempts. A change in eligibility requires separate reporting.

The local production build passed the Chromium programme and follow-up rehearsal using synthetic identities and isolated PostgreSQL. The approved comparison showed the change from 60 to 70 submissions, valid bases of 30 and 50, and outside-base counts of 30 and 20. It displayed the recorded delivery date and milestone count. Removing access to either release continued to block the outcome. The database checks covered mismatched or suppressed bases, a stricter minimum, a zero remainder, and earlier snapshots without matching scope metadata. [Database checks](../supabase/tests/rsu_action_drafts.sql) · [Browser scenario](../tests/e2e/workflows.spec.ts)

The [private follow-up migration](../supabase/migrations/20261203012804_rsu_action_follow_up_review.sql) requires actual collection dates and the approved population version from the release writer. It records independent decisions by the designated privacy lead and methods reviewer against one completed action and its exact pair of released findings. Reviewers need current access to both reports. Reading an outcome requires two current approvals and action workspace access to both reports. The result carries the two valid submission bases, target and observed change. A request for changes stays on the saved review copy.

The [synthetic outcome tests](../tests/rsu-action-outcome.test.ts) exercise the comparison rules. The isolated database run verified rejection of missing findings, overlapping windows and mismatched population and policy. It also verified exact-pair approvals, retry, access withdrawal and the authorized result with both valid bases. [Verification run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47012339343)

The [action workspace](../src/app/reports/actions/page.tsx) opens from Reports. A planner can select a finding only after it is registered as released and the planner belongs to its audience with action-planning access. The draft form offers active owners from the same audience. The action page presents the decision to the assigned Vice-Chancellor and delivery controls to the named owner. It displays the signed-off budget alongside recorded spend. An isolated browser run passed these checks with a synthetic release and confirmed denial for a signed-out visitor, an administrator outside the release audience, and an owner removed from the audience. [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47014306452)

The [follow-up workspace](../src/app/reports/actions/%5BactionId%5D/follow-up/page.tsx) lets the designated reviewers select one comparable released pair and record each decision separately. First decisions submitted from concurrently opened pages are saved to the same pair record. A new review after a request for changes or a lost assignment preserves the earlier decisions. The browser run verified that one approval did not reveal the outcome, both approvals made the comparison available with its two valid submission counts, and withdrawing follow-up report access hid it again. [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47015878541)

After completing an action, its owner or authorised planner can propose a follow-up survey window from the same workspace. Opening must fall on a later Lagos date than action completion. The Vice-Chancellor can approve the latest dates or request changes if the baseline release is current and they are in its approved audience. If dates change, the earlier version and its decision stay in the audit history. Schedule approval records dates for the action. Publication of a participant collection has its own review. [Scheduling migration](../supabase/migrations/20261204062540_rsu_follow_up_windows.sql)

Before submitting the follow-up campaign for publication review, a planner with access to both workspaces links the approved window to the saved campaign revision. The dates and questionnaire version must match. A later revision requires its own link. One collection can publish per approved window, and withdrawal of the baseline release closes participant intake for the linked collection. The reporting worker uses the same baseline policy and population version, and the released follow-up can be compared for its linked action. [Campaign binding and verification](../supabase/migrations/20261204063658_rsu_follow_up_campaign_binding.sql) · [Isolated database checks](../supabase/tests/host_campaign_drafts.sql)

#### Programme Builder from a released finding

**Build a Programme** is available for findings that the planner can act on in the released report and RSU action workspace. The draft shows the approved finding, valid submission count and source options that match its exact measure. Options include an original source link, responsible role, implementation requirements and success criterion. The planner records the partners, delivery plan, eligible owner, budget, target, deadline and milestones. The Vice-Chancellor sees the saved option edition and delivery arrangements before deciding. An exact retry preserves the saved details. [Programme migration](../supabase/migrations/20261204105917_rsu_programme_builder.sql)

Organization administrators and wellbeing professionals record the approved source editions in **Approved resources → Review programme options**. Withdrawing an option removes it from new drafts and closes new approval and start of delivery for that option. The prior approval and any recorded delivery still appear to authorized users. The programme keeps the baseline measure version for follow-up, with delivery milestones and spend shown separately from the observed change. The comparison appears after both the designated privacy and methods reviewers approve the exact pair and the reader has current access to both releases. [Database checks](../supabase/tests/rsu_action_drafts.sql)

The production build was rehearsed in Chromium using synthetic identities and an isolated PostgreSQL backend. The rehearsal covered source approval and withdrawal, finding-to-programme navigation, a separate sponsor decision, owner delivery milestones and spend, follow-up date approval, and a protected comparison from two synthetic released waves. Removing the owner's follow-up report grant hid the result. The RSU source editions, audience-specific summaries and intended-host rehearsal still require review. [Browser test](../tests/e2e/workflows.spec.ts)

#### Assistant source and access verification

Open the organisation planning assistant from the Programme Builder for an eligible released finding. It can summarize that finding, list up to five matching current options or prepare a suggested approach. Choosing an option opens a draft form prefilled from the current reviewed source. The planner supplies the responsible owner, budget, milestones and follow-up target. The Vice-Chancellor decides through the programme approval workflow. [Assistant interface](../src/app/reports/actions/planning/page.tsx) · [Programme Builder](../src/app/reports/actions/new/page.tsx)

The database returns only the selected released finding's group, measure version, baseline and valid base, plus matching approved source editions for the relevant tasks. Access requires an active member of the current release audience with planning permission. Unsupported wording returns a fixed response. The database receives only an allowlisted task and records the finding, source IDs and response version for supported requests. The participant Guide separately filters for current, approved participant entries and uses its verified directory link for support. [Planning source query](../supabase/migrations/20261204111423_rsu_planning_assistant.sql) · [Guide source query](../src/app/api/assistant/route.ts)

The local production build passed in Chromium and through HTTP with synthetic identities backed by isolated PostgreSQL. The checks covered options for the exact measure, source citations, draft handoff, unsupported questions, requests for personal answers and case records, signed-out and cross-organisation access, withdrawn sources and revoked report access. RSU still needs to approve its policy and programme sources and rehearse them on the intended host. [Browser checks](../tests/e2e/workflows.spec.ts) · [Database checks](../supabase/tests/rsu_action_drafts.sql)

### Senate meeting pulse review

The Senate pulse has a separate edition, response window, disclosure minimum and workspace. The five draft topics below are for RSU instrument and accessibility review. Use structured responses with an option to skip each question. Every edition needs approval before publication. [Governance workspace](../src/app/admin/rsu-pilot/senate/page.tsx) · [Participant form](../src/app/senate-pulse/%5Breference%5D/page.tsx)

| Draft question | Response options for review |
| --- | --- |
| How manageable was the agenda? | Manageable, partly manageable, difficult to manage |
| How adequate were the breaks? | Adequate, partly adequate, inadequate |
| How comfortable did you feel contributing? | Comfortable, somewhat comfortable, uncomfortable |
| Did you face a barrier to taking part? | Yes, no |
| Which change would most help at the next sitting? | Earlier circulation of papers, protected breaks, prioritised decision items, written routine updates, improved access arrangements |

The Vice-Chancellor or Secretariat shares the QR code and a direct text link for private use during a break or afterwards. RSU must confirm how the accessible alternative preserves the same response window and privacy, including any assistance offered. Keep distribution and participation separate from attendance, roll call, voting and the staff survey. A retry from the same submission attempt counts once. The shared link does not verify one response per person.

The Senate disclosure reviewer sees the overall-only preview after closure. A question is wholly withheld when a selected category is below the approved minimum or fewer than two categories reach it. A small sitting can be deferred. A combined release across comparable sittings needs separate disclosure approval. After a release, the Secretariat can record a dated change for the next sitting and mark it complete. [Database and permission checks](../supabase/tests/senate_meeting_pulse.sql)

### Starter Wellbeing Guide source review

The RSU wellbeing or safeguarding lead is accountable for the participant Wellbeing Guide. The lead approves exact starter answers and sets review dates. The relevant RSU policy and service owners verify local instructions before publication. Record the named lead and each verified local source in the RSU review record.

The RSU pilot draft links to three editable starter drafts in **Approved resources**. They are intended for adult staff and propose English text and global applicability. Review the cited edition, wording, audience, permission to share and referral instructions before approval. The form records the approving account, approval time and review deadline.

| Draft | Source checked on 2 December 2026 | Review scope |
| --- | --- | --- |
| Workplace pressures and workload | [WHO Mental health at work, 15 September 2026](https://www.who.int/news-room/fact-sheets/detail/mental-health-at-work) | Check the wording on workload, working hours and staff involvement. Confirm the applicable RSU procedure before giving a local route. |
| Finding tools for everyday stress | [WHO Doing What Matters in Times of Stress, 29 April 2020](https://www.who.int/publications/i/item/9789240003927) | Link to the publisher's illustrated guide and audio sources. Confirm any proposed reuse before copying or adapting materials. |
| Routines that can support sleep | [CDC About Sleep, 15 May 2024](https://www.cdc.gov/sleep/about/index.html) | Review the general suggestions for regular sleep, a quiet environment and caffeine. Keep any local referral separate from the source summary. |

Pay, harassment, counselling confidentiality and pilot privacy need their own approved RSU policy or notice. Use the [directory review](./RSU_SUPPORT_DIRECTORY_REVIEW.md) for current service details. The starter drafts mention general referral options and leave local contact details to that workflow.

RSU lists a sexual harassment policy and an online complaint form that requests identifying details. Before adding a staff Guide answer, confirm the current staff procedure, the office that receives complaints, available alternatives and how the submitted information is handled. [RSU policy index](https://www.rsu.edu.ng/university-policy/) · [RSU complaint form](https://www.rsu.edu.ng/online-complaint-form/)

## Pilot verification matrix

| Requirement | Evidence required before launch |
| --- | --- |
| Anonymous participation | Threat model and database/API review show no direct or indirect identity link through roles, foreign keys, tokens, audit logs, server logs, exports or support requests. |
| Consent and privacy notice | Approved copy matches observable data collection and states any remaining metadata, retention, support staffing and post-submit limitations. |
| Versioned instrument | Approved exact wording, language, rights, scoring, missing-data rules and intended population are stored with an immutable version. |
| Safe submissions | Closed/unpublished campaigns reject writes; malformed payloads fail; request retries do not create duplicate records; successful submissions render only session feedback. |
| Support directory | Verified, current, public approved listings appear before consent and after feedback or closure. Survey navigation carries no attempt key, answer or personal result to the directory. |
| Support boundary | Directory access and survey submission create no case or responder alert. Display the service's verified hours and contact route. |
| Group reporting | Approved minimum base and all filter/export combinations pass small-cell, secondary-suppression and differencing checks. |
| Audit and reliability | Sensitive reads are audited without copying answers or identity tokens into audit details; failed writes and notices are visible as failures. |
| Accessibility | Mobile and keyboard-only flows, screen-reader labels/status, contrast, focus, zoom and low-bandwidth recovery are reviewed. |
| Release | Sponsor signs the launch record; privacy/security and support owners sign their respective gates; production rollout has a rollback and pause procedure. |

## Implementation task format

- **IMPLEMENTATION TASK:** Phase 0 pilot UX and architecture decision package.
- **REQUIREMENTS BEING IMPLEMENTED:** Translate pilot scope into a privacy boundary, role journeys, decision register and acceptance evidence.
- **FILES/MODULES AFFECTED:** `docs/RSU_PILOT_PHASE0.md`.
- **KNOWN ASSUMPTIONS:** Proposed adult-only RSU pilot; anonymous answer data and identified help requests remain separate.
- **TBDs ENCOUNTERED:** See the current status for each decision above.
- **SECURITY/PRIVACY IMPACT:** Documentation only; no route, schema, permission, threshold or live campaign changed.
- **TEST PLAN:** Cross-check against PRD sections 26, 29, 30, 35–38, 58–63, 85, 103, 105 and 108; compare the database submission function and app check-in route to the proposed boundaries.

## References

- Pilot scope: `SweepCare_AI_Developer_Specification.docx`, sections 1–12 and tables 0–6.
- Requirements baseline: `PRD.md`, particularly sections 26, 29, 30, 35–38, 58–63, 85, 103, 105 and 108.
- Current authenticated submission API: `src/app/api/check-in/route.ts`.
- Current campaign and submission behavior: `supabase/migrations/20261009193922_sweep_foundation.sql`, `supabase/migrations/20261019201659_completion_workflows.sql`.
- Current delivery constraints: `docs/COMPLETION_PLAN.md`.
