# Member Access V1.2 | First confirmed access | Tier C Production READY

[Owner clarification and scope](https://github.com/kswlawclub/ksw-web/issues/172#issuecomment-8146612143) · [Merged #173](https://github.com/kswlawclub/ksw-web/pull/173). Supersedes the sign-in-only candidate `a4b86fd` and its review. Base `f6621be`; [#170 checkpoint](../issue-170/README.md) remains independent. Automatic recording was authorized separately for this release.

## Production checkpoint · 28 Dec 2026

[Tier C PASS](https://github.com/kswlawclub/ksw-web/pull/173#issuecomment-8147567986) · [Owner GO](https://github.com/kswlawclub/ksw-web/pull/173#issuecomment-8147669968) · [Release evidence](https://github.com/kswlawclub/ksw-web/pull/173#issuecomment-8148002656) · [Owner UAT PASS · closed](https://github.com/kswlawclub/ksw-web/issues/172#issuecomment-8148471251)

PR #173 `dc01e3a` merged as `81be32a` with identical Git tree. One Git deployment READY on both domains at 10:57:29 UTC. Encrypted scoped recovery and isolated PG17 restore passed 20/20. Applied only `20261228101500_member_first_access.sql` once (ledger `20261228105447`). **Do not replay.** All eight installed predecessor bodies matched. Verified eligibility view, trigger, ACLs, immutable grant binding, unique user, safeupdate and absence of prior installation. Recovery included the five enrollment and history tables, external reference keys only, not provider credentials or live sessions. Used transaction-local 3s lock and 25s statement limits. The private table was empty at cutover. REST resolved all three RPCs but denied public execution (401/42501). Service readback matched active linked grants and revisions. First-access verifier true/[] before merge and after release. Hub, intake decisions, fixed intake counter and Activity deadline verifiers passed.

48/48 no-write checks across both domains covered private redirects, previews, GET/HEAD guards, prior protected routes and intake availability. Baseline comparisons unchanged for existing rights, sessions, identity, roster, activity, intake and prior functions. No receipt during smoke, no real OTP, operator login, invitations or test writes. Authorized visits may now create a receipt. The original smoke did not claim signed-in UAT. Subsequently the Owner opened the member area and confirmed the green first-access indicator in Admin. #172 closed; filter/copy and idempotence have local evidence only. Application rollback only to `f6621be`, retaining the additive schema and history.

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

## Reviewed sources and original release gates

- [Migration](../../../supabase/migrations/20261228101500_member_first_access.sql) SHA-256 `2312a6ddb11b89f37246ed8524f5434a12ea63efb1261daf7287efe3884a3e98`.
- [Read-only verifier](../../../scripts/sql/verify_member_first_access.sql) SHA-256 `e1a3beec1a6c8e4d4a7bb5c228785e0fbcd489040443c0936e913e318c1bc7d9`.
- Development inspection used metadata only. The release preflight above closed the live definition gate under separate authorization. Preserve both source hashes and check the ledger before any future maintenance.
- Existing enabled routes automatically acknowledge protected page arrivals. To stop recording, restore the previous application, not a stale database. No destructive rollback, migration replay or history rewrite.
