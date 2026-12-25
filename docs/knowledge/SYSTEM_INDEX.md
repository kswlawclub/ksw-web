# System index

These are repository entry points inspected for issue #1. Use the handoff for
the inspected baseline and the current issue for runtime validation requirements.

| Area | Start here |
| --- | --- |
| Public home and competitions | [Home share preview](#home-share-preview-v10), [Public Competition Center V1.0](PUBLIC_COMPETITION_CENTER.md), [Home](../../src/app/page.tsx), [competition archive](../../src/app/competitions/page.tsx), [competition detail](../../src/app/competitions/%5Bslug%5D/page.tsx) |
| Competition administration | [Cup Workspace V1.2 Production and recovery](COMPETITION_ADMIN.md#cup-workspace-release-and-recovery), [Admin Center V1.1 Production and recovery](COMPETITION_ADMIN.md#production-release-and-recovery), [Admin competitions](../../src/app/admin/competitions/page.tsx), [competition workspace](../../src/app/admin/competitions/%5Bid%5D/page.tsx) |
| Standard Cup V1.1 (Production, organizer mode inactive) | [Operation, evidence and recovery](STANDARD_CUP.md) |
| Members and team | [Admin Members](../../src/app/admin/members/page.tsx), [public team](../../src/app/team/page.tsx), [member tests](../../scripts/member-management.test.mjs) |
| Lineup Builder | [Page](../../src/app/lineup-builder/page.tsx), [rating integration tests](../../scripts/lineup-football-rating.test.mjs) |
| Dialog accessibility | [Dialog Scroll Reliability V1.0](ADMIN_CENTER.md#dialog-scroll-reliability-v10), [inventory and synthetic examples](../evidence/issue-132/README.md) |
| Admin access | [Route proxy](../../src/proxy.ts), [server session guard](../../src/lib/admin-server-auth.ts) |
| Database contracts | [Migrations](../../supabase/migrations/), [SQL verification scripts](../../scripts/sql/) |

The presence of a route, migration or verifier establishes a source location.
Record deployment, applied schema and production behavior separately when an
authorized task verifies them.

## Home Share Preview V1.0

- [#130](https://github.com/kswlawclub/ksw-web/issues/130) · Share [Home](https://kswlawyersclub.com/), not the JPEG, for the club and partnership invitation. [Home metadata](../../src/app/page.tsx) uses the same [public origin](../../src/lib/competition-share.ts) as competition links. The fallback serves the same canonical. Keep the browser description localised and the Thai social card independent of fixtures, live sponsors and gallery rotation.
- [1200×630 JPEG](../../public/share/ksw-home-v1.jpg), 263492 bytes: [original crest](../../public/team-logos/ksw-lc.png), [team huddle](../../public/images/ksw-highlights/highlight-team-huddle.jpg), Signature type and motto. Use a new versioned filename if artwork changes. [390px proof](../evidence/issue-130/home-share-card-390.webp) is synthetic, not LINE or Facebook. Platforms control their own display and caches.
- On the isolated fixture build, run `NODE_ENV=production node --experimental-strip-types scripts/competition-center.test.mjs --public-center --share-preview`. Verify Home head, both partner links, languages, image bytes and mobile tap alongside the [separate competition card](PUBLIC_COMPETITION_CENTER.md#competition-share-preview-v10) and hidden/missing denial. Smoke both public domains without cookies, JavaScript or writes. Owner checks one real LINE share and tap.

25 Dec 2026: [PR #131 release and smoke](https://github.com/kswlawclub/ksw-web/pull/131#issuecomment-8055939147) · Git Production READY at `491b1af` on the apex and fallback. Initial Home HTML contained the club canonical, OG and Twitter metadata for three crawler user agents per domain. The JPEG was byte-identical (200 image/jpeg, 1200×630) in all four image requests. Browser title, localized description, heading and both partner links matched the pre-release Thai page. Lawyers Cup retained its own URL, title and artwork. Missing detail returned 404 without preview metadata. [Owner UAT PASS, #130 closed](https://github.com/kswlawclub/ksw-web/issues/130#issuecomment-8056317559).
