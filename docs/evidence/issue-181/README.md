# Member Register V1.2 · independent lineup preference

[Issue #181](https://github.com/kswlawclub/ksw-web/issues/181) · [Tier C Development GO](https://github.com/kswlawclub/ksw-web/issues/181#issuecomment-8157650285) · [Original session finding](https://github.com/kswlawclub/ksw-web/issues/181#issuecomment-8157232422) · [Approved design](https://github.com/kswlawclub/ksw-web/issues/181#issuecomment-8157560768)

Review candidate on `e131c057b6c139c45c284dc65ddcc33657b342ac` after #180. No Production SQL, release or activation. See the issue and draft PR for the immutable candidate SHA.

## Contract

[Migration](../../../supabase/migrations/20261228165908_member_lineup_preferences.sql) · SHA-256 `4c8ff84899d70309ecedc6a582582a1526065231da859aab35db979c0d6bfb59`.

The additive table starts empty. One row per member holds a boolean and a revision. No backfill, existing permission changes, session changes or member triggers. RLS is enabled. The server service role can read and call the narrow write function. Clients cannot read or write the table, and even the service role cannot write directly. The function has a fixed empty search path. It serializes against deactivation and other lineup saves with a member row lock. An absent revision permits only first insert. An existing revision must match. Only one returned row matching the requested ID and boolean with a fresh revision counts as success.

[Admin](../../../src/app/admin/members/lineup-actions.ts) checks the Admin session before mutation. Both switches save independently of profile drafts. Closing or saving an otherwise unchanged profile performs no member update. A real profile change still follows existing session rules. New members retain the current choice at creation. Existing profile updates omit the legacy field.

[Resolution](../../../src/lib/lineup-preferences.ts) uses the explicit preference in either direction. Only a complete, successful lookup with no match inherits the creation-time value. A partial or invalid lookup blocks use. Inactive members retain their preference. [Studio](../../../src/app/lineup-builder/page.tsx) authorizes first and reads active players through the public projection. It filters by effective choice before returning players and ratings, without sending revisions. Public Team stays active-only. Registration and CSV have no new dependency. The public legacy bit remains an initial value. Consumers outside this application must not interpret that field as a current tactical decision.

## Local verification · 29 Dec 2026

- [Built Admin integration](../../../scripts/member-access/lineup-fixture.mjs) passed with disposable PostgreSQL 17, PostgREST 13, GoTrue and Mailpit. The authenticator rejected a deliberately unscoped scratch update with HTTP 400 and SQLSTATE 21000. The exact migration left zero preferences and the existing rows intact. RLS, the function's restricted search path, denied clients and denied direct writes were checked.
- The built Admin route denied guests and non-Admin sessions. Malformed values, unknown or inactive members and stale revisions failed. Four competing requests yielded one winner on first insert and one winner on an existing revision. Confirmed on/off/on survived rereads. Public Team retained the excluded active player. Losing read access blocked both the register and tactical roster. With edits suspended, restoring the compatible reader recovered both overrides with identical revisions.
- Both original member cookies continued to pass Hub, Studio and Finance checks with no new login. A separate viewer retained the same limits. All KSW session fields, member rows including `updated_at`, grants, ratings and non-internal member triggers matched the baseline. GoTrue also advanced `updated_at` and `refreshed_at` for the control viewer. Those two provider bookkeeping fields were excluded from equality checks. Provider session IDs, users, creation times and expiry bounds were compared.
- Deactivation prevented selection. Reactivation retained the choice and did not revive old sessions. Finance withdrawal, revocation and regrant, and changed identity denied the respective earlier credentials. Follow-up controls used fresh synthetic provider sessions and the existing persistent issuer.
- [Browser checks](../../../scripts/member-access/lineup-browser.mjs) passed at 320, 390 and 1366 pixels in Thai and English. Tested reload, immediate editor save, unchanged profile submission, membership tabs, stale results, double activation, touch and keyboard, focus recovery under filtering and profile agreement. One English desktop capture showed a repeated header after resizing. A separate check at 1366 found one top bar and one register before and after reload. No physical-device or hosted UAT is claimed.
- The loopback member regression used 127 rows and both locales at 320, 390, 1280 and 1440 pixels. Search, sorting, pagination, editing, status changes, photo and rating actions passed. Private field and CSV boundaries, birth-year compatibility, and the Studio selection and rating regression passed. Focused tests cover malformed readback, partial lookups, stale input, ratings and membership behavior.
- Local Next production build, targeted ESLint and whitespace checks passed. The printed candidate SHA and check counts are on #181.

Synthetic register captures · [Thai mobile](th-320.png) · [English mobile](en-390.png) · [Thai desktop](th-1366.png)

## Reproduction

Use an environment-file-free checkout with the [pinned guard and Compose prerequisites](../issue-156/INCIDENT.md#reproduction), cached images and disposable Chrome. Set `KSW_PLAYWRIGHT_MODULE` to the local Playwright installation if needed. No hosted service, real mail, member records or credentials.

```sh
NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49517 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-only SUPABASE_SERVICE_ROLE_KEY=fixture-only npm run build
KSW_TEST_SAFEUPDATE_SO="$work/safeupdate.so" KSW_LINEUP_ONLY=1 NODE_ENV=production node --experimental-strip-types --test --test-force-exit scripts/member-access/integration.test.mjs
node --experimental-strip-types --test src/lib/club-members.test.ts scripts/member-management.test.mjs scripts/member-private-details.test.mjs scripts/member-register.test.mjs scripts/lineup-football-rating.test.mjs scripts/member-football-rating-save.test.mjs scripts/member-football-rating.test.mjs scripts/member-access/boundaries.test.mjs
```

## Recovery

A separate, exact-SHA Owner Production GO is required before any live operation. Verify baseline, backup and restore, migration digest and prerequisite privileges first. Apply the additive migration once before serving the matching application. Verify ACLs and reader availability. Avoid mixed versions and retire old writers before enabling edits.

Before the first override, the old app can continue with the empty table retained. After any saved override, stop preference writes, retain the table, and restore a reader that honors the saved values. Keep the roster unavailable if that reader cannot verify the preferences. Check an explicit exclusion and an inclusion against the saved revisions before resuming writes. A legacy-only rollback could silently include excluded players. Do not copy settings back into member rows or drop the table.
