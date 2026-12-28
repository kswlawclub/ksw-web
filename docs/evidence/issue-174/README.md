# Activity Center V1.2 | Tier B Production READY

[Task and acceptance criteria](https://github.com/kswlawclub/ksw-web/issues/174) · baseline `81be32a` · PR #175 merged as `0fe84b1`. This release includes the [#172 release and Owner acceptance](../issue-172/README.md). No independent documentation release.

## Production checkpoint · 28 Dec 2026

[Tier B PASS](https://github.com/kswlawclub/ksw-web/pull/175#issuecomment-8151128744) · [Owner GO](https://github.com/kswlawclub/ksw-web/pull/175#issuecomment-8151162036) · [Release evidence](https://github.com/kswlawclub/ksw-web/pull/175#issuecomment-8151334983) · [Owner UAT PASS · closed](https://github.com/kswlawclub/ksw-web/issues/174#issuecomment-8151711039)

GitHub merged `77ac06919f6e4245289a097130045d99a285eb4f` onto `81be32a51d864cb9ab1a42d689c2fac2247b3214` as `0fe84b109b0f72810a40feacd38a2a7e4fc8da56`. Both parents verified; candidate and main share tree `491d84cd57bc28e61ff944ac1fe2c76323b324cc`. One Git deployment READY at 13:09:41 UTC. Both production aliases reached that deployment.

- kswlawyersclub.com: 26/26 PASS. ksw-web-rho.vercel.app: 26/26 PASS. Guest GET/HEAD only, no cookies, redirects checked without following them.
- Admin index, single/duplicate selected IDs, commands and access management redirected to Admin login. Member Hub and a synthetic activity URL retained the intended sign-in return. Invalid target and nested path handling, link-preview metadata, guest page content, private headers, Finance/Tactical redirects, intake host behavior and write-only endpoint guards passed. No private proof or activity content exposed in these checks.
- No production SQL, migrations, permission or settings changes, submissions, real activity edits, OTP or invitations. The no-write smoke did not include authenticated UI. The Owner subsequently accepted the signed-in Member Hub and Admin card index and closed #174. No new physical-device, full search/back or direct-link checks are inferred.

## Screens

All activity and member data here is synthetic. Separate fixtures exercise the large catalog and the end-to-end form. These are viewport widths, not physical devices.

| Surface | Narrow | Phone | Desktop |
| --- | --- | --- | --- |
| Admin list TH | [320](index-th-320.png) | [390](index-th-390.png) | [1440](index-th-1440.png) |
| Admin list EN | [320](index-en-320.png) | [390](index-en-390.png) | [1440](index-en-1440.png) |
| Member Hub TH | [320](member-320.png) | [390](member-390.png) | [1440](member-1440.png) |
| One activity and copy feedback TH | [320](copy-320.png) | [390](copy-390.png) | [1440](copy-1440.png) |

## Results

- PASS: 24 focused Node cases including activity dates, titles, order, time boundaries, earlier LINE conventions, member targets, OTP flow and access boundaries. Scoped ESLint (9 source/test files, zero warnings), Next production build and whitespace check.
- PASS: [index browser fixture](../../../scripts/member-access/activity-index-browser.mjs). Missing reader vs disabled vs empty, 1 and 100 Admin rows. At 100: 4 upcoming, 1 overdue draft, 95 history including a future cancellation. Title search isolated 94 history matches; clear and no-match checked. Enter on a scrolled result, reload, Back, Forward and list button restored the intended activity or category, query, scroll and focus. Missing, unknown and duplicate IDs did not select an event. Dismissed form discard preserved input. A confirmed fixture cancellation kept the same detail and returned 3 upcoming and 96 history.
- PASS: Hub 0/1/3/5, nearest three, year rollover, saved join/decline/no reply, expand/collapse with tap and keyboard, direct closed cancellation notice without RSVP buttons. TH/EN Admin and Thai Hub geometry at all three widths: sticky header clear, no horizontal overflow, one then two Admin columns, minimum 44px interactive heights in the measured views.
- PASS: [activity regression](../../../scripts/member-access/activity-browser.mjs) with real isolated form writes, draft reopen, edit, publish, fixed cutoff, map, joined groups, follow-up, close/cancel, retry and stale-state handling. Clipboard success, delay, failure and manual fallback; dotted input and LINE text. Direct sign-in return, join/decline/rejoin, concurrent changes and eligibility with PostgREST safeupdate. No real service or delivery.
- PASS: existing Hub and first-access fixtures separately covered guest, viewer, member, Admin and dual sessions, private responses, Finance/Tactical gates, OTP return, revocation and once-only acknowledgement. Those runs preceded final card wrapping and Admin-only refinements. The final build ran both index and activity fixtures.

## Reproduce

Use a disposable copy without hosted environment files, the [existing loopback prerequisites](../issue-156/INCIDENT.md#reproduction), external Playwright and the local safeupdate guard. Set `KSW_QA_OUTPUT` outside the checkout for optional synthetic screenshots. After building, run each mode **separately**:

```sh
node --test --test-reporter=spec scripts/member-access/activities.test.mjs scripts/member-access/hub.test.mjs scripts/member-access/otp-flow.test.mjs scripts/member-access/boundaries.test.mjs
export NODE_ENV=production
KSW_ACTIVITY_ONLY=1 KSW_ACTIVITY_INDEX_ONLY=1 node --experimental-strip-types --test --test-force-exit scripts/member-access/integration.test.mjs
KSW_ACTIVITY_ONLY=1 node --experimental-strip-types --test --test-force-exit scripts/member-access/integration.test.mjs
KSW_MEMBER_HUB_ONLY=1 node --experimental-strip-types --test --test-force-exit scripts/member-access/integration.test.mjs
KSW_FIRST_ACCESS_ONLY=1 node --experimental-strip-types --test --test-force-exit scripts/member-access/integration.test.mjs
```

## Review boundaries

The server already reports elapsed registration as closed. Before cutoff, closed is distinct from open; after cutoff the UI states that the deadline passed, not who closed it. Canceled takes precedence. Explicit refresh, successful write readbacks and existing Hub refresh use server time. No background polling or automatic closure.

Application-only release. No new dependencies, migrations, grant changes or invitations. The candidate branch alone opts out of automatic preview. Actual LINE device acceptance (#164/#166) and #170 Owner UAT are **not** claimed. If recovery is needed, restore only the preceding READY application `81be32a`; keep all records, flags and grants.
