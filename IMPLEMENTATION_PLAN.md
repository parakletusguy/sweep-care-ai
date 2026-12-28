# SWEEP Care AI implementation plan

- **Reviewed:** 5 December 2026
- **Purpose:** Track the RSU adult staff pilot and plan the workflow additions in the v2 developer addendum.
- **Pilot scope:** Proposed anonymous adult staff wellbeing pilot at Rivers State University (RSU).

## Goal checklist

Check an item when its evidence is verified. Items marked **In progress** are under implementation or verification. Items marked **RSU decision** need institutional input before the dependent work can be released. Update this checklist after each build increment.

### Phase 0 · Decisions and service design

- [x] File and reconcile the v2 developer workflow addendum against the PRD, current implementation and RSU pilot decisions. [Addendum mapping](#workflow-update-v2)
- [x] Record the selected build settings for the shared anonymous link, directory-only support, subgroup reporting, the 15-submission minimum, and proposed collection and retention windows. [Decision register](./docs/RSU_PILOT_PHASE0.md#decision-register)
- [x] Assemble the faculty and department list from RSU's website and identify discrepancies for confirmation. [Faculty and department list](./docs/RSU_FACULTY_DEPARTMENT_LIST.md)
- [x] Prepare the review file for 15 website-listed faculty candidates and 97 department candidates. Verify that the questionnaire assembler and reporting policy agree on each faculty branch and preserve academic and non-academic as a separate grouping. [Classification review](./docs/RSU_FACULTY_DEPARTMENT_LIST.md#staff-classification-review-file)
- [x] Record that the Vice-Chancellor will appoint the two instrument reviewers and that the existing Vercel setup will enter privacy review. [Decision register](./docs/RSU_PILOT_PHASE0.md#decision-register) · [Hosting assessment](./docs/RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link)
- [x] Record the approved adult staff eligibility rule and the primary assignment rule for staff with multiple RSU appointments. [Decision D-02](./docs/RSU_PILOT_PHASE0.md#decision-register)
- [x] Record the approved organisational unit approach. Staff use their primary assignment, with one Central or non-faculty unit option and a separate academic or non-academic question. [Classification approach](./docs/RSU_FACULTY_DEPARTMENT_LIST.md#approved-organisational-unit-approach)
- [x] Record the approved 14-day scheduling rule and midpoint reminder. [Decision D-10](./docs/RSU_PILOT_PHASE0.md#decision-register)
- [x] Record the approved profiles for the Vice-Chancellor to appoint a wellbeing instrument reviewer and a separate survey methods reviewer. [Reviewer profiles](./docs/RSU_PILOT_PHASE0.md#who-5-instrument-review-handoff)
- [x] Record the WHO-5 scoring and incomplete-response proposal for formal reviewer assessment. [Scoring proposal](./docs/RSU_PILOT_PHASE0.md#who-5-instrument-review-handoff)
- [x] Record the dedicated survey-only Vercel hostname as the approved candidate for privacy review. [Hosting assessment](./docs/RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link)
- [x] Record the approved requirements for the draft participant privacy notice. Keep the exact wording subject to RSU privacy review. [Draft notice requirements](./docs/RSU_PILOT_PHASE0.md#draft-participant-notice-for-rsu-review)
- [x] Record that the Vice-Chancellor will appoint a named Registry delegate as pilot release operator. The Vice-Chancellor retains approval to open the pilot. [Release record](./docs/RSU_PILOT_READINESS.md#release-record)
- [x] Record that the Vice-Chancellor will designate RSU's privacy or data protection lead to lead the review, with evidence from RSU IT and security. [Hosting metadata review](./docs/RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link)
- [x] Approve the protected Vercel rehearsal project with a separate Supabase database and synthetic data only. [Approved rehearsal setup](./docs/RSU_PILOT_READINESS.md#approved-hosted-rehearsal)
- [ ] **RSU decision** Have Registry verify the faculty and department mapping. Record the exact collection dates and the named institutional reviewers and approver.
- [ ] **RSU decision** Approve the exact English WHO-5 wording, rights and attribution, scoring and missingness rules, and feedback. Approve the separate workplace stressor questions.
- [x] Prepare 30 workplace stressor topics for review and verify conditional impact, separate valid submission bases and disclosure for small groups with synthetic data. [Stressor review draft](./docs/RSU_PILOT_PHASE0.md#workplace-stressor-review-draft)
- [x] Add marking-duty branching to the English workplace draft and include the exact wording, options and reporting bases in the restricted launch worksheet. Verify both branches, removal of hidden answers, and download access with synthetic data. [Stressor review draft](./docs/RSU_PILOT_PHASE0.md#workplace-stressor-review-draft) · [Browser evidence](./docs/RSU_PILOT_READINESS.md#full-local-supabase-rehearsal)
- [ ] **RSU decision** Approve the proposed host boundary and final privacy notice. Confirm telemetry and backup retention and deletion evidence. [Hosting metadata review](./docs/RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link)

### Phase 1 · Anonymous campaign and assessment

- [x] Build and verify the organisation-first home page and **Run a Wellbeing Check** preview locally. Check eight sector previews, keyboard operation, mobile and desktop layout, all three interface languages, and the safeguarding path for groups that include under-18s. [Home page](./src/app/page.tsx) · [Host preview](./src/app/wellbeing-check/page.tsx)
- [x] Implement tenant-scoped adult host drafts with a proposed privacy mode and collection dates. Verify creator edits, administrator review, cross-organisation denial and preservation of the RSU staff draft in isolated PostgreSQL. [Database checks](./supabase/tests/host_campaign_drafts.sql)
- [x] Save an immutable host review copy for the exact revision. Verify retries, access controls and preservation of the earlier copy after editing the draft. [Database checks](./supabase/tests/host_campaign_drafts.sql)
- [x] Record the verified public support directory for an exact host review revision. Verify that private listings cannot be recorded and that withdrawing the last public listing removes the current route without erasing the check. [Support review checks](./supabase/tests/host_campaign_drafts.sql)
- [x] Attach an approved tool version to one adult host review revision. Verify scenario and tenant restrictions, wording and scoring version checks, stable retries, and the effect of withdrawing an approval. [Tool review checks](./supabase/tests/host_campaign_drafts.sql)
- [x] Bind the participant privacy notice and the appointed approver’s decision to one saved host revision. Verify permissions, ready and stale revisions, retries, and support withdrawal in isolated PostgreSQL. [Publication review checks](./supabase/tests/host_campaign_drafts.sql)
- [x] Let the host and appointed approver preview the exact bound questionnaire and private feedback rules before publication. Verify ordered wording, branching and scoring, and deny unsubmitted approver access, outside access and withdrawn tools. [Review evidence](./docs/RSU_PILOT_READINESS.md#full-local-supabase-rehearsal)
- [x] Show the exact tool's reviewed duration estimate on publication review and before participant consent. Verify that the consent button exposes the estimate and the explanation of conditional questions in Chromium. [Consent verification](./docs/RSU_PILOT_READINESS.md#full-local-supabase-rehearsal)
- [x] Prepare a local assembler for the reviewed English WHO-5, selected workplace questions and exact attribution. Verify the five-item score, incomplete responses and exclusion of workplace responses from scoring with fictional input. Verify instructions and attribution in the host and participant views. [Registration handoff](./docs/RSU_PILOT_PHASE0.md#prepare-the-exact-questionnaire-for-registration)
- [x] Add a read-only comparison of the reviewed questionnaire with the stored assessment version, tool approval digest and saved host revision. Verify exact matches and reject changed content, wrong scopes, conflicting bindings and withdrawn approvals with synthetic records. [Registration handoff](./docs/RSU_PILOT_PHASE0.md#prepare-the-exact-questionnaire-for-registration)
- [x] Connect the optional faculty, department and staff category questions to the closed-wave reporting policy. Verify that switching faculties clears the earlier department selection, unclassified submissions remain in the overall base, and the assigned reporting login withholds small and inferable department counts. [Classification handoff](./docs/RSU_PILOT_PHASE0.md#prepare-the-exact-questionnaire-for-registration)
- [x] Show reviewers a fictional group report for the selected campaign type, including withheld cells and the valid base for an example question. Verify reviewer access, the public directory and its unavailable state before publication in isolated Chromium. [Browser evidence](./docs/RSU_PILOT_READINESS.md#full-local-supabase-rehearsal)
- [x] Verify signed-in drafts, review copies, tool selection, support and publication review in the full Supabase browser stack with synthetic fixtures. [GitHub browser and database run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/51991040807)
- [ ] Register the institutionally approved tools and publication approver before any live use. [Workflow update](#workflow-update-v2)
- [x] Verify that a shared link, formatted assessment code and independently decoded QR image open the same named assessment in a signed-out mobile browser. Malformed and unknown codes fail safely, and closure blocks both the issued code and QR link. Verified with synthetic data on the local production build. [Code and QR handoff](./docs/RSU_PILOT_PHASE0.md#shared-link-survey-implementation-contract)
- [x] Verify administrator drafts, immutable review copies, and a consent and decline rehearsal tied to the selected revision.
- [x] Verify structured answer validation and rehearse atomic retry, conflict, rollback, and closure behavior in isolated PostgreSQL. [Intake and retry design](./docs/RSU_PILOT_PHASE0.md#shared-link-survey-implementation-contract)
- [x] Verify the private synthetic questionnaire and feedback in the browser, including conditional questions, skipping, reset, narrow-screen layout and support navigation without survey data. [Rehearsal design](./docs/RSU_PILOT_PHASE0.md#shared-link-survey-implementation-contract) · [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46958009469)
- [x] Verify anonymous intake and protected retry receipts against the isolated Postgres transaction. Same-answer retries create one answer, changes conflict, and closure blocks further intake. [Intake and retry design](./docs/RSU_PILOT_PHASE0.md#retry-receipt-design-for-review) · [Integration verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46960874085)
- [x] Implement publication and closure for a cleared anonymous revision. Verify exact versions, appointment authority, data separation, rejected responses, retries and closed links in isolated PostgreSQL. [Collection checks](./supabase/tests/host_campaign_drafts.sql)
- [x] Rehearse the shared link with a synthetic campaign in Chromium through the production build and an isolated PostgreSQL fixture. Verify consent and decline, conditional answers, mobile layout, cookie-free submission, a retry after a lost acknowledgement, and closure. The retry added one answer and one receipt in total. [Participant page](./src/app/wellbeing-check/take/%5Breference%5D/page.tsx)
- [x] Verify that an offline send leaves both stores empty and reconnecting leaves retry under participant control. If the server accepts a submission but its response stalls, verify that the browser offers a retry after 30 seconds and that retrying the same attempt adds no duplicate records. [Connection interruption evidence](./docs/RSU_PILOT_READINESS.md#full-local-supabase-rehearsal)
- [x] Add a repeatable host-to-participant journey to the container-backed Supabase suite. The browser scenario passed on the production build with synthetic Auth sessions, a local REST fixture and isolated PostgreSQL. The full stack run remains open. [Runbook](./docs/RSU_PILOT_READINESS.md#full-local-supabase-rehearsal)
- [x] Implement deterministic, session-only feedback bound to a reviewed assessment version. Verify complete and incomplete feedback, a zero score, repeat-safe delivery and clearing the display with synthetic responses. [Feedback contract](./docs/RSU_PILOT_PHASE0.md#shared-link-survey-implementation-contract) · [Browser evidence](./docs/RSU_PILOT_READINESS.md#full-local-supabase-rehearsal)
- [x] Conceal private survey content when the browser keeps a page for Back or Forward. Verify actual Back and Forward navigation in Chromium and simulate a retained document after submission. Confirm that a fresh consent page discards the old draft and private feedback and that no extra submission is stored. [Browser evidence](./docs/RSU_PILOT_READINESS.md#full-local-supabase-rehearsal)
- [x] Enforce the approved raw-data deletion date for anonymous collections. Verify that early closure shortens the deadline, failed deletion rolls back, and a successful run clears both stores while preserving approvals and minimal evidence. [Retention verification](./supabase/tests/host_collection_retention.sql)
- [x] Show retention evidence on the authorised publication review. Verify in Chromium that scheduled deletion becomes due, then shows verified after the database clears both stores. Verify in isolated PostgreSQL that a restored test receipt requires review. [Release runbook](./docs/RSU_PILOT_READINESS.md#anonymous-answer-retention)
- [x] Rehearse clearing raw answers and retry receipts restored after a completed deletion. Verify that the maintenance job preserves the original completion, records a separate recovery audit event, and leaves other collections intact. [Retention recovery](./docs/RSU_PILOT_READINESS.md#anonymous-answer-retention)
- [ ] Rehearse the shared participant flow and the host publication controls together on the intended stack. Verify the scoped connection, intake key provisioning, retention and deletion procedure, and platform telemetry under the approved host review. [Participant handoff](./docs/RSU_PILOT_PHASE0.md#shared-link-survey-implementation-contract)
- [ ] Connect the approved questionnaire and stressor bank, deterministic scoring, and session-only feedback. Verify decline, skip, retry, and closure on the intended host.

### Phase 2 · Support directory and Wellbeing Guide

- [x] Build the five climate and environment library views, verified COP31 and recent-date filters, and reviewer-managed source metadata. Verify matched template and protected action links, tenant isolation and withdrawal in Chromium against isolated PostgreSQL. [Library rehearsal](./docs/RSU_PILOT_READINESS.md#climate-and-environment-library-rehearsal)
- [ ] Review the starter climate sources, approve the exact editions and permitted uses, then rehearse the published library on the intended host. [Source review candidates](./docs/RSU_PILOT_READINESS.md#climate-and-environment-library-rehearsal)
- [x] Verify member and guest directory access, public listing approval and withdrawal, and the support link in the participant rehearsal.
- [x] Keep the verified public directory accessible from a known closed participant link. Verify keyboard navigation without cookies or referrers, rejection of closed submissions, and removal of the link when the last public listing is withdrawn. [Hosting rehearsal](./docs/RSU_PILOT_READINESS.md#survey-only-deployment-candidate)
- [x] Record the RSU Medical Centre and the Guidance and Counselling Unit as the first support directory candidates to verify. [Directory review](./docs/RSU_SUPPORT_DIRECTORY_REVIEW.md)
- [ ] **RSU decision** Verify the candidates' adult staff eligibility, contact routes, hours, after-hours instructions and accessibility, then approve the exact public listings. [Directory review](./docs/RSU_SUPPORT_DIRECTORY_REVIEW.md)
- [x] Prepare three cited starter Guide drafts. Verify in the isolated app that a draft appears in search only after approval, links to the original source, and is omitted from new searches after withdrawal. [Starter source review](./docs/RSU_PILOT_PHASE0.md#starter-wellbeing-guide-source-review) · [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46908299820)
- [x] Record the RSU wellbeing or safeguarding lead as accountable for the participant Wellbeing Guide. Relevant policy and service owners verify local instructions before publication. [Guide ownership and review](./docs/RSU_PILOT_PHASE0.md#starter-wellbeing-guide-source-review)
- [ ] **RSU decision** Name the appointed Guide owner, approve exact starter answers and review dates, and verify the local staff policy and service instructions. Then add approved entries and verify them on the intended host. [Guide ownership and review](./docs/RSU_PILOT_PHASE0.md#starter-wellbeing-guide-source-review)

### Phase 3 · Protected reporting and action planning

- [x] Record the approved first-wave report audience policy. Limit workspace access to the Vice-Chancellor and named RSU leaders responsible for acting on findings. Keep aggregate report downloads disabled throughout the first wave. [Report approval policy](./docs/RSU_PILOT_PHASE0.md#approved-build-settings)
- [x] Build a programme from an eligible released finding. Verify the reviewed source, partners, delivery plan, budget, milestones, Vice-Chancellor approval, follow-up dates and the dual-reviewed outcome in isolated PostgreSQL and Chromium. [Programme Builder checks](./docs/RSU_PILOT_PHASE0.md#programme-builder-from-a-released-finding)
- [x] Generate the leadership brief, donor brief, implementation plan and participant **You said, we did** summary. Rehearse exact-copy disclosure decisions, access for approved recipients, download and withdrawal with synthetic data in Chromium and isolated PostgreSQL. [Programme summary verification](./docs/RSU_PILOT_READINESS.md#programme-summary-release)
- [ ] Approve the RSU programme options, exact recipient lists, disclosure rules and distribution channels. Verify the programme workflow and recipient exports on the intended host.
- [x] Verify both assistants with synthetic data in Chromium and isolated PostgreSQL. The participant Guide uses current participant-approved sources. The organisation planning assistant uses a single eligible released finding and its reviewed programme options. Verify unsupported requests, denial of personal and case data, and withdrawal. [Assistant checks](./docs/RSU_PILOT_PHASE0.md#assistant-source-and-access-verification)
- [x] Verify subgroup suppression, distinct valid bases for exposure and impact, and disclosure checks across the closed-wave candidate tables.
- [x] Produce a protected score distribution from the locked questionnaire and reviewed report ranges. Verify the valid score base, zero scores, incomplete responses, small-cell suppression, retry and reviewer-only visibility. [Score reporting evidence](./docs/RSU_PILOT_READINESS.md#prepare-a-closed-wave-report-candidate)
- [x] Verify the private snapshot reader, independent privacy and methods decisions, audited access, and Vice-Chancellor sign-off in isolated Supabase. [Verified sign-off workflow](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46898911811)
- [x] Validate action drafts against a released finding and an eligible owner, including budget, target, milestones, and review date.
- [x] Verify follow-up comparison rules with synthetic released findings. Check the exact reviewed pair, comparable measures and populations, and each wave's valid submission count. [Action outcome rules](./docs/RSU_PILOT_PHASE0.md#action-planning-from-a-released-finding)
- [x] Verify the approved follow-up view with synthetic releases. It shows the submission totals, counts outside the valid base, the change in submission volume and recorded action delivery where the approved evidence supports them. It labels unique staff coverage as unavailable and explains why eligibility changes require separate reporting. [Follow-up reporting evidence](./docs/RSU_PILOT_PHASE0.md#action-planning-from-a-released-finding)
- [ ] **RSU decision** Approve a denominator and method for unique staff coverage under D-08 before calculating a coverage rate for the shared link. [Decision register](./docs/RSU_PILOT_PHASE0.md#decision-register)
- [x] Generate a report snapshot from synthetic closed-wave submissions and verify its saved totals, withheld cells, and reviewer-to-sponsor handoff in the browser. [Snapshot journey](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46904778849/attempts/2)
- [x] Verify private storage of action drafts, budgets and milestones with synthetic releases. Check the planner, owner and sponsor permissions, and verify that the sponsor decision and audit record survive retries. [Isolated database run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47010501745)
- [x] Verify that the assigned owner can start delivery after sponsor approval, record each milestone once and close the action with the final spend. Preserve the original budget and verify that removing report access blocks delivery writes. [Isolated delivery run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47011047144)
- [x] Verify the two independent decisions on the exact follow-up pair for a completed action. Withhold the outcome when approval or access is missing and preserve each wave's valid base in the authorized result. [Isolated follow-up run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47012339343)
- [x] Verify through Reports that planners draft from a released finding, the Vice-Chancellor decides, and the owner records milestones and spend. Verify denial before release, without audience access, and after access is withdrawn. [Action workspace journey](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47014306452)
- [x] Verify that two reviewers can open the same pair, save separately and give the owner the approved outcome with both valid counts. Verify that withdrawing follow-up report access hides the result. [Follow-up browser journey](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47015878541)
- [x] Verify restricted distribution against a synthetic signed snapshot and its exact reviewed audience. Confirm that withheld cells cannot become action findings, and withdrawal removes report and action access. [Isolated distribution run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47053346011)
- [x] Verify that an expired release closes report access and the corresponding action and follow-up paths, including reviewer decisions and owner writes. Confirm withdrawal removes expired grants. [Isolated expiry run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47054268799)
- [x] Verify that an authorized reader can open a released report in the browser with suppressed cells still withheld. Verify that other administrators cannot read it and withdrawal removes it from the list and direct route. [Released report journey](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47055382473)
- [x] Show the approved collection dates and population version on the released report. Explain accepted submissions, per-measure valid bases and unavailable unique staff coverage. Verify that unauthorized and expired reads reveal no report context. [Release evidence](./docs/RSU_PILOT_READINESS.md#prepare-the-release-manifest)
- [x] Show approved faculty and department names in the reviewer and reader tables. Verify that only groups already in the report receive labels, withheld values remain hidden, and users outside the approved audience cannot see the report. [Report label checks](./supabase/tests/rsu_closed_wave_reporting.sql)
- [x] Verify through the app that the privacy and methods reviewers approve the exact audience and findings, the Vice-Chancellor releases the report, and the privacy lead can withdraw access. [Release review journey](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47101065999)
- [x] Generate a disclosure-review snapshot from the authorised closed collection using the restricted worker login. Verify that the saved result withholds the small subgroup, binds the approved notice, questionnaire and policy, and records the actual dates and population version. [Closed-wave checks](./supabase/tests/rsu_closed_wave_reporting.sql)
- [x] Prepare the release manifest for an exact signed snapshot using the assigned delegate. Verify that cross-organisation recipients and withheld findings are rejected and that a prepared manifest enters privacy, methods and sponsor review. [Manifest preparation](./docs/RSU_PILOT_READINESS.md#prepare-the-release-manifest)
- [x] Enforce the approved release expiry with a 12-month aggregate cap. Verify that report and assistant access close before deletion, the maintenance job clears stored values and release grants, and a failed run preserves the prior state. Rehearsed with synthetic data in isolated PostgreSQL and Chromium. [Retention evidence](./docs/RSU_PILOT_READINESS.md#released-aggregate-retention)
- [ ] Configure the RSU-approved source, worker and delegate logins, the release audience and the retention schedule on the intended host. Verify scheduled deletion evidence, backup expiry and export handling there.
- [x] Schedule a follow-up from a completed action tied to a current released finding. Verify that the owner or planner can propose dates after completion, the Vice-Chancellor decides on the exact revision, and stale or cross-organisation requests fail. The Next.js forms passed in Chromium against isolated PostgreSQL with synthetic Supabase identities. [Scheduling checks](./supabase/tests/rsu_action_drafts.sql)
- [x] Bind the approved follow-up window to the exact publication revision and matching questionnaire. Verify one publication per window, loss of participant access after baseline withdrawal, and matching policy, population and action in reporting. Chromium verified the publication form with synthetic accounts and isolated PostgreSQL. [Isolated checks](./supabase/tests/host_campaign_drafts.sql)
- [ ] Rehearse the linked follow-up collection and comparison on the intended host with RSU’s approved configurations. [Action plan design](./docs/RSU_PILOT_PHASE0.md#action-planning-from-a-released-finding)

### Phase 4 · Pilot readiness and release

- [ ] **RSU decision** Name the Senate pulse owner and approve the exact questions, accessible response window, and overall disclosure rules.
- [x] Rehearse the Senate meeting pulse separately with synthetic data in Chromium and isolated PostgreSQL. Verify QR and direct-link access, keyboard and mobile operation, optional responses, closure, independent disclosure protection and Secretariat follow-up. [Senate rehearsal](./docs/RSU_PILOT_READINESS.md#senate-meeting-pulse-rehearsal)
- [ ] Rehearse the RSU-approved Senate edition, its accessible alternative, retention and overall release on the intended host.
- [x] Deploy the pilot administration foundation to Vercel and verify the initial production database migrations. [Production rollout record](./docs/RSU_PILOT_READINESS.md#pilot-administration-production-rollout) · [Live Vercel URL](https://sweep-care-ai.vercel.app)
- [x] Deploy the verified v2 application to production Vercel with RSU collection closed. Verify the live homepage, unavailable staff questionnaire and assessment code, rejected staff submission, and unavailable Senate pulse. [Live Vercel URL](https://sweep-care-ai.vercel.app) · [Deployment record](./docs/RSU_PILOT_READINESS.md#verified-v2-production-deployment)
- [x] Verify the private readiness panel against a saved revision and current public support directory.
- [x] Verify the browser cookie boundary in isolated Chromium. The signed-in session cookie reaches a public path on the app hostname and stays off a different hostname. Review a dedicated survey hostname before launch. [Hosting assessment](./docs/RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link) · [Browser comparison](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47002822950)
- [x] Verify the standalone, read-only rehearsal in isolated Chromium. The separate hostname receives no staff session cookie, sets no cookie and exposes no sign-in or submission route. [Hosting assessment](./docs/RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link) · [Isolation checks](https://github.com/parakletusguy/sweep-care-ai/actions/runs/47004352290)
- [x] Build a survey-only deployment profile and rehearse the working intake on a dedicated local hostname. Verify the approved link and QR target, cookie separation, route and method restrictions, successful submission and retry, and closure. [Survey hosting candidate](./docs/RSU_PILOT_READINESS.md#survey-only-deployment-candidate)
- [x] Verify the closed rehearsal over HTTPS on a separate, protected Vercel Preview. Check access protection, response headers, crawler directives and submission rejection. [Preview verification](./docs/RSU_PILOT_READINESS.md#protected-vercel-rehearsal)
- [x] Verify the Vercel CLI application file inventory and clean build. Check which linked Vercel projects have Preview protection and whether the main project's Preview uses isolated database variables. [Preview packaging and configuration](./docs/RSU_PILOT_READINESS.md#application-source-for-a-protected-vercel-preview)
- [x] Add a repeatable read-only host check. Verify both staff aliases and the existing Vercel protection redirect over HTTPS. Verify the survey-only route and response assertions on the local production build. [Host check evidence](./docs/RSU_PILOT_READINESS.md#read-only-host-probe)
- [x] Add a read-only preflight for the survey intake login. Verify the required grants, denial of selected operational functions and direct collection access, and logging-setting capture with synthetic logins. [Intake login preflight](./docs/RSU_PILOT_READINESS.md#read-only-intake-login-preflight)
- [x] Require verified TLS for remote survey database connections. Verify with the installed driver that a trusted certificate succeeds and that an untrusted certificate, hostname mismatch and plaintext fallback are rejected. [Survey hosting configuration](./docs/RSU_PILOT_READINESS.md#survey-only-deployment-candidate)
- [x] Verify that an administrator can download the draft launch review for the exact saved revision, with current directory status and spaces for sign-offs. Verify that signed-out and other-organization requests cannot retrieve it. [Release worksheet](./docs/RSU_PILOT_READINESS.md#release-record) · [Browser verification](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46962572487)
- [x] Verify that the launch worksheet shows the last response day and separate sections for the appointed reviewers. Check that the reporting worker accepts the equivalent reviewed window and rejects a host configured to collect for an extra day. [Release worksheet](./docs/RSU_PILOT_READINESS.md#release-record) · [Database boundary checks](./supabase/tests/rsu_closed_wave_reporting.sql)
- [x] Include the approved eligibility, scheduling, review ownership and first-wave reporting instructions in the restricted launch worksheet alongside the saved campaign details. [Release worksheet](./docs/RSU_PILOT_READINESS.md#release-record)
- [x] Bind the RSU collection clearance to the exact saved review before publication. Verify mismatched dates or notice, missing eligibility wording, the retention cap, and denial of a substituted report source. Verify that the appointed approver can see the linked revision before opening the synthetic collection. [Clearance procedure](./docs/RSU_PILOT_READINESS.md#release-record)
- [x] Verify that saving a second pilot review copy opens the saved revision, preserves the first copy and rejects cross-origin and unauthorized submissions. The full isolated browser and database suite passed. [Verification run](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46904778849/attempts/2)
- [x] Rehearse collection pause and recovery with synthetic data in Chromium and isolated PostgreSQL. Pause blocks the original invitation, an already-open tab and retries. Only the appointed approver can resume. The same invitation and deletion deadline apply after recovery. [Monitoring and pause procedure](./docs/RSU_PILOT_READINESS.md#monitoring-and-pause-procedure)
- [x] Verify the anonymous participant flow by keyboard at a 320-pixel viewport in isolated Chromium. Check required-answer focus and instructions, submission and retry announcements, feedback focus, and the support link's new-tab description. [Local accessibility evidence](./docs/RSU_PILOT_READINESS.md#full-local-supabase-rehearsal)
- [x] Run the local automated accessibility and reflow checks at 320 CSS pixels for consent, questions, the required-answer error, private feedback, the verified public directory and the closed survey. [Automated accessibility evidence](./docs/RSU_PILOT_READINESS.md#full-local-supabase-rehearsal)
- [ ] Confirm the intended survey host and migration inventory, then record authorization for the exact Supabase migration range and provision the scoped intake configuration. [Deployment record](./docs/RSU_PILOT_READINESS.md#verified-v2-production-deployment) · [Hosting review](./docs/RSU_PILOT_READINESS.md#hosting-metadata-review-for-the-shared-link)
- [ ] Connect the protected rehearsal deployment to its isolated Supabase database. Verify deployment protection and database isolation before seeding synthetic fixtures. [Approved rehearsal setup](./docs/RSU_PILOT_READINESS.md#approved-hosted-rehearsal)
- [ ] Rehearse the complete survey on the intended host with synthetic data. Verify accessibility, privacy and retention, support navigation, reporting, monitoring, and pause and recovery procedures. [Release runbook](./docs/RSU_PILOT_READINESS.md)
- [ ] **RSU decision** Record the named Registry delegate and obtain the signed readiness record and Vice-Chancellor authorization before opening the pilot to staff.

### Later releases

- [ ] Phase 5 · Multi-sector expansion. Confirm the access, consent, safeguarding, and content rules for each audience. [Phase 5 plan](#phase-5--multi-sector-expansion)
- [ ] **Field pilot decision** Confirm the community sites, local partners, languages, recruitment approach, trained field roles, and support and release arrangements before collection.
- [ ] Phase 5 · Rehearse two approved NGO community sites. Verify assigned fieldwork, offline support guidance, replay-safe synchronisation and protected community and donor outputs.
- [ ] Phase 6 · National survey and publication. Approve the statistical and fieldwork protocol before building offline collection, reproducible estimates, and publication controls. [Phase 6 plan](#phase-6--national-survey-and-publication-workflows)
- [ ] Record evidence for the university and community pilot offers, including buyer, budget, delivery cost, repeat use, renewal interest and a documented decision informed by the findings.

## Executive summary

The verified v2 application is live on Vercel. The isolated Supabase and Chromium rehearsal passed, and the live checks confirmed that staff and Senate collection are closed. The RSU staff pilot still needs institutional approvals, a separately authorized database and intake rollout, a synthetic rehearsal on the intended survey host, and the Vice-Chancellor's signed authorization. [Deployment record](./docs/RSU_PILOT_READINESS.md#verified-v2-production-deployment) · [RSU decision register](./docs/RSU_PILOT_PHASE0.md#decision-register)

The [original developer specification](./SweepCare_AI_Developer_Specification.docx) defines the pilot scope and acceptance criteria. The [v2 developer workflow addendum](./SweepCare_AI_Developer_Workflow_Update_v2.docx) replaces its public home and campaign entry requirements and adds the workflows below. The [PRD](./PRD.md) provides the platform-wide requirements and safety baseline. Approved RSU decisions govern the pilot configuration. Record approvals in the [decision register](./docs/RSU_PILOT_PHASE0.md#decision-register) and resolve conflicts using the [source hierarchy](./GEMINI.md#1-source-of-truth-hierarchy-prd-108).

The sequence is decision and service design first, then the anonymous assessment and support separation, then protected reporting and action planning, followed by operational readiness and a controlled adult pilot. Multi-sector expansion and national survey methodology are later releases.

## Workflow Update v2

The supplied copy was verified against the [addendum at the repository root](./SweepCare_AI_Developer_Workflow_Update_v2.docx). Both have SHA-256 `A02FD78D56AB0E19F4C0037B64B01342BC73D57B329CA98E7EA2FDB61A5E9E06`. Use the root copy for product requirements and the [RSU decision register](./docs/RSU_PILOT_PHASE0.md#decision-register) for approved pilot settings and release decisions.

Start with the public navigation and shared campaign design while the institutional reviews proceed. The first RSU release still needs independent approval for the staff assessment and Senate pulse. Prototype the community workflow with synthetic cases before arranging a field pilot. Apply the existing versioning, role, support, reporting and accessibility requirements to each workflow.

| Workstream | Current evidence | Updated acceptance and release gate |
| --- | --- | --- |
| Organisation-first home and direct entry | The local home page has eight sector previews, example outputs, organisation sign-in, resources, support and a code entry page. Browser checks verified a synthetic code and decoded QR image opened the same approved assessment, and closure blocked both. | Verify invitations on the approved production host with its actual origin and release settings. |
| Host setup and shared campaign | The local preview sends the adult scenario and organisation to private drafts. A host can save a fixed copy, attach a reviewed tool version, record a public support route and submit a privacy notice. Isolated Chromium verified the questionnaire, feedback, fictional protected group report and directory before opening. An appointed approver can publish a shared link, code and QR image after the host and retention review is recorded. The database removes anonymous answers and retry receipts together on the approved deletion schedule and records the completion. | Rehearse the review and participant paths on the intended host. Confirm the accountable owner, approved tool and approver, release host, credentials, scheduled retention work and collection window. Rehearse urgent disclosure with an approved responder workflow in releases that collect such disclosures. |
| RSU staff and Senate tracks | The two workflows have separate consent, collection and reporting paths. The local Senate rehearsal passed for the 60–90 second draft tool, QR and text link, overall-only disclosure and a Secretariat action. | Confirm the staff WHO-5 and separate workplace stressors. Demonstrate that marking questions appear only for staff with marking duties. Obtain separate RSU approval for the Senate wording, response window, accessible alternative and disclosure rules before rehearsal on the intended host. |
| NGO and community recovery | Tenant, directory and aggregate controls can be reused. Site assignment, private assisted offline capture and sync are open. | Confirm Bille, Alakitu or other site names, boundaries, partners, field permissions, languages and recruitment method. Separate household needs and individual wellbeing, and label resident reports, observations and verified environmental evidence distinctly. Verify encrypted local storage, site-bound access, offline support instructions, accurate pending status and no duplicate sync. Give convenors protected summaries. Keep individual records, exact locations and confidential referrals within authorised roles. Environmental attribution, diagnosis and compensation require separate evidence and processes. |
| Programme Builder and Guide | Eligible released findings open the Programme Builder. A current reviewed option, its source, partners and delivery arrangements are saved on the protected action. Synthetic checks cover programme delivery, follow-up counts and missingness from approved bases, and exact-copy approval and download for four audience-specific summaries. The two assistants passed tests for distinct audiences, reviewed sources and refusal behavior. | Approve the RSU options, verify recipient exports and rehearse repeat reporting on the intended host. Obtain the institutional approval for unique staff coverage before reporting a rate. Expand the participant Guide toward 500 reviewed questions and answers, and verify both assistants on the intended host. |
| Climate and environment library | The local build supports Community, Field Teams, Programme Design, Policy and Training views with reviewed source metadata and links beside matched templates and protected actions. Isolated checks cover the COP31 boundaries, recent editions, tenant access and withdrawal. | Approve the starter editions, verify rights and intended uses, and rehearse the library on the intended host. |
| Commercial validation | The addendum proposes two offers and prospective pilot settings. | Test university annual licensing and funded community project licensing with implementation support. Record actual institutional buyer, budget, costs, repeat use, renewal interest and decisions informed by the pilot. Treat commercial claims as open until evidence is available. |

The public catalogue covers Company or Industry, Church or Faith Organisation, NGO or Community Organisation, University or Tertiary Institution, School, Trainer or Event Organiser, Government or Public Agency, and Health or Humanitarian Organisation. Sector selects templates and terminology. Allow reviewed templates to be used across sectors where appropriate. Workspace roles control access. Confirm child safeguarding before enabling learner participation. Label open-link government feedback as participant responses and apply the separate national survey protocol before making population estimates.

The shared setup covers quick pulses, baselines, post-incident or community needs assessments, and follow-up evaluations as the relevant audiences are approved. For each offered tool, show the purpose, intended audience and age range, completion time, limits and example output. Keep validated wording and scoring fixed within the reviewed version. Review any editable local items and their skip rules with the same campaign copy.

For Phase 5 acceptance, demonstrate a lecturer launching a class pulse from an existing workspace, a centre manager assigning an improvement to address a group barrier, and a training coordinator comparing the same measure before and after a delivery change. Include a later response window, protected group results, and a follow-up on the same approved tool version. Use the separately governed field pilot to demonstrate two site assignments, private offline capture, replay-safe synchronisation and reviewed community and donor outputs.

Keep pending RSU decisions in the decision register until the responsible authority records approval. The Vice-Chancellor will appoint the instrument reviewers. The existing Vercel setup is the candidate for privacy review. Add Senate-specific approval of the instrument, response window and disclosure rules before publication. Confirm community fieldwork, consent, support, evidence and release arrangements before collection. The addendum's examples and publisher list guide review. Use verified sources and reviewed wording in active instruments and published resources.

## Execution status

| Phase | Status | Evidence / next gate |
| --- | --- | --- |
| 0 — Decisions and service design | The shared link, directory-only support, subgroup reporting, 15-submission minimum, English WHO-5 review, collection and retention settings are recorded. The workplace stressor draft is ready for reviewer selection. | [Approved build settings](./docs/RSU_PILOT_PHASE0.md#approved-build-settings), [RSU website faculty and department list](./docs/RSU_FACULTY_DEPARTMENT_LIST.md). Institutional structure, instrument use, notice and release sign-offs remain pending. |
| 1 — Anonymous campaign and assessment | The local build supports a participant link, code and QR image for an approved collection, with consent, exact questionnaire versions, atomic answer and retry receipt storage, closure and raw-data retention. Synthetic checks passed in an isolated browser and database. | [Implementation contract](./docs/RSU_PILOT_PHASE0.md#shared-link-survey-implementation-contract). The production host, instrumentation, notice and campaign release require approval and rehearsal. |
| 2 — Support workflow and Wellbeing Guide | The participant rehearsal links to the guest directory when a current listing has public approval. The reviewer form includes three editable RSU starter drafts with citations. The tenant climate library passed an isolated browser rehearsal. | [Support directory review](./docs/RSU_SUPPORT_DIRECTORY_REVIEW.md), [Guide content review](./docs/RSU_PILOT_PHASE0.md#starter-wellbeing-guide-source-review) and [climate library review](./docs/RSU_PILOT_READINESS.md#climate-and-environment-library-rehearsal). Current service details, public listings and approved editions remain pending. |
| 3 — Protected reporting and action planning | The restricted closed-wave worker saves disclosure-checked snapshots and the delegate can prepare a manifest. The Programme Builder records reviewed sources, delivery and approved follow-up dates. Isolated checks cover comparisons, deletion of expired aggregates and recipient-only programme exports. | [Release contract](./docs/RSU_PILOT_PHASE0.md#subgroup-reporting-release-contract), [programme summary release](./docs/RSU_PILOT_READINESS.md#programme-summary-release) and [aggregate retention](./docs/RSU_PILOT_READINESS.md#released-aggregate-retention). Institutional assignments, recipient approval and intended-host retention and rehearsal remain open. |
| 4 — RSU pilot readiness and release | The verified v2 application is live with collection closed. The readiness panel checks the selected review copy and support directory availability. Administrators can download a draft launch review for that revision. | Institutional sign-offs, the authorized database and intake rollout, and the intended-host rehearsal remain open. [Deployment record](./docs/RSU_PILOT_READINESS.md#verified-v2-production-deployment) · [Release worksheet](./docs/RSU_PILOT_READINESS.md#release-record) |
| 5 — Multi-sector expansion | Not started. | Requires sector-specific policy and content review. |
| 6 — National survey and publication | Not started. | Requires an approved statistical protocol and fieldwork controls. |

### Verification evidence recorded so far

- Vercel promoted `7357460` on 2 December 2026 after all four pilot administration and guest directory migrations were applied and verified in live Supabase. Both production domains pointed to that build at the time. [Initial rollout](./docs/RSU_PILOT_READINESS.md#pilot-administration-production-rollout) · [Current v2 deployment](./docs/RSU_PILOT_READINESS.md#verified-v2-production-deployment)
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

1. An RSU adult staff pilot with anonymous participation, private in-session feedback, stressor reporting, a reviewed starter guide, protected group reporting and follow-up actions. The specification proposed a voluntary support request. The user's 3A decision sets the pilot support path to the verified service directory, where participants choose whether to contact a service directly.
2. Multi-sector expansion for students, trainers and industry, with confidential supported workflows, localization and growth toward 500 reviewed guide answers.
3. A national survey workflow with offline collection, sampling methods, weighting, uncertainty, geographic disclosure controls and publication review.

The first release is for adults. Before opening it, record institutional ownership, verified directory listings, approved content and instrument rights, privacy settings and reporting rules in the signed release record.

The specification is not a full technical blueprint: its “Engineering requirements” heading has no body content. Use the current Next.js/TypeScript/Supabase architecture unless a separately approved architecture decision changes it. Do not introduce the alternate services, queues or vector database proposed in the older phased roadmap without a product and engineering decision.

## Current implementation assessment

The [Goal checklist](#goal-checklist) links the evidence for the current working tree. The [October completion plan](./docs/COMPLETION_PLAN.md) records the earlier foundation. The [production rollout record](./docs/RSU_PILOT_READINESS.md#pilot-administration-production-rollout) identifies the verified Vercel build and live migrations.

| Area | Current evidence | Remaining pilot work |
| --- | --- | --- |
| Host and participant assessments | Local host drafts, saved review copies, exact tool versions, signed-in approval and guest link, code and QR entry. The synthetic participant rehearsal covered consent, conditional items, retry and closure. | Run the full local Supabase journey, then rehearse on the reviewed host with the approved staff instrument and notice. |
| Anonymity and retention | The local design isolates anonymous answers and retry receipts behind scoped intake functions. Transactional checks cover early closure and scheduled deletion. | Confirm the Vercel hosting boundary, credential provisioning, telemetry, backup expiry and production deletion evidence. |
| Support and Guide | The pilot uses a directory with public approval and withdrawal. The participant Guide uses current approved sources. | Confirm RSU services, hours, accessibility, publication wording and starter answers with named reviewers. |
| Population reporting and outcomes | Synthetic closed waves, small-group suppression, exact audience approval, protected release, comparison and expiry have isolated evidence. | Confirm the RSU population mapping, approved scoring and disclosure rules, release audience and worker assignments. |
| Programmes and resources | Isolated checks cover a programme from a released finding, independent review of a follow-up comparison, recipient-only summaries and the climate library. | Approve RSU programme options, recipients, distribution, climate editions and permitted use. Rehearse these workflows on the intended host. |
| Later fieldwork | Sector and community scenarios have local previews. | Deliver the separately governed two-site community rehearsal, and approve the national survey protocol before implementing representative estimates. |

## Decisions governing pilot release

The decision register distinguishes approved build settings from institutional sign-offs still required for launch. [RSU decision register](./docs/RSU_PILOT_PHASE0.md#decision-register)

| Decision | Why it blocks implementation | Safe planning assumption until resolved |
| --- | --- | --- |
| Anonymous model and promise | Hosting and network metadata can create linkability even when the answer store has no identity fields. | The approved build uses a shared link for eligible adult staff, without sign-in or a roster. Each retry of the same attempt counts once. Review provider metadata, retention, support navigation and administrator visibility before approving the anonymity promise. |
| Personal feedback versus anonymity | The spec promises private feedback while anonymous participation prevents personal history and later retrieval. | Show feedback only in the active session; do not persist it to an account. Keep longitudinal personal feedback off unless the participant separately chooses an approved identified workflow. |
| Survey consent, notice and withdrawal | Consent must explain what is and is not anonymous, who can view aggregates, retention, optional text, support limits and withdrawal limitations after anonymous submission. | No collection until the participant notice and consent/decline path are approved. Do not imply that an already unlinked anonymous response can be retrieved or withdrawn. |
| WHO-5 rights, language and scoring | Use requires approved wording, population suitability, rights/attribution review and a versioned scoring implementation. Its official two-week recall and six-point response scale must not be changed by the app. | Do not ship WHO-5 content or interpretation until the owner and qualified reviewer approve the exact instrument version and use. Keep custom stressor items distinct from validated instrument items. |
| Interpretation and escalation | Wellbeing feedback and referral copy can be mistaken for diagnosis or emergency monitoring. | No diagnostic labels, score-only crisis flags or unstaffed alert promises. Publish only verified local support information and state staffed hours and response expectations. |
| Reporting disclosure rules | Small-cell suppression alone does not prevent reconstruction across complementary filters, waves, totals and exports. | Keep reporting disabled until a privacy officer approves the threshold, secondary suppression, minimum bases, filters, release policy and tests. Do not reuse an unapproved K value as a product decision. |
| Eligible population and invitation denominator | A reliable denominator is needed for response coverage; identifying invitation data must stay separated from anonymous answers. | Report a denominator only when it is verified and cannot be joined to answers. Otherwise label coverage unavailable and report response counts only under the approved disclosure policy. |
| Service directory operating model | Staff need current information about how and when to contact each service. | Verify and approve the exact public listings and service hours. A staffed request workflow would require a separate decision and its own named coverage and rehearsal. |
| Institutional approvals | The eligibility rule is approved for planning. Exact collection dates, questionnaire approval and named owners are pending. | Record institutional approvals on the exact campaign copy and obtain Vice-Chancellor sign-off before opening collection. |

## Delivery plan

### Phase 0 — Confirm decisions and service design

**Design work**

- Confirm sponsor, pilot population, staff categories, language, recruitment and closure dates, response expectations and release owner.
- Map information flows for the shared link, anonymous answers, private feedback, public directory navigation, audit data and reporting. Produce a privacy assessment and a plain-language participant promise.
- Define the participant journey from campaign landing and consent through assessment, skip and exit, private in-session feedback, directory access and post-close behavior.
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
- Verify the separation between the shared invitation, survey responses and other product data. Check database access, audit events, links, provider logs, analytics and directory navigation against the approved anonymity promise.
- Implement accessible mobile-first campaign entry and check-in with visible privacy mode, completion estimate, skip and decline choices, and a retry state. Keep unsent answers in the active tab and offer the verified directory before consent, after submission and after closure while current public listings are available.
- Use the approved shared-link model with immutable instrument versions and repeat-safe submission. A retry of the same attempt counts once. An eligible adult can start a new attempt.
- Configure the approved wellbeing instrument as a versioned instrument with exact official text, response labels, recall period, scoring and missing-data rules. Keep local stressor content in a separate module and version.
- Build the structured stressor bank with separately calculated exposure and impact denominators, impact follow-ups where applicable, “Not applicable” and “Prefer not to answer” states, and duty-based branching for marking questions.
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
- Confirm eligible groups, invite and distribution method, dates, approved language and instrument, public directory and verified service hours, reporting threshold, retention and release approval.
- Rehearse campaign approval, publication and closure, submission retries, the current and unavailable directory states, protected exports and rollback and recovery in a non-production environment.
- Complete migration replay, database-level tenant and role tests, anonymity/linkability review, disclosure tests, AI retrieval/refusal evaluations, and end-to-end journeys with synthetic data in an isolated test environment.
- Prepare launch checks and monitoring for submission failures, directory availability, retention jobs and report access. Confirm an owner and a pause procedure.
- Publish only after the institutional sponsor has approved the pilot and all readiness gates pass. The current deployment or preview status alone is not pilot approval.

**Exit gate:** signed pilot readiness record and demonstrated end-to-end workflows; any unmet gate leaves the affected capability disabled.

### Phase 5 — Multi-sector expansion

- Add student, training and industry modules only after the relevant audience, safeguarding, consent and content policies are reviewed.
- Add confidential identified support workflows as a separately labelled mode, with distinct notice and access rules from anonymous surveys.
- Expand localization with qualified human review of interface copy and instruments. Preserve original approved instrument versions; never imply that interface translation validates a measure.
- Grow the approved Wellbeing Guide toward the 500-entry target through content operations and review, not synthetic placeholder records.
- Add cohort training check-ins and session adjustment records with group-only reporting and private participant feedback.
- Rehearse the community workflow at two approved sites with separate household needs and individual wellbeing measures, assigned fieldworkers, private offline capture and replay-safe sync, verified offline support instructions, and reviewed community and donor outputs.

**Exit gate:** each sector is independently approved for its age groups, language, assessment content, privacy promise and support capacity.

### Phase 6 — National survey and publication workflows

- Design citizen pulse and population survey as different collection modes with accurate respondent labels and data-use notices.
- Extend offline capture and synchronization to national fieldwork after the national protocol and its device security, local encryption, queue retry, conflict handling, shared-device privacy and revocation requirements are approved.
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
- `src/app/wellbeing-check/` — anonymous pilot campaign review, participant notice, submission and repeat-safe behavior.
- `src/app/reports/` — persisted privacy-protected reporting and unavailable/error states.
- `src/app/assistant/`, `src/app/api/assistant/`, `src/domain/ai/` — reviewed RSU guide retrieval, metadata, search variants, citations and refusal behavior.
- `src/domain/assessment/`, `src/domain/scoring/`, `src/domain/analytics/`, `src/domain/outcomes/` — versioned instruments, stressor responses, approved score calculation, protected aggregates and cautious comparisons.
- `src/app/support/public/`, `src/app/admin/support-directory/` — directory-only pilot support, public display approval and withdrawal.
- `src/domain/programme/`, `src/domain/outcomes/` — persistent action ownership, approval, delivery and follow-up.
- `src/domain/i18n/`, `src/app/globals.css`, `src/components/` — reviewed language, accessible interaction states and responsive pilot screens.
- `supabase/migrations/`, `supabase/tests/`, `tests/` — additive schema changes, RLS/grant/immutability/privacy verification and end-to-end flows after the data model is approved.
- `docs/` — decision records, data-flow/threat model, pilot runbook, content governance, release evidence and refreshed status documentation.

## Definition of done for the RSU pilot

- Sponsor, population, dates, instrument rights/wording, privacy mode, consent, support operation, retention and release approval are recorded.
- Participant and administrator designs are reviewed for accessibility, privacy clarity and failure/recovery states.
- Anonymous answers cannot be linked to identities by application/database roles, administrator views, audit records, logs, exports or support workflows under the approved threat model.
- Assessment versions and scoring are immutable, reproducible and appropriate to the approved instrument; no score alone creates a crisis event.
- The separate support directory displays only current verified services. Participants choose whether to contact a service directly.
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
