# Lessons Learned

This file is updated after corrections or non-obvious decisions to prevent repeating mistakes.

---

## Pattern Log

### Primefield V2 production preservation
- Checked-in farm migrations are incomplete; inspect the live catalog before specifying forward migrations.
- Preserve legacy generated sales values with DROP EXPRESSION, never dropping/recreating the amount column or guessing a historical basis.
- Service-role API clients bypass RLS; farm endpoints need explicit authorization and transactional write guards.
- Day opening must never upsert status=open over an existing closed date. Correction guards use the target record date.
- Supply FK cascade deletion would erase activity: archive items instead. Quantity corrections must check availability before the movement is inserted.
- Inventory and supply triggers run on INSERT only. Corrections use compensating movements and audit writes in the same transaction.
- All release operations remain unapproved until full backup restore, production mapping, staging verification and explicit approval are complete.

### Supabase direct DB connection unreachable from dev machine
- `db.[ref].supabase.co:5432` does not resolve from this machine (ENOTFOUND)
- The `run-migrations.mjs` script will always fail for DB-level changes (realtime, RLS, etc.)
- **Fix**: Always provide the raw SQL and ask user to run it in Supabase SQL Editor
- SQL for enabling realtime on a table: `alter publication supabase_realtime add table public.leads;`
- Fixed the migration script to use named pg.Client params (host/port/user/password) instead of a connection string URL, so passwords with special chars ($, #) don't break URL parsing

### Supabase Realtime pattern
- Browser client (`createClient()` from `lib/supabase/client.ts`) handles auth via session cookies — works in dashboard (authenticated)
- Use `useRef` to hold latest `fetchLeads` so the realtime subscription (set up once in `useEffect([], [])`) always calls the current version without re-subscribing on every filter change
- Always clean up channel with `supabase.removeChannel(channel)` in the effect's return

### CEO navigation and reporting scope — 28 October 2026
- CEO Properties and Content Manager menu entries must open reports within the CEO shell. Standalone operational apps retain their own manager workflows and account roles; shared reports read the same authoritative records.
- Preserve an explicitly cleared start date as all recorded history. Default the current month only when no start was supplied.
- Group content attribution by currency and content ID; titles are labels and may repeat. Disambiguate duplicate titles without merging the underlying records.
- Explicit Back navigation must protect unsaved values, including date-only edits. Clear dirty state after confirmed saves; retain unconfirmed offline payloads.
- Read financial numeric fields as decimal text and aggregate at full stored scale before final display rounding. Never rebuild historical ledgers to resolve a display mismatch.

### Manager handover and funds responsibility — 28 October 2026
- A fresh manager login needs server/database-scoped activity and cash responsibility, not merely empty UI cards. Keep business assets and legacy history intact.
- The recording actor is not necessarily the cash recipient or responsible manager. Bimbo-created historical transfers without a recipient must remain unallocated until genuine evidence is supplied.
- Internal procurement-to-manager receipts move custody of existing funds; they are neither extra owner funding nor an expense. Only the actual purchase reduces combined unspent funds.
- Isolate offline queues by authenticated account and operating period. Retain legacy unowned drafts for resolution rather than submitting them under the next login.
- Special legacy export eligibility is the two user-selected accounts, Farm Manager and Emmanuel Adeolu. Do not assume it applies to one account, Tony, or every manager.
- Feed operations are manager-led: the CEO observes and responds to requests, without mandatory opening-count entry or duplicate data entry. Routine feeding does not await optional review, and no ten-bag approval threshold was agreed.
- Keep confirmed physical feed delivery/opening distinct from an unresolved financial expense; later posting must not duplicate the physical receipt. Use actual activity dates plus automatic recorded timestamps, compact tables and centred dialogs.
- CEO is Bimbo's activity, reconciliation and decision control centre across existing businesses. Apply consistent layout to every sidebar and nested page; show only real live records and truthful empty/unknown/error states. Never use demo rows or fixture fallbacks to make production screens look populated.

- A failed list/detail request must retain its Back link and explicit retry state, not present an empty ledger, zero totals or a false missing-record redirect. Controlled house dialogs also need focus restoration when opened without a Radix trigger.
- Never install through a dependency junction into the primary live checkout. Give the isolated worktree its own directory and verify existing resolved versions/integrity after a dependency addition; scope compatible security patches to the new tree.

### Production verification and manager release — 29 October 2026
- Capture verified existing manager identities at first schema expansion under a profile lock; never grant broad legacy access to an identity created while the new feature is inactive. Gate new provisioning in the database as well as the interface.
- Preserve an existing manager's logical legacy draft/queue key across activation, while sending the current verified database period in authenticated requests. Permit only its own matching legacy retry receipt, never reuse it in a later personal period.
- Run Next.js builds and standalone TypeScript checks sequentially: they share generated .next/types/build info. Next route handlers must require the Request supplied by the framework; default parameters produce an invalid optional route signature.
- Restore public grants and policies during preservation rehearsal. Compare normalized fingerprints with explicit collation, and distinguish managed-service restore warnings from missing business data or permissions.
- Keep read failures visible when feature availability fails. A missing availability response must not turn a failed feed-history read into No records yet or discard unsaved form state.
- Review older ad-hoc tests before executing them. Use the explicit isolated release-suite allowlist; never run a test that contains production credentials or creates/deletes live accounts. Keep credential retirement separate and coordinated, without silent signing-key/session changes.

- 31 Oct: Expenses emphasis means move/promote its actual destination, not rename purchase workflows. WhatsApp is click-to-chat only; no automated reports or sender signup.

- 2 Nov: A request linked to a structured purchase must use the purchase decision workflow; the generic request endpoint correctly hits the database guard. Preserve exact pre-update retry receipts when adding a dispatcher.
- Keep the original CEO screenshot as the overview baseline, while using Pulse for Farm requests and Sales. Feature presence alone does not establish reference-layout acceptance.

- Keep logo work out of account-recovery scope. A masked-password video proves the validation failure, not the precise failed requirement; show the shared requirements and specific errors.
- Write clarification questions as plain WhatsApp messages addressed to Bimbo for the user to forward; do not ask the user to answer operational details through interactive question cards.
- Farm supply display names come from item_name, with current_quantity and unit. Internal UUIDs are transport keys, never selection labels; use plain assignment wording and block unidentified supplies.
- November 10: Review negative paths as well as happy paths before claiming completion: stale count decisions, unreadable saved retries, recipient visibility after reload, and every drilldown retaining report scope. Use saved operational dates for reporting completeness, not the date range or record creation timestamp alone. Validate UTF-8 after scripted edits on Windows.
- Final reliability: absence from a local queue is not a server acknowledgement. Persist confirmation before removing retry identity or photos, validate restored data before rendering, and trace every caller including the offline shell. Editable blank fields are not corrupt pending transactions; keep draft and sent-payload validation distinct.
- Photo validation must distinguish scoped local references from uploaded evidence UUIDs. Browser reconnection tests must include the persistent sync host used by the real app shell.

- For emergency expenses test an acknowledged report with no verified payer from both roles. Follow the decision into both expense histories and retry it. For a farm with no named batches, the supervisor must still be able to log observations for the real locations. Check both with a restored snapshot and the previous client before release.

- Exercise the actual choice shown in the customer's screenshot. For emergency approvals, ‘Owner funds’ identifies the source, not the person who paid. The empty-payer and failed-load paths must still make the safe approval visible while keeping the chosen source and note.

- Keep the Daily Report message editor mounted during background refresh. Exercise a lost server reply and retry with the same message identifier. For customer payments, display the saved receipt separately from invoice balances allocated oldest first.

- For Daily Log instructions, verify discovery in a separate supervisor session and open the exact source message. Similar text on two reports must lead to two separate conversations.

- Exercise credit selection for a customer with no approved terms, and funding review for the reported expense type on its original date with no eligible payer. Keep saved source amounts exact and round only the amount shown on screen.

- Trace overview figures to dated movements and physical counts separately. A customer payment already in the cash ledger has a known event type even when the source has no status field. Open each attention link through to the matching record and its allowed action.

- Test the three farm payment destinations on the payment form and the sale form. The farm_payment_destinations migration routes each to its own holder. The farm_opening_receivables migration records an earlier unpaid amount against a customer. Check that later receipts reduce it once and that adding the earlier balance creates zero sales, stock movements and cash receipts.

- For a launch update, check both real login URLs and an installed offline client that reconnects with saved work. Keep the same queue format when only the screens change.
- Treat operational approval and confirmed funding as separate steps. Verify where each action lands and count resolved items out of the queue. Reconcile owner-confirmed stock through the audited count workflow and keep dated mortality history. The farm_daily_log_feed_size migration keeps the size optional for existing logs and permits a known size without a measured weight.

- Resolve mortality reversals before applying report dates or a page limit. The farm_mortality_report_corrections migration flags reversed entries in authorized reads without writing ledger rows. For paid sales, recheck the effective payment date even if credit temporarily hides the supervisor choice. Replay the original saved submission when its response was lost.

- For a premium public-site refresh, change the composition as well as the colours and typography. Pair motion with a useful interaction, load secondary imagery on demand, and verify reduced motion before sharing the preview.

## 2026-12-02 Wallets are farm-only
- Correction from the user: wallets are only for the farm (farm managers and the Procurement Manager, who sits under the farm). Do not add wallets to property or content. Confirm which businesses a money feature covers before building for every app.
- When patching `business_cash_write`, never change `p_payload` before the original writer runs: the inner writer re-checks the retry fingerprint and fails with "This retry belongs to a different period or entry". Add the wallet payer only in the `business_cash_effect` call.

## 2 Dec 2026: posting through existing guarded writers
- Every new mortality movement requires a photo (wrapper check). Report-derived deaths skip it only via a transaction-local flag (`farm.report_deaths`) set by `farm_report_deaths_write`; patched with the precondition-checked DO-block pattern.
- A wrapper that re-derives its payload (accept count: target = count + later movements) breaks the inner writer's retry fingerprint on a retry. Keep the wrapper's own receipt (`farm_accept_count_receipts`) and return it before recomputing.
- Count-approval adjustments share `created_at` with their `farm_stock_count_decisions` row (same transaction); exclude them when summing "real" farm movements.

## 3 Dec 2026: no personal names on screen
- Correction from the user: screens and messages say "CEO", never Bimbo's name (and not "MD/Owner"). Write new database messages with "the CEO"; older live messages go through `displayRoleMessage`; statement parties through `displayParty`. Names in records (who wrote a report) stay as attribution.

## Live record guard is on; the isolated copy has it off (7 Dec 2026)
- On live, `operations_private.guard_record()` rejects any write to farm tables unless `operations.actor` names a person ("Use the guarded operations workflow"). The PGlite copy loads migrations before release activation, so a direct `insert` in a migration passes there and fails live.
- Rule: a migration that writes a row (not just schema) must set `operations.actor` to the CEO first and clear it after. Always dry-run the exact migration on live inside a transaction that ends in a deliberate error before applying.

## Never raise business conflicts with SQLSTATE 40001 (9 Dec 2026)
- PostgREST retries any request that fails with 40001 (serialization_failure) or 40P01 inside the API server, without end and without the gateway or Vercel logging it.
- A stale daily-report save ("Record changed; refresh") therefore retried once a second for over a day, filled the API connection pool, and blocked every login and save (PGRST003 "Timed out acquiring connection from connection pool").
- Rule: "changed / already handled / refresh" errors use the custom code P0409. The app treats P0409 exactly like 40001 (409 Conflict). Never use 40001 or 40P01 in a raise.
- Signs to check first when "login" or "saving" hangs: postgres_logs grouped by message, postgrest_logs for PGRST003, and pg_stat_activity for many active PostgREST backends on one RPC.

## A held entry must never lock the form it came from (16 Dec 2026)
- The mortality form locked itself (`disabled={!!pending}`) whenever a saved entry with its request ID existed, including entries held for review. One mortality entry held as "A supporting photo is missing on this device" kept the supervisor's form disabled for good.
- Rule: lock a form only while its entry is still sending. When its entry is held (`conflict`), start a fresh entry; the held one stays in the review list.
- Every held entry needs a way out on the phone: "Enter again with a new photo" (mortality, missing photo) or "Remove from this phone" (anything except funding reviews), with a recovery copy under `farm_discarded_`.
- Photos live in IndexedDB, saved entries in localStorage. Phones can clear IndexedDB under storage pressure, so request `navigator.storage.persist()` when saving a photo.
- Test stand-ins for hooks must be stable (memoized) like the real ones, or the sync effect loops.

## Final refusals must release the form; access refusals must not (16 Dec 2026)
- Farm sales/expenses and feed kept an entry locked on a 403 even when the 403 was a farm rule that can never pass on retry (for example "Activity cannot predate your work start date"). `lib/farm-final-refusal.ts` now lists those rules; 400/404 are always final.
- Do NOT treat every 403 as final. Property and Content only ever send 403 for "access required"; retrying after signing in again must still work. Check what the server actually sends before widening a rule (`grep` the routes' 403 messages).
- Screens must say "the CEO": the farm request dialog still said "Send this request to the MD"; fixed with four other MD labels.
- Test triage 16 Dec: most failing tests were outdated after deliberate UI changes (sidebar renames on 2 Dec, mortality tile on 7 Dec, request dialog on 2 Nov). Run the failing test on the previous commit before blaming the change. Tests that need a private PG file, a running server or a fresh build with test settings (`test-*-concurrency`, `test-primefield-*`, `test-manager-rollout-database`) cannot run here.
- Never link the real `node_modules` into a temporary git worktree. `git worktree remove --force` followed the junction and deleted `.bin`, `.package-lock.json` and every `@`-scoped package in the real folder (16 Dec 2026; restored with `npm ci`). Remove a junction with `cmd /c rmdir <link>` first, or install packages in the worktree itself.
- Screen buttons must match server rules. On 2 Dec the CEO request screen gained "Mark as bought and done" for approved purchase requests, but since 12 Nov the server refuses `resolve` on any purchase request ("Track this purchase in Deliveries"). The CEO pressed it four times on 15 Dec. When adding an action button, grep the RPC for refusals of that operation first.
- Full-suite runs two at a time produce clashes: control-center, farm-livestock and farm-finance failed in the parallel run and passed alone. farm-finance's "Check approval" click is genuinely flaky (2 of 4 runs) because the credit box refreshes after reload. Re-run a failure alone, several times, and against the previous code before blaming a change.

## Stock reconciliation, 20 Dec 2026

Use the dated stock ledger for mortality. Keep reports with possible overlaps visible for review. Compare daily counts only within their own location and cycle. An approved physical count supersedes an older correction target. Link an earlier removal once and verify inventory and invoice totals together. The farm_count_safeguards SQL migration installs these checks with no data backfill.
