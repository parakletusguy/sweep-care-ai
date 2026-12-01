# SWEEP Care AI threat model — RSU adult staff pilot

- **Status:** Repository-grounded, assumption-based assessment; pilot decisions and production controls remain unverified.
- **Date:** 1 December 2026
- **Branch reviewed:** `codex/completion-hardening`
- **Scope note:** The context question about deployment/telemetry scope received no answer. This model proceeds with the documented internet-facing Next.js/Vercel and Supabase setup as an assumption, and separates local configuration evidence from production claims.

## Executive summary

The main security risk is disclosure or misuse of individual wellbeing and safeguarding records if a privileged account is compromised or tenant/role controls regress. The current app has meaningful defense in depth: request authentication, role checks, forced RLS, restricted grants, class-specific case access, and audit records. The proposed anonymous RSU survey is not implemented; the existing check-in path is explicitly identified and stores participant IDs, so reusing it would violate an anonymous promise. Production identity-provider, hosting-telemetry, rate-limit, and retention settings were not available for verification.

## Scope and assumptions

- **In scope:** Current Next.js App Router runtime, Supabase Auth and Postgres access, identified check-in and saved-draft flows, case/referral APIs, retrieval-only assistant, organization resource/support-directory administration, auth callback, onboarding and the GitHub verification workflow.
- **Conditional future scope:** Anonymous pilot design hazards are included where they could arise from implementing or configuring the proposed pilot; there is no anonymous answer endpoint or answer store in the current repository.
- **Out of scope:** Live Supabase/Vercel project configuration, provider-side log contents or retention, external identity-provider settings, production secrets, end-user devices, legal/privacy compliance conclusions, and third-party provider internals. These require separate environment evidence.
- **Deployment assumption:** README identifies a live hosted app and the plan says the platform is deployed. This model assumes public internet reachability through the documented Vercel/Next.js and Supabase architecture; actual production routes and settings were not independently checked.
- **Data sensitivity:** The PRD classifies individual wellbeing answers as Class D and safeguarding records as Class F. Authentication credentials, contact details, tenant membership, audit data and reviewed support listings also need protection.
- **Authentication assumption:** Existing product flows expect signed-in users. Local `supabase/config.toml` disables anonymous sign-in, but enables email sign-up and does not require email confirmation; those are local-development settings and do not prove production settings.
- **Scale and ownership:** Pilot population, institutional sponsor, support staffing and deployment scale are unresolved in `docs/RSU_PILOT_PHASE0.md` (D-01 through D-12). Risk ratings are conditional on a small institutional pilot and should be revisited for broader public use.
- **Open questions:** Does production require verified email and MFA for privileged roles? What do Vercel/Supabase and any monitoring vendors retain? What are approved retention, support staffing, eligible population and anonymous response rules?

## System model

### Primary components

- **Browser:** Participant, organization administrator, wellbeing professional, safeguarding officer, HR and trainer user interfaces.
- **Next.js application:** App Router pages, middleware, API route handlers and server actions. Middleware refreshes/verifies Supabase claims; pages and handlers perform their own identity and role checks.
- **Supabase Auth:** User sign-in and session tokens using the public publishable/legacy anon key.
- **Supabase Data API and PostgreSQL:** `public.sweep_` tables, private security functions, row-level security, tenant membership, scoring and audit workflows.
- **Retrieval-only Wellbeing Guide:** `/api/assistant` searches approved, current, participant-audience resources and returns source-grounded navigation; it does not call an external generative model in this route.
- **CI/build:** GitHub Actions installs dependencies and runs TypeScript, Vitest and Next.js build on pushes and pull requests. The workflow has `contents: read` and placeholder Supabase public build configuration.
- **Privileged helper:** `src/lib/supabase/admin.ts` defines a service-secret client, but repository search found no caller. Do not treat it as an active runtime data path; keep it server-only if later used.

### Data flows and trust boundaries

- **Internet/browser → Next.js middleware:** HTTPS is assumed for production; requests and session cookies enter the app. `src/middleware.ts` invokes `updateSession` in `src/lib/supabase/proxy.ts`, which calls `auth.getClaims()` and refreshes cookies. This verifies session claims but explicitly does not authorize product data.
- **Browser → authenticated check-in API:** JSON responses and campaign ID cross HTTP. `/api/check-in` validates the body with `checkInRequestSchema`, requires a signed-in user, then calls `sweep_submit_checkin`. The database checks campaign mode, participant role, age confirmation, consent, answer rules and duplicate submissions. Responses now set `private, no-store`; no application rate-limit middleware was found.
- **Browser → saved-draft API:** `PUT /api/check-in/[campaignId]/draft` accepts numeric answers, requires a signed-in user, checks campaign availability and scoring rules, and upserts a draft keyed by campaign and participant. RLS further restricts the draft to the authenticated participant and identified active campaign.
- **Browser → care APIs:** `/api/cases` and nested case, note and referral routes carry case identifiers, participant identifiers, notes and referrals. Zod schemas validate selected fields; server-side class/role checks and Postgres RLS constrain access to wellbeing professionals for Class D and safeguarding officers for Class F. Case reads are audited through a narrow RPC/trigger path.
- **Next.js server → Supabase Auth/Data API:** Supabase SSR uses the public key plus the user’s session cookie. Requests carry user JWT claims; database grants and RLS remain authoritative. `workspaceContext` loads active memberships and server actions call `requireRole` before writes.
- **Participant → retrieval-only assistant:** `/api/assistant` accepts a bounded text query and tenant ID, requires an active participant membership, retrieves current approved participant resources, and writes tenant/user IDs plus mode/source IDs/output hash/version metadata to assistant events. It does not persist the raw query in the app’s event row. Hosting-side request logging is unverified.
- **Organization reviewer → resource/support administration:** Server actions validate form values, require an organization admin or wellbeing professional, and insert tenant-scoped resources/listings. Current support listings are read by signed-in tenant members; withdrawn or expired listings are hidden from members. Reviewer identity is retained in restricted audit events, not exposed in listing rows.
- **GitHub Actions → build artifacts:** Pull request/push code is checked out, dependencies are installed, types/tests/build run. The workflow does not deploy and has read-only repository content permission. External dependency/action supply chain and the separate hosting deployment pipeline are not modeled beyond this boundary.

#### Diagram

```mermaid
flowchart TD
  USER["Browser and staff"] --> APP["Next middleware and app"]
  APP --> AUTH["Supabase Auth"]
  APP --> API["Supabase Data API"]
  API --> DB["Postgres RLS and RPC"]
  APP --> LOGS["Hosting telemetry"]
  CI["GitHub Actions"] --> ARTIFACT["Build output"]
  ARTIFACT --> APP
```

### Assets and security objectives

| Asset | Why it matters | Security objective (C/I/A) |
| --- | --- | --- |
| Identified check-in answers, score snapshots and drafts | Sensitive wellbeing information tied to a participant account | Confidentiality and integrity; availability for the participant |
| Class D wellbeing cases and Class F safeguarding cases, notes and referrals | Exposure may cause personal harm, stigma, or safeguarding risk | Strict need-to-know confidentiality; integrity and auditability |
| Authentication sessions and privileged staff accounts | A stolen account inherits its assigned organization permissions | Confidentiality, integrity and availability |
| Tenant membership, roles and consent state | These determine who can view or change organization data and submit check-ins | Integrity and confidentiality |
| Approved guide and support-directory records | False, stale or malicious contact guidance may misdirect a person seeking help | Integrity, provenance and availability of current information |
| Audit events and reviewer provenance | Needed to investigate access and changes without copying sensitive answer content | Integrity, restricted confidentiality and availability |
| Supabase secret key, environment configuration and build artifacts | A leaked privileged secret or altered artifact could bypass application boundaries | Confidentiality and integrity |
| Anonymous pilot answers and privacy promise (future) | Linkability would contradict the promised collection model and create institutional/user harm | Confidentiality and integrity; no person-level linkage |

## Attacker model

### Capabilities

- An unauthenticated internet user can reach public pages, sign-up/login surfaces and API endpoints, and can submit malformed or repeated requests.
- An authenticated participant can manipulate request bodies, resource IDs and tenant IDs; controls must not rely on hidden UI or client-supplied identity.
- A member of one tenant can attempt cross-tenant reads/writes, enumerate IDs, or exploit role mistakes.
- A compromised or malicious organization administrator/wellbeing professional can publish or withdraw that tenant’s reviewed guidance; their permissions do not inherently include reading private Class D/F case records.
- A compromised wellbeing professional or safeguarding officer can access the class of records assigned to that role; insider misuse is a realistic risk because the role is intentionally privileged.
- A dependency or CI action compromise could alter build inputs. The current workflow has no production deployment step or production secret visible in its YAML.

### Non-capabilities

- There is no evidence that an unauthenticated caller can directly read protected `sweep_` tables when RLS and grants are correctly applied; an exploit or configuration regression would be required.
- The existing check-in API does not accept anonymous submissions: it requires a user and calls a database function that rejects `is_anonymous` campaigns.
- No external generative assistant model is connected through `/api/assistant`; the route performs retrieval/navigation only.
- Production Vercel/Supabase settings, provider logs and secrets are not in scope evidence; this report does not assume an attacker can already access them.

## Entry points and attack surfaces

| Surface | How reached | Trust boundary | Notes | Evidence (repo path / symbol) |
| --- | --- | --- | --- | --- |
| Public pages and session middleware | HTTPS browser request | Internet → Next.js | Middleware refreshes/verifies claims, not route-level authorization | `src/middleware.ts` `middleware`; `src/lib/supabase/proxy.ts` `updateSession` |
| Sign-up and onboarding | Browser Auth calls and RPC | Browser → Supabase Auth/Postgres | Local config enables sign-up and disables email confirmation; bootstrap is serialized and first-owner only | `src/app/login/page.tsx`; `src/app/onboarding/page.tsx`; `supabase/migrations/20261009195102_sweep_first_owner_onboarding.sql` |
| Auth callback | `GET /auth/callback?code=…&next=…` | Browser → Auth/session | Exchanges a code and constrains `next` to a same-origin local path | `src/app/auth/callback/route.ts` `safeNextPath`, `GET` |
| Check-in submission | `POST /api/check-in` | Browser → authenticated app → DB RPC | Request schema is strict on envelope but response map has no explicit count/byte cap in this schema; database validates against stored rules | `src/app/api/check-in/route.ts`; `src/app/api/check-in/check-in-guards.ts`; `private.sweep_submit_checkin` in `supabase/migrations/20261019201659_completion_workflows.sql` |
| Identified draft persistence | `PUT /api/check-in/[campaignId]/draft` | Browser → authenticated app → Postgres | Draft contains answer values and is keyed to participant identity | `src/app/api/check-in/[campaignId]/draft/route.ts`; `sweep_drafts_own` policy in `supabase/migrations/20261019201659_completion_workflows.sql` |
| Case/referral APIs | `/api/cases` and nested GET/POST/PATCH | Browser → app → case tables/RPC | Contains notes, referrals and case classifications; all handlers depend on class/role checks plus RLS | `src/app/api/cases/`; `src/app/api/cases/case-service.ts`; `private.sweep_can_access_case` and case policies in `supabase/migrations/20261016150213_phase2_cases_referrals.sql` |
| Assistant query | `POST /api/assistant` | Browser → authenticated app → reviewed content | Query length is capped at 2,000; only active participant membership accepted; errors and host-side body logging require runtime review | `src/app/api/assistant/route.ts` `POST`; `src/domain/ai-assistant/resource-navigation.ts` |
| Organization server actions | Admin forms and Next server actions | Browser form → server action → Postgres | Resource and support listing inputs are validated server-side and again by table constraints/RLS | `src/app/admin/resources/page.tsx`; `src/app/admin/support-directory/page.tsx`; support migration `20261201131500_support_directory_governance.sql` |
| Supabase Data API | Supabase public API for authenticated client/server requests | App/JWT → PostgREST → Postgres | Exposed public schema depends on grants and RLS; private schema is revoked from client roles | `supabase/config.toml`; `supabase/migrations/20261009193922_sweep_foundation.sql`; `supabase/migrations/20261009194031_sweep_security_guard.sql` |
| CI workflow | Push or pull request | GitHub source → dependency/build runner | Read-only repository permission, no deploy step; dependencies/actions remain supply-chain inputs | `.github/workflows/verify.yml` |

## Top abuse paths

1. **Cross-tenant health-data disclosure:** attacker signs in to a low-privilege tenant account → changes tenant/resource identifiers or finds an API authorization gap → a missing or weakened RLS policy exposes another tenant’s Class D/F records → private wellbeing or safeguarding data is disclosed.
2. **Privileged account takeover or misuse:** attacker obtains a wellbeing-professional/safeguarding-officer credential, or an authorized insider misuses it → calls case endpoints directly → obtains or alters permitted confidential records → personal harm and loss of trustworthy auditability. Production MFA and session controls are unknown.
3. **Anonymous-promise regression:** pilot operator marks a campaign anonymous or uses a shared link → implementation reuses the current check-in/draft path or identity-bearing audit/logging → answer rows or metadata retain participant/session linkage → the privacy promise is false. The present system blocks this flow, but the feature must remain separately designed.
4. **Authenticated API/resource exhaustion:** attacker creates or compromises a low-privilege account → repeatedly sends large or high-rate requests to check-in, assistant, case or auth endpoints → request parsing/database work consumes application or provider capacity → normal support becomes unavailable or costs rise. No app-layer rate limit was found in the reviewed paths.
5. **Misleading or stale support guidance:** compromised/malicious organization reviewer or careless reviewer enters inaccurate service eligibility, contact details or source → members rely on the listing → access to support is delayed or misdirected. Manual review, source metadata, current-date filtering and withdrawal reduce but do not eliminate this risk.
6. **Sensitive error data enters logs:** a database/provider error includes identifiers or submitted content → case handler logs the full error object → hosting log sink retains it with broader access or longer retention than the case system → confidential context leaks outside need-to-know controls. Actual log payload/retention is unverified.
7. **Build-input compromise:** attacker compromises an npm dependency or CI action → altered code runs during build → malicious artifact or build-time data access affects the deployed application. Current CI has read-only GitHub content permission and no production deploy secret, which limits but does not remove integrity risk.

## Threat model table

| Threat ID | Threat source | Prerequisites | Threat action | Impact | Impacted assets | Existing controls (evidence) | Gaps | Recommended mitigations | Detection ideas | Likelihood | Impact severity | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TM-001 | Cross-tenant member or authorization regression | Attacker can authenticate to any tenant; exploit requires a missing application check, permissive grant, or RLS regression. | Tamper with tenant/record IDs or directly call Supabase endpoints to read/change another tenant’s health or care data. | Cross-tenant disclosure or integrity loss involving sensitive records. | Answers, drafts, cases, notes, memberships, consent | Forced RLS and role/membership predicates; private schema revoked; route-level identity/role checks; guide reviewer UUID column excluded from authenticated select grants. Evidence: `supabase/migrations/20261009193922_sweep_foundation.sql`, `20261016150213_phase2_cases_referrals.sql`, `20261201121954_guide_content_governance.sql`, `src/app/api/cases/case-service.ts`. | New guide/support grants and policies have not been replayed against Postgres in this environment; RLS tests are defined but not run. | Replay all migrations in isolated PostgreSQL; add tests for every new table/function/grant; periodically verify `pg_policies`, table grants and exposed schemas in production; alert on denied cross-tenant access spikes. | Supabase audit/log events for denied queries; synthetic cross-tenant test account; migration policy diff in CI. | Low: protections are deliberately layered, but SQL changes and future endpoints can regress. | High: Class D/F data exposure can cause direct personal and institutional harm. | high |
| TM-002 | Compromised privileged user or malicious insider | Attacker controls an active wellbeing professional or safeguarding officer account, or the account holder abuses permitted access. | Read/copy case records or make unauthorized status/referral changes within that role’s allowed class. | Confidential case exposure, delayed safeguarding response, altered care history. | Class D/F cases, notes, referrals, audit log | Role-class checks and RLS; case reads audited; notes/referrals append-only or constrained; HR/admin/trainer excluded from individual case access. Evidence: `private.sweep_can_access_case`, case policies and audit trigger in `supabase/migrations/20261016150213_phase2_cases_referrals.sql`. | Production MFA, privileged-role provisioning/review, emergency access and session revocation are not verified. | Require MFA for privileged roles; periodic role recertification; alert on unusual bulk reads/export patterns; retain immutable audit data under least privilege; rehearse revocation. | Audit events by actor, tenant, record class, count and time; alerts for unusual access bursts and role changes. | Medium: credential theft and insider misuse are credible for a hosted care platform; production controls are unknown. | High: these roles can reach sensitive wellbeing or safeguarding data. | high |
| TM-003 | Anonymous pilot implementation/configuration error | Anonymous collection is added or a campaign is advertised as anonymous. | Reuse identified submission/draft tables, link tokens to identities, or retain linkable logs/metadata while presenting an anonymous promise. | Privacy breach, invalid consent, institutional trust loss and possible re-identification. | Future pilot answers, identity/distribution data, consent record, reports | Current UI/API require sign-in; DB function rejects `is_anonymous`; Phase 0 decision register explicitly blocks the path pending model approval. Evidence: `src/app/api/check-in/route.ts`; `private.sweep_submit_checkin`; `docs/RSU_PILOT_PHASE0.md` D-01–D-05. | No approved threat model/telemetry review, anonymous storage, consent text, eligibility/duplicate method or production log-retention evidence yet. | Keep anonymous campaigns unpublishable until a separate response store/API passes a linkability review across DB, cookies, retries, logs, analytics and support handoff; test negative linkability properties and state exact collection limits. | Release gate tests; synthetic request tracing across logs; audit campaign privacy-mode changes and publication approvals. | Low today because the flow is unavailable; medium during implementation/configuration absent a reviewed boundary. | High: violating an explicit anonymity promise is severe even without a direct identity column. | medium |
| TM-004 | Public/low-privilege API caller | Attacker can reach public endpoints and create/use an account if production signup allows it. | Repeatedly submit check-in, assistant, case, login or signup requests, or send oversized JSON to consume parsing/database/auth capacity. | Service degradation, operational cost, delayed care/support. | App/API availability, Supabase capacity, notification/support operations | Auth checks, Zod input constraints, check-in/draft answer maps capped at 50 keys with 128-character IDs, stored scoring validation, Supabase row limit in local config. Evidence: `src/app/api/check-in/check-in-guards.ts`; `src/app/api/assistant/route.ts`; `supabase/config.toml`. | No explicit app-layer rate limit, total request-byte cap, or production signup policy was verified; local config allows email signup and lacks email confirmation. | Confirm production signup is invite/verified-only as intended; apply provider/WAF and per-user/IP rate limits; cap request bytes; set quotas and abuse alarms. | Monitor rate, latency, 4xx/5xx, Postgres saturation, Auth signup spikes and cost alerts without recording answer bodies. | Medium: public endpoints are reachable under the deployment assumption and no app rate limiter was found. | Medium: likely availability/cost impact; no evidence of an unauthenticated data read. | medium |
| TM-005 | Provider/operator logging or cache misconfiguration | Sensitive request/response metadata reaches hosting or database-provider telemetry, or a future deployment overrides cache headers. | Retain or expose bodies, cookies, URLs, error payloads or identifiers in a log/cache sink beyond the product’s need-to-know boundary. | Secondary disclosure and unexpected retention of wellbeing information. | Answers, scores, identifiers, case IDs, session metadata | Check-in/draft responses now use `private, no-store`; assistant event rows store user/tenant IDs, mode/source IDs/output hash/version rather than raw query; app search found no request-body logging. Evidence: `src/lib/http/private-response.ts`, `src/app/api/assistant/route.ts`. | Provider request logging, trace sampling, log access and retention are outside repo evidence; case handler logs full error objects; not every route has explicit no-store. | Verify provider settings and contracts; sanitize errors into fixed codes before logging; never capture request bodies/cookies; restrict and expire logs; add `no-store` to sensitive care APIs and tests. | Review actual Vercel/Supabase log samples and retention; alerts for logs containing known sensitive field names; periodic access review. | Low to medium: app code minimizes logs, but hosting behavior and error contents are unknown. | High: these sinks may bypass the app’s role-level data controls. | medium |
| TM-006 | Malicious or compromised tenant content reviewer | Attacker has an authorized resource-review role or compromises one. | Publish misleading content, wrong eligibility/contact details or a harmful external link as a reviewed source. | Participants receive inaccurate wellbeing/support guidance or are routed to an unsafe destination. | Guide content, support-directory records, participant trust and safety | Reviewer role is required; HTTPS URLs, source URL, audience/jurisdiction/language/review dates are validated; content is retrieval-only and expiry-filtered; reviewer UUID is excluded from normal guide reads; support listings can be withdrawn. Evidence: `src/app/admin/resources/page.tsx`, `src/app/admin/support-directory/page.tsx`, `src/domain/ai-assistant/resource-navigation.ts`, `supabase/migrations/20261201121954_guide_content_governance.sql`. | Review is single-actor; source authenticity and second-person approval are not enforced in schema; no RSU service/content entries exist. | Require independent second review for high-risk/emergency listings; verify source ownership and contact route out-of-band; maintain owner/review schedule; clearly distinguish informational content from staffed response. | Alert on resource inserts/withdrawals; periodic URL/contact spot checks and review-due queue. | Medium: an authorized reviewer can publish content within intended permissions. | Medium to high: false support contact guidance can delay access to help. | medium |
| TM-007 | Dependency or CI supply-chain actor | Attacker compromises a package or GitHub Action used in the verification workflow. | Introduce malicious build/test code that alters artifacts or accesses build context. | Application integrity compromise; possible exposure of future CI secrets if added. | Source/build artifacts, runtime integrity, credentials | Workflow uses `contents: read`, pins workflow permissions, and has no deployment step; no prod secret is configured in the YAML. Evidence: `.github/workflows/verify.yml`. | Third-party actions use major tags; npm dependency integrity and the separate deployment pipeline are not assessed here. | Pin critical actions by immutable commit SHA; review dependency updates/lockfile; isolate deployment credentials to a separate protected environment; require review for workflow changes. | Dependabot/SCA, artifact provenance, workflow-change CODEOWNERS and build-result anomaly review. | Low: current CI has limited permissions and no production secret, but dependency compromise remains possible. | High if a malicious artifact reaches production; lower under the current verify-only workflow. | medium |

## Criticality calibration

- **Critical:** Large-scale or persistent compromise of Class D/F data across tenants, or a leaked database/service secret that permits unrestricted access. These would defeat the platform’s primary confidentiality boundary.
- **High:** Unauthorized access to a single tenant’s private cases/answers; takeover of a privileged care role; or an anonymous-pilot implementation that retains a reliable identity link despite an explicit promise.
- **Medium:** Authenticated request flooding that disrupts service; misleading reviewed support details; or unintended retention of limited sensitive metadata in a provider log sink.
- **Low:** Exposure of public, non-sensitive marketing copy; or a build/test failure with no production artifact or secret access.

## Focus paths for security review

| Path | Why it matters | Related Threat IDs |
| --- | --- | --- |
| `supabase/migrations/20261009193922_sweep_foundation.sql` | Core tenant tables, grants, RLS and identified submission relationships. | TM-001, TM-003 |
| `supabase/migrations/20261016150213_phase2_cases_referrals.sql` | Sensitive-class authorization, case relationship checks and audit triggers. | TM-001, TM-002 |
| `supabase/migrations/20261019201659_completion_workflows.sql` | Consent, drafts, campaign publishing and identified score submission function. | TM-001, TM-003 |
| `supabase/migrations/20261201121954_guide_content_governance.sql` and `20261201131500_support_directory_governance.sql` | New reviewer metadata, expiry policy, tenant access and audit behavior; replay is still pending. | TM-001, TM-006 |
| `src/app/api/check-in/` | Sensitive request parsing, identity-bound draft and submission paths; future anonymity must not reuse these paths. | TM-003, TM-004, TM-005 |
| `src/app/api/cases/` | IDOR, role checks, error handling and confidential case reads/writes. | TM-001, TM-002, TM-005 |
| `src/app/api/assistant/route.ts` and `src/domain/ai-assistant/resource-navigation.ts` | Tenant membership, untrusted query handling, reviewed-source filters and event persistence. | TM-004, TM-005, TM-006 |
| `src/lib/supabase/` | Public and privileged client construction, cookie handling and secret-key boundary. | TM-001, TM-002 |
| `src/app/onboarding/page.tsx` and `supabase/migrations/20261009195102_sweep_first_owner_onboarding.sql` | Public bootstrap and first-owner concurrency/integrity boundary. | TM-004 |
| `.github/workflows/verify.yml`, `package-lock.json` | Build inputs, workflow permissions, package integrity and artifact provenance. | TM-007 |

## Notes on use

- **Evidence quality:** This is a source-code/configuration review, not a penetration test or production configuration audit. Local Supabase settings are not evidence of deployed settings.
- **Validation status:** The deployment/telemetry scope clarification was not answered; the documented setup is used as a conditional assumption. Pilot decision questions D-01 through D-12 remain open in `docs/RSU_PILOT_PHASE0.md`.
- **Coverage:** Public pages, Auth/onboarding, check-in/drafts, assistant, case/referral APIs, server actions, database/RLS and CI/build boundaries were reviewed. Runtime provider telemetry, production controls, deployment pipeline and live data were not verified.
- **SQL verification:** The new guide/support migrations and their integration tests have not been replayed because Docker is unavailable in the current environment. Do not treat application tests or a successful Next.js build as evidence that RLS/trigger SQL is valid.
- **Use:** Revisit likelihood and impact after production settings, pilot ownership/scale, telemetry retention, MFA and the anonymous data-flow decision are confirmed. This report does not authorize anonymous collection, production deployment or a support response promise.
