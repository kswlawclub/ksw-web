# Public Competition Center V1.0.1

**Built by KSW. For Every Team.** [Issue #122](https://github.com/kswlawclub/ksw-web/issues/122) · Tier B · **V1.0.1 Production READY 22 Dec 2026** · Owner PASS and closed: [#122](https://github.com/kswlawclub/ksw-web/issues/122#issuecomment-7943344903) and [#125](https://github.com/kswlawclub/ksw-web/issues/125#issuecomment-7943343313), including iPhone CTA. KSW provides independent coverage, not an official organizer feed.

## Reading the competition

- [Home](../../src/app/page.tsx) selects one published current or upcoming event with the existing Home priority rules. Show a bound future KSW fixture or the latest actual score if available. No eligible event means no module. The [archive](../../src/app/competitions/page.tsx) links to canonical details.
- [Detail](../../src/components/competition-detail-page.tsx) enables the Center only for a published, matching organizer-mode Standard Cup. Upcoming and active cups open on the overview. A completed cup opens on Chronicle, including its existing section anchors. Use Team results or the same shared team fragment to open the directory or individual results; return to the recap without a second page view. Other formats keep their original views. The slug publication check precedes the organizer lookup. A fragment cannot expose an unpublished event.
- The [public projection](../../src/lib/public-competition-center.ts) uses the existing organizer slots, registered teams, logos, official standings and qualification snapshot. No raw state reaches the Center client. Count each reference once; planned, bound and played are different. A result needs both scores and finished/completed status. Scores can be zero. Do not infer live status from time, attribute an unconfirmed qualifier or invent an update timestamp.
- [Five views](../../src/components/public-competition-center.tsx) share one detail route. Default overview; `#view=program` opens the relevant Bangkok day; reset shows all dates. Filter by field, round/group, team or reference and state. Group standings use the selected team's group by default. `#view=bracket&round=all` shows the full title tree in source order. Bronze follows the two semifinal losers separately. Only bound slots count toward a team path.
- Search all entries by name, abbreviation or group. `#view=team&team=<registered-id>` opens that team without changing the saved favorite. Invalid team links fall back to search. Following is local to the competition; press the selected star again to clear. No account, cookie or cross-event tracking. Share a team link or the clean competition URL. Native share where supported; copy, select manually or print the link in the share dialog. No existing QR generator: use the authorized link fallback, not an external QR service.
- A single section of active club partners precedes Center content, with no placeholder when empty. It uses existing tier order, assets and tracked links. One route-level AnalyticsPageView, no new events on tab changes. Browser identifiers are not verified people. No team-interest events or impression claims.

## Sponsor Display V1.0

[Issue #136](https://github.com/kswlawclub/ksw-web/issues/136) · Tier A · **Production READY 25 Dec 2026**. [Owner authorization](https://github.com/kswlawclub/ksw-web/pull/137#issuecomment-8060444673) for `3507a4a`; [PR #137 release evidence](https://github.com/kswlawclub/ksw-web/pull/137#issuecomment-8060843938) at `e5a40e9`. The [Center styles](../../src/components/public-competition-center.module.css) put the localized label above centered, wrapping rows in source order. Main has the largest allocation, followed by Official and Supporter. Links keep at least 44px of usable height. The bracket remains independently scrollable.

Keep the existing `CenterPartners` filter (active with ID, name and logo), tier mapping, URLs and analytics. Do not change the legacy wall or Admin uploads. [Before/after and isolated checks](../evidence/issue-136/README.md).

The release check used anonymous GETs, not live clicks. Both domains served the same four Official logos and one external link as before, with the reviewed grid and bracket CSS. No verified browser session for live rendering or gestures. [Mobile Owner UAT pending](https://github.com/kswlawclub/ksw-web/issues/136#issuecomment-8060850342): check two pairs of logos without horizontal scrolling, then pan the [full bracket](https://kswlawyersclub.com/competitions/lawyers-cup-28-general#view=bracket&round=all) independently. Application-only recovery: `621f501`.

## Synthetic review

Use the [isolated harness prerequisites](COMPETITION_ADMIN.md#local-evidence) and a loopback-only build. Run `NODE_ENV=production node --experimental-strip-types scripts/competition-center.test.mjs --public-center`. [Browser checks](../../scripts/public-competition-center.browser.mjs) exercise a disposable database and synthetic HTTP adapter, not hosted access. Set KSW_QA_OUTPUT to a fresh local folder for screenshots.

36 teams, eight groups, 80 unique slots (64 initially bound, 16 pending). Check hidden Home/archive, direct and deep 404 including metadata, then published before play, 0-0 and other scores, filters, keyboard, follow/clear, a shared link in a fresh browser context, standings approval, penalties, placement, final, completion and legacy routes. Sponsor double click and tab changes must not double-count. Layout checks at 320, 375, 390, 1280 and 1440, including long names and English. The [Standard Cup regression](../../scripts/standard-cup.browser.mjs) separately checks amendments, actual totals and podium.

[PR #124 independent review](https://github.com/kswlawclub/ksw-web/pull/124#issuecomment-7929213758) against `65ce77f`: append `--team-history` to the Center command for only the sponsor/history scenarios. Check visibility before the long list, zero partners, click deduplication, and the same non-club share link before and after completion in a clean browser. The completed club card labels the official group position and statistics separately. It lists only rounds with actual finished bindings, with regulation and shootout scores separate. In this fixture KSW won three group matches and exited at the round of 16. The opponent has seven results including bronze. Only the affected screens below were recaptured; Home, standings and bracket images remain baseline evidence.

| Synthetic screen | Mobile | Desktop |
| --- | --- | --- |
| Signature Home | [390](../evidence/issue-122/home-390.webp) | [1440](../evidence/issue-122/home-1440.webp) |
| Overview | [390](../evidence/issue-122/overview-390.webp) | [1440](../evidence/issue-122/overview-1440.webp) |
| Shared non-KSW team during play | [390](../evidence/issue-122/team-390.webp) | [1440](../evidence/issue-122/team-1440.webp) |
| Day, field and status | [390](../evidence/issue-122/program-390.webp) | [1440](../evidence/issue-122/program-1440.webp) |
| Group standings | [390](../evidence/issue-122/standings-390.webp) | [1440](../evidence/issue-122/standings-1440.webp) |
| Knockout and placement | [390](../evidence/issue-122/bracket-390.webp) | [1440](../evidence/issue-122/bracket-1440.webp) |
| Completed Chronicle | [390](../evidence/issue-122/completed-390.webp) | [1440](../evidence/issue-122/completed-1440.webp) |
| Same team link after completion | [390](../evidence/issue-122/history-390.webp) | [1440](../evidence/issue-122/history-1440.webp) |

## Production release and recovery

[Independent PASS](https://github.com/kswlawclub/ksw-web/pull/124#issuecomment-7930157105) · [Owner authorization](https://github.com/kswlawclub/ksw-web/pull/124#issuecomment-7930193917) · [PR #124 release and smoke](https://github.com/kswlawclub/ksw-web/pull/124#issuecomment-7931368756). Exact `c25d669` merged onto `6e19cec` as `e73f255`. Both parents and identical reviewed tree verified. One Git-triggered deployment READY 22 Dec 2026 at 07:13:49 Bangkok. Canonical Production and main pointed to the merge SHA. Recover the application only to `6e19cec` if required.

Read-only HTTP smoke: [Signature Home](https://ksw-web-rho.vercel.app/) and [Archive](https://ksw-web-rho.vercel.app/competitions) 200, no hidden competition or ineligible spotlight. [Published league](https://ksw-web-rho.vercel.app/competitions/thai-lawyers-league-season-6) 200 with table, results and story. Guest Admin register and workspace redirected to sign-in (307); login 200. Direct and deep-link access to the unpublished event returned 404. No published organizer cup was eligible for live Center UAT. Use [synthetic evidence](#synthetic-review) for those views; this is not live acceptance.

## Release baseline before publication

Read-only schedule comparison before and after deployment: identical program fingerprint, revision 1, 36 teams, eight groups, 80 distinct references, 64 scheduled group fixtures and 16 pending knockout/placement slots. Zero results. Upcoming, not featured. At deployment [#87](https://github.com/kswlawclub/ksw-web/issues/87) was locked, inactive and unpublished; do not use it as a test fixture. Application release does not authorize publishing, featuring, starting or scoring it. Before matchday assign a contact per field, a score verifier and a responsible editor. Confirm corrections and tie decisions against organizer instructions before updating the existing Admin workspace. There is no automatic official results feed.

## General schedule publication

22 Dec 2026: [Owner publication authority](https://github.com/kswlawclub/ksw-web/issues/87#issuecomment-7931455552) for the [General schedule](https://ksw-web-rho.vercel.app/competitions/lawyers-cup-28-general) only, on the existing `e73f255` release. Verified KSW Standard revision 1, empty qualification snapshot, no approval, and 0/80 played. Used the existing Admin publication control once. After reload the 80 rows matched the pre-publication schedule; the register showed published, upcoming, inactive and not featured. No start, scores, changes to the draw, team edits, direct SQL or deployment.

- Guest Home and Archive each linked to this edition; all three public routes returned HTTP 200 without cookies. Checked desktop and a narrow Chrome window at 400 CSS px (125% zoom). The sponsor strip showed one eligible partner before the list. No outbound clicks or external sharing.
- Program defaults to 8 January (41 fixtures). Clear filters for all three days. Both widths matched all 80 distinct references to Admin, including times, venues, 64 pairings and 16 pending sources. Groups A-D have five teams each, E-H four each. All 36 unranked with zero stats and no confirmed qualifiers. Bronze #107 takes the losers of #104/#105 and final #109 their winners.
- Team search found KSW by abbreviation and Thai name. Group B: #3, #21, #37 and #63, field 3. A non-club share link opened the same team directly on mobile (#21, #47, #57, #80).
- UAT observation: Home shows the competition and CTA, not a next-KSW fixture line. The Center shows search without a dedicated KSW shortcut, despite KSW affiliation in the register. The four fixtures are correct via search. Do not infer a team-data error or edit the register. The archive also shows its generic preparation copy alongside the working program link.

#122 subsequently passed Owner UAT. Keep #87 open for matchday operations. Confirm organizer-specific rules before scores or qualification. For a materially wrong public schedule or disclosure use the Admin hide control, not a redeploy. No wider distribution before Owner acceptance.

## V1.0.1 club identity and display order

[Issue #125](https://github.com/kswlawclub/ksw-web/issues/125) addresses the guest roster gap above, not a missing registration. The publication check precedes the [server read](../../src/lib/public-cup-v2-loader.ts). Only a registered organizer team with a matching ID and explicit club flag can supply the Home match, shortcut, neutral gold hint or completed club path. The followed team takes precedence. Missing club data leaves the event link intact. No grants, raw organizer data or write path added.

[Home](../../src/lib/home-spotlight.ts) selects the poster independently within the eligible set, reusing published event priority. Upcoming: start in 0–30 Bangkok calendar days. Active: inside the inclusive event range. Both dates are required. Completed and expired events are excluded. [Dialog](../../src/components/competition-announcement.tsx) is closed by default. On display, record only the event's Bangkok date locally; skip on blocked storage. A fresh browser can check the poster without resetting an existing visitor's preference.

[Menu order](../../src/lib/cup-display-order.ts) is based on group ID and natural name, then sporting round index, bronze and final. Fields are numeric-aware, dates chronological. The original draw index still resolves source codes. No fixture reordering or stored changes.

Synthetic evidence only: [unit coverage](../../scripts/competition-center-refinement.test.mjs), Chronicle fallback, isolated public fixture with empty guest junction and E opening first, team history, and Admin filters (`--competition-center --cup-filters`). Mobile and desktop images show synthetic clubs, venues, dates and partners; they are not a production record.

| Surface | Mobile | Desktop |
| --- | --- | --- |
| Announcement | [390](../evidence/issue-125/announcement-390.webp) | [1440](../evidence/issue-125/announcement-1440.webp) |
| Next fixture | [390](../evidence/issue-125/spotlight-390.webp) | [1440](../evidence/issue-125/spotlight-1440.webp) |
| Center | [390](../evidence/issue-125/overview-390.webp) | [1440](../evidence/issue-125/overview-1440.webp) |
| Program | [390](../evidence/issue-125/filters-390.webp) | [1440](../evidence/issue-125/filters-1440.webp) |
| Admin | [390](../evidence/issue-125/admin-filters-390.webp) | [1440](../evidence/issue-125/admin-filters-1440.webp) |

[Release record and Owner UAT](https://github.com/kswlawclub/ksw-web/issues/125). On material regression restore only the previous application at `e73f255`; preserve the published schedule.

### V1.0.1 production verification

22 Dec 2026: [PR #126](https://github.com/kswlawclub/ksw-web/pull/126#issuecomment-7933403767) merged `dbb5711` as `e30feb6` (identical trees). Canonical Production READY with the same main SHA. Home, archive and the General schedule returned 200, an absent slug 404 and guest Admin 307 to login. Fresh visitor saw 36 teams / 8 groups / 80 matches, followed the poster to the event and returned without a second prompt. Home retained the actual next Group B fixture for 8 January at 07:30, field 3. KSW shortcut showed #3, #21, #37 and #63. Menu order A-H, last 16, quarterfinals, semifinals, bronze, final; fields 1-5; dates 8-10 January. All dates: 80 distinct references, first in E, 64 scheduled, 16 waiting, 0 played. Admin selection was verified on isolated fixtures only. [Owner UAT](https://github.com/kswlawclub/ksw-web/issues/125#issuecomment-7943343313) subsequently passed. No event data, activation or publication change.

### Announcement CTA

[Owner UAT](https://github.com/kswlawclub/ksw-web/issues/125#issuecomment-7935463036): the poster appears on iPhone. The remaining issue was a tap returning to the underlying Home strip rather than entering the event. The [poster link](../../src/components/home-competition-spotlight.tsx) now lets the browser load the selected event in the same tab. The [dialog](../../src/components/competition-announcement.tsx) no longer closes while that click bubbles. Explicit dismissals, pagehide cleanup, the independent spotlight and Bangkok day marker are unchanged.

With the isolated fixture build, run `NODE_ENV=production node --experimental-strip-types scripts/competition-center.test.mjs --public-center --announcement-cta` and append `--webkit` for the iPhone profile. Both verify a single uncanceled tap while the dialog is still open, one destination document, event detail and counts, Back/reload suppression and all four dismissals. WebKit emulation is not a physical iPhone or in-app WebView. The Owner subsequently confirmed the physical-device tap.

22 Dec 2026: [#127 release evidence](https://github.com/kswlawclub/ksw-web/pull/127#issuecomment-7942945972). Production READY at `c9b423c`. Guest GET 200 for Home and the same published detail. One live Chrome click on the poster reached detail in the same tab, and Back left the spotlight visible without reopening the announcement. [Owner iPhone PASS](https://github.com/kswlawclub/ksw-web/issues/125#issuecomment-7943343313).

## Competition Share Preview V1.0

[Scope and release record](https://github.com/kswlawclub/ksw-web/issues/128) · [Share this detail URL](https://kswlawyersclub.com/competitions/lawyers-cup-28-general), not the PNG. [#39 domain decision](https://github.com/kswlawclub/ksw-web/issues/39#issuecomment-8054917593): use https://kswlawyersclub.com for public links, retain https://ksw-web-rho.vercel.app as fallback. No DNS, redirect or authentication changes. Defer Member Hub until a separate design decision and a member sign-in check on the new origin.

- [Server metadata](../../src/app/competitions/%5Bslug%5D/page.tsx) uses the existing request-scoped published lookup. Missing or hidden detail stays 404 without event metadata. Canonical, OG and the share dialog use [one fixed origin](../../src/lib/competition-share.ts); team fragments route in the browser and intentionally share the tournament preview.
- [General artwork](../../public/share/lawyers-cup-28-general-v1.png): original [club crest](../../public/team-logos/ksw-lc.png), 8–10 Jan 2027, 36 teams, eight groups, 80 fixtures. All other published slugs use [neutral art](../../public/share/ksw-competition-center-v1.png) with their own metadata. Public PNGs are static, not an access control: use only already public facts. For a correction, verify the schedule, bump the artwork filename and update copy and tests together. Never rotate the detail URL per request.
- With the isolated fixture build run `NODE_ENV=production node --experimental-strip-types scripts/competition-center.test.mjs --public-center --share-preview`. The [390px mock card](../evidence/issue-128/share-card-390.webp) checks legibility, not actual app rendering. For smoke, compare both domains against main and fetch initial head and PNG without cookies or JavaScript. LINE and Facebook control their caches and rendering. The Owner checked one real LINE share and tap. No other matchday workflow change.

### Share preview production verification

25 Dec 2026: [PR #129 release and smoke](https://github.com/kswlawclub/ksw-web/pull/129#issuecomment-8055540792) at `d95f0bf`, identical to reviewed `60100f6`. One Git release on both domains. Six no-cookie requests (facebookexternalhit/1.1, Line-Poker/1.0 and Line/13.0 on each) returned 200 on the clean detail URL, all cache misses. Initial HTML included absolute canonical and OG/Twitter fields. Event PNG 200, 411941 bytes, matching the reviewed file on both origins. League retained its own canonical with neutral art (395991 bytes). Both images 1200×630. Absent detail 404 without event metadata. No live messages or competition changes. [Owner LINE PASS · #128 closed](https://github.com/kswlawclub/ksw-web/issues/128#issuecomment-8055688250). The competition card displayed the crest artwork, title, dates, counts and public domain; tap opened the detail directly. Description truncation accepted. No in-app Facebook check. Application recovery only to `c9b423c`.
