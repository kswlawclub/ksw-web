# Admin cashbook release record

## Finance register candidate

[#99 Club Finance V1.1](https://github.com/kswlawclub/ksw-web/issues/99) is live on both protected routes. Type, category and description filters run over the complete effective period before paging (25 entries). Matching subtotals use integer satang. Period totals, original posting order, per-entry balances and the Bangkok current fund are independent of the visible page. Admin revision history is collapsed and paginated.

[Production release and smoke](https://github.com/kswlawclub/ksw-web/pull/100#issuecomment-7672207396): approved head `2763f70` and main `6567b8a` have identical trees. One Production deployment was READY. Guest document and prefetch requests redirected from Admin Finance to Admin login and from member Finance to member login; the member redirects were private/no-store and noindex. [Owner UAT PASS for both released pages](https://github.com/kswlawclub/ksw-web/issues/99#issuecomment-7672318124). Independent authenticated Production smoke was not performed; no live transaction or permission change is claimed. Previous app release: `09bc723`; no database rollback required for this change.

Admin retains exact legacy categories, evidence and revision details. Members see only categories allowlisted for the movement kind; other stored values become “หมวดอื่น (รายการเดิม)” before serialization. The member register is read-only. No change to the history RPC, ledger computation, posting action, evidence storage or access checks. Bounded rendering does **not** bound the size of the backend history read or the effective-period projection.

[Mobile/desktop review images](../evidence/issue-99) contain fictitious records only. After the loopback fixture build, run `NODE_ENV=production node scripts/localization.browser.mjs --finance-register` with the existing test Playwright module. Cover both routes at 320/390/1280/1440px, Admin TH/EN, register and editor, authorized/denied responses and absence of private fields. Keep this separate from Owner UAT or live financial operations.

Track the candidate, independent review and production observations on
[issue #4](https://github.com/kswlawclub/ksw-web/issues/4) and its linked PR.

## Member statement balances

[Issue #44 release evidence](https://github.com/kswlawclub/ksw-web/pull/45#issuecomment-7483976545): the selected month, year or all-time statement uses **ยอดคงเหลือ** for its closing metric. Each effective income/expense shows its existing cashbook balance immediately below its signed amount. The current fund card remains as of today, independent of that filter. No change to accounting, Admin writes or access.

Production READY at `92b12bd`; signed-out HTML and prefetch redirected to member login with private/no-store. The [Owner visual UAT PASS](https://github.com/kswlawclub/ksw-web/pull/46#issuecomment-7484106759) confirms the simplified label and balance after each transaction in real use. This is Owner acceptance, not independent authenticated DOM inspection or a new financial transaction.

## Data and permissions

One immutable row records each accepted revision. The latest effective revision
contributes its amount to the statement. Cancellation removes that entry's
effect while preserving earlier versions. The opening amount initializes the
book on its effective date, before any same-day movements. Earlier periods
are uninitialized (zero); in and after inception the seed is included once,
never as income. Period opening includes all earlier effective movements.
An explicit seed (including zero) is required before posting. The insert
trigger serializes writes to the single book and checks effective revisions,
so neither a backdated entry nor a concurrent seed correction can cross inception.
The date and stable entry ID determine the order within the statement.
Filters affect the visible list, not the book's running or period balances.

| Principal | History and evidence | Mutations |
| --- | --- | --- |
| Public, anonymous or ordinary authenticated client | No table or history RPC access | None |
| Authorized Admin session | Guarded workspace, history and private evidence route | Confirm a new entry, append a correction or cancellation |
| Server service role | Read revisions and evidence, invoke the history RPC | Insert permitted columns only; no update, delete or truncate |

Evidence is stored as WebP bytes in the revision itself. It is validated,
size-limited and re-encoded before insertion. This keeps the posting and its
evidence atomic. The history RPC omits bytes; the non-cacheable image endpoint
checks the session again. Attribution uses the shared Admin identity.

## Migration and recovery

1. Development inspection found 37 prior migration files, an empty remote
   migration list and 23 public tables, with no cashbook or finance table.
   The migration list cannot establish which historical scripts ran.
2. Tie the reviewed app head and SHA-256 to the
   [single additive migration](../../supabase/migrations/202612030001_club_cashbook.sql).
   Inspect the current target and history again at release. Apply only this
   file after the independent PASS covers its exact contents. Never replay the
   historical directory to fill the gap.
3. The file creates a table, unique opening index, revision trigger and
   functions in one transaction. It enables RLS, narrows grants on the new
   objects and checks effective privileges. An existing object conflict or a
   failed check aborts the transaction. Stop on drift and inspect it.
4. Before releasing the app, verify the new objects, constraints, trigger,
   function grants and table/column privileges against the reviewed migration.
   Verify that the history call succeeds for the service role and access is
   denied for public clients. Record only aggregate outcomes.
5. Merge the reviewed app after schema verification. Verify the canonical
   production alias, READY state and merge SHA, then perform read-only route
   and access checks. Owner UAT and any operational activation are separate
   milestones.
6. On app failure, restore the previous app deployment and preserve the
   append-only table and evidence. On uncertain commit/readback, inspect the
   schema and recorded request first. Any destructive rollback or financial
   correction needs its own authorization.

## Isolated checks

- Run `node --experimental-strip-types --test scripts/club-cashbook.test.mjs`.
- Run `node --test scripts/sql/club-cashbook-db.test.mjs` with PostgreSQL tools
  on PATH (or set `PG_BINDIR`). This creates and removes a fresh local cluster.
- For HTTP checks build with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49517`,
  synthetic publishable and service keys, then run
  `NODE_ENV=production node --test scripts/club-cashbook-http.test.mjs`.
  The fixture checks the built route and its session boundary on loopback.
