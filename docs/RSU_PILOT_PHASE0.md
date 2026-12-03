# RSU pilot Phase 0 design and decision register

- **Status:** Pilot direction recorded. Institutional approvals and remaining policy details are pending.
- **Date:** 1 December 2026
- **Applies to:** Proposed RSU adult staff pilot in `SweepCare_AI_Developer_Specification.docx`

## Purpose

The specification describes an anonymous adult staff survey, private feedback, a voluntary support form, protected group results and institution-owned follow-up actions. The user's pilot decision starts with a verified directory and defers the support form. The identified platform check-in remains a separate workflow.

The current PRD permits anonymous or identified campaigns but leaves the minimum reportable group size unresolved (TBD-PRIV-001). This proposal separates the anonymous pathway from the existing authenticated pathway. It does not treat anonymous answers as eligible for a participant account, case queue, or personal history.

## Current flow and required boundary

The identified flow uses a verified Supabase user, active membership, adult confirmation, consent, campaign access, scoring, and a submission row containing `participant_id`. Drafts also key on `participant_id`. The database rejects anonymous campaigns in `private.sweep_submit_checkin`.

That model cannot be made anonymous by changing a label or allowing `anon` to call the existing submission function. The anonymous pilot needs a separately reviewed submission path and response store that has no user ID, membership ID, invitation email, or lookup key back to an individual. Survey answers must remain separate from optional support requests and identity-bearing distribution records.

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
| D-01 | What does “anonymous” promise cover? | Use a shared link with no sign-in or staff roster. Verify hosting and network metadata and its retention before approving the participant notice. | RSU sponsor, privacy/security owner | Existing Vercel setup selected for assessment. Candidate telemetry review and notice approval pending. [Hosting assessment](./RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link) |
| D-02 | Is access eligibility verified? | Share one campaign link with eligible adult staff. The link can be forwarded and does not prove eligibility. | RSU sponsor, privacy owner | 1A selected. Eligible staff groups pending. |
| D-03 | What counts as a duplicate? | Count retries of the same submitted attempt once. A participant can start another attempt. Report counts as submissions rather than unique staff. | RSU sponsor, research/methods owner | 1A selected. |
| D-04 | Is personal feedback retained? | Show feedback in the active browser session. Keep it out of account history and public result retrieval. | RSU sponsor, privacy owner | 1A selected. Feedback interpretation awaits the instrument decision. |
| D-05 | How is help requested? | Offer a verified directory. A participant can contact the listed service directly. | RSU support lead, privacy owner | 3A selected. A staffed request form is deferred. |
| D-06 | Which measure and language ship? | Prepare the official English WHO-5 for formal review. Keep local stressors separate. | Qualified instrument reviewer, research methods reviewer, sponsor | The Vice-Chancellor will appoint both reviewers. Named appointments, exact wording, rights and scoring decisions pending. |
| D-07 | What reporting minimum and dimensions are allowed? | Use a minimum of 15 valid submissions per published subgroup and per metric. Report faculty with department detail where safe and a separate academic versus non-academic view. | RSU privacy officer, research/methods owner | Build policy approved. RSU confirmation of the [website-derived mapping](./RSU_FACULTY_DEPARTMENT_LIST.md) and technical release review pending. |
| D-08 | What denominator supports coverage? | Report approved counts of submissions. Coverage remains unavailable until reviewers approve a denominator and a method that accounts for possible repeat submissions. | RSU sponsor, research/methods owner | Pending. A staff count alone cannot establish a unique-person response rate. |
| D-09 | Who handles support and when? | Verify the listed services, contact routes and coverage. The directory provides information and does not monitor the survey. | RSU support lead, safeguarding lead | 3A defers a platform response queue. Directory listings and ownership pending. |
| D-10 | What are collection, retention and closure dates? | Plan a 14-day window in West Africa Time, up to 90 days of raw retention after closure and 12 months for approved aggregates. | RSU sponsor, privacy owner | Build policy approved. Exact dates and deletion verification pending. |
| D-11 | Is optional free text enabled? | Accept structured options only in this pilot. | RSU sponsor, privacy owner | 1A selected. |
| D-12 | What role approves launch and reports? | The Vice-Chancellor approves campaign publication and report release. A delegate may prepare the materials for review. | RSU Vice-Chancellor, platform product owner | VC selected. Named operator and authority verification pending. |

### Approved build settings

The user approved these recommendations on 1 December 2026 for implementation. The dates, named reviewers, privacy notice, verified support listings and actual release remain subject to institutional approval.

| Area | Approved build setting |
| --- | --- |
| Audience and language | Invite currently employed adult academic and non-academic staff. Have RSU confirm how part-time, contract and cross-appointed staff fit. Start with the official English WHO-5 and English notices. Add a language when RSU confirms the need and a qualified reviewer approves the exact available version. |
| Instrument review | Use the October 2024 WHO-5 publication as the review candidate. The Vice-Chancellor will appoint a qualified wellbeing instrument reviewer and a research methods reviewer to check population fit, exact wording, missingness, scoring and non-diagnostic feedback. Have the product owner confirm usage rights and attribution for this deployment before reproducing any item text. [WHO-5 publication](https://www.who.int/publications/m/item/who-ucn-msd-mhe-2024.01) |
| Subgroup reporting | Require at least 15 valid submissions for every published subgroup and every metric. Fall back to the faculty aggregate when the full release can safely include it. Review totals, percentages, overlapping views and complementary suppression before publication. Keep faculty/department and staff category as separate views for the first wave. Keep downloads disabled while the first release is under review. [ONS guidance on complementary suppression and differencing](https://www.ons.gov.uk/methodology/methodologytopicsandstatisticalconcepts/disclosurecontrol/policyonprotectingconfidentialityintablesofbirthanddeathstatistics) |
| Report approval | Assign the first disclosure review to RSU's privacy lead and an appointed methods reviewer. The VC signs off on the scope and publication of the resulting aggregate report. |
| Collection | Open for 14 calendar days in West Africa Time after the VC approves the release, using one shared link and a general reminder at the midpoint. RSU selects the actual dates. |
| Retention | Retain raw anonymous answers for up to 90 days after campaign closure for verification and corrections. Retain the approved disclosure-reviewed aggregates for 12 months for follow-up review. Verify deletion timing, backup expiry and telemetry retention before publishing the notice. |

### WHO-5 instrument review handoff

**Candidate for D-06:** WHO/UCN/MSD/MHE/2024.1, official English edition, published 2 October 2024. The instrument uses five items about the prior two weeks and six ordered response options scored 0–5. The official instructions sum all five values and multiply the total by four for a 0–100 score. The source includes interpretation commentary. The pilot's feedback wording and handling of incomplete records need their own approval. [WHO publication](https://www.who.int/publications/m/item/who-ucn-msd-mhe-2024.01) · [Official English edition and scoring instructions](https://cdn.who.int/media/docs/default-source/mental-health/who-5_english-original4da539d6ed4b49389e3afe47cda2326a.pdf?download=true)

| Reviewer | Decision or evidence to return |
| --- | --- |
| Appointed instrument reviewer | Confirm suitability for eligible adult RSU staff and approve the exact English wording, option labels, ordering and recall period against the official edition. Identify the source reference that the approved configuration will use. |
| Methods reviewer | Confirm how incomplete or declined items affect eligibility for a score and for each aggregate metric. Proposed treatment for review is to calculate the published score only when all five answers are valid and to count incomplete instruments separately. Treat a valid response value of zero as an answer. Define how the WHO-5 score and separate workplace stressor measures can be compared across waves. |
| Wellbeing and privacy reviewers | Approve the exact private feedback, support directory wording, access to submitted rows and the notice that describes it. The approved pilot calls for non-diagnostic feedback and a support directory without automated triage. |
| Platform product owner or appointed rights reviewer | Record whether the intended hosted pilot fits the edition's CC BY-NC-SA 3.0 IGO terms, whether separate permission is needed, and the attribution approved for the interface. WHO provides a route for commercial use and rights enquiries. [WHO rights and licensing](https://www.who.int/copyright) |

For scoring verification after approval, compare complete input vectors against the official formula. Five zeros produce 0, five fives produce 100, and values of 0, 1, 2, 3 and 4 produce 40 on the percentage scale. Check skipped items against the approved missingness decision. Confirm that workplace stressor responses never enter the WHO-5 sum.

### Workplace stressor review draft

The English review bank contains 30 proposed topics for eligible adult RSU staff and one optional question on which workplace change to prioritize. It includes marking volume and turnaround as separate topics, alongside work demands, training, pay, schedules, management, safety, accessibility and selected pressures outside work. The local prompts use the pilot specification and occupational risk topics as references. [Exact draft prompts and response choices](../src/domain/assessment/rsu-workplace-stressor-draft.ts) · [WHO mental health at work](https://www.who.int/news-room/fact-sheets/detail/mental-health-at-work) · [HSE Management Standards](https://www.hse.gov.uk/stress/standards/overview.htm)

Each exposure question starts with “In the past four weeks, how often did you” and asks about one experience. Respondents can choose Never, Rarely, Sometimes, Often or Very often, or use the offered nonanswer controls. When an experience was reported, the optional impact question asks how much it affected the respondent’s wellbeing. Both questions are optional, and the survey accepts structured responses only. The stressor questions, impact responses and optional change choice are separate from the WHO-5 score.

| Proposed report measure | Valid submission base | Proposed display categories |
| --- | --- | --- |
| Exposure frequency | Submissions with an answered exposure item. A valid Never counts. | Never, Rarely or Sometimes, Often or Very often |
| Impact | Submissions reporting exposure with an answered impact item. A valid Not at all counts. | Not at all, A little or Moderately, A lot or Extremely |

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

The sponsor and privacy owner can use this wording to prepare the review copy. Resolve the bracketed fields and check the claims against the implemented intake, provider telemetry, data access and deletion procedures before approving it.

> RSU invites eligible adult academic and non-academic staff to take part in a voluntary wellbeing survey. Its purpose is to help the university understand workplace wellbeing and plan improvements. [Confirm which employment arrangements and campuses are included.]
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
- Use a calm, plain-language, mobile-first layout; use semantic form labels, fieldsets for response scales, visible keyboard focus, accessible status announcements, sufficient contrast and large touch targets.
- Pair any color state with a text label. Avoid alarming score colors or diagnostic framing.
- Provide loading, saved/syncing, unavailable, submit-failed, retry and closed-campaign states. Never tell participants a submission or support request succeeded before it has.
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
| Compose | Keep the attempt and draft in browser memory for the active session. Use a strict answer schema and explicit structured states for answered, skipped, not applicable and prefer not to answer where allowed. Apply the approved instrument and stressor rules separately. | Refresh or exit clears unsubmitted answers. Unknown item keys, invalid option codes and text fields fail validation. No answers appear in storage, navigation or unrelated requests. |
| Accept | Use one private database operation to check campaign state, validate the versions, and insert the answer and retry receipt atomically. Limit the receipt to the campaign and attempt. A repeated request with the same attempt and same payload acknowledges the prior write. A conflicting payload fails without replacing the answer. | Simultaneous retries produce one submission, a failed transaction leaves neither record, and an uncertain response can be retried without adding a row. A new attempt remains possible. Closing or pausing the campaign prevents new writes. |
| Feedback | Return approved feedback only with successful submission or its allowed retry. Bind it to the in-memory attempt and omit a public result lookup. The server can calculate it from the validated request instead of exposing a saved answer or sending an answer identifier. | The response uses private no-store caching. A browser that opens only the campaign link cannot recover anyone's feedback, even if the user has an existing account. |
| Directory | Link to an information page serving only current entries reviewed for public viewing. Keep source/contact links free of survey state and configure a no-referrer policy on the survey path. | Opening a listing sends no answer, score, attempt key, case data or survey identifier to a provider. Withdrawn listings disappear from the public path. Contacting a service is the participant's choice. |

Use a random attempt key for one in-memory attempt and keep it out of URLs, logs and reports. Review a campaign-scoped receipt with protected request comparison material and no identity foreign keys. The privacy owner must approve any retry retention, collection timestamp granularity and deletion schedule. Prefer the least precise timestamps that meet the verified retention and reporting needs. A separate host review must verify cookies, real request logging, proxy metadata and monitoring retention before the partner can approve the public notice.

The [structured answer validator](../src/domain/assessment/rsu-survey-submission.ts) checks decoded requests against the notice and questionnaire versions selected by the server. It requires explicit consent and a version-four attempt key. The questionnaire defines choice codes, selection limits, explicit nonanswers and conditions for follow-up items. An omitted optional answer remains absent. The validator orders accepted items and choices by the questionnaire and returns the attempt key separately from the answer data.

The private [question and feedback rehearsal](../src/app/admin/rsu-pilot/preview/question-rehearsal.tsx) opens from the consent preview for a saved review copy. It uses two fictional structured questions to exercise a conditional follow-up, the option to skip it, nonanswers and a count of answered practice questions. The same answer validator checks the recorded-answer shape locally. Practice selections stay in page memory. Finishing or reloading clears the rehearsal, and support opens separately without the selections or the review URL. The approved participant instrument, feedback wording, and live intake remain release work.

The [intake boundary](../src/lib/rsu-pilot/survey-intake.ts) limits streamed UTF-8 JSON to a configured byte limit before loading the campaign. It passes the resolved campaign ID, attempt key and canonical submission to the write operation. It acknowledges a write and a same-payload retry identically and returns private, no-store responses for both success and failure. The isolated tests exercise the expected write outcomes. The live route still needs the approved campaign loader and a database transaction that enforces campaign state, versions, atomic receipt creation and retry behavior.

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

The [wave report calculation](../src/domain/analytics/rsu-wave-report.ts) uses the same answer rules as intake to validate records from the closed campaign, without needing receipt data. The supplied policy defines the required answered items and any qualifying choices for each metric. Omission, skip, inapplicability and declining an item leave it outside that metric's valid base. The candidate binds the output to the campaign, notice, questionnaire and report policy versions. The eventual database reader must supply exactly one record per accepted submission and enforce the approved tenant and role boundary.

A metric can also define a distribution for a single-choice item in its valid base. The policy assigns each eligible choice to exactly one ordered category, so reviewers can approve categories that combine choices. The candidate checks the complete distribution after the submission counts and all metric bases. It withholds the whole distribution in a scope when a category has fewer than 15 submissions, its metric base is withheld, or its counts would expose a small group when combined with other visible counts. It also checks for zero categories in the cohorts distinguished by the submission count tables, since subtraction can reveal an absent response. Department detail requires a visible faculty distribution. Reviewers still check inferences across conditional metrics, other releases and external data. [ONS guidance on linked tables](https://www.ons.gov.uk/methodology/methodologytopicsandstatisticalconcepts/disclosurecontrol/policyonprotectingconfidentialityintablesofbirthanddeathstatistics)

The [candidate storage migration](../supabase/migrations/20261202132105_rsu_report_candidates.sql) preserves an immutable aggregate snapshot tied to an existing pilot review copy and the campaign, notice, questionnaire and policy versions. The database accepts the three aggregate tables and checks their fields, count floor, matching scopes and bases. A repeat write with the same snapshot ID must match the saved contents. Assigned reviewers can open their organization's 20 latest review copies from Reports. Opening a copy requires an active membership and records an audit event without report contents. The review screen displays withheld cells without a count and identifies the exact saved revision and versions.

The [snapshot writer](../src/lib/rsu-pilot/report-snapshot-writer.ts) connects the closed-wave calculation to the private database write. It checks the source organization and pilot revision, validates stored answer versions, and writes only the three disclosure-checked aggregate tables and their version references. The isolated browser fixture uses this path with synthetic submissions and verifies exact retries and conflicting writes. The live worker still needs a consistent read of the authorized closed wave, one record per accepted submission, and a dedicated database grant. Its source must provide the approved questionnaire and reporting policy.

The [disclosure decision migration](../supabase/migrations/20261202135240_rsu_disclosure_decisions.sql) lets the assigned privacy lead and methods reviewer each record an approval for sponsor review or a request for changes on that snapshot. Decisions are fixed for each copy. A revised snapshot starts with fresh decisions. Retries of the same decision return the saved outcome, and a changed decision cannot replace the original.

The [sponsor sign-off migration](../supabase/migrations/20261202140032_rsu_report_sponsor_signoff.sql) records the active Vice-Chancellor's approval of the full saved snapshot after verifying the two current disclosure approvals. The approval is timestamped and audited. The signed snapshot stays in the private review workspace. RSU still needs to appoint the named reviewers and sponsor, confirm the authorized report audience, and approve the distribution workflow.

The [private distribution transaction](../supabase/migrations/20261203064825_rsu_report_distribution.sql) ties distribution to an immutable manifest for one signed snapshot. The manifest fixes the audience, action-planning permission, actual collection dates, reporting expiry and selected findings. The privacy and methods reviewers must approve the same manifest before the Vice-Chancellor can distribute it. Action findings are calculated from visible distribution cells in the approved snapshot. The transaction creates the findings and audience together. The isolated test verified that withdrawal removes the audience entries used by both reporting and actions. [Verification run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47053346011)

The [shared audience access view](../supabase/migrations/20261203065630_rsu_release_access_expiry.sql) checks on each request that the report is distributed, has time remaining and has not been withdrawn. The isolated test verified expiry at the exact deadline for the report, action and comparison. It also verified that withdrawal removed the expired grants from private storage. The release workspace, authorized manifest writer and retention deletion evidence remain open. [Verification run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47054268799)

The [released report viewer](../src/app/reports/released/%5BsnapshotId%5D/page.tsx) appears under Reports for the approved audience. It uses the same table renderer as the review copy, including withheld cells. The browser run verified that sign-off alone does not enable reading, that a signed-in administrator outside the audience cannot open the report, and that withdrawal removes it from Reports and denies direct access. [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47055382473)

Validate the [RSU faculty and department list](./RSU_FACULTY_DEPARTMENT_LIST.md) with the institution, including the handling of administrative departments and nonresponses. Confirm wave comparison rules and the named disclosure reviewers. Keep the separate academic and non-academic release in the disclosure review because combining it with another table can expose small groups.

### Action planning from a released finding

The [action draft validation](../src/domain/programme/rsu-action-draft.ts) requires a released finding and an active eligible owner resolved by an authorized server read for the same organization. The draft keeps the report release, finding, affected group, evidence reference, method note, valid submission count, and baseline measure together. It takes the proposed change, owner, budget with currency and integer minor units, milestones, target value and review date. The target uses the baseline's unit and measure version. Milestones must be due by the review date.

The [private draft migration](../supabase/migrations/20261203011202_rsu_action_drafts.sql) requires a separately released finding linked to a signed snapshot. The planner must have explicit action-planning access for that snapshot, and the proposed owner must belong to its audience. Both memberships must be active in the same organization. One transaction records the plan, its ordered milestones and an audit event. An identical retry returns the saved status, while changed input conflicts.

The [private sponsor review](../supabase/migrations/20261203011626_rsu_action_sponsor_review.sql) lets the current Vice-Chancellor approve the saved draft or return it with a note. The sponsor, owner and planner need current access to the released snapshot for their respective actions. Owner eligibility is checked again at approval. A decision is fixed to the saved draft, and revisions after a request for changes require a new draft.

The [private action delivery migration](../supabase/migrations/20261203011958_rsu_action_delivery.sql) lets the assigned owner start delivery after sponsor approval, record the completion time and note for each agreed milestone, and close delivery with the final amount spent in the budget currency. The approved amount stays available alongside the actual spend. The [database checks](../supabase/tests/rsu_action_drafts.sql) passed on isolated Supabase with synthetic releases and access assignments. [Verification run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47011047144)

The [follow-up outcome validator](../src/domain/programme/rsu-action-outcome.ts) compares two released findings for a completed action in the same organization. The baseline closes before action delivery, and follow-up opens on a later calendar date than completion. The campaigns use the same versions of the population definition, questionnaire, report policy and measure, with the same measurement unit. A methods and disclosure review must cover the exact action and pair of findings. The validator takes these records from an authorized server read and returns each wave's valid submission base, the recorded target and the observed difference. For a measure expressed as a percentage, the difference is in percentage points. Staff participation and other circumstances can vary between waves.

The [private follow-up migration](../supabase/migrations/20261203012804_rsu_action_follow_up_review.sql) requires actual collection dates and the approved population version from the release writer. It records independent decisions by the designated privacy lead and methods reviewer against one completed action and its exact pair of released findings. Reviewers need current access to both reports. Reading an outcome requires two current approvals and action workspace access to both reports. The result carries the two valid submission bases, target and observed change. A request for changes stays on the saved review copy.

The [synthetic outcome tests](../tests/rsu-action-outcome.test.ts) exercise the comparison rules. The isolated database run verified rejection of missing findings, overlapping windows and mismatched population and policy. It also verified exact-pair approvals, retry, access withdrawal and the authorized result with both valid bases. [Verification run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47012339343)

The [action workspace](../src/app/reports/actions/page.tsx) opens from Reports. A planner can select a finding only after it is registered as released and the planner belongs to its audience with action-planning access. The draft form offers active owners from the same audience. The action page presents the decision to the assigned Vice-Chancellor and delivery controls to the named owner. It displays the signed-off budget alongside recorded spend. An isolated browser run passed these checks with a synthetic release and confirmed denial for a signed-out visitor, an administrator outside the release audience, and an owner removed from the audience. [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47014306452)

The [follow-up workspace](../src/app/reports/actions/%5BactionId%5D/follow-up/page.tsx) lets the designated reviewers select one comparable released pair and record each decision separately. First decisions submitted from concurrently opened pages are saved to the same pair record. A new review after a request for changes or a lost assignment preserves the earlier decisions. The browser run verified that one approval did not reveal the outcome, both approvals made the comparison available with its two valid submission counts, and withdrawing follow-up report access hid it again. The authorized release writer and scheduling approved follow-up windows remain open. [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47015878541)

### Starter Wellbeing Guide source review

The RSU pilot draft links to three editable starter drafts in **Approved resources**. They are intended for adult staff and propose English text and global applicability. A reviewer checks the cited edition, wording, audience, permission to share and referral instructions before setting the review date and approving an entry. The existing form records the approving account, approval time and review deadline. Keep the named content owner and source edition in the RSU review record.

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
