# RSU adult staff pilot release runbook

This draft covers the proposed Rivers State University adult staff pilot. Use the [Phase 0 decision register](./RSU_PILOT_PHASE0.md#decision-register) for approval status and the [implementation plan](../IMPLEMENTATION_PLAN.md) for delivery status. The pilot is awaiting institutional decisions, implementation and rehearsal.

## Release record

For a release candidate, record the candidate commit and migration range, target environment, campaign and instrument versions, privacy notice version, support directory review date, reporting policy version, collection window and retention schedule. Use the approved time zone when recording dates and staffed hours. Link approvals and restricted evidence from their authorized locations. Keep participant data, contact rosters and credentials out of this repository.

| Who reviews | What they sign off on | Evidence to attach |
| --- | --- | --- |
| Institutional sponsor and delegated release operator | Eligible adult staff, collection dates, distribution method, launch authority and publication sequence | Approved campaign configuration, participant preview, named operator and approved distribution instructions. Covers D-02, D-10 and D-12. |
| Privacy and security owners | Anonymity promise, consent notice, session feedback, identity handoff, retention and permitted text fields | Decision records for D-01, D-04, D-05, D-07, D-10 and D-11. Attach the data flow, tested permissions and hosting telemetry review. |
| Instrument and methods reviewers | Exact measure and language, scoring, incomplete responses, retry and duplicate assumptions, reporting bases and coverage | Approved instrument and scoring version, comparison rules, disclosure evidence and denominator source or recorded unavailability. Covers D-03, D-06, D-07 and D-08. |
| Support and safeguarding leads | Public directory entries, service hours, routes and the directory's operating limits | Approval for public display, service contact verification and rehearsal of the available, empty and withdrawn states. Covers D-05 and D-09. |
| Engineering and operations | Candidate build, migrations, operational signals, pause and recovery | Isolated test results for the candidate, rollout and recovery rehearsal, named operational owner and verified access to the controls. |

For each sign-off, capture the approver, role, date, decision IDs and version or evidence link. If a candidate changes an approved item, record which owners need to review the changed evidence before publication.

An organization administrator can download a draft launch review from **Before publication** on a saved pilot review copy. The worksheet includes that revision's dates, eligibility and notice, the current public directory status at download time, and spaces for release evidence and institutional sign-offs. Complete and retain the worksheet in the institution's restricted approval location. The download is a draft. Record the final signed readiness record and the Vice-Chancellor's publication decision before opening collection.

## Isolated rehearsal

Use synthetic users and responses in an isolated environment. Record the candidate commit, who ran each check, the outcome and the evidence link. Keep any screenshots or logs free of credentials and actual participant information.

| Exercise | What the operator verifies |
| --- | --- |
| Draft, revise, approve and distribute | A delegate prepares the candidate and reviews a participant preview. The approved sponsor role controls publication. Shared links or codes resolve only to the approved campaign and show the correct privacy notice before collection. |
| Decline, skip, submit and retry | Declining ends collection. The instrument handles optional, inapplicable and missing responses using the approved rules. Retrying an uncertain submission produces the approved result for the same attempt. Feedback is available only as allowed by the session policy. |
| Close or pause collection | With an already open participant tab, exercise a pause or closure and retry a write. The server denies further writes and shows the approved closed or unavailable state. Check that previously accepted records remain available only to the approved paths. |
| Verify the anonymity boundary | Check database permission paths, browser storage and cookies, referrers, request and provider logs, retries, reports and support records with synthetic markers. Compare observable linkability and retention with the approved participant notice. |
| Use the directory from the survey | Open the public directory before consent and after submission or closure. Check the stated availability and service contact routes. Directory navigation carries no attempt or answer information and creates no case or alert. |
| Verify guide and directory content | Confirm the approved entries, source links and review dates. Exercise missing, expired and withdrawn entries. A new guide search omits withdrawn entries and preserves source citations for eligible results. |
| Review and export a report | Reproduce the report from its approved data version. Verify bases, missingness and permitted filters, complementary suppression, repeated-query behavior and the actual exported artifact. Confirm the approval flow before sharing it. |
| Plan an action and follow-up | Start from an approved finding and track owner, resources, approval, milestones and review date. Check that the follow-up method preserves the approved basis for comparison and uses the agreed interpretation language. |
| Complete on mobile and with assistive technology | Exercise keyboard navigation and visible focus, screen reader labels and status announcements, contrast, touch targets, zoom and a connection interruption. Include the notice, question flow, retry, feedback, support and closed states. |
| Recover after a failed release | Rehearse pausing the affected paths, preserving authorized evidence and restoring an approved build/configuration. Check database compatibility before reverting an application build and verify the participant and operator states after recovery. |

## Launch and closeout

1. Identify the release candidate and complete the release record. Verify that the candidate passed the isolated database and browser workflow and that the remaining manual checks passed.
2. Confirm the reviewed directory entries and service hours for the collection window. Review the approved distribution message and verify the shared link.
3. Obtain the sponsor publication approval for that candidate, then open distribution through the approved channel. Save the campaign version and opening time with the release record.
4. During collection, review the agreed operational signals. Escalate through the named institutional and operations contacts if the approved operating conditions are no longer met.
5. Close collection at the approved time. Verify closure from a participant session and the write API. Verify retained data and deletion jobs against the approved schedule.
6. Route the disclosure-reviewed report to the designated approver. Record release and export evidence, transfer approved findings to action owners and confirm the follow-up review date.

## Guide and directory database rollout

The live SWEEP database preflight on 1 December 2026 found migration `20261019203911` as the most recent applied version, zero guide entries, and no service directory table. The dry run listed exactly these pending migrations.

| Migration | Effect |
| --- | --- |
| [`20261201121954`](../supabase/migrations/20261201121954_guide_content_governance.sql) | Requires review metadata for new guide entries and restricts reviewer identity reads. |
| [`20261201131500`](../supabase/migrations/20261201131500_support_directory_governance.sql) | Creates the tenant protected service directory and adds verification and withdrawal auditing. |
| [`20261201135704`](../supabase/migrations/20261201135704_guide_resource_withdrawal.sql) | Adds guide withdrawal, limits member reads to current eligible entries and records withdrawal events. |

On 1 December 2026, the user approved these three migrations for the linked live SWEEP project. The project matched the application's configured project, a fresh preflight found zero guide entries, and the dry run matched the approved list. The database push succeeded. A separate live query confirmed the three recorded versions, forced row level security on both tables, both withdrawal policies, the guide withdrawal column and the restriction on reading reviewer identity. The live directory contained zero records.

The matching application was deployed with the release below. The isolated workflow rehearsed guide approval and withdrawal with synthetic records. Any live entry requires reviewed source content and an authorized reviewer.

## Pilot administration production rollout

On 2 December 2026, the user approved and engineering applied `20261201165701` (pilot drafts), `20261201170707` (saved review copies), `20261201171929` (guest directory approvals), and `20261202065109` (participant notices). A separate live database query confirmed all four versions, forced row-level security on the four new tables, both notice fields on drafts and review copies, and anonymous permission to execute the public directory read function.

Vercel promoted commit `7357460` after these checks and confirmed both production domains point to the same ready build. The commit passed the application workflow and the isolated database workflow, including 12 browser journeys. The RSU pilot campaign still requires institutional approval and publication. [Live site](https://careai.sweepacademy.org) · [Vercel URL](https://sweep-care-ai.vercel.app) · [Vercel deployment](https://vercel.com/evanders-projects-83d1e543/sweep-care-ai/JBQqnsjYfPXqCFUnwZ9tvakdGsEY) · [Application checks](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46829840426) · [Database and browser checks](https://github.com/parakletusguy/sweep-care-ai/actions/runs/46829840274)

## Hosting metadata review for the shared link

The 2 December 2026 preflight establishes a baseline for D-01. Rehearse the pilot route, intake and final notice with synthetic submissions in an isolated deployment that matches the intended hosting configuration.

The user selected the existing `sweep-care-ai` Vercel setup for the anonymous survey privacy assessment. Fresh header-only requests to both production aliases returned HTTP 200, a Vercel request identifier and private `no-store` caching. Neither response set a cookie. This check covers the current public home page. [Production site](https://careai.sweepacademy.org) · [Vercel alias](https://sweep-care-ai.vercel.app)

In the isolated Chromium test, a guest sent no sign-in cookie to the public directory. A signed-in staff fixture sent its Supabase session cookie to the same public path on the application hostname. The same browser sent no such cookie when visiting the same path through a different hostname served by the same local app. The directory set no cookie in these checks. That establishes the browser's hostname boundary with the current application cookies. The test used synthetic accounts and the public directory as a stand-in for a public application route. [Isolated browser test](../tests/e2e/workflows.spec.ts) · [HTTP cookie host and path rules](https://www.rfc-editor.org/rfc/rfc6265.html#section-4.1.2.3)

For the existing Vercel setup, take a dedicated survey hostname with a survey-only deployment into privacy review. Both current aliases serve the signed-in app, so reserving a hostname requires preventing app sign-in and session refresh there and checking for cookies scoped to a shared parent domain. On the candidate, verify the initial page and submission from anonymous and already signed-in browsers, across redirects and support navigation. Confirm that no app sign-in cookie reaches the survey host, that the survey sets no identity cookie, and that the approved notice matches what providers retain. [Session middleware](../src/lib/supabase/proxy.ts) · [Vercel runtime logs](https://vercel.com/docs/logs/runtime)

The [standalone rehearsal project](../apps/rsu-survey-rehearsal) provides a read-only page at `/api/rehearsal` for testing the host. Use that directory as the root of a separate Vercel review project. It needs no SWEEP or Supabase environment variables. Its static output is limited to `public/`, which contains the crawler directives. The page uses no client script or external resources, bypasses the signed-in application and accepts only `GET` and `HEAD`. Test the issued review hostname over HTTPS from fresh and already signed-in browsers. Compare request cookie presence, `Set-Cookie`, caching, referrers and the platform's request record. Keep the test page separate from the authorized survey release. [Vercel Node.js Functions](https://vercel.com/docs/functions/runtimes/node-js) · [Vercel output directory](https://vercel.com/docs/builds/configure-a-build#output-directory)

The authenticated Vercel API returned the Hobby plan and zero team drains with no further page. Vercel documents a one-hour runtime log window for Hobby. A fresh public request returned HTTP 200 on each production alias. Searching for the Vercel-alias probe by its response request identifier returned zero matching entries. The request probe leaves the candidate survey's effective telemetry and retention unverified. [Vercel runtime log limits](https://vercel.com/docs/logs/runtime#limits) · [Team drains API](https://vercel.com/docs/rest-api/drains/retrieve-a-list-of-all-drains)

| Area | Observed baseline | Evidence needed from the release candidate |
| --- | --- | --- |
| Guest browser and app routing | The existing guest directory bypasses Supabase session refresh, sets `Referrer-Policy: no-referrer`, and uses a server-side public RPC with session persistence disabled. The shared root layout reads the `sweep-locale` cookie. The language control writes it with path `/`. | Compare fresh and signed-in browser sessions on the intended survey host. Check cookies sent to the platform and any `Set-Cookie` responses, browser storage, cache, referrers, and outbound request metadata. Decide whether the pilot needs a separate host or other boundary so identity credentials never reach survey handling. |
| Vercel collection and forwarding | The team drains API returned zero entries and no next page. The deployed source has no application integration for Vercel Web Analytics or Speed Insights. Vercel documents runtime log fields that include request paths, query parameters, timestamps, request IDs and user agents. [Vercel runtime logs](https://vercel.com/docs/logs/runtime) · [Vercel drains](https://vercel.com/docs/drains) | Inspect the project and team settings for the candidate. Record the effective runtime log and other telemetry retention, any forwarding, authorized readers, and which metadata persists for the shared link and intake. |
| Supabase gateway and database | The linked database's inspection session reported `log_statement = ddl`, `log_min_error_statement = error`, `log_parameter_max_length_on_error = 0`, and `pgaudit.log = none`. These are session observations. Supabase also records events at the API Gateway and can forward logs. [PostgreSQL logging settings](https://www.postgresql.org/docs/current/runtime-config-logging.html) · [Supabase logs](https://supabase.com/docs/guides/observability/logs) · [Supabase log drains](https://supabase.com/docs/guides/observability/log-drains) | Verify the effective settings for the actual intake role and connection. Check gateway, PostgREST, database error details, audit events and configured drains for candidate requests. Record access and retention for each surface, including exported logs and backups. |

For the rehearsal, use distinct synthetic markers for the test browser, attempt key and answer payload so each can be traced independently. Exercise consent, decline, successful submission, retry, rejection, server failure and directory navigation from a fresh and a signed-in browser. Inspect where each marker appears and whether staff with normal reporting, admin or support access could connect it to an answer. Keep request IDs, headers, logs and other evidence in the authorized review location. Record only the fields observed, access, retention and decision in the release record.

Engineering records the candidate behavior, the privacy and security owners decide whether the telemetry controls meet the participant promise, and the sponsor approves the notice for the exact campaign revision. Resolve the evidence for D-01, D-04 and D-10 before opening the shared link.

### Protected Vercel rehearsal

On 3 December 2026, the separate `sweep-rsu-survey-rehearsal` project deployed the standalone probe from commit `8e350eb`. A signed-out request to the ready Preview redirected to Vercel sign-in. Authenticated HTTPS requests returned `200` for `GET` and `HEAD` at `/api/rehearsal`. The page stated that the staff survey was closed. The route used `no-store`, `no-referrer`, `noindex`, `nosniff` and a content security policy that disabled forms. It set no cookie. A synthetic `POST` returned `405` with `Allow: GET, HEAD`, `/api/check-in` returned `404`, and `/robots.txt` disallowed crawling. [Protected preview](https://sweep-rsu-survey-rehearsal-rid8hyote-evanders-projects-83d1e543.vercel.app/api/rehearsal) · [Deployment record](https://vercel.com/evanders-projects-83d1e543/sweep-rsu-survey-rehearsal/CdWbZ2RWvivuf4iM5iADzKBhWYCQ)

Vercel assigned the project's first deployment to production despite the preview flag. A generated alias briefly served the closed, read-only page. Both generated production aliases were detached, and the first deployment's direct URL required Vercel sign-in. A fresh check of the existing staff app's Vercel alias returned `200`. [Existing staff app](https://sweep-care-ai.vercel.app)

The authenticated preview response included a Vercel request identifier. A scoped runtime log search returned zero matching records. After the checks, the temporary Vercel CLI test credential was revoked and project authentication was confirmed still enabled. Effective telemetry, access and retention still need evidence from the complete survey on the proposed participant host. The full rehearsal still requires fresh and signed-in browser checks with synthetic survey submissions and the proposed privacy notice. [Vercel CLI HTTP checks](https://vercel.com/docs/cli/curl)

## Monitoring and pause procedure

| Signal to rehearse | Who responds | What to check |
| --- | --- | --- |
| Submission failures or unexpected writes after closure | Release operator and engineering | Inspect aggregate error counts and campaign state. Confirm affected writes can be stopped at the server and retry behavior matches the approved notice. |
| Unavailable or inaccurate service information | Directory reviewer and support lead | Withdraw the inaccurate listing, confirm the current participant directory and verify any replacement before publication. |
| Unexpected data access or disclosure | Privacy/security owner and release operator | Restrict the affected access or report path, preserve evidence in the approved restricted location and follow the institutional incident procedure. |

Agree the monitor cadence, signal thresholds, notification recipients and backup coverage before opening collection. Keep participant-level events in the appropriate restricted workflow and use aggregate operational signals for general monitoring.

For a pause, the designated operator records the time, affected scope, reason and owner, then verifies the paused state from the relevant participant or reporting path. The support lead confirms the current support message if coverage changed. Resume only after the responsible owner verifies the recovery checks and the designated release approver records authorization.
