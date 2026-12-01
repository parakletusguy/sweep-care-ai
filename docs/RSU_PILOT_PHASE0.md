# RSU pilot Phase 0 design and decision register

- **Status:** Design proposal; owner decisions pending
- **Date:** 1 December 2026
- **Applies to:** Proposed RSU adult staff pilot in `SweepCare_AI_Developer_Specification.docx`

## Purpose

Turn the pilot specification into implementation-ready UX and technical decisions without changing the existing PRD or enabling an unreviewed data path. The specification requires an anonymous adult staff survey, private feedback, a separate voluntary support form, protected group results and institution-owned follow-up actions. The repository supports identified check-ins today. Its submission RPC rejects campaigns marked anonymous, even though the campaign record already has an `is_anonymous` field.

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
    Survey -->|optional separate choice| Support[Identified support request]
    Support -->|explicit notice and consent| Queue[Staffed support queue]
    Admin -->|approved aggregate finding| Action[Owned and budgeted action plan]
    Report --> Action
```

The diagram is a proposed design boundary, not an approved implementation architecture. In particular, deployment logs, request metadata, rate limiting, one-response tokens, and any denominator source must be included in the anonymity review.

## Decision register

An owner should record each selected option and its approval date before the corresponding feature is enabled. The recommendations below are safe starting points for discussion, not claims of institutional approval.

| ID | Decision | Recommended pilot default | Required owner(s) | Status |
| --- | --- | --- | --- | --- |
| D-01 | What does “anonymous” promise cover? | No person-level identifier in answer tables, API payloads, participant audit trail, reports or ordinary application logs. Inspect hosting/network telemetry separately; disclose any retained metadata and retention. | RSU sponsor, privacy/security owner | Pending |
| D-02 | Is access eligibility verified? | Use one shared campaign URL/code. Do not import staff rosters or send identity-bound survey links for the first pilot. | RSU sponsor, privacy owner | Pending |
| D-03 | What counts as a duplicate? | Make network retries of the same submitted attempt idempotent. Do not claim one response per person when no person-level credential is used. Review whether duplicate-response risk is acceptable. | RSU sponsor, research/methods owner | Pending |
| D-04 | Is personal feedback retained? | Show feedback once in the active browser session. Do not attach anonymous answers or results to a named account or personal history. | RSU sponsor, privacy owner | Pending |
| D-05 | How is help requested? | Keep a separate voluntary support form that explains the identity handoff and data visibility before asking for contact information. Never auto-create a case from a survey score. | RSU support lead, privacy owner | Pending |
| D-06 | Which measure and language ship? | Use no external validated instrument until its exact version, rights, population suitability, wording and language are reviewed. Keep local stressors separate. | Qualified instrument reviewer, sponsor | Pending |
| D-07 | What reporting minimum and dimensions are allowed? | Keep reporting disabled until the minimum cohort, secondary suppression, permitted cuts, wave comparisons and export rules are approved. Do not infer the policy from a database default. | RSU privacy officer, research/methods owner | Pending |
| D-08 | What denominator supports coverage? | Do not display response rate until an eligible-population denominator is verified and cannot be joined to answer records. Otherwise show only approved aggregate counts and label coverage unavailable. | RSU sponsor, research/methods owner | Pending |
| D-09 | Who handles support and when? | No urgent alert or staffed response promise until primary/backup responders, hours, route, failure handling and escalation rehearsal are recorded. | RSU support lead, safeguarding lead | Pending |
| D-10 | What are collection, retention and closure dates? | Do not open a live campaign until the sponsor sets and approves them; prevent access after closure except to the roles and aggregates approved for retention. | RSU sponsor, privacy owner | Pending |
| D-11 | Is optional free text enabled? | Start with structured options only. Enable comments after privacy notice, access restrictions, redaction/review process and export exclusion are approved. | RSU sponsor, privacy owner | Pending |
| D-12 | What role approves launch and reports? | Delegate may draft; named sponsor/VC role approves publication and the first disclosure-reviewed report. | RSU sponsor, platform product owner | Pending |

## UX design outline

### Participant journey

1. Open a campaign link or code without requiring a participant account.
2. Read the purpose, eligibility, anonymity promise, data collected, who sees what, retention, limitations, support contacts and consent/decline options before starting.
3. Keep a visible “Get support” route before the first question and after completion/closure.
4. Complete the instrument and optional local stressor items with explicit skip, not-applicable and prefer-not-to-answer states. Use a short section count and progress label, autosave state only if the approved design can do so without creating a linkable draft, and a safe retry after failure.
5. Show private session feedback and interpretation limitations. Do not show personal history or imply monitoring.
6. Offer a distinct, optional support form with its own privacy notice and explicit transition to identified information.

### Administrator and sponsor journey

1. Choose the adult staff pilot template and configure eligible population description, dates, languages, instrument version, support directory, privacy mode and reporting policy.
2. Prepare the campaign as a delegate; preview the participant notice, questions, private feedback, group report fields and QR/share screen.
3. Complete system readiness checks: approved instrument, staffed support coverage, privacy model, report threshold, retention and owner assignments.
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
| Submit and feedback | Submission confirmation only after server success; summarize the participant's approved feedback in DATA / CALCULATION / INTERPRETATION / NEXT STEP order; no diagnosis or emergency claim. | Retry a failed send using the same idempotency key; open separate support form; finish and clear temporary local answer state. Do not provide anonymous result retrieval. |
| Voluntary support request | A separate route and visual boundary. Before any identity field, explain who receives the request, expected response hours, data recorded and whether the message is monitored now. Collect only approved contact and request fields. | Submit creates a case only after explicit opt-in. Show success only on confirmed persistence; show retryable failure without claiming contact was made. Emergency copy uses verified configured local resources only. |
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
- Keep optional support submissions in the existing protected support workflow only after an explicit identity handoff; do not place their identifiers in the anonymous survey record.
- Treat IP address, user-agent, request IDs, error tracing, cookies, analytics, QR referrers and support links as possible linkability channels. Review what the host and monitoring providers retain; minimize, redact or disclose these fields according to approved policy.
- Build aggregate reporting as a separate read path. Do not provide report users a raw-answer query or combine identity rosters with anonymous records. Apply approved primary/secondary suppression and query controls before dashboards and exports.
- Keep reporting disabled while threshold and allowed segmentation remain unresolved. A schema default is not sponsor approval.

## Pilot verification matrix

| Requirement | Evidence required before launch |
| --- | --- |
| Anonymous participation | Threat model and database/API review show no direct or indirect identity link through roles, foreign keys, tokens, audit logs, server logs, exports or support requests. |
| Consent and privacy notice | Approved copy matches observable data collection and states any remaining metadata, retention, support staffing and post-submit limitations. |
| Versioned instrument | Approved exact wording, language, rights, scoring, missing-data rules and intended population are stored with an immutable version. |
| Safe submissions | Closed/unpublished campaigns reject writes; malformed payloads fail; request retries do not create duplicate records; successful submissions render only session feedback. |
| Support handoff | Survey use does not create a case; a separate voluntary form explains the identity handoff and only authorized responders can read it. |
| Support operation | Primary/backup availability, hours, response expectations, after-hours behavior, notification failure and escalation are rehearsed. |
| Group reporting | Approved minimum base and all filter/export combinations pass small-cell, secondary-suppression and differencing checks. |
| Audit and reliability | Sensitive reads are audited without copying answers or identity tokens into audit details; failed writes and notices are visible as failures. |
| Accessibility | Mobile and keyboard-only flows, screen-reader labels/status, contrast, focus, zoom and low-bandwidth recovery are reviewed. |
| Release | Sponsor signs the launch record; privacy/security and support owners sign their respective gates; production rollout has a rollback and pause procedure. |

## Implementation task format

- **IMPLEMENTATION TASK:** Phase 0 pilot UX and architecture decision package.
- **REQUIREMENTS BEING IMPLEMENTED:** Translate pilot scope into a privacy boundary, role journeys, decision register and acceptance evidence.
- **FILES/MODULES AFFECTED:** `docs/RSU_PILOT_PHASE0.md`.
- **KNOWN ASSUMPTIONS:** Proposed adult-only RSU pilot; anonymous answer data and identified help requests remain separate.
- **TBDs ENCOUNTERED:** D-01 through D-12 above.
- **SECURITY/PRIVACY IMPACT:** Documentation only; no route, schema, permission, threshold or live campaign changed.
- **TEST PLAN:** Cross-check against PRD sections 26, 29, 30, 35–38, 58–63, 85, 103, 105 and 108; compare the database submission function and app check-in route to the proposed boundaries.

## References

- Pilot scope: `SweepCare_AI_Developer_Specification.docx`, sections 1–12 and tables 0–6.
- Requirements baseline: `PRD.md`, particularly sections 26, 29, 30, 35–38, 58–63, 85, 103, 105 and 108.
- Current authenticated submission API: `src/app/api/check-in/route.ts`.
- Current campaign and submission behavior: `supabase/migrations/20261009193922_sweep_foundation.sql`, `supabase/migrations/20261019201659_completion_workflows.sql`.
- Current delivery constraints: `docs/COMPLETION_PLAN.md`.
