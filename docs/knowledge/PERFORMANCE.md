# Navigation performance (#84)

## Performance V1.1

**[Performance V1.1 · #84](https://github.com/kswlawclub/ksw-web/issues/84#issuecomment-8205219142) · Tier B Production READY · 30 Dec 2026 · Owner UAT pending.**

[Tier B PASS](https://github.com/kswlawclub/ksw-web/pull/191#issuecomment-8205908608) · [Owner Release GO](https://github.com/kswlawclub/ksw-web/pull/191#issuecomment-8206013566) · [Main merge](https://github.com/kswlawclub/ksw-web/commit/0df830442c86b71ad341feb39fcc01deed69bbe2) · [Production evidence](https://github.com/kswlawclub/ksw-web/pull/191#issuecomment-8206193376)

[PR #191](https://github.com/kswlawclub/ksw-web/pull/191) merged reviewed `6f2b558` on `3ef7cd2` as `0df8304` with an identical tree. One normal Git deployment reached READY at 01:27:14 UTC on both intended domains. [Hosted timings, runtime checks and recovery](../evidence/issue-84-v1-1/README.md#production-verification).

Both former `42501` denials were absent during verification. Before release, six General and six Season 6 requests failed on restricted reads. After release, project logs showed 23 successful organizer requests, 22 successful league config reads and no direct group endpoint requests. Public and guest checks passed 18/18. Both read-only checks and both public draws agreed on 36 teams, eight groups, 64 scheduled games, 16 unbound slots and all R16 pairs. No results, approval, snapshot entries or bindings.

Canonical median document TTFB improved for General from 2355 to 1729 ms on new connections and 1794 to 1487 ms on reused sockets. Chronicle improved from 1780 to 1499 ms and 1706 to 1257 ms respectively. **Season 6 needs Owner assessment.** New connections slowed from 1837 to 2193 ms in the matched sample. Four of five release observations exceeded the baseline maximum. Reused sockets improved from 1793 to 1610 ms. Home and Gallery varied. The cause of the Season 6 difference is unresolved.

[All seven pages and ranges](../evidence/issue-84-v1-1/README.md#hosted-before-and-after) cover three sequential pairs per page per release. The [two extra pairs](../evidence/issue-84-v1-1/README.md#variability-and-remaining-risk) on five pages are reported separately. These HTTP results measure document delivery. The [isolated browser results](../evidence/issue-84-v1-1/README.md#matched-local-comparison) measure link navigation on synthetic data.

The public role still lacks SELECT on `competition_groups` and `competition_league_configs`. The application removed the redundant anonymous group request and uses a narrow server-side rule projection for a verified published league. It retains dynamic reads, sponsor presentation, analytics and a translated unavailable state for failed authoritative details. No shared cache, permission, region or plan change.

[Owner UAT PASS](https://github.com/kswlawclub/ksw-web/issues/189#issuecomment-8204832498) closed #189 on `3ef7cd2`. The [release record](https://github.com/kswlawclub/ksw-web/commit/0d7b579fbe4364f3b513af7c971d2cd2d5c600cd) at `0d7b579` reached main with #191. #184 and #186 remain closed. #87 remains separate.

**Next step** is Owner UAT on the live site, including first entry to [Season 6](https://kswlawyersclub.com/competitions/thai-lawyers-league-season-6). Keep #84 open. The designated Chrome profile could not be verified. Signed-in smoke and live browser navigation measurements remain pending. No further work without new authority. Preserve competition data, the #189 rules, #181 reader and table, access, Finance, LINE and Activity. No added spend or separate documentation deployment.

## Historical decision on #86

**Owner decision at the time.** [Stop further performance work for now](https://github.com/kswlawclub/ksw-web/issues/84#issuecomment-7648847817); retain `29b73c1` on iad1. No formal Owner UAT pass claimed, and no site-wide speedup claim. No further experiments.

**Status: released; Owner UAT pending.** Hosted evidence below is separate from the historical isolated mobile-build comparison.

## Final region experiment: retain iad1

[Owner's decision rule](https://github.com/kswlawclub/ksw-web/issues/84#issuecomment-7648075553): choose one region at no additional cost; keep Sydney only with a clear gain and no material, repeatable regression. **Decision: do not promote Sydney.** The real Gallery link slowed in four of five matched pairs: median 962 → 1,244 ms (+282 ms, +29.3%). Home, Chronicle and the detail link improved. Sydney won all 18 paired document TTFB comparisons, including Gallery; faster delivery of HTML was not the same as faster navigation to rendered content. This is a bounded experiment, not a field SLA or proof of the cause of the Gallery slowdown.

The canonical guarded release `29b73c1` stayed READY in `iad1` throughout. Verified Sydney for the unchanged database and single-region entitlement/headroom on the existing free plan before building. No route-level region override. PR #86 candidate `d1cb630` added only `regions: ["syd1"]` to the existing config. Used one protected staged build with **Production configuration** and no domain assignment; the reviewed upload contained only tracked files. Deployment metadata **and actual Function invocation records** showed `iad1` on the original and `syd1` on the experiment, independent of the CDN edge. No protection change, extra login, new service, paid feature or database operation.

| Page | Direct document TTFB (ms) | Actual link to destination content (ms) |
| :--- | :--- | :--- |
| Home | 1195 [977–1256] → 290 [232–603]; -905 (-75.7%) | 1319 [1204–2079] → 982 [974–1028]; -337 (-25.5%) |
| Team | 1062 [996–1174] → 314 [259–339]; -748 (-70.4%) | 1252 [1232–1726] → 1269 [1265–1454]; +17 (+1.4%) |
| Gallery | 562 [546–1038] → 246 [227–287]; -316 (-56.2%) | 962 [816–1734] → 1244 [1219–1927]; +282 (+29.3%) |
| Partners | 582 [551–1022] → 279 [243–283]; -303 (-52.1%) | 1210 [766–1234] → 1267 [1250–1503]; +57 (+4.7%) |
| Chronicle | 1282 [993–1686] → 309 [293–355]; -973 (-75.9%) | 1941 [1486–2748] → 1467 [1217–1912]; -474 (-24.4%) |
| Competition detail | 1987 [1955–2026] → 373 [343–416]; -1614 (-81.2%) | 2426 [1722–2701] → 1497 [571–1631]; -929 (-38.3%) |

- Same machine, KSW Chrome profile and protected, immutable release hosts; existing Vercel session on both. Five interleaved sequences per region, same six internal links on desktop, stopping at changed URL and rendered H1, including browser-control overhead. Direct-document measurements are separate: three interleaved pairs per page, alternating which region goes first. Network panel had no throttling, cache left enabled. All 36 HTTP/2 GETs were 200 and private/no-store, none marked served from browser cache. TTFB includes blocked/queue, DNS, connect (including TLS), send, and wait; it excludes content download. Ranges are min–max, changes are from the `iad1` median. No raw HAR or request logs published. Do not compare these numbers with the preceding release's local LCP, canonical HTTPS probe or click series.
- Staged public documents had real headings and images; the same published detail still showed 6 matches and 19 goals. The staged Team language choices rendered Thai, English and Simplified Chinese; Thai restored. Staged guests reached member sign-in for Studio/Finance and Admin sign-in for Admin. On canonical, all three previously authorized routes opened; Studio/Finance and member-access Admin denied guests with private/no-store. The general Admin redirect remained max-age=0 as previously recorded. No new app session was established on the staged hostname; authenticated Sydney Studio/Finance/Admin timings are **not measured**. Neither deployment returned a 5xx Function invocation in the inspected 25-minute window. No live freshness mutations, historical test rerun or synthetic load.
- The trial key was removed from the PR; `vercel.json` matches main exactly, with branch exclusions intact. No domain promotion, production rollback command, change to Git auto-assignment, or second build is needed. #84 remains open for Owner UAT of the existing guarded release.

## Production release and Owner UAT

[Owner authorization](https://github.com/kswlawclub/ksw-web/pull/85#issuecomment-7646883278) and [independent re-review](https://github.com/kswlawclub/ksw-web/pull/85#issuecomment-7644806106). [PR #85](https://github.com/kswlawclub/ksw-web/pull/85) merged at `29b73c1721f6bab57a62b34eeed4d21885d1775c`; its tree exactly matches candidate `9109cf6` (tree `e423e615e290a179d22f3cc2f42841c4dbecee7e`). The [canonical site](https://ksw-web-rho.vercel.app) resolved to one READY Production deployment for that SHA, `dpl_HedvcTqNiR5v3RhxFyqSCU4kHAsm`. No second deploy, region/config change, paid service, SQL, permission change or financial write.

### Hosted before/after

Baseline `824988e` versus release `29b73c1`. Median [min–max]; changes are in milliseconds and percent of the baseline median; negative is faster. Three genuine desktop link clicks per destination per release (four for Chronicle before), in the existing authorized KSW browser, ending at a changed URL and rendered destination heading. All nine destinations were reached; no new login/access was created. Anonymous HTTPS pairs use the same script, host, detail slug and connection modes, three pairs per public route; all 18 after reuse samples used the existing socket. A fresh connection does not imply a cold server. Private HTTP timings, hosted browser LCP, full asset transfer and hosted query durations remain unmeasured. Do not compare the local mobile LCP or query timings below to hosted clicks.

| Page | Desktop link to rendered content, ms: before → after; change |
| :--- | :--- |
| Home | 1134 [1113–1459] → 1369 [1351–1883]; +235 (+20.7%) |
| Team | 1901 [1653–1940] → 1357 [1336–1511]; -544 (-28.6%) |
| Gallery | 1378 [1166–1466] → 1429 [1213–1998]; +51 (+3.7%) |
| Partners | 1204 [1113–1591] → 1201 [1134–2232]; -3 (-0.2%) |
| Chronicle | 2376 [1991–3282] → 1943 [1451–3017]; -433 (-18.2%) |
| Competition detail | 1753 [1721–2672] → 2118 [1803–3410]; +365 (+20.8%) |
| Tactical Studio | 1575 [1083–2654] → 1253 [1149–1751]; -322 (-20.4%) |
| Club Finance | 1071 [766–1451] → 1255 [815–1917]; +184 (+17.2%) |
| Admin dashboard | 1196 [1154–1305] → 1183 [953–1345]; -13 (-1.1%) |

| Public page | Fresh-connection TTFB, ms | Reused-connection TTFB, ms |
| :--- | :--- | :--- |
| Home | 1249 [1135–2154] → 1502 [1135–1544]; +253 (+20.3%) | 1005 [987–1013] → 1189 [983–1265]; +184 (+18.3%) |
| Team | 1387 [1218–1402] → 1421 [1166–1529]; +34 (+2.5%) | 1171 [848–1944] → 1307 [1001–1462]; +136 (+11.6%) |
| Gallery | 700 [652–926] → 1105 [720–1289]; +405 (+57.9%) | 567 [539–1223] → 993 [537–1203]; +426 (+75.1%) |
| Partners | 812 [732–1173] → 1107 [720–1359]; +295 (+36.3%) | 545 [543–785] → 975 [740–986]; +430 (+78.9%) |
| Chronicle | 2268 [2262–2825] → 1922 [1863–2238]; -346 (-15.3%) | 1711 [1697–2438] → 1358 [1248–1702]; -353 (-20.6%) |
| Competition detail | 1652 [1632–1685] → 2157 [1751–2514]; +505 (+30.6%) | 1520 [1455–1535] → 1572 [1564–2523]; +52 (+3.4%) |

Chronicle improved across all three hosted measures; Team and Studio clicks improved. There was **no site-wide speedup**: Home, Finance and competition detail clicks slowed; detail fresh TTFB increased 505 ms. Gallery and Partners fresh/reused TTFB also rose materially in this sample, even though their click medians moved only +51/−3 ms. Three samples at different times of day do not isolate network, server or application causes. Treat these as Owner UAT priorities, not as settled regressions or guaranteed wins. Before and after HTML document sizes differed by under 0.1 KiB on these samples; these are not whole-page download sizes.

### Smoke and rollback

- All six public documents returned 200 with distinct page content and private/no-store headers. Team, Gallery and Partners representative hosted images returned 200 with image MIME; Gallery returned a 1× picture source, 3 eager and 18 lazy images. Hosted crest matched the reviewed 65,320 bytes byte-for-byte.
- Independently requested Team in Thai, English and Simplified Chinese: language attribute and visible heading changed together. No live score, publication, membership, gallery or locale preference was changed to test freshness. Mutation/recovery evidence remains the isolated fixture's, not a live write test.
- Completed small tournament on the same public slug: 6 matches, 19 goals and a populated KSW W/D/L summary. The archive card says four teams while the detail overview says zero. The **old deployment's actual detail page** also showed zero teams, 6 matches and 19 goals in the authorized KSW browser. This existing inconsistency is disclosed, not fixed in the performance release.
- Existing authorized session reached Studio, Finance and Admin. Guest Studio → `/member?step=tactical`, Finance → `/member`, member-access admin → `/admin/login`: 307, private/no-store, noindex. Guest `/admin` → `/admin/login` without dashboard content; that redirect itself reports `public, max-age=0, must-revalidate`, **not** no-store. The proxy is unchanged from the guarded baseline. No private bodies or account details recorded; no entitlement changes.
- Rollback only to the accepted guarded `824988e4b15550b75d227b9731de0da7c682c600` deployment `dpl_8mqkUc1V9yuatzbVeFjHeTczqu2m` or an approved equivalent revert. Never return to a pre-#81 Studio. No data rollback or cache purge. [Issue #84](https://github.com/kswlawclub/ksw-web/issues/84) stays open for separate Owner UAT.

## Production baseline

Canonical HTTPS deployment READY at `824988e4b15550b75d227b9731de0da7c682c600` (documentation over accepted app `f9c53f7`). Deployment reports `iad1`; the database reports `ap-southeast-2`. Serial data trips cost time across these regions; distance alone does not establish the duration of an individual hosted query.

Median [min–max]. Three sequential anonymous GET pairs per public route, no cookies or redirects; fresh connection vs verified reused socket. One document only, not an asset waterfall, cold browser or forced server cold start. Separately, actual link navigation in the existing authorized desktop browser, to a changed URL and its rendered heading (3 valid samples, 4 for Chronicle); includes browser-control/observation overhead. No new Production logins. No protected response bodies exported. The public detail was a completed small tournament. Production browser LCP, private HTTP TTFB and server query traces were **not** captured. Do not subtract local results from these timings.

| Route | Fresh HTTPS TTFB (ms) | Reused HTTPS TTFB (ms) | Compressed HTML (KiB) | Desktop link to content (ms) |
| :--- | :--- | :--- | :--- | :--- |
| Home | 1249 [1135–2154] | 1005 [987–1013] | 7 [7–7] | 1134 [1113–1459] |
| Team | 1387 [1218–1402] | 1171 [848–1944] | 11 [11–11] | 1901 [1653–1940] |
| Gallery | 700 [652–926] | 567 [539–1223] | 6 [6–6] | 1378 [1166–1466] |
| Partners | 812 [732–1173] | 545 [543–785] | 8 [8–8] | 1204 [1113–1591] |
| Chronicle | 2268 [2262–2825] | 1711 [1697–2438] | 6 [6–6] | 2376 [1991–3282] |
| Competition detail | 1652 [1632–1685] | 1520 [1455–1535] | 10 [10–10] | 1753 [1721–2672] |
| Tactical Studio | Not collected | Not collected | Not collected | 1575 [1083–2654] |
| Club Finance | Not collected | Not collected | Not collected | 1071 [766–1451] |
| Admin dashboard | Not collected | Not collected | Not collected | 1196 [1154–1305] |

## Like-for-like mobile comparison

Node 22.20, Next 16.2.7 production builds; same machine/Chrome, 390×844, 2×, no CPU throttling, 40 ms emulated browser latency, 8/3 Mbps down/up. Separate loopback database fixture, fixed 180 ms per read; **not** a measurement of actual Supabase SQL execution. Three cycles per build. 32 synthetic active members, 24 photos, 7 competitions with teams/results, a sponsor, a synthetic posted opening and receipt; protected routes use the same synthetic Admin session. Team cover intentionally absent without the exact selected record; cannot infer the real team-photo LCP. No empty shell or loading spinner counted as a successful destination.

Fresh browser context for cold direct entry, same-context reload for warm, then full navigation to a source page and a genuine Next Link click; assets warm, router reset at source. Click ends on new destination heading and route-specific content in the DOM plus a frame, not full image decode or user-interaction readiness. LCP is the browser's latest observation after load, fonts, decoding visible images and a 200 ms paint window, not field Core Web Vitals. Transferred bytes/count come from navigation and resource timing entries at that cutoff; counts may include browser-cache hits and background requests. Data span is first to last completed fixture read observed in the sample, not the sum of parallel queries. No protected-cache or prefetch shortcuts. All tables show baseline → candidate, median [min–max]. Negative percent is faster.

| Route | Click to content (ms) | Change | Cold LCP (ms) | Warm LCP (ms) |
| :--- | :--- | :--- | :--- | :--- |
| Home | 218 [214–222] → 223 [212–224] | 2.3% | 840 [812–844] → 816 [808–820] | 284 [272–288] → 268 [268–280] |
| Team | 412 [411–415] → 226 [217–227] | -45.1% | 920 [920–936] → 532 [520–536] | 444 [436–448] → 268 [268–268] |
| Gallery | 211 [209–222] → 216 [212–224] | 2.4% | 920 [904–928] → 868 [868–880] | 264 [252–284] → 280 [268–284] |
| Partners | 215 [209–218] → 214 [211–219] | -0.5% | 736 [728–740] → 516 [504–520] | 256 [252–260] → 268 [264–276] |
| Chronicle | 1882 [1880–1898] → 791 [779–794] | -58.0% | 2408 [2404–2412] → 1088 [1072–1092] | 1916 [1916–1932] → 820 [820–828] |
| Competition detail | 779 [761–796] → 412 [411–413] | -47.1% | 1336 [1336–1340] → 768 [764–776] | 812 [812–816] → 444 [444–448] |
| Tactical Studio | 408 [403–410] → 213 [211–218] | -47.8% | 888 [884–1076] → 512 [508–532] | 452 [444–472] → 276 [260–288] |
| Club Finance | 217 [211–223] → 229 [210–229] | 5.5% | 732 [728–736] → 552 [548–552] | 264 [260–280] → 268 [260–268] |
| Admin dashboard | 79 [76–81] → 84 [74–111] | 6.3% | 532 [524–536] → 404 [396–416] | 112 [108–140] → 120 [112–164] |

| Route | Cold TTFB (ms) | Warm TTFB (ms) | Click data calls | Click data span (ms) |
| :--- | :--- | :--- | :--- | :--- |
| Home | 189 [187–206] → 190 [189–203] | 196 [194–197] → 195 [194–198] | 2 [2–2] → 2 [2–2] | 181 [181–182] → 182 [181–183] |
| Team | 374 [373–395] → 192 [190–199] | 375 [371–378] → 195 [194–201] | 3 [3–3] → 2 [2–2] | 363 [363–364] → 180 [180–181] |
| Gallery | 189 [188–193] → 189 [189–191] | 196 [192–197] → 196 [194–198] | 1 [1–1] → 1 [1–1] | 181 [180–182] → 182 [181–182] |
| Partners | 189 [186–189] → 190 [188–190] | 189 [188–191] → 195 [194–195] | 1 [1–1] → 1 [1–1] | 181 [181–181] → 181 [180–182] |
| Chronicle | 1857 [1854–1864] → 756 [753–768] | 1857 [1847–1861] → 755 [752–756] | 22 [22–22] → 15 [15–15] | 1841 [1834–1842] → 737 [733–741] |
| Competition detail | 744 [742–755] → 380 [376–396] | 744 [742–745] → 379 [377–382] | 8 [8–8] → 6 [6–6] | 731 [726–733] → 364 [363–366] |
| Tactical Studio | 378 [375–386] → 191 [191–199] | 379 [374–380] → 194 [191–194] | 3 [3–3] → 2 [2–2] | 362 [361–363] → 181 [181–182] |
| Club Finance | 193 [189–199] → 195 [188–199] | 190 [188–195] → 194 [190–203] | 1 [1–1] → 1 [1–1] | 181 [180–182] → 181 [180–182] |
| Admin dashboard | 41 [41–41] → 41 [41–41] | 41 [41–42] → 41 [41–41] | 0 [0–0] → 0 [0–0] | 0 [0–0] → 0 [0–0] |

| Route | Cold KiB | Warm KiB | Cold requests | Warm requests |
| :--- | :--- | :--- | :--- | :--- |
| Home | 1052 [1052–1052] → 1006 [1006–1006] | 42 [42–42] → 42 [42–42] | 31 [31–31] → 31 [31–31] | 31 [31–31] → 31 [31–31] |
| Team | 512 [512–512] → 467 [467–467] | 41 [41–41] → 41 [41–41] | 26 [26–26] → 26 [26–26] | 26 [26–26] → 26 [26–26] |
| Gallery | 3137 [3137–3137] → 1227 [1227–1227] | 45 [45–45] → 40 [40–40] | 51 [51–51] → 34 [34–34] | 51 [51–51] → 34 [34–34] |
| Partners | 605 [605–605] → 560 [560–560] | 41 [41–41] → 41 [41–41] | 26 [26–26] → 26 [26–26] | 26 [26–26] → 26 [26–26] |
| Chronicle | 502 [502–502] → 456 [456–456] | 49 [48–49] → 49 [49–49] | 26 [26–26] → 26 [26–26] | 26 [25–26] → 26 [26–26] |
| Competition detail | 611 [611–611] → 566 [566–566] | 45 [45–45] → 45 [45–45] | 27 [27–27] → 27 [27–27] | 28 [28–28] → 28 [28–28] |
| Tactical Studio | 471 [465–471] → 425 [425–425] | 43 [43–43] → 43 [43–43] | 32 [26–32] → 32 [32–32] | 33 [33–33] → 33 [33–33] |
| Club Finance | 494 [494–494] → 448 [448–448] | 45 [45–45] → 45 [45–45] | 32 [32–32] → 32 [32–32] | 32 [32–32] → 32 [32–32] |
| Admin dashboard | 441 [441–441] → 395 [395–395] | 43 [43–43] → 43 [43–43] | 30 [30–30] → 29 [29–30] | 30 [30–30] → 30 [30–30] |

## Findings and decisions

- **Chronicle** was slowest both in the deployed click sample and the local baseline. It enriched completed archive cards that it later discarded, read participant names serially and waited for cup config per competition. Filter before enrichment, embed only team names, batch config by published completed cup IDs (up to 100 per call) alongside existing reads. An unsuccessful config batch leaves the original per-cup lookup available. Preserve fallback category cards and use the unchanged results/standings mapper. Click time cleared the 50% goal here; more complicated cups still require their own graph reads.
- **Competition detail** now shares a published slug lookup between metadata and page using request-scoped React cache. Resolve eligible participants in the junction read; reuse them for match labels, fetching only missing historical opponents. Missing relationship goes through the original participant reader. No cross-request reuse. Detail and Team improved but did not reach a 50% click reduction.
- **Team and Studio:** public-column, left-embedded one-to-one ratings on the existing eligible roster; validate each rating against its own member ID. If unavailable, retry the original roster and scoped ID batches. Studio still authorizes first. Same ordering, counts, member roles, rating data and private response policy.
- **Gallery:** only the first three grid images are explicitly eager; lazily decode later thumbnails. The 480 CSS-pixel editorial frame uses the existing up-to-500px thumbnail on 1× displays; higher density and the lightbox keep the original. Team portraits keep their exact dimensions/crop with lazy loading. Header/Home share a 65,320-byte lossless crest in place of a 111,990-byte PNG (same dimensions, alpha and all visible RGB pixels). Original asset retained, no runtime transforms.
- Across all generated client JS chunks: 43 → 43, aggregate gzip 549,950 → 549,967 bytes (not a single-page payload). Server SSR JS chunks: 153 → 153, uncompressed 3,762,356 → 3,765,674 bytes. Existing local fonts keep unicode ranges/swap; no speculative preload or new JS package. No auth/locale/analytics deferral, no changed financial query, no global route loading overlay. Home already runs independent reads together; Partners/Finance have one principal read, Admin dashboard serves navigation. Custom caching or suppressing session revalidation would not justify the freshness risk.
- Small slower median clicks on Home (+5 ms), Gallery (+5 ms), Finance (+12 ms) and Admin (+5 ms) are reported, not counted as wins. Some warm LCP medians also moved by milliseconds. No material slowdown observed in this bounded sample; three repetitions cannot establish significance or a field SLA. Subsecond local median clicks and <2.5 s local mobile cold LCP are **not** a guarantee on Production. Remaining constraints: cross-region latency, full-resolution media on high-density screens, data volume, and independent private access checks.

## Reproduce and review

1. Use two isolated KSW checkouts without environment files; base `824988e` vs PR head. Use the candidate's `scripts/localization.browser.mjs` and `scripts/performance-fixture.mjs` measurement-only files in both. Install from the unchanged lockfile. Run **sequentially**; the fixture owns a fixed loopback port.
2. Build each with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49517 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-only NEXT_TELEMETRY_DISABLED=1 npm run build`.
3. Set `KSW_PLAYWRIGHT_MODULE` to the already installed Playwright module if not ordinarily resolvable. Run `KSW_PERF_OUTPUT=/tmp/ksw-perf-local.json node scripts/localization.browser.mjs --performance` per build (different output names). No real credentials. `--performance-freshness` on the candidate exercises fixture state transitions; `--navigation-type` checks real fonts and guest/admin menus. `scripts/performance-production.mjs` is a separate, bounded, anonymous document-only probe: don't rerun for routine CI.
4. Focused tests cover membership/lineup eligibility, rating failures, historical match opponents, publication, standings/archive, Gallery/Home selection, analytics and access boundaries. Freshness in the actual built app: change a score, unpublish/republish, deactivate a member, hide/edit a photo, fail and recover a Gallery read. Verify guest denial and delivery of public analytics event types to the loopback fixture, not a hosted endpoint.
5. **Release/rollback:** the authorized release and its guarded rollback are recorded above. Do not redeploy or rerun the entire suite to review this evidence.
