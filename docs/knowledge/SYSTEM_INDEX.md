# System index

These are repository entry points inspected for issue #1. Use the handoff for
the inspected baseline and the current issue for runtime validation requirements.

| Area | Start here |
| --- | --- |
| Performance V1.1 · #84 Production | [Current status](PERFORMANCE.md#performance-v11), [Production evidence](../evidence/issue-84-v1-1/README.md#production-verification), [published detail](../../src/lib/public-competition-detail.ts) |
| Public home and competitions | [Home share preview](#home-share-preview-v10), [Public Competition Center V1.0](PUBLIC_COMPETITION_CENTER.md), [Home](../../src/app/page.tsx), [competition archive](../../src/app/competitions/page.tsx), [competition detail](../../src/app/competitions/%5Bslug%5D/page.tsx) |
| Competition administration | [Cup Workspace V1.2 Production and recovery](COMPETITION_ADMIN.md#cup-workspace-release-and-recovery), [Admin Center V1.1 Production and recovery](COMPETITION_ADMIN.md#production-release-and-recovery), [Admin competitions](../../src/app/admin/competitions/page.tsx), [competition workspace](../../src/app/admin/competitions/%5Bid%5D/page.tsx) |
| Standard Cup V1.1 (Production, General draw locked) | [Operation, evidence and recovery](STANDARD_CUP.md) |
| Temporary email intake (Production ON, Owner-controlled window) | [Share preview](MEMBER_HUB.md#email-registration-share-preview) · [Operation and recovery](MEMBER_HUB.md#temporary-email-intake) · [Review evidence and controls](../evidence/issue-156/README.md) · [Existing enrollment](MEMBER_ACCESS.md) |
| Member Hub (Production ON, device checks deferred) | [Activity Center V1.2.1 release and recovery](MEMBER_HUB.md#activity-center-v121-production-on), [Architecture and entry](MEMBER_HUB.md), [Tier C checks and rollback](../evidence/issue-154/README.md), [Member Access](MEMBER_ACCESS.md), [Recovery](MEMBER_ACCESS_RECOVERY.md), [Navigation](NAVIGATION.md) |
| Members and team | [Export V1.3.1 Production](ADMIN_CENTER.md#member-register-v131-export) · [Release and guest checks](../evidence/issue-200/README.md#production-verification) · [Member register V1.3](ADMIN_CENTER.md#member-register-v13) · [Admin login and session policy](ADMIN_CENTER.md#admin-login-on-resume) · [Production verification](../evidence/issue-196/README.md#production-verification) · [Local checks](../evidence/issue-196/README.md#combined-verification) · [Independent lineup preference · #181 Production](ADMIN_CENTER.md#lineup-inclusion-and-member-sessions) · [Verification and recovery](../evidence/issue-181/README.md) · [Register filters](ADMIN_CENTER.md#register-filters), [Birth-year review and recovery](ADMIN_CENTER.md#member-birth-year-compatibility), [Admin Members](../../src/app/admin/members/page.tsx), [public team](../../src/app/team/page.tsx), [member tests](../../scripts/member-management.test.mjs) |
| Lineup Builder | [League profile and General ranking · #189](#competition-readiness), [Cup 28 age counts · #186](#tactical-studio-v131), [V1.3 release](#tactical-studio-v13), [Reference year and neutral ages · #184](#tactical-studio-v12), [Pitch markings (#176 Production)](../evidence/issue-176/README.md), [Compact controls](#compact-controls), [Mobile drag](#mobile-drag), [Opponent picker](#opponent-picker), [Tactical Studio V1.1.2](#tactical-studio-v112), [V1.1.1 history](#tactical-studio-v111), [V1.1 history](#tactical-studio-v11), [Page](../../src/app/lineup-builder/page.tsx), [rating integration tests](../../scripts/lineup-football-rating.test.mjs) |
| Dialog accessibility | [Dialog Scroll Reliability V1.0](ADMIN_CENTER.md#dialog-scroll-reliability-v10), [inventory and synthetic examples](../evidence/issue-132/README.md) |
| Admin Analytics | [Metrics, dates and limits](ADMIN_CENTER.md#analytics-v11), [synthetic evidence](../evidence/issue-180/README.md), [dashboard](../../src/components/admin-analytics-dashboard.tsx) |
| Admin access | [Route proxy](../../src/proxy.ts), [server session guard](../../src/lib/admin-server-auth.ts) |
| Database contracts | [Migrations](../../supabase/migrations/), [SQL verification scripts](../../scripts/sql/) |

The presence of a route, migration or verifier establishes a source location.
Record deployment, applied schema and production behavior separately when an
authorized task verifies them.

## Competition readiness

**[Competition readiness · #189](https://github.com/kswlawclub/ksw-web/issues/189) · Tier B Production READY · 30 Dec 2026.** [PR #190](https://github.com/kswlawclub/ksw-web/pull/190) released `3ef7cd2`. [Production checks, runtime observation and recovery](../evidence/issue-189/README.md#production-verification). [Owner UAT PASS](https://github.com/kswlawclub/ksw-web/issues/189#issuecomment-8204832498) and #189 closed.

- [Studio profiles](../../src/app/lineup-builder/studio-rules.ts) and the [shared summary](../../src/app/lineup-builder/cup-planner.tsx) add League colors without extra selection steps. The [client](../../src/app/lineup-builder/lineup-builder-client.tsx) keeps the editable year independent of the Cup setting.
- [General ranking](../../src/lib/cup-group-standings.ts) and [qualification](../../src/lib/cup-qualification.ts) keep unresolved seeds unassigned. The [organizer state reader](../../src/lib/standard-cup-server.ts) and [published loader](../../src/lib/public-cup-v2-loader.ts) identify the stored competition. [Approval and corrections](../../src/lib/standard-cup-operations.ts) guard the official snapshot. See the [operator notes](STANDARD_CUP.md#lawyers-cup-28-general).

## Tactical Studio V1.3.1

**[Tactical Studio V1.3.1 · #186](https://github.com/kswlawclub/ksw-web/issues/186#issuecomment-8184545488) · Tier B Production READY · 29 Dec 2026.** [Owner UAT PASS for #184](https://github.com/kswlawclub/ksw-web/issues/184#issuecomment-8203568838) and [#186](https://github.com/kswlawclub/ksw-web/issues/186#issuecomment-8203570414). [Production evidence](https://github.com/kswlawclub/ksw-web/pull/188#issuecomment-8185204050) · [Verification and recovery](../evidence/issue-186-v1-3-1/README.md#production-verification) · [Synthetic comparison and verification](../evidence/issue-186-v1-3-1/README.md) · [Sporting reference](../evidence/issue-186/README.md#rules-and-state).

The [client](../../src/app/lineup-builder/lineup-builder-client.tsx) shares a single V1.2 picker and the [plan reducer](../../src/app/lineup-builder/tactical-plan.ts) across modes. General stays neutral and retains its local year. Cup 28 General fixes BE 2570. The [age helpers](../../src/app/lineup-builder/studio-rules.ts) derive colors and count distinct outfielders by calendar age. Slot zero is GK. Unknown ages stay neutral with a dash. The [compact panel](../../src/app/lineup-builder/cup-planner.tsx) shows unknowns only when present and includes a short disclosure. The limits are references. The coach decides how to cover younger bands. Studio stores no assignments or match history and issues no eligibility verdict.

## Tactical Studio V1.3

**[Tactical Studio V1.3 · #186](https://github.com/kswlawclub/ksw-web/issues/186) · Tier B Production READY · 29 Dec 2026 · Owner UAT pending at release.** [Production evidence](https://github.com/kswlawclub/ksw-web/pull/187#issuecomment-8184312467) · [Verification and recovery](../evidence/issue-186/README.md#production-verification) · [Rule and preview tests](https://github.com/kswlawclub/ksw-web/blob/5f52e5f16c2841401cfe7bdf5ef999ea8a90ba83/scripts/studio-rules.test.mjs) · [Browser checks](https://github.com/kswlawclub/ksw-web/blob/5f52e5f16c2841401cfe7bdf5ef999ea8a90ba83/scripts/lib/studio-rules.browser.mjs).

The [client](https://github.com/kswlawclub/ksw-web/blob/5f52e5f16c2841401cfe7bdf5ef999ea8a90ba83/src/app/lineup-builder/lineup-builder-client.tsx) defaults to General and remembers its local year. The Cup 28 General profile fixes BE 2570 regardless of opponent. The [rule model](https://github.com/kswlawclub/ksw-web/blob/5f52e5f16c2841401cfe7bdf5ef999ea8a90ba83/src/app/lineup-builder/studio-rules.ts) derives natural bands from valid calendar ages and stores only explicit younger assignments. It delegates moves and formation history to the [existing plan](https://github.com/kswlawclub/ksw-web/blob/5f52e5f16c2841401cfe7bdf5ef999ea8a90ba83/src/app/lineup-builder/tactical-plan.ts). An outfielder keeps that choice through swaps, mode changes and formation Undo. A move to GK, removal, replacement or clear retires it in either mode. Moving from GK to the outfield starts at the natural band. Reload resets the plan.

The [Cup panel and picker](https://github.com/kswlawclub/ksw-web/blob/5f52e5f16c2841401cfe7bdf5ef999ea8a90ba83/src/app/lineup-builder/cup-planner.tsx) distinguish a move or swap from an available replacement. Count ten distinct outfielders and one separate GK. Unknown ages remain unresolved. B1–B5 have upper limits. B6 has only a minimum. Return guidance follows the assigned band. No match history or eligibility determination. The [Cup styles](https://github.com/kswlawclub/ksw-web/blob/5f52e5f16c2841401cfe7bdf5ef999ea8a90ba83/src/app/lineup-builder/cup.module.css) add text keys beside color. The pitch uses circular markers in both modes.

## Tactical Studio V1.2

**[Tactical Studio V1.2 · #184](https://github.com/kswlawclub/ksw-web/issues/184) · Tier B Production READY · 29 Dec 2026 · [Partial Owner UAT · #184](https://github.com/kswlawclub/ksw-web/issues/184#issuecomment-8183119002).** LINE accepted, Studio pending. [Production evidence](https://github.com/kswlawclub/ksw-web/pull/185#issuecomment-8182819748) · [Checks and recovery](../evidence/issue-184/README.md#production-verification) · [Read-only Lawyers Cup audit](../evidence/issue-184/RULES.md).

The [page](../../src/app/lineup-builder/page.tsx) supplies the Bangkok calendar year. The [local year selector](../../src/app/lineup-builder/lineup-builder-client.tsx) offers five prior and five future years. [Calendar age](../../src/app/lineup-builder/tactical-age.ts) subtracts registered BE birth year from selected BE year. Missing, malformed, future and pre-birth values show a dash and sort last. A valid zero remains zero. Reload starts with the current year. All ages share navy and gold markers. The picker retains current, assigned, search and rating behavior. Plan history never stores the reference. The [#181 reader](ADMIN_CENTER.md#lineup-inclusion-and-member-sessions) still determines eligibility.

## Opponent picker

[#142](https://github.com/kswlawclub/ksw-web/issues/142) · Tier C · **Production READY 27 Dec 2026**. [PR #144 release and smoke](https://github.com/kswlawclub/ksw-web/pull/144#issuecomment-8098646505): approved `1dae6d4` and main `1c2e5bd` have identical trees. One Git deployment on both domains. Application-only recovery: `b74a10f`.

[Server filter](../../src/app/lineup-builder/opponents.server.ts) runs only after the existing Studio gate and intersects public choices with service-only #113 classification metadata. Preserve the public sort and KSW exclusions. An absent classification is allowed. Exclude explicit test tags and all full names beginning with ทีมทดสอบ after NFKC and leading whitespace removal, irrespective of tag. [Owner rule](https://github.com/kswlawclub/ksw-web/issues/142#issuecomment-8098086416). On failure, disable only the picker and offer reload guidance.

[Local search](../../src/app/lineup-builder/opponent-picker.tsx) uses the existing Studio dialog with a combobox and scrollable list. Only an eligible ID or the empty choice can change the opponent. Formation, players, coordinates, controls and Undo stay independent. [Evidence](../evidence/issue-142/README.md). [#143 cleanup](https://github.com/kswlawclub/ksw-web/issues/143#issuecomment-8098386728) was separate; no database changes in this release.

Both domains returned a private, no-store 307 to `/member?step=tactical` for guests and a private, no-store 200 there. No verified signed-in session during smoke. [Owner UAT accepted and #142 closed](https://github.com/kswlawclub/ksw-web/issues/142#issuecomment-8098893162).

## Compact controls

[#152 Production release](https://github.com/kswlawclub/ksw-web/pull/153#issuecomment-8113814031) · `95b9a38` · [Owner mobile UAT PASS, closed](https://github.com/kswlawclub/ksw-web/issues/152#issuecomment-8113938966) · [Local evidence](../evidence/issue-152/README.md) · [Client](../../src/app/lineup-builder/lineup-builder-client.tsx) · [Responsive styles](../../src/app/lineup-builder/studio.module.css). Below the desktop breakpoint, show Reset Positions alongside Tools and Formation Guide. Pair Move (default OFF) and Zones (default ON) above the pitch. The #184 release removes the age legend from Tools and retains confirmed Clear Players. Reset returns positions to the current shape without changing the XI, opponent or switches. Undo restores the previous shape and its saved positions. Desktop retains its setup column.

## Mobile drag

[#150 Production release](https://github.com/kswlawclub/ksw-web/pull/151#issuecomment-8113004477) · `c5a1165` · [Owner device UAT PASS and closed](https://github.com/kswlawclub/ksw-web/issues/150#issuecomment-8113151750). [Local gesture evidence](../evidence/issue-150/README.md).

[Studio marker](../../src/app/lineup-builder/lineup-builder-client.tsx) accepts one gesture at a time. A touch ID takes over from its pending touch pointer; only the owning stream moves or finishes the press. Leave scroll enabled outside movable buttons. [Player actions](../../src/components/lineup-member-rating.tsx) use the initiating pointer before the browser's click label. Keep the V1.1.2 tap threshold, formation, undo and roster rules below.

## Tactical Studio V1.1.2

[#138](https://github.com/kswlawclub/ksw-web/issues/138) · Tier B · **Previous release, 26 Dec 2026**. [PR #141 release and smoke](https://github.com/kswlawclub/ksw-web/pull/141#issuecomment-8097688522): approved `32f3054` and main `b74a10f` have identical trees. One Git deployment serves both domains. Application-only recovery: `21ae682`.

Guests on both domains received a private, no-store 307 to `/member?step=tactical` and a private, no-store 200 there. The [V1.1.2 synthetic checks](../evidence/issue-138-v1-1-2/README.md) are separate from signed-in Production gestures and number contrast, which passed [final Owner UAT](https://github.com/kswlawclub/ksw-web/issues/138#issuecomment-8097898223). #138 is closed.

- [Studio client](../../src/app/lineup-builder/lineup-builder-client.tsx): Move OFF by default, zones ON. Tap or click in either state. With movement on, capture the primary press and start dragging at 7 CSS px from its origin. The list stays interactive; a tap or cancelled picker does not edit the plan. Arrow keys still nudge while movement is on.
- [Number chips](../../src/app/lineup-builder/studio.module.css) share navy digits on gold. Empty-slot text color applies only to the name. Keep the V1.1.1 mapping, identity, rating, swap, undo and protected roster reads.

## Tactical Studio V1.1.1

[#138 Owner UAT refinement](https://github.com/kswlawclub/ksw-web/issues/138) · Tier B · **Previous release, 26 Dec 2026**. [PR #140 release and smoke](https://github.com/kswlawclub/ksw-web/pull/140#issuecomment-8096826115): approved `ea43b31` and main `21ae682` have identical trees. One Git deployment serves both domains. Application-only recovery: `59617a4`. [V1.1.1 review](../evidence/issue-138-v1-1-1/README.md) and [33-shape mapping](../evidence/issue-138-v1-1-1/MAPPING.md). Both domains returned a private, no-store 307 to tactical sign-in and a private, no-store 200 there. The Owner requested V1.1.2 after the [UAT handoff](https://github.com/kswlawclub/ksw-web/issues/138#issuecomment-8096832991).

- [Tactical plan](../../src/app/lineup-builder/tactical-plan.ts): every shape has an explicit 1 to 11 assignment separate from shirt numbers. The actual role drives the localized tooltip, guide and goalkeeper styling. Formation changes preserve the selected IDs and use target defaults. Undo restores exactly one prior plan, never the opponent or view settings. Any explicit plan edit retires undo.
- Move Positions starts off and Tactical Zones starts on. With movement off, use the existing picker to select, replace, exchange occupied slots or move into an empty slot. Movement on only changes coordinates. Clear still requires confirmation and keeps coordinates; reset only affects positions.
- This replaces the V1.1 mode selector and formation confirmation. Member eligibility, rating reads and the protected route are unchanged.

## Tactical Studio V1.1

[#138](https://github.com/kswlawclub/ksw-web/issues/138) · Tier B · **Previous release, 26 Dec 2026**. [PR #139 release and smoke](https://github.com/kswlawclub/ksw-web/pull/139#issuecomment-8095883643): approved `5fd90c2` and main `59617a4` have identical trees. One Git Production deployment on both domains. Application-only recovery: `e5a40e9`.

Guests on both domains receive a private, no-store 307 to `/member?step=tactical`. The sign-in page returned 200 with the access notice and email form, also private and no-store. No verified signed-in browser session during release; [V1.1 UAT handoff](https://github.com/kswlawclub/ksw-web/issues/138#issuecomment-8095890171) led to V1.1.1.

Implementation: [Studio client](../../src/app/lineup-builder/lineup-builder-client.tsx) and [styles](../../src/app/lineup-builder/studio.module.css). [Before/after and focused checks](../evidence/issue-138/README.md). Keep the existing protected route, member eligibility, age order, rating reads, formation definitions and guides.

- Pick by slot on the pitch or from the desktop list. Both use the same searchable picker and return focus to the opener. Switching to move mode disables picking. Zones start on; the age key starts collapsed.
- A formation change needs confirmation if players or moved positions would be lost. Clearing a populated lineup needs confirmation and keeps positions. Reset affects positions only. A different opponent keeps the plan.
- Starting XI: `ผู้เล่นชุดเริ่มเกม` / `รายชื่อชุดเริ่มเกม`, compact `ชุดเริ่มเกม`. Future Rotation Players: `ผู้เล่นชุดถัดไป`, compact `ชุดถัดไป`. This denotes a planned group, not guaranteed minutes or a substitution order. No rotation list, persistence, export or Activity Center integration in V1.1. Member Hub Foundation is ON for eligible members; it does not change Tactical eligibility.

## Home Share Preview V1.0

- [#130](https://github.com/kswlawclub/ksw-web/issues/130) · Share [Home](https://kswlawyersclub.com/), not the JPEG, for the club and partnership invitation. [Home metadata](../../src/app/page.tsx) uses the same [public origin](../../src/lib/competition-share.ts) as competition links. The fallback serves the same canonical. Keep the browser description localised and the Thai social card independent of fixtures, live sponsors and gallery rotation.
- [1200×630 JPEG](../../public/share/ksw-home-v1.jpg), 263492 bytes: [original crest](../../public/team-logos/ksw-lc.png), [team huddle](../../public/images/ksw-highlights/highlight-team-huddle.jpg), Signature type and motto. Use a new versioned filename if artwork changes. [390px proof](../evidence/issue-130/home-share-card-390.webp) is synthetic, not LINE or Facebook. Platforms control their own display and caches.
- On the isolated fixture build, run `NODE_ENV=production node --experimental-strip-types scripts/competition-center.test.mjs --public-center --share-preview`. Verify Home head, both partner links, languages, image bytes and mobile tap alongside the [separate competition card](PUBLIC_COMPETITION_CENTER.md#competition-share-preview-v10) and hidden/missing denial. Smoke both public domains without cookies, JavaScript or writes. Owner checks one real LINE share and tap.

25 Dec 2026: [PR #131 release and smoke](https://github.com/kswlawclub/ksw-web/pull/131#issuecomment-8055939147) · Git Production READY at `491b1af` on the apex and fallback. Initial Home HTML contained the club canonical, OG and Twitter metadata for three crawler user agents per domain. The JPEG was byte-identical (200 image/jpeg, 1200×630) in all four image requests. Browser title, localized description, heading and both partner links matched the pre-release Thai page. Lawyers Cup retained its own URL, title and artwork. Missing detail returned 404 without preview metadata. [Owner UAT PASS, #130 closed](https://github.com/kswlawclub/ksw-web/issues/130#issuecomment-8056317559).
