# Public Competition Center V1.0

**Built by KSW. For Every Team.** [Issue #122 and draft review record](https://github.com/kswlawclub/ksw-web/issues/122) · Tier B candidate from released main `6e19cec`. No deployment or event publication. KSW provides independent coverage, not an official organizer feed.

## Reading the competition

- [Home](../../src/app/page.tsx) selects one published current or upcoming event with the existing Home priority rules. Show a bound future KSW fixture or the latest actual score if available. No eligible event means no module. The [archive](../../src/app/competitions/page.tsx) links to canonical details.
- [Detail](../../src/components/competition-detail-page.tsx) enables the Center only for a published, matching organizer-mode Standard Cup. Upcoming and active cups open on the overview. A completed cup opens on Chronicle, including its existing section anchors. Use Team results or the same shared team fragment to open the directory or individual results; return to the recap without a second page view. Other formats keep their original views. The slug publication check precedes the organizer lookup. A fragment cannot expose an unpublished event.
- The [public projection](../../src/lib/public-competition-center.ts) uses the existing organizer slots, registered teams, logos, official standings and qualification snapshot. No raw state reaches the Center client. Count each reference once; planned, bound and played are different. A result needs both scores and finished/completed status. Scores can be zero. Do not infer live status from time, attribute an unconfirmed qualifier or invent an update timestamp.
- [Five views](../../src/components/public-competition-center.tsx) share one detail route. Default overview; `#view=program` opens the relevant Bangkok day; reset shows all dates. Filter by field, round/group, team or reference and state. Group standings use the selected team's group by default. `#view=bracket&round=all` shows the full title tree in source order. Bronze follows the two semifinal losers separately. Only bound slots count toward a team path.
- Search all entries by name, abbreviation or group. `#view=team&team=<registered-id>` opens that team without changing the saved favorite. Invalid team links fall back to search. Following is local to the competition; press the selected star again to clear. No account, cookie or cross-event tracking. Share a team link or the clean competition URL. Native share where supported; copy, select manually or print the link in the share dialog. No existing QR generator: use the authorized link fallback, not an external QR service.
- A single strip of active club partners precedes Center content, with no placeholder when empty. It uses existing tier order, assets and tracked links. One route-level AnalyticsPageView, no new events on tab changes. Browser identifiers are not verified people. No team-interest events or impression claims.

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

## Operational hold

Independent review and Owner acceptance of this candidate precede release. [#87](https://github.com/kswlawclub/ksw-web/issues/87) remains locked, inactive and unpublished; do not use it as a test fixture. Application release does not authorize publishing, featuring, starting or scoring it. Before matchday assign a contact per field, a score verifier and a responsible editor. Confirm corrections and tie decisions against organizer instructions before updating the existing Admin workspace. There is no automatic official results feed.
