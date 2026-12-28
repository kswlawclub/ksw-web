# Member Access V1.2 | First confirmed access | Tier C candidate

[Owner clarification and scope](https://github.com/kswlawclub/ksw-web/issues/172#issuecomment-8146612143) · [Draft #173](https://github.com/kswlawclub/ksw-web/pull/173). Supersedes the sign-in-only candidate `a4b86fd` and its review. Base `f6621be`; [#170 checkpoint](../issue-170/README.md) remains independent. No release or live recording authorized.

## What is confirmed

An authorized, loaded, visible account, Hub or protected activity page can acknowledge a short-lived, server-signed proof scoped to that page and the current KSW cookie. No individual timestamp, URL or session identifier is reported. No receipt from provisioning, sending or verifying OTP, issuing a cookie, a redirect alone, GET, a preview or a guest/error page. Acknowledgement is evidence of access, not reading, duration, presence or activity across accounts. Only a later real page visit can retry a failed attempt. A member already signed in can qualify without another OTP.

The session and live eligibility checks run again on the server and within the atomic insert. Mutation is confined to a private RLS table keyed by enrollment grant and provider identity. Revisions and sessions are guards, not the durable key. Existing service ACLs disallow updates to the linked member and address; transfer to a different non-null identity is rejected by the existing trigger. Replacement retires the old grant. A new grant or provider identity cannot inherit a receipt. The existing cancellation workflow still uses its own complete history, provider enrollment proof and locked recheck. No new receipt can grant rights.

## Isolated verification

Clean production build, no hosted environment files. Node: 62/62 focused checks (sign-in, editor, orchestration, boundaries, recovery, intake, OTP, Hub, activities, member foundation). ESLint on 18 changed TS/TSX/MJS paths with zero warnings, Next build and whitespace check. No new dependencies. To reproduce use the existing [safeupdate setup](../issue-156/INCIDENT.md#reproduction), loopback URL and external Playwright. Run the following modes **separately**, with a fresh Compose project each time:

```sh
NODE_ENV=production KSW_TEST_SAFEUPDATE_SO="$work/safeupdate.so" KSW_FIRST_ACCESS_ONLY=1 node --experimental-strip-types --test --test-force-exit scripts/member-access/integration.test.mjs
```

- [First-access fixture](../../../scripts/member-access/first-access-fixture.mjs): actual local PostgreSQL 17, PostgREST authenticator with safeupdate (negative control HTTP 400, SQLSTATE 21000), GoTrue and Mailpit. Exact migration applied in isolation; second attempt refused. Same existing access/Hub/intake RPC and grant baseline, no historical backfill, verifier `t|[]` before and after the exercise. Private schema, RLS, owner and ACL checks; all three RPCs inaccessible to anon/authenticated.
- Real isolated headless Chrome loaded the built app and acknowledged Hub (session issued before the migration), signed-in account and direct published activity. Each returned 204 and persisted an independent confirmed binding. Reload issued neither another proof nor another POST. Admin readback confirmed. Aborted transport and denied database execution left the page usable and no record; retry worked on a later visit.
- Guest, Admin alone, external viewer, draft, OTP/error pages, prefetch/preview, Finance and Tactical did not qualify. Inactive or updated roster, stale revision, expired app/provider session, removed provider session, banned/mismatched identity, disabled/unlinked grant, wrong cookie, stale/altered proof, request body, disabled Hub and foreign origin denied. Revocation after page load but before acknowledgement rejected the held proof.
- Eight simultaneous writes for a fresh binding produced exactly one insert; eight repeats produced none. Original time unchanged. Logout, session expiry and a rights-only revision retained evidence. Actual Admin account replacement preserved the old receipt while the new binding started unconfirmed. No change to provider history triggers.
- Related modes: substitute `KSW_MEMBER_HUB_ONLY=1`, `KSW_ACTIVITY_ONLY=1` or `KSW_MEMBER_REPLACEMENT_ONLY=1` for the first-access switch. Passed OTP retry/resend and direct return, stale/revoked sessions, viewer fallback, enrollment/cancellation, correction, interrupted binding, name-independent replacement, unchanged Finance and Admin boundaries. The replacement test now uses the existing statement table rather than a retired list selector. No Finance application changes. These legacy paths also exercise operation without the new RPCs.

## Admin reconciliation

[Admin browser fixture](../../../scripts/member-access/sign-in-browser.mjs), separate from persistence testing: synthetic HTTP responses, real SDK and built Admin UI. Thai and English at 320, 390 (touch) and 1440 (desktop). No horizontal overflow; controls at least 44px high. New registration defaults to no access. Cancellation eligibility and the separate intake inbox are preserved. Guest redirected before provider reads.

52 register records, 48 eligible, 4 excluded (external, disabled, inactive, unbound). Confirmed 23 + waiting 24 + unknown 1 = 48. Refresh after resolving the simulated mismatch returned 24 + 24, with stale fallback cleared. Failed report read: all 48 unknown, not waiting. One report per snapshot and 50 provider checks including two additional cancellation checks, bounded at four simultaneously, no directory enumeration. Duplicate/stale or missing evidence cannot be inferred as waiting.

Manual copy while filtered included all 48 display names, group counts and one Bangkok as-of time. No addresses, IDs, roles, login times or automatic message. Copy confirmation, reset and selectable fallback passed.

[320 Thai](320-th-all.png) · [390 manual fallback](390-th-fallback.png) · [390 English after refresh](390-en-refreshed.png) · [1440 Thai](1440-th-all.png)

## Release gates and recovery (not executed)

- [Migration](../../../supabase/migrations/20261228101500_member_first_access.sql) SHA-256 `2312a6ddb11b89f37246ed8524f5434a12ea63efb1261daf7287efe3884a3e98`.
- [Read-only verifier](../../../scripts/sql/verify_member_first_access.sql) SHA-256 `e1a3beec1a6c8e4d4a7bb5c228785e0fbcd489040443c0936e913e318c1bc7d9`.
- Read-only hosted metadata confirmed prior migration versions and binding/session constraints. Installed source versions were reviewed from the repository. The metadata API does **not** prove deployed function bodies. No Production SQL was authorized or run. Before installation, compare the live definitions, eligibility view, triggers, immutable address privileges, ownership and signatures to reviewed predecessors under separate authorization. The migration checks eight predecessor body hashes, owner, search paths, trigger, uniqueness and ACL prerequisites before creating anything. Stop on drift or uncertain prior application.
- Require independent Tier C exact-head review and explicit Owner GO for migration, application deployment **and** once-only capture. There is no new flag: deploying this build with the migration and existing enabled routes can start recording. Do not deploy for a preview against live data. Confirm a current encrypted private recovery point and isolated restore readiness before DDL. Never publish the archive, identifiers, logs or credentials.
- Under that future GO only: check target, source hashes and ledger, apply once, verify `t|[]`, then release the reviewed application. Stop on failure. No invitation, OTP or real enrollment implied. Roll back the application to the previously verified release; retain the additive schema and historical receipts. No destructive rollback, blanket restore, backfill or rights changes. Investigate partial state privately before any retry. No Production, physical device, native LINE or Owner UAT pass is claimed.
