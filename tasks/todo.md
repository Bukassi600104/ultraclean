# Bossbimbz operations — historical checkpoints and current release ledger

Current status: see the final reliability goal at the end and `docs/releases/2026-11-10-final-reliability.md`. Earlier pending/local-only checkpoints record their original date; later released evidence supersedes them.

Baseline: 574eee3f6358c03707adfb547deb9d289b1aeaf0 (released Primefield V2).
Branch: bossbimbz-operations-expansion. Production remains untouched in this phase.
Combined source specifications: docs/BOSSBIMBZ-SPEC.md and docs/BOSSBIMBZ-ADDENDUM.md. Requirement ledger: docs/BOSSBIMBZ-REQUIREMENTS.md. This is one continuing goal; the October 7 confirmed rules supersede earlier ambiguity.

## Preservation and release boundary

Do not replay or weaken migrations 012/013. Preserve existing accounts, URLs, records, financial meanings and operational designs. New SQL is prepared/rehearsed against isolated data; a coordinated live migration/release needs fresh authorization. No merge to main or production deployment. Disable automatic deployments for this feature branch before pushing it. Supabase stays Free; no paid social APIs. No fabricated metrics or records.

## Checkpoints and deliverables

- [x] Fetch main, record baseline, read repository and V2 release instructions, create feature branch.
- [x] Read full specification and approved CEO composition reference.
- [x] A — read-only live schema/roles/grants/Free-plan baseline; additive migration rehearsal and preservation tests (308 foundation + 47 addendum SQL assertions; final independent review passed).
- [x] Shared access — add property_manager/content_manager without renaming admin/manager; preserve farm guards; real guard/middleware role tests (31 guards, 73 middleware checks).
- [x] B — reconcile Daily Report and requests with October 7 confirmed fields, repeated sick animals, action-taken metadata and water/pump request categories; keep verified draft/review/retry foundation.
- [x] Feed — inspect live legacy bag/unit completeness read-only; build prospective movement-based bags with authorized opening counts, atomic receipts/new-bag use and daily-feed/report linkage; never infer legacy opening quantities.
- [x] C — complete Property Manager properties/units/tenancies/rent/expenses/vacancy/maintenance/repair/history and CEO data; isolated role/finance/UI regression.
- [x] D — complete Content Manager records/publication/performance/leads/mentorship/affiliate data and manual fallback; isolated role/aggregate/UI regression.
- [x] Social — free official Meta Instagram first, Facebook/TikTok where documented access permits; server-only OAuth/encrypted tokens and honest authorization/configuration states.
- [x] E — CEO Dashboard data integration and composition redesign only; retain all CRM/appointment/DBA/UltraTidy actions and links; no guessed farm KPIs.
- [x] UI review — desktop/tablet/mobile, actual data/empty/loading/error states, accessible forms, long text and navigation.
- [x] Security/bug hunt — all cross-role API/RLS denials, duplicate/stale/bad input/date/offline paths, tokens/provider failures, totals and historical records.
- [x] Final tests, lint, build and full preservation/diff review; document exact evidence.
- [x] Commit incremental verified slices, push feature branch with automatic deployment disabled, prepare all 29 release report items.

## Accepted implementation rulings

- Dedicated modules use /property and /content paths with their own login/layout/access guards; existing domains/routes keep behavior. Optional new subdomains require external DNS authorization and are not assumed.
- New property/content records require explicit ISO currency; CEO financial summaries group currencies rather than converting or mixing them.
- Farm finance reuses getFarmFinance. Separate owner funds and sales cash; no invented combined wallet. Feed Inventory means authoritative bags by feed type, established by authorized real opening counts. Production Cost is the same as Expenses and must be removed as a separate metric/model.
- Content follower metrics use latest platform-level snapshots; reach is labelled with its measurement period/source, never claimed as deduplicated people. Social access requires CEO/provider OAuth authorization; complete manual tracking works independently.
- Reference influences composition, not color/content. Reference path: C:/Users/USER/Pictures/Screenshots/Screenshot 2026-10-05 121245.png.
- User explicitly requires specialized agents; delegate disjoint ownership in waves within available concurrency. Test and review each integrated slice before treating its checkpoint complete.

## Execution ledger

2026-10-07 combined-goal reconciliation: KEEP safe schema/access/property/content/CEO composition and audited requests. ADJUST every pond/vat to Water Quality, Mortality, Feed and General Remarks; keep separate animal groups; replace the single sick-animal note with repeatable affected-animal records. ADJUST feed from supplies display to authoritative prospective bags with real opening authorization and one bag-use source linked to daily activity. ADJUST linked requests to retain issue, action taken, submitter/date/time and water/pump categories. REMOVE the separate unavailable Production Cost display/model. All listed business approvals and template questions are CONFIRMED, not awaiting clarification. Earlier completed checks remain evidence of the baseline, not proof that the addendum is complete. No production migration or deployment is authorized.

2026-10-05: Baseline fetched and clean; feature branch created. Goal Guardian, Production Safety and Database/Supabase agents started. Live Supabase identity confirmed read-only; database about 14.8 MB. Free organization confirmed by database agent. Production mutations: none. Existing auth has only admin/manager and needs additive landing/route guards for new roles.

2026-10-05 checkpoint A: Three CLI-allocated additive migration slices rehearsed; parent independently reran all 306 PostgreSQL assertions. Legacy rows/profiles/V2 routines unchanged; new RLS/direct-write/retry/revision/audit/currency/occupancy/token boundaries checked. Real shared guards pass31 and middleware pass73; lint clean for this slice. Approved image supplied and inspected. CEO aggregation calculation and actual-handler/real-guard tests pass, including501 rent rows and partial query errors. Farm first-save revision0 issue found by security and fixed by owner. Property and Content specialists implementing disjoint modules; no production changes or deployment.

2026-10-05 checkpoint B: Farm specialist passed API34 and styled actual-component browser24 checks, including lost-response/reload retry UUID protection. Existing V2 SQL67/API38/calculations11/UI19/GET smoke13 pass. Parent inspected the styled mobile report screenshot: legible full sections and no horizontal overflow. Admin sidebar links will land with the CEO slice. Content social reauthorization required a safe server-only token ID/revision lookup; added and isolated tested without revealing ciphertext. No production writes.

---

Closing verification October 7: combined source implementation853a5ad, report74/feed26/property38/content51/CEO35 browser checks; guard31/middleware73/domain60; foundation308/feed47/V2SQL67; real PostgreSQL multi-connection16; originalV2API38/finance11/mobile19; publicPlaywright81/81; GET smoke13+23; lint/build116 all pass. Read-only live V2 body hashes match protectedmigration012; roles3admin2manager,policies25,expansiontables0. All29 release report items are covered in docs/BOSSBIMBZ-RELEASE.md. Production/OAuth/count entry remain separately gated. Protected feature push verified at7860f0b: remote branch matches local, remote main remains574eee3, Vercel feature deployments0 and existing main deployment unchanged. Final documentation confirmation follows; no application source change.

## Archived previous work

# Primefield Farm V2 — implementation checklist

Preserve production data and accounts. No production migration, push, or deployment is authorized.

- [x] Capture read-only schema/baseline and document migration/release gates.
- [x] Implement forward-only schema, transactional writes, audit and correction requests.
- [x] Enforce role permissions, immutable closed days, and offline conflict handling.
- [x] Correct prospective sales pricing and linked inventory movements; preserve legacy totals.
- [x] Consolidate products, add cattle, refine inventory and mortality.
- [x] Extend supplies correction/archive/history and owner transfer correction/void.
- [x] Unify full-scope financial aggregation and expense funding selection.
- [x] Run lint, build, isolated farm tests and regression checks.
- [x] Document results, outstanding release gates and rollback limitations.

## Accepted decisions

Managers request corrections after save; Bimbo applies audited corrections, including closed-day corrections without reopening. Feed remains owner-funded. Historical values and unknown attribution remain untouched.

## Local verification and release gates

- PostgreSQL (isolated, synthetic data): 63 assertions pass.
- Farm API handlers (mocked auth/transport): 38 checks pass.
- Financial/mortality calculations: 11 checks pass.
- Actual React components in a mobile browser with synthetic APIs: 19 checks pass.
- Built application GET smoke checks: 13 pass. Primefield Host returned a production-domain redirect; staging domain verification remains required.
- Public Playwright suite: 80/81 pass initially; first homepage cold-load timing exceeded 8 seconds. Targeted rerun passed (2.4 seconds). No public code changed.
- Lint and the final production build pass.
- Final live comparison: all 11 table fingerprints and row counts match the initial read-only baseline.
- Local implementation initially left production untouched. The complete live frontend/backend release was subsequently authorized on October 3, 2026; see the production evidence below and the release document.

### Authorized production release — October 3, 2026

- [x] Confirm the existing Vercel production project and Supabase environment mapping.
- [x] Save private complete database archives and restore the 56 application/auth/storage tables locally.
- [x] Rehearse migration and verify legacy values, existing restored profiles and genuine multi-connection write/close/retry behavior.
- [x] Build the compatible production deployment before assigning live domains.
- [x] Pause farm writes, capture a fresh backup/baseline, and apply forward-only migrations 012 and 013.
- [x] Block old service-role direct farm writes while preserving trusted V2 RPCs and reads; 67 isolated SQL assertions pass.
- [x] Promote V2; verify live domain pages/assets, REST schema/permissions, financial aggregation and all 56 legacy table fingerprints.
- [x] Remove the temporary farm-write pause after successful checks; keep the permanent write boundary.
- [x] Push the released source and release evidence to main, then verify the resulting deployment (`87bfdc0`, production deployment `dpl_4k5jBGV7BnzhMgRcFtYMfVXsY4xt` ready on all live domains).

Interactive existing-user browser login/submission was not automated in production. Supabase-managed realtime/vault infrastructure was archived but not emulated during the local application/auth/storage restore.

See docs/PRIMEFIELD-V2-RELEASE.md for schema drift, migration effects, test reproduction, release sequence and rollback restrictions.

## Previous completed task

# Instant Quote System — Implementation Plan

## Goal
Build a multi-step "Instant Quote" wizard modeled after ultratidycleaning.com's booking type system.
Called "Instant Quote" — placed in strategic CTAs on Hero, Services, CTASection, and a dedicated /quote page.

## Files to Create
- [ ] `components/quote/InstantQuoteWizard.tsx` — 4-step pricing wizard
- [ ] `app/(public)/quote/page.tsx` — Dedicated quote page

## Files to Modify
- [ ] `components/home/HeroSection.tsx` — Replace "Get Free Quote" with "Get Instant Quote" → /quote
- [ ] `components/home/CTASection.tsx` — Add "Get Instant Quote" primary button → /quote
- [ ] `components/services/ServiceCard.tsx` — Update all 3 variants CTA → /quote?service=...

## Wizard Steps
1. **Service Type** — 8 cards (residential, commercial, deep-cleaning, move-in-out, post-construction, airbnb, restaurant-cafe, clinic-medical)
2. **Property Details** — Dynamic based on service:
   - Home-based (residential/deep/move-in-out): bedrooms, bathrooms, frequency (residential only), property type
   - Post-construction: sq footage range
   - Commercial: space type, sq footage range
   - Airbnb: bedroom count
   - Restaurant/Clinic: size category
3. **Add-Ons** — Only for residential, deep, move-in-out (oven, fridge, windows, laundry, basement, garage, wall washing)
4. **Your Details** — Name, email, phone, preferred date, notes — shows live price

## Pricing Matrix
### Residential ($150+)
- 1 BR: $150 | 2 BR: $200 | 3 BR: $265 | 4 BR: $330 | 5+ BR: $415
- +$30 per extra bathroom above 1
- Frequency: weekly -15%, bi-weekly -10%, monthly -5%

### Deep Cleaning ($250+)
- 1 BR: $250 | 2 BR: $325 | 3 BR: $410 | 4 BR: $500 | 5+ BR: $600
- +$50 per extra bathroom above 1

### Move-In/Move-Out ($250+) — same as Deep Cleaning
### Post-Construction ($250+)
- Under 1,000 sq ft: $350 | 1,000–2,000: $500 | 2,000–3,000: $650 | 3,000+: Custom

### Commercial ($200+)
- Under 1,000 sq ft: $200 | 1,000–2,500: $350 | 2,500–5,000: $550 | 5,000+: Custom

### Airbnb ($150+)
- Studio/1 BR: $150 | 2 BR: $200 | 3 BR: $260 | 4+ BR: $320

### Restaurant/Café ($200+)
- Under 1,000 sq ft: $250 | 1,000–2,500: $400 | 2,500+: Custom

### Clinic/Medical ($250+)
- Under 1,000 sq ft: $300 | 1,000–2,500: $480 | 2,500+: Custom

### Add-Ons
- Inside oven: +$30 | Inside fridge: +$25 | Interior windows: +$40
- Laundry (wash & fold): +$30 | Basement: +$50 | Garage: +$40 | Wall washing: +$35

## Data Flow
- Wizard collects data → formats into contactFormSchema payload
- Submits to existing POST /api/submit-lead
- Price estimate + add-ons included in specialRequests field
- No new DB table needed — uses existing `leads` table

## Progress
- [x] InstantQuoteWizard component (`components/quote/InstantQuoteWizard.tsx`)
- [x] /quote page (`app/(public)/quote/page.tsx`)
- [x] HeroSection CTA → "Get Instant Quote" → /quote
- [x] CTASection → "Get Instant Quote" → /quote
- [x] ServiceCard all 3 variants → "Get Instant Quote" → /quote?service=...
- [x] Header nav button → "Get Instant Quote" → /quote
- [x] Build: clean, 0 errors, 0 warnings

## Status: COMPLETE ✓
## Bossbimbz production activation — October 9, 2026

- [x] Explicit production authorization received October 8.
- [x] Fresh private backup restored; original 59 application/auth/storage tables preserved through isolated migration rehearsal.
- [x] Four additive production migrations installed through Supabase plugin; existing 24 public-table fingerprints preserved.
- [x] Compatible Vercel deployment promoted; live login pages, PWA assets and anonymous access restrictions verified.
- [x] Farm-write pause removed; fresh plugin check confirms zero pause triggers and five existing profiles.
- [x] Separate Property/Content mobile installation prompts, identities and scoped network-only workers verified.
- [x] GitHub main synchronized; automatic production deployment reached READY with all branded domains and no alias error.
- Operational setup: enter actual feed opening counts; configure/authorize social providers for automatic synchronization. Manual content tracking is available. No accounts or business test records were fabricated.

## Farm livestock corrections — October 17, 2026

- [x] Confirm goat category order, cattle Stocker/Feeder wording and all turkey stages for both sexes.
- [x] Implement shared classifications, linked deductions, audited allocation/transfer and legacy Unclassified balances.
- [x] Pass isolated ledger/concurrency, API, styled browser and existing farm/feed/CEO/account checks; lint and production build pass.
- [x] Restore private production backup and rehearse additive migration, preserving 82 original tables.
- [x] Apply approved migration and promote compatible production build; preserve all 47 original public tables, five auth users, stock quantities and source routines.
- [x] Pass 16 live GET checks and remove the farm-write pause; zero pause triggers confirmed.
- Existing stock is not guessed or reclassified. Bimbo can allocate verified quantities through the admin inventory category controls.

## Dashboard audit remediation — 27 October 2026

- [x] Production/read-only baseline and isolated workspace.
- [x] Consistent navigation and sidebar selection.
- [x] History filters, complete financial summaries, currency and expense pagination.
- [x] All-business read-only analytics and stacked CEO sections.
- [x] Isolated regressions, independent review and production build.
- [x] Approved Git push, Vercel release, live verification and rollback evidence.
- Missing business records remain untouched by user instruction.

- Release evidence: docs/superpowers/plans/2026-10-27-dashboard-remediation-release.md. Existing 84 tables and all seven accounts unchanged; missing records remain untouched. Authenticated live walkthrough remains pending sign-in.

## 2026-10-28 Dashboard audit corrections
- [x] Baseline and reproduction
- [x] Mortality scopes
- [x] Exact accounting and reconciliation
- [x] Back navigation and layout
- [x] Form accessibility
- [x] Account UI harness
- [x] Verification, review and approved release
- [x] Internal CEO Properties and Content reports (user addendum), authoritative data and unchanged manager app routes.
- Independent review: original and addendum Important findings reproduced before fixes; no deferred Minor findings. Exact-money, mortality, account, role/API and backup restore evidence retained in the release report.
- Production verification: all49 application tables unchanged,8 accounts retained; live internal CEO links and Back work. Public81 and liveGET17 PASS; staged/activated deployment dpl_1JvdMfEuENcQa9N2fWjob7jRHcdC on512d473. Final main push/build metadata retained in private release evidence.
- Release report: docs/superpowers/plans/2026-10-28-dashboard-audit-corrections-release.md. Missing records remain untouched; the temporary tester remains active.

## Manager handover, individual reporting and funds custody — 28 October 2026

- [x] Read-only account, attribution, finance, inventory, permission and offline-queue audit.
- [x] Confirm legacy Excel eligibility: Farm Manager and Emmanuel Adeolu only; exclude Tony and future accounts.
- [x] Complete independent design review and resolve both funding-policy questions with the user.
- [x] Write and self-review the implementation plan against the reviewed design and confirmed policies.
- [x] Complete plan approved by user on 28 October 2026.
- [x] Implement individual reporting/access and account-scoped offline handling.
- [x] Implement farm inventory handover without inserting opening stock or changing existing quantities.
- [x] Simplify Feed Inventory: compact table, manager-led dated starting/received/opened entries in a centred dialog, synchronized CEO oversight, optional non-blocking review and no double stock when pending costs resolve.
- [x] Implement linked funds custody/receipts and exact reconciliation.
- [x] Make CEO the all-business activity, reconciliation and approval control centre; check every sidebar/nested layout and centred form/dialog using actual data and truthful empty/error states only.
- [x] Implement the two eligible accounts' genuine XLSX exports.
- [x] Restore/rehearse additive migrations and run account, isolation, funds/concurrency, export and workflow tests.
- [x] Release only the verified compatible application/schema, with preservation comparisons and rollback evidence.

Current stage: approved application/schema and security cutover are live. All49 original business-table fingerprints and eight original profiles/Auth identities/passwords are preserved. Signup is closed; exposed legacy API and bearer tokens are rejected; current ES256 sign-in key remains unchanged. Final main-branch deployment identity and follow-up read-only checks are retained in the private release manifest.

Task 6A evidence: docs/superpowers/plans/2026-10-28-ceo-layout-verification.md. Read-only route checks use actual pages and house components; synthetic boundary fixtures remain isolated from runtime.

Task 7: SQL24, actual XLSX40, API35, export UI13 and existing CEO report UI14 passed; TypeScript/lint clean. Own frozen-lock install and scoped dependency patches retain all original entries/versions. See docs/superpowers/plans/2026-10-29-legacy-export-validation.md. Production remains unchanged.

Task 8 verified: lint, production build and sequential generated TypeScript checks pass;81 unchanged public browser tests pass;62 explicitly isolated suites are verified across execution groups, with affected regressions rerun after review fixes. CEO matrix144 across32pages, operational Back links87, actual provider14, fundsUI36, reportUI19, feedUI41 and XLSX SQL24/workbook40/API35/UI13 are covered. Full original84table fingerprints survive all8migrations/activation and coordinated pause/resume. Real two-connection PostgreSQL races13 pass. Independent review’s3findings plus movement-date follow-up are resolved. See docs/superpowers/plans/2026-10-29-manager-handover-release.md for exact boundaries, security release conditions and rollback limits.

## Authorized production and credential cutover, 29 October 2026

- [x] Fresh private backup, original-row/column baseline and eight-profile catalog.
- [x] Disable public signup only, preserving other Auth settings.
- [x] Create and read-only verify replacement publishable/server keys; remove embedded keys and block remote ad-hoc Auth tests.
- [x] Stage compatible production configuration/application; apply eight reviewed additive migrations under the named Farm pause.
- [x] Promote, activate, retire legacy API keys and verify old-key rejection, original records/accounts and branded routes.
- [x] Resume guarded Farm writes and record exact deployed source/evidence.

## Primefield Farm remote oversight reference — 30 October 2026

- [x] Read and visually inspect all four PDF pages; compare the deployed-source baseline and existing Farm/CEO workflows without live writes.
- [x] Prepare the proposed preservation-first plan at docs/superpowers/plans/2026-10-30-primefield-pulse-alignment.md.
- [x] Use Computer Use to inspect all eight owner and five manager demo sections on desktop and phone widths; document actual controls, forms, layout, styles, navigation limitations and full-version claims separately.
- [x] Add screenshot evidence and the demo adaptation report at docs/superpowers/reports/2026-10-30-pulse-demo-audit.md; refine the proposed plan for the requested visual direction, mobile access, credit terms in days and oldest-first receipt allocation without copying prototype accounting assumptions.
- [x] Verify all report links and 60 cropped UI captures; render and visually inspect the 16-page companion at output/pdf/2026-10-30-pulse-farm-demo-visual-audit.pdf. Browser phone emulation only; backend transactions, physical devices and full-version services remain unverified. Research changed documentation only.
- [x] User approval of the updated implementation plan, including manager-only Farm app, CEO-only oversight and multiple manager accounts.
- [ ] Implementation in progress: verify baseline and isolated restore, then complete the ten linked phases. Production release still requires the plan's explicit release approval.
- [x] Verified live preconditions and linked named sites/batches in isolation, retaining legacy quantities and manager boundaries.
- [x] Private photographs, durable offline media, batch daily logs, mortality proof and recorded questions/replies implemented and checked in isolation.
- [x] Structured purchasing approvals, actual payments and confirmed/partial deliveries.
- [x] Egg store, all-store physical counts/decisions and defensible feed-coverage estimates.
- [x] New sale invoices, actual receipts, credit/part-payments and customer debt reconciliation across Farm and CEO.
- [x] Health schedules/proof and measured batch performance with transparent unknown/unallocated values.
- [ ] CEO urgent controls, report exports, configured summaries and timezone/display-currency support.
- [ ] Consistent mobile/PWA experience, optional scoped support access/additional sites and staff handover.
- [ ] Isolated tests, restoration rehearsal, preservation evidence and explicit approval before any production migration/deployment.

Implementation is local on codex/primefield-pulse. Production settings, records, accounts, figures and deployment remain unchanged for this request. The reference's spending approval concerns purchases; consuming already-held feed remains separate. Existing special historical exports and clean personal manager periods remain protected.

- [x] Pulse Task4 purchasing implemented locally: separate approvals/payments/deliveries, funding review, immutable reports, safe receipt links and complete financial totals; isolated regression and preservation evidence recorded.
- [ ] Pulse Tasks5�10: stores/eggs/counts, sales credit/receipts, health/performance, CEO reporting/configuration, full visual adaptation and final release verification.

- Pulse Task8: CEO control/reporting and opt-in summaries implemented locally; targeted SQL/API/UI tests pass. No production changes. Remaining: Task9 interface/access, Task10 full release gates.


## Pulse final implementation verification
- [x] Task9 manager mobile navigation, batches, corrections and limited support access
- [x] Independent whole-branch review and targeted refund/photo fixes
- [x] Final production build, complete regression and preservation rehearsal
- [ ] Approved coordinated production release (separate approval required)


## 2026-10-31 Combined app reliability update
- [x] 1. Bounded authentication and dashboard loading; navigation and WhatsApp
- [x] 2. Daily report evidence and authoritative offline submission status
- [x] 3. Safe app update notifications and scoped offline workspace
- [x] 4. Tested disabled login-protection policy/SQL; full activation and recovery integration on hold per user
- [x] 5. Integrated tests, fresh preservation rehearsal and review
- [x] 6. Coordinated release verified: affc6e5, Vercel READY, live domains match; security activation held

## 2026-11-02 Tuesday readiness
- [x] Requests, linked decisions and atomic photos
- [x] CEO reference layout and Sales clarity
- [x] New manager onboarding, isolation and historical exports verified
- [x] Isolated regression, preservation rehearsal and review (110 suites; build/lint/types; original142 tables unchanged)
- [x] Coordinated production release and live verification: d339d95, Vercel READY; live version endpoints match

## Password reset and safe restoration — 2 November
- [x] Align reset validation and show actionable errors.
- [x] Add audited same-person restoration to suspended state.
- [x] Verify account API/UI and production build; GitHub 0277215 pushed; Vercel dpl_GbQY1YHc1C3uczEtUNWDYmCb5gcZ READY, CEO/Farm version verified, unauthenticated restore401.
- [ ] Emmanuel email and test purchase confirmed. Legacy period requires new-manager start date before access activation; linked delivered purchase needs guarded cancellation (existing workflow only voids payments). No live record correction performed.
- [x] Emmanuel setup: personal period f60a2322-6bec-4fe9-b49d-4d26765b0da2 starts 2026-11-03, awaiting handover; old legacy period retained closed. Same account restored to Suspended for Bimbo review/Reactivate. Audit55b1643a-7daa-4570-ab42-8225717b9a57. Verified business/credential fingerprints unchanged; zero new personal records, cash accounts, pending expenses and asset assignments. Test purchase cleanup remains pending safe cancellation workflow.

## Plain-language farm assignment
- [x] Show supply item names, quantities and units in assignment and assigned-item list.
- [x] Replace assignment jargon with clear labels; prevent selection of unnamed supplies.
- [ ] Browser regression, lint, TypeScript, production build and verified deployment.
- No database or inventory mutation is part of this display fix.
- [x] Verified 39 browser checks, lint, TypeScript and production build; GitHub92503a9 and Vercel dpl_86Sy6XohjSUYnN7QE2HNeaQnMSjh READY. CEO/Farm live version endpoints match. Names/quantities/units visible at375/390/768/1440; no database changes.

## Plain-language dashboard audit — 3 November
- [x] Replace visible internal references and raw change-history objects across Farm, CEO manager reports, Property and Content. Keep original request IDs, stored queues and accounting untouched.
- [x] Targeted browser checks: Farm reports89, feed43, manager report41, Property46, Content60, navigation/offline146; health/performance at four widths.
- [x] Safe error/value unit tests; Property API52, financial API18, Farm API38.
- [x] Final CEO regression239 across42 pages, lint, TypeScript and production build passed. Total664 targeted browser checks plus health/performance at four widths.
- [x] GitHub main1c52f48; Vercel dpl_GCim854psAJ3CLt2Kbu9fXPTbvZE READY. CEO/Farm live version endpoints match exact SHA with promoted=true/no-store. CEO, Property and Content login pages and three app manifests200; unauthenticated account/Property/Content APIs401/403. No production writes.
- No database migration or production record mutation. Signed-in live and physical-phone acceptance remains unverified.

## Approved workflow recovery and simplified dashboard — 9 November
- [x] Fresh production baseline, private backup and isolated restoration.
- [x] Sample-aligned navigation and layouts; preserve all existing history.
- [x] Feed rejection recovery and resolved funding-review synchronization.
- [x] Sales/payment status, partial receipts and expense history/reconciliation.
- [x] Apply rehearsed audited cancellation of the three confirmed test requests and linked test purchase in production (verified in prior release evidence).
- [x] Guided genuine setup, clear assignments, safe retry and audited reassignment.
- [x] Daily logs, Health and species-relevant performance.
- [x] Persistent report filters, readable analytics, bounded loading and reporting dates.
- [x] Offline/update compatibility and recovery diagnostics.
- [x] Isolated journey tests, preservation comparison, lint/types/build.
- [x] Coordinated GitHub/database/Vercel release and exact live verification (prior release cfcd8e1). Walkthrough prepared in docs/releases/2026-11-10-workflow-recovery.md.
- Bimbo confirmed all three old requests were tests; payments show date/invoice/customer/paid/balance; use supplied sample. Unidentified historical credit corrections remain excluded. Paid login-protection activation remains on hold.

- [x] November 9 additional feedback: route Farm Add Transfer through named recipient/manager-period funds workflow; show real recipient or attribution gap in history, preserve earlier balances.
- November 10 audit completion (approved implementation and production release)
  - [x] Repair feed count decision recovery, unreadable saved entries and incompatible opening selection; add reproductions.
  - [x] Restore saved transfer details, manager-scoped transfer access and receipt balances.
  - [x] Preserve performance drilldown filters; correct genuine reporting interval and show sampled-weight trend.
  - [x] Complete compact Daily Report/Today, desktop Health schedule, stock availability and reviewer names using the approved reference.
  - [x] Keep report visible after clipboard failure; verify responsive layouts and existing workflows.
  - [x] Run targeted regression tests, lint, TypeScript and production build; review preservation scope.
  - Release authorized: verify the pushed commit and Vercel domains after promotion; final evidence is recorded in private audit-completion-2026-11-10/verified-live-release.json and the delivery message.

## Final reliability goal — 10 November 2026
- [x] Reproduce every final-audit finding and retain baseline evidence.
- [x] Repair Daily Feed acknowledgement ordering, malformed saved entries and count-context resets.
- [x] Add durable scoped acknowledgements and guarded read-only submission recovery; remove false Sent inference.
- [x] Validate report/request saved state and preserve invalid originals.
- [x] Restore parent reporting context; finish Health validation and single headings.
- [x] Cross-reference entire approved workflow checklist and independently review changes.
- [x] Complete isolated regression, lint, types, build and preservation verification.
- Release execution is verified after this source commit is published. The exact GitHub SHA, Vercel promotion, live checks and final preservation result are recorded in the private final-reliability-2026-11-10/verified-live-release.json receipt; this source checklist does not preclaim deployment.
- Genuine farm setup and physical-phone acceptance remain with farm staff; no invented records or deferred paid security activation.

## Supervisor and CEO feedback — 11 November 2026

- [x] Give Bimbo an explicit emergency expense approval and follow it into each expense history.
- [x] Match the reference Overview, location-based Daily Logs and expense request cards on both entry routes.
- [x] Check Health, Batch Performance, stock labels, feed count and feeding from the supervisor's normal navigation.
- [x] Show invoice and payment status on sales and history; verify older expenses and manager isolation.
- [x] Rehearse migrations on a fresh private restore, verify historical records, and test phone and desktop layouts.
- Migration rehearsal matched all 145 original tables, including account password hashes. Submitted observations and photos, repeated emergency approvals and feed entries were exercised on isolated data. Browser checks cover 375, 390, 768 and 1440 pixels and the previous daily-report renderer.
- Bimbo opens Farm → Expenses → Electrician → Approve and record expense. If the payer is unknown, approve and confirm funding later. Both parties can see that state. The confirmed expense posts once when the funding is established.
- Supervisors open Today, choose the produce and location, and log observations. Daily Feed and Feed Inventory both offer the starting bag count. The Farm Overview identifies unknown counts, customer debt and outstanding decisions.
- Production acceptance uses the GitHub commit, its promoted Vercel release ID on every live application domain and the private supervisor-feedback-2026-11-11 release receipt. A rollback after the first location log must keep the compatible Daily Reports API that can read both report formats.

## Emergency expense approval with an empty payer list — 11 November 2026

- [x] Reproduce Bimbo’s Owner funds selection with no payer and her saved decision note.
- [x] Let Bimbo approve with the known funding source while the payer is unconfirmed. Keep posting guarded and preserve the original report and any existing draft.
- [x] Check both histories, repeat approvals, final funding, source changes and dated or unavailable payer lists. Rehearse the migration on a fresh restore.
- In the fresh private restore the 9 November report had no Owner funds payer. Two identical approvals produced one decision, retained the selected source and note for both roles, and made no cash or expense entry. Pre/post comparisons matched all 145 original tables.
- Release evidence is stored with the private farm-expense-payer-2026-11-11 receipt after the exact GitHub commit, Vercel production domains and live decision form are checked.

## Farm supervisor and MD feedback — 12 November 2026

- [x] Trace Daily Report message dismissal and simplify its home, transfers, and MD/Owner role labels.
- [x] Verify the 370 figure's real source, enable audited animal count corrections and reliable supervisor input. Reconcile physical count and egg displays, poultry performance, and health detail entry.
- [x] Connect one supervisor request with when, why and optional unit price to MD approval, procurement and a photo-backed delivery confirmation. Keep existing reports, photos, emergency decisions and old submissions compatible.
- [x] Cover egg sales and inventory, amount paid and optional balance owing, plus on-demand financial reports with dates and exact authoritative totals.
- [x] Verify both roles, retries, historical data, permissions and mobile/desktop layouts on isolated data. Rehearse schema changes, compare original data, and record the verified release scope.

- The reported 370 came from the underlying animal records. The MD can correct a species with a reason, and supervisors can enter dated counts by area. Pen egg observations and saleable egg stock each show their source.
- Operational requests collect the date needed, reason and optional estimate. The MD assigns a buyer for each approved order. The supervisor confirms delivery with the actual sender, quantity and photo. Emergency funding decisions and historical requests retain their original handling.
- A private PostgreSQL restore preserved all 145 original tables and 110 existing policies. Separate database connections tested cancelling and purchasing simultaneously in both orders. Browser tests exercised the receipt handoff, an interrupted Daily Report reply, animal and egg figures, customer credits, report downloads and responsive layouts.
- Release acceptance requires matching the Git commit to the promoted Vercel release and checking both roles' read-only database views. The private farm-supervisor-2026-11-12 receipts hold the final deployment identifiers. Use an application rollback compatible with the three additive migrations and retain submitted deliveries, count decisions and health records.

## Daily Log follow-ups - 12 November 2026

- [x] Confirm each of the four existing MD messages belongs to the right source report and supervisor.
- [x] Display existing and new instructions to the responsible supervisor. Link to the exact message and show completion in both views.
- [x] Verify separate managers and periods, duplicate taps, foreground refresh, reconnection and browser layouts at 375, 390, 768 and 1440 pixels.
- [x] Rehearse the migration. All 149 original tables, eight accounts and password hashes, 110 access policies and 464 application-role privileges matched. Two concurrent clients produced one completion for the same message.

The private farm-log-followups-2026-11-12 release receipts record the production preflight, migration, exact Git and Vercel deployment, and read-only verification of the original messages.

## Farm credit sales, funding review and Health Tasks - 13 November 2026

- [x] Reproduce the blocked credit choice and payer review against the deployed workflows. Identify the saved sources of the displayed amounts with read-only checks.
- [x] Make the credit and part-paid flow actionable with the existing credit controls, actual collections and stock safeguards.
- [x] Provide an actionable funding review for the reported payment, including unresolved funding, real payer confirmation and safe retries.
- [x] Explain how recorded cash is accounted for and show currency to its proper precision. Preserve the exact source and all historical amounts.
- [x] Present Health Tasks as readable tables for both roles, keeping scheduling, evidence, completion and history available.
- [x] Exercise both role interfaces on phones and desktops and reproduce the blocked choices with isolated test data.

Release verification compares the original data, privileges and application versions. The private farm-credit-funding-2026-11-13 release folder holds the restore, database and live deployment receipts.

## Farm overview, corrections and funds history, 17 November 2026

- [x] Identify the sources of the reported catfish count, mortality and cash event labels in a read-only production snapshot.
- [x] Show the applicable stock and mortality figures and take the owner to the correct source when an entry needs a correction.
- [x] Open the exact request or other attention item, expose its next action and update the queue after a decision.
- [x] Show the recorded cash event and receipt status using plain language.
- [x] Test both role interfaces and the original cases in an isolated restore, including retries and preservation of recorded history.

The private farm-overview-actions-2026-11-17 release folder holds the restore and workflow checks. The production migration and live version checks write their receipts there.

## Farm overview transfer button

- [x] Highlight Record a transfer in deep green on the Farm finances panel.
- [x] Check its appearance and open the transfer form on phone and desktop.

At 375px and 1440px, the button showed white text, a darker hover colour and a visible keyboard outline. Selecting it opened the farm transfer form.

## Farm payment recipients and credit owing

- [x] Use the three requested farm payment destinations and retain the actual recipient on sales, receipts and retries.
- [x] Give both roles a clear way to record unpaid sales, earlier balances and later payments, with accurate debt, cash and sales figures.
- [x] Test the forms, allocation, duplicates, corrections and permissions with isolated records.

The private farm-receivers-credit-2026-11-17 release folder holds the restore checks, comparison of customer balances and verification from both production apps.

## Farm feedback, 19 November 2026

- [x] Restore the five catfish feed sizes on Daily Log and verify they survive save, review and retry.
- [x] Show available updates when either app opens or resumes and protect queued records during the update.
- [x] Follow the reported funding alerts and requests to their saved decisions and remove resolved items from the attention list.
- [x] Reconcile live catfish, livestock and mortality figures against dated counts and records. Rehearse the owner-confirmed catfish correction and verify both scoped balances.
- [x] Match the Health Tasks table and Who owes the farm section to the supplied layouts using actual records.
- [x] Run the affected workflows on phones and desktop and verify the database changes on a restored snapshot.

The private primefield-feedback-2026-11-19 release folder holds the restore, stock reconciliation, and live verification receipts. Today's mortality comes from dated movements. Farm Overview shows the livestock counts from the latest applicable Daily Log day and keeps ledger balances available for review.

## Mortality date and payment recipient follow-up

- [x] Count corrected mortality on the correct date in both farm views. Keep the original entry and adjustment in history.
- [x] Hold new payments that name the Farm Supervisor until the date-specific choice is ready. Check the other destinations and saved retries.
- [x] Reproduce both failures with isolated data, verify the fixes and surrounding workflows, with an isolated database and both app layouts.

The dated mortality tests keep both movements in audit history while counting the corrected date once. The payment tests cover a delayed supervisor check, a retry, and payment details after switching a sale to credit. Production verification compares the same farm and account records from before and after the release.

## Primefield public website redesign

- [x] Audit live routes, legacy aliases, enquiry transport, image provenance, and mobile Lighthouse.
- [x] Review Pinterest references and local buyer searches. Ground all pages in the farm's published products and contact details.
- [x] Build the ten public pages, redirects, legacy anchors, preview indexing controls, and a no-write enquiry preview.
- [x] Run the production build, lint, the 81 existing website tests, Primefield routing and browser tests, and isolated lead and email integration tests.
- [ ] Review the Vercel preview before approving a production release.

The separate preview branch contains no data migrations. After a later approved production release, rollback can restore the preceding Vercel production deployment.


## Animal Health and Farm Care Record

- [x] Match the Word template’s title, instructions, 17 headings, and 22 preset activities verbatim.
- [x] Support row entry, repeat activities, continuation pages, and General Review and Suggestions in both app views.
- [x] Verify scoped saves and review access, retries and concurrent edits, previous health workflows, mobile and desktop.

The care register uses new append-only storage. Isolated SQL tests preserved the existing health records and audit counts. API tests covered authorization and invalid entries, and browser tests covered both roles at four widths, including a stale edit and the retry of a lost save confirmation.

## 2026-11-23 Primefield operations clarity

- [x] Trace the live screenshots to recorded stock, mortality movements, posted funding and saved report reviews.
- [x] Show ledger sources and distinct physical observations. Link an actual fish restock to the stock movement form with blank quantity and date.
- [x] Make the initial report review actionable in one step and verify exact report identity, refresh and safe retries.
- [x] Add dated recipient statements backed by the existing cash ledger, with separate receipt statuses and audited corrections.
- [ ] Complete isolated build and cross-role regression checks, then verify the deployed release with GET-only probes.

The baseline is `63da08cab4d90468b4d8297c5202863f5d18a3a9`. The release uses a new read-only database function. Existing records receive no backfill, deletion or correction. If rollback is needed, promote the previous Vercel deployment and revert the release commit on main. The additive function can remain unused.

## 2026-12-02 Bimbo feedback: six phases (local branch `claude/bimbo-feedback-dec2`, not pushed)

- [x] Phase 1: unlock Daily Reports and Requests (auto-retry plus "Cancel it and continue"), request next steps, Expenses tile, Back returns to the previous page.
- [x] Phase 2 (database): farm-only wallets for farm managers and the Procurement Manager (`20261207015421_staff_wallets.sql`). Property and content have no wallet (user correction, 2 Dec). 63 isolated checks; all existing cash suites pass.
- [x] Phase 2 (screens): My wallet (farm app), Procurement app `/procurement`, Bimbo's Wallet and Daily statement, PM login in Manage Accounts, wallet line on the expense form, cancel for a refused expense.
- [x] Phase 2 follow-up: Procurement Manager spends now count in whole-farm expense totals (not in a manager's own view; safe before the wallet tables exist).
- [x] Phase 3: sales paid into the bank (Primefield Account) by the manager or Bimbo (`20261207015457_farm_sales_bank.sql`, 27 isolated checks); sales section in the Daily statement; Old items to close out (stuck expenses link to the existing Funds review, Emmanuel's sales cash, second CEO login moved to Bimbo, unconfirmed transfers, unpaid approved purchases). Live check on 2 Dec: stuck expenses total ₦367,700 (12 items, the ₦4,000 Engineer workmanship is the likely "electrician"); unconfirmed transfers to Emmanuel ₦399,150; second CEO login holds ₦187,000.
- [x] Phase 4 (2 Dec): CEO Dashboard "Farm money" card (wallets, requests, bank, not in the bank, items to close out); admin farm overview tiles; manager home "My wallet" and "Sales cash I am holding". tsc clean; wallet-sales-ui 36, money suites pass. Already failing before Phase 4 (checked with changes set aside): farm-attention-navigation (missing fixture), farm-mortality-reporting, manager-financial-workflows (timeout), manager-release (farm-stores-ui).
- [x] Phase 5 (2 Dec): combined stock total (fish + livestock + birds) opening a per-animal breakdown; each animal shows its latest daily report count (catfish = each pond's latest count added together) and the difference; Bimbo's "Accept this count" posts a logged count + approval (allows for movements after the count date; retry-safe). Deaths in daily reports: new pond/sty/goat/ram/cattle reports post to mortality on submit (best effort, once per report); older reports and poultry pens are added from "Deaths from daily reports" on the mortality pages; overview flags any not yet added. Feed shown by animal group ("Catfish feed · local"). Migration 20261202140000 (additive). Tests: report-deaths-database 32, stock-mortality-ui 22, farm-overview updated, 20 related suites pass. Still failing before Phase 5: farm-mortality-reporting.
- [ ] Waiting on Bimbo: the named feeds for each group (e.g. Eco float 2mm); then add them as types under each group. Live note: 36 catfish + 2 vat deaths in reports since 18 Nov are not in mortality yet; she adds them from the list.
- [x] Phase 6a (2 Dec): Purchases view-only for Bimbo. Removed her data entry (record payment, confirm goods received, record purchase/payment/items sent, report emergency expense); kept her decisions (approve/decline, emergency expense review, approval settings, choose buyer) and corrections (cancel purchase, void payment with reason, the purchase message thread). Purchases are not a formal correction-request type, so the thread plus cancel/void are the correction route. farm-purchases-ui updated (buyer records the purchase) and passes at 4 widths.
- [ ] Phase 6b: wording list sent for Bimbo's approval (Claude Docs page "Simpler wording – before and after"); change labels only after she approves, then update tests that match on them.
- [ ] Full check: all tests, build, balances. No push, deploy or live migration without release approval.

## 2026-12-03 Bimbo's WhatsApp follow-ups (same local branch, not pushed)

- [x] No names on screen (user correction, 3 Dec): "Bimbo" and the old "MD/Owner" now read "CEO" / "the CEO" in every manager and dashboard screen and message. Live database messages are reworded on the way out (`displayRoleMessage`, now also on the wallet and sales-money routes); statement senders show "CEO" (`displayParty`). The three unreleased migrations say "the CEO". The DBA registration site keeps Bimbo's name (her personal brand). Her login profile name is still "Bimbo" (live data; change only with approval). The Docs wording list is updated.
- [x] Sheep / Ram (part A): product "Sheep / Ram" (key `ram`) in sales, add stock, mortality, corrections and the CEO sales filter; rams and ewes classified like goats; ram pen deaths and counts go to Sheep / Ram stock. Migration `20261207015546_farm_sheep_ram.sql` (additive: sales product rule, classification rule, empty stock line). 14 isolated checks.
- Bimbo's answers (3 Dec): 1 ram on the farm now; the sold ram went on 29 Nov to Victoria, money received by the CEO; Sales and Procurement is one person, only receives sale money and buys for the farm; the role is called "Sales and Procurement". Price of the ram still to come.
- Live check (3 Dec, read-only): goat stock 11 since 8 Nov = 9 goats + 2 rams (daily reports: goats 9, ram 2 until 27 Nov, ram 1 from 28 Nov). The ram sale is not recorded anywhere yet.
- [ ] Release steps for Sheep / Ram (after release approval, in this order): (1) assign the new Sheep / Ram stock line to the farm manager's period; (2) goat: remove 2, reason "Sheep were recorded as goats"; Sheep / Ram: add 2, note "Moved from goat stock" (goat 11 to 9, Sheep / Ram 0 to 2, matching the reports); (3) record the sale: 29 Nov, Victoria, 1 Sheep / Ram, price from Bimbo, received by the CEO (Sheep / Ram 2 to 1). Rehearsed on an isolated copy, including the backdated sale.
- [x] Sales and Procurement (3 Dec): "Procurement Manager" renamed to "Sales and Procurement" everywhere. Its app shows the wallet (buying for the farm) and the sale money paid to "Sales and Procurement", with "Paid into the bank". It does not record sales and sees only its own money (sales-bank 38 checks).

## 7 Dec 2026 — Database changes released to live (user approved)
- [x] Applied to live in order: staff_wallets, farm_sales_bank, farm_report_deaths_and_counts, farm_sheep_ram (live versions 20261207015421 / 015457 / 015530 / 015546; repo files renamed to match).
- [x] Rehearsed first: 147 isolated checks, then a dry run on live that always rolled back. The dry run caught one live-only issue: the record guard blocks a direct stock insert unless a person is named; the Sheep / Ram line is now added as the CEO.
- [x] Verified after: fingerprints of stock, stock movements, cash postings, cash accounts, profiles, sales, expenses, pending expenses and daily reports identical before and after. New reads work for the CEO; Sheep / Ram line exists at 0.
- [ ] CEO: assign the Sheep / Ram stock line to the farm manager's period (Assign screen), then move any sheep counted as goats with two logged movements (out of Goat, into Sheep / Ram).
- [ ] CEO: add the deaths written in daily reports to the mortality record (Mortality screen, "Add to mortality").
- [ ] Record the 29 Nov ram sale to Victoria once the price is known.

## 9 Dec 2026 — Login and daily log outage fixed (user approved)
- Cause: a stale daily-report save raised "Record changed; refresh" as SQLSTATE 40001; PostgREST retried it once a second from 8 Dec ~00:05 UTC, filled the API connection pool and blocked logins and saves.
- Fix: migration `20261209002024_stop_conflict_retries.sql` (24 functions now raise P0409); app treats P0409 like 40001 (commit 49bbb2b). Last loop error 00:20:26 UTC, two seconds after release.
- [x] Larry and Olanrewaju combined (9 Dec, CEO approved): ₦50,000 handed over from the Olanrewaju holder to Larry, dated 2 Nov, with the reason recorded. Olanrewaju is now ₦0 and no longer offered as a payer; Larry holds ₦1,757,000. Original 2 Nov entry kept for audit.

## 18 Dec 2026 — Stock and mortality safeguards

- [x] Keep a dated reading per pond, vat and livestock area. Block unsafe whole-stock approvals, including on outdated clients.
- [x] Group fish stock by farm and production cycle. Show quantities whose location is unknown separately.
- [x] Use posted, unreversed deaths for totals. Flag potential duplicates and late reports before another deduction.
- [x] Restore sheep and ram options, support audited classification and link a prior removal to a confirmed sale.
- [x] Check owner and supervisor workflows with isolated records at mobile and desktop widths.
- [x] Verify the preview build and production database migration. Leave all live balances, assignments, counts, sales and outstanding decisions to the authorised users.

### Review on 20 December

The combined migration passed isolated checks for named ponds and vats, stocktake conflicts, overlapping deaths in either entry order, old requests and linked sales. The overview tests passed for both roles at four widths. Deployment must preserve all existing records. The vat split, the possible duplicate deaths and the payment for the earlier ram removal remain open.

Preview ccf4b70 passed on Vercel. Supabase applied farm_count_safeguards as 20261220091142. Before and after checks matched across 24 existing tables. Both dashboard reads returned the same authorised inventory as before with the new cycle details. Seven database entry points were verified as service-only for the app. Neither review table received any entries.
