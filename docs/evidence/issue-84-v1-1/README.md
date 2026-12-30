# KSW Performance V1.1

[Performance V1.1 · #84](https://github.com/kswlawclub/ksw-web/issues/84#issuecomment-8205219142) · Tier B candidate · 30 Dec 2026 · [Production baseline](https://github.com/kswlawclub/ksw-web/commit/3ef7cd216a0d7472f055c46c8791fe14be6cb8a5) · [Performance notes](../../knowledge/PERFORMANCE.md)

**Review decision pending.** The four target links reached content 183–205 ms sooner on the same isolated mobile setup. The General detail now uses five reads on direct entry. The two rejected public queries are absent on the corrected paths. Hosted measurements below cover the existing release only. Keep the current region and spend. No deployment or live change.

## What failed

- On the existing production revision, all six sampled General requests logged SQLSTATE `42501` against `competition_groups`. All six Season 6 requests also logged `42501` against `competition_league_configs`. Read-only catalog checks confirmed schema usage but neither table SELECT nor any column SELECT for `anon` on those two tables. Missing SELECT suffices to explain the failures before row filtering. The public standings view, snapshots, participants and teams have a different read path. No policy change was attempted.
- The generic detail reader used the public client and converted errors to empty results. An organizer draw could still render because the separate server reader validated its published Cup and called `standard_cup_state`. For the published league the private lookup failed before loading the public table. An independent read confirmed there was no Standard configuration for that season. A denial on a configured league could otherwise silently select the wrong scoring path.
- The isolated baseline returned HTTP 403 with code `42501` for the anonymous groups read on all nine General loads. The baseline still reached the center. Zero such requests occurred on the candidate. The separate strict failure test rejects both anonymous reads, checks the actual request sequence and also denies each authoritative source in turn. Intentional errors in that test are expected. Hosted confirmation requires a release.

## Read paths

| Path | Data used and fallback |
| --- | --- |
| Current organizer Cup | [Published detail](../../../src/lib/public-competition-detail.ts) requires a public row, matching competition, Standard template, organizer revision, current state, draw and eligible season status. The stored General slug only defers speculative legacy work. Other editions can start legacy work alongside detection. The same config and RPC checks select the result for every slug. No legacy wait on a verified current organizer. Sponsors, metadata and both analytics event types remain. |
| Home and current draw | [Organizer reader](../../../src/lib/public-cup-v2-loader.ts) overlaps the RPC and active team badges. It uses registered IDs only and retries missing badges by ID. Display names, scores and advancement come from the current draw. Home retains its public fixture fallback. A failed or inconsistent authoritative detail read shows a translated unavailable state. |
| Completed organizer | Keep the full graph, linked matches, partitions, order of participants, organizer results, standings, placements and archive. Require agreement on completion. No duplicate anonymous group read. |
| Legacy, Council and unorganized Standard | Keep the [published group reader](../../../src/lib/public-competition-group-loader.ts) for groups, participants and group matches. Preserve generic fixtures, public participants and historical opponents. Configured Cups also require the graph. A group error cannot become an empty successful result. |
| League and legacy season URL | Only the published league ID reaches a server-only rule and champion projection. Public matches, participants, snapshots and sponsors start concurrently. A successful absence retains the public table. Season 6 can request that view alongside the rule check. A missing config due to failure cannot silently select legacy scoring. The canonical redirect is unchanged. |
| Chronicle | Reuse the published list within one request, filter completed public rows again and reuse participant names for resolved IDs. Retain independent reads on empty or potentially capped lists, missing historical teams, failed joins or unknown Cup configs. Keep graph reads for richer competition results. |
| Admin | The [competition workspace](../../../src/app/admin/competitions/[id]/page.tsx), guarded knockout actions, score and qualification operations still require their own groups and current revisions. No changes to writes, ranking, official decisions, access or sessions. |

## Hosted baseline

[Canonical host](https://kswlawyersclub.com) on `3ef7cd2`. The [bounded HTTPS probe](../../../scripts/performance-production.mjs) made three sequential pairs per page, 42 HTTP 200 responses with all 21 second requests reusing the socket. No redirects, cookies or asset crawl. Fresh refers to a new connection. Server cold starts are unknown. Times are milliseconds and bytes are transferred document bodies. All tables show the median and [minimum–maximum] where values differ at the displayed precision.

| Destination | Fresh TTFB | Reused TTFB | Fresh total | Reused total | Fresh bytes | Reused bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Home | 1852 [1449–2258] | 1766 [1487–1774] | 2074 [1453–2484] | 1984 [1710–1999] | 10497 | 10497 |
| Team | 1084 [664–1172] | 988 [612–1029] | 1314 [897–1428] | 1000 [616–1259] | 12326 [12306–12337] | 12441 [12304–12445] |
| Gallery | 646 [642–671] | 534 [521–590] | 650 [644–674] | 535 [524–592] | 6623 | 6623 |
| Partners | 655 [639–682] | 546 [520–548] | 686 [657–923] | 550 [524–775] | 8098 | 8098 |
| Chronicle | 1780 [1354–1821] | 1706 [1204–1724] | 1780 [1357–2037] | 1710 [1207–1725] | 7966 | 7966 |
| General | 2355 [1711–3244] | 1794 [1757–2318] | 2598 [1947–3469] | 2036 [1983–2578] | 14780 [14767–14846] | 14787 [14780–14845] |
| Season 6 | 1837 [1432–1962] | 1793 [1777–1803] | 2264 [1858–2410] | 2221 [2218–2243] | 25306 [25290–25306] | 25290 [25290–25306] |

Single anonymous checks of Studio, Hub, Admin and Finance returned the expected 307 sign-in destinations in 800, 190, 185 and 164 ms respectively. These measure redirects only. The designated browser profile could not be verified. Signed-in Production checks, live browser navigation, LCP, asset transfer and authenticated Hub performance remain unmeasured.

## Matched local comparison

Use [the loopback fixture](../../../scripts/performance-fixture.mjs) and [browser runner](../../../scripts/localization.browser.mjs) with both production builds. Baseline runtime matches `3ef7cd2` with the documentation checkpoint `0d7b579`. Chrome at 390 × 844 and 2×, no CPU throttling, 40 ms browser latency, 8/3 Mbps, fixed 180 ms per fixture read, Node 22.20 and Next 16.2.7. Three cycles per route per build. The sample uses synthetic General 36/8/80, a configured Standard league, mixed completed archives, 32 members, 24 photos and a sponsor. Studio, Finance and Admin use a synthetic Admin session. The hosted Season 6 league is unconfigured, so its production speedup cannot be inferred from the synthetic league.

Each cell compares baseline → candidate. A real link from a fresh source document with warm assets must change the URL and heading, attach destination content and paint a frame. The signal includes a scheduled card on General, the league table, a Chronicle entry or the relevant page content. Fixture reads include background requests observed in the window. Their span runs from first start to last observed completion. These counts are HTTP reads against the fixture, not SQL statement counts. Direct and reload counts agreed throughout.

| Destination | Link to content | Median change | Read span on click | Reads on click | Reads on entry or reload |
| --- | ---: | ---: | ---: | ---: | ---: |
| Home | 784 [781–786] → 591 [590–595] | -24.6% | 734 [732–735] → 549 [548–552] | 6 → 6 | 6 → 6 |
| Chronicle | 803 [792–810] → 598 [595–618] | -25.5% | 740 [738–743] → 552 [547–555] | 15 → 13 | 16 → 14 |
| General | 792 [774–796] → 595 [592–596] | -24.9% | 745 [741–750] → 546 [546–553] | 17 → 6 | 16 → 5 |
| Standard league | 612 [596–612] → 429 [427–430] | -29.9% | 550 [548–550] → 365 [364–366] | 9 → 9 | 8 → 8 |
| Team | 225 [221–227] → 231 [230–231] | 2.7% | 182 [181–182] → 182 [181–182] | 2 → 2 | 2 → 2 |
| Gallery | 235 [225–239] → 222 [219–229] | -5.5% | 181 → 181 [180–181] | 1 → 1 | 1 → 1 |
| Partners | 215 [212–216] → 217 [217–222] | 0.9% | 181 [180–181] → 181 [181–182] | 1 → 1 | 1 → 1 |
| Studio | 601 [593–609] → 600 [594–601] | -0.2% | 550 [549–551] → 550 [549–550] | 4 → 4 | 4 → 4 |
| Finance | 231 [215–232] → 223 [215–231] | -3.5% | 181 [181–182] → 181 | 1 → 1 | 1 → 1 |
| Admin | 854 [853–856] → 851 [850–851] | -0.4% | 181 → 182 [181–182] | 5 → 5 | 5 → 5 |

Cold means a new browser context. Warm means a reload in that context. LCP is the latest observed after fonts, visible image decoding and a 200 ms paint window.

| Destination | Cold TTFB | Warm TTFB | Cold LCP | Warm LCP |
| --- | ---: | ---: | ---: | ---: |
| Home | 753 [743–765] → 566 [564–586] | 760 [750–769] → 566 [566–580] | 1360 [1356–1376] → 1172 [1172–1192] | 852 [832–864] → 648 [632–676] |
| Chronicle | 759 [757–772] → 573 [568–589] | 762 [755–765] → 578 [562–582] | 1100 [1088–1100] → 900 [896–912] | 832 [832–836] → 644 [636–652] |
| General | 760 [759–778] → 563 [563–580] | 770 [755–783] → 568 [567–575] | 1100 [1092–1108] → 892 [888–912] | 832 [828–860] → 644 [636–648] |
| Standard league | 569 [559–581] → 384 [384–392] | 571 [562–573] → 389 [381–389] | 944 [936–960] → 764 [760–780] | 644 [624–652] → 456 [456–460] |
| Team | 190 [189–199] → 190 [190–197] | 199 [199–202] → 201 [198–204] | 524 [516–524] → 520 [516–528] | 276 [268–280] → 272 [264–276] |
| Gallery | 191 [188–197] → 190 [190–193] | 196 [195–198] → 197 [197–200] | 868 [864–876] → 868 [860–872] | 288 [288–292] → 268 [268–296] |
| Partners | 191 [190–192] → 188 [188–189] | 201 [200–203] → 199 [197–200] | 516 [512–516] → 512 [508–512] | 276 [276–280] → 268 [264–284] |
| Studio | 564 [563–586] → 569 [563–580] | 563 [561–566] → 565 [561–567] | 904 [892–920] → 904 [900–912] | 636 [628–648] → 648 [640–648] |
| Finance | 191 [189–200] → 194 [189–202] | 196 [195–197] → 199 [192–201] | 552 [528–556] → 552 [548–556] | 264 [260–268] → 272 [264–272] |
| Admin | 41 → 41 | 41 [41–42] → 41 | 192 [188–196] → 192 [188–192] | 76 [68–80] → 72 [72–76] |

Browser resource timing totals at the same cutoff include cached entries and background work. Home has fewer completed entries at the earlier cutoff. No asset savings are inferred from that difference.

| Destination | Cold KiB | Warm KiB | Cold requests | Warm requests |
| --- | ---: | ---: | ---: | ---: |
| Home | 1021 → 582 [557–582] | 46 → 46 | 32 → 27 [26–27] | 32 → 32 |
| Chronicle | 459 → 459 [458–459] | 50 [50–51] → 50 | 26 → 26 [25–26] | 25 [25–26] → 25 |
| General | 658 → 658 | 43 → 43 | 30 → 30 | 30 → 30 |
| Standard league | 586 → 586 | 49 → 49 | 28 → 28 | 29 → 29 |
| Team | 470 → 470 | 42 → 42 | 25 → 25 | 25 → 25 |
| Gallery | 1231 → 1231 | 40 → 40 | 34 → 34 | 34 → 34 |
| Partners | 561 → 561 | 41 → 41 | 26 → 26 | 26 → 26 |
| Studio | 479 → 479 | 45 → 45 | 33 → 33 | 34 → 34 |
| Finance | 449 → 449 | 39 → 40 [39–40] | 25 → 25 | 25 → 25 |
| Admin | 428 → 428 | 39 → 39 | 22 → 22 | 22 → 22 |

**Stopping point.** One fewer serial round trip explains most of the gain on each target. Control click changes were between −13 and +6 ms. Team and Partners moved +6 and +2 ms with unchanged read counts and spans. No material slowdown was evident. Gallery remains image-heavy, with one principal read and thumbnails already in use. Admin first byte precedes usable content. Studio still incurs protected checks. Avoid changing image quality, client hydration, prefetch, event timing or access validation on this evidence. No shared cache, dependency, hosting change or region experiment.

## Verification and release gates

- 55 targeted unit and contract tests passed, including legacy season, historical opponents, archive recovery, identity, analytics, publication, session and finance boundaries. Two TypeScript suites needed local resolution of the existing `@/` import alias.
- Three checks in the General and public-center suites passed against disposable local PostgreSQL and isolated Chrome. Covered concurrent revisions, partial scores, two-team head-to-head then goal difference then lots, unresolved three-way ties, reasons and distinct seeds, approved snapshots, played dependencies, 80 ordered slots, penalty and bronze results, completed archive and sponsor events. No real approvals or scores.
- Browser failure and freshness checks passed for denied reads, recovery, revision mismatch, TH/EN/ZH, missing badges, legacy and Council, score changes, unpublish/republish, member visibility, gallery recovery, four anonymous boundaries and analytics delivery. The two builds produced 90 measured samples each. App typecheck, build, scoped lint, JSON and whitespace checks passed. All 35 pre-existing repository TypeScript diagnostics matched byte for byte.
- Read-only checks before development and before candidate matched the [accepted draw](../issue-189/README.md#read-only-competition-preflight). Revision 1, 36 teams, groups A–D of five and E–H of four, two qualifiers each, 64 scheduled group fixtures, 16 knockout slots, no results, approval, snapshot entries or bound seeds. The eight R16 pairings remained E1–F2, G1–H2, H1–G2, F1–E2, A1–B2, C1–D2, B1–A2, D1–C2.
- Reproduce in an isolated checkout with the same instrumentation on both builds and only loopback fixture keys. Run `scripts/localization.browser.mjs --performance` with Node type stripping and a temporary `KSW_PERF_OUTPUT`, then `--performance-freshness`. Run `scripts/standard-cup.test.mjs` with both `KSW_CUP_BROWSER=1` and `KSW_CUP_GENERAL=1`, and `scripts/competition-center.test.mjs --public-center` with the local test cluster. Keep raw outputs private.
- Require separate review of the exact head and Owner Release GO. Recheck the draw immediately before release. Stop for impact review if results, approval, bindings or drift appear. After authorization, verify a single Git deployment, READY, SHA and both domains. Repeat comparable canonical measurements, inspect both former denials in runtime logs, verify public data freshness, guest boundaries and read-only integrity. Use the designated profile for authenticated smoke. Owner UAT remains separate. If recovery is required, assess any intervening competition changes before restoring the prior application. It would reintroduce the known rejected reads. Preserve all data and the #181 preference reader and table.
