# Competition readiness · Tier B Production READY

[Approved scope](https://github.com/kswlawclub/ksw-web/issues/189) · [Ranking audit](../issue-184/RULES.md) · [Wider #87 record](https://github.com/kswlawclub/ksw-web/issues/87#issuecomment-8203577653)

Base `2d0524b408a00a578a29c76cfb5caa40db97f547` with the [#188 release handoff](../issue-186-v1-3-1/README.md#production-verification) from `44b770b`. On 30 Dec 2026 [Owner UAT PASS for #184](https://github.com/kswlawclub/ksw-web/issues/184#issuecomment-8203568838) and [#186](https://github.com/kswlawclub/ksw-web/issues/186#issuecomment-8203570414) closed the previous Studio work. The accepted LINE summary remains unchanged. See [Production verification](#production-verification) for the release and pending Owner UAT.

## Read-only competition preflight

On 30 Dec 2026 Bangkok time the published [General edition](https://kswlawyersclub.com/competitions/lawyers-cup-28-general) matched one locked Standard Cup without extra ranks. The aggregate read matched the [prior check](../issue-184/RULES.md#published-edition).

| Check | Observed |
| --- | --- |
| Active teams | 36 across eight groups. A–D have five each and E–H have four each |
| Places | Top two in every group, 16 seeds |
| Schedule | 64 scheduled group matches and 16 knockout slots |
| R16 pairings in schedule order | E1–F2, G1–H2, H1–G2, F1–E2, A1–B2, C1–D2, B1–A2, D1–C2 |
| Existing impact | No results, approved qualification, snapshot entries or bound knockout matches |

The live check read aggregates only. All scores, choices, screenshots and fixture writes below use isolated synthetic data.

## League profile

[Thai 390px](th-390-league.webp) · [One-action picker](th-390-league-picker.webp) · [English 320px](en-320-league.webp) · [Desktop 1440px](en-1440-league.webp)

League uses the [original Studio palette](https://github.com/kswlawclub/ksw-web/blob/f44377b3d3849f3b28e3dd9be703d32c0bb3a042/src/app/lineup-builder/lineup-builder-client.tsx#L590-L650) for the pitch, picker and count key. Under 35 is red, 35–39 yellow, 40–44 white, 45–49 blue and 50+ gold. Unknown age has no band and shows a dash. GK is distinct and excluded. There are no League quotas, assignments or eligibility decisions.

General and League share the selected BE year, initially the current Bangkok year. Cup 28 keeps BE 2570, the existing six groups, limits and short rules. Switch modes after moving a player and selecting an opponent. The lineup, coordinates, controls, formation and available Undo must survive. Select or replace with one row action.

## General edition ranking

Only the exact stored competition slug `lawyers-cup-28-general` activates LCFC clause 4.2 as recorded by the Owner. The public loader and Admin workspace use the league row behind the draw. The guarded action reloads the slug by competition ID and checks revision. A submitted policy or team list cannot select the ranking method. Legacy approval and fixture builders cannot bypass the organizer path for this edition.

| Synthetic case | Observed outcome |
| --- | --- |
| Direct win with worse overall GD | Direct winner first on equal points |
| Draw with different overall GD | Better overall GD first |
| [E1 and E2 at the cutoff](general-group-E.webp) | Each drew the meeting, scored four points and had GD zero. Different goals scored did not decide rank. Both show a dash and await lots |
| [Four teams level](general-group-G.webp) | All four await the organizer. No mini-table, random draw or automatic qualifiers |
| [Admin ruling](general-approval.webp) | Distinct choices required within each tied set, including seed order. Duplicate choices and missing reasons block submission |
| [After approval](general-approved.webp) | E2 holds rank two. The persisted snapshot and R16 bindings agree, including both G seeds |
| Correction | A new unresolved tie requires a ruling. Changing an entrant in a played dependent fixture is blocked |

The [ranking tests](../../../scripts/cup-general.test.mjs) also cover wins, three tied teams with differing GD, unresolved non-qualifiers, incomplete or duplicated meetings, stale revisions, ID mismatch and similar slugs. Public tables expose no decision reason. Display order alone cannot resolve an affected seed.

## Local verification

- 15/15 focused tests across [Studio rules](../../../scripts/studio-rules.test.mjs) and [General ranking](../../../scripts/cup-general.test.mjs). Another 40/40 passed across tactical plans, ratings and access, Cup workspace, archive and competition center regressions.
- [Studio browser checks](../../../scripts/lib/studio-rules.browser.mjs) passed Thai and English at 320, 375, 390 and 1440px. Verified the original RGB values, ages 34/35/39/40/44/45/49/50, five counts, GK, unknowns, one-action picks and replacements, transfers and mode changes. Round markers and hit areas passed 396 cases across 33 formations, three profiles, empty and full boards, at 320 and 1440px. Eight General reference-year checks and 18 control checks also passed.
- The [Standard Cup suite](../../../scripts/standard-cup.test.mjs) used temporary Unix-socket PostgreSQL and a loopback browser fixture. The [General scenario](../../../scripts/standard-cup.browser.mjs) exercised the real Admin action, snapshot and bracket bindings. The legacy run reached the completed 80-match archive with the approved club rank intact. Race, stale-save and played-fixture protections passed.
- Production build with synthetic settings, scoped ESLint, application TypeScript and whitespace checks passed. Full TypeScript reports 35 existing test diagnostics identical byte for byte to the pre-change output (33 TS5097, one TS2345 and one TS2353).

For local reproduction use a clean checkout without hosted environment files. Run the focused Node test files with type stripping. Use the [isolated Cup setup](../../knowledge/STANDARD_CUP.md#reproduction-and-evidence) with `KSW_CUP_BROWSER=1` and `KSW_CUP_GENERAL=1` for this edition. Omit the latter for the legacy browser case. Run the Studio browser runner separately with `--cup-rules`, `--age-reference` and `--controls-only`. No physical-device or hosted UAT is claimed.

## Release boundary

The [Owner Release GO](https://github.com/kswlawclub/ksw-web/pull/190#issuecomment-8204372529) covered the reviewed application tree on the recorded base only. No authority to enter results, rule on ties, approve entrants, or change the database, access rules or sessions. Keep [#189](https://github.com/kswlawclub/ksw-web/issues/189) open for Owner UAT. The wider #87 readiness work stays separate.

## Production verification

[Tier B PASS](https://github.com/kswlawclub/ksw-web/pull/190#issuecomment-8204290469) · [Owner Release GO](https://github.com/kswlawclub/ksw-web/pull/190#issuecomment-8204372529) · [Main merge](https://github.com/kswlawclub/ksw-web/commit/3ef7cd216a0d7472f055c46c8791fe14be6cb8a5) · [Production evidence](https://github.com/kswlawclub/ksw-web/pull/190#issuecomment-8204599011)

On 30 Dec 2026 the [preflight](#read-only-competition-preflight) was repeated before merge and after smoke. Both checks returned the same draw, group quotas and fixtures. All eight R16 source pairs agreed with their bracket nodes. Qualification was pending, with zero scores, snapshot entries, bound nodes or knockout matches. No tournament data changed.

PR #190 merged at 00:18:17 UTC as `3ef7cd216a0d7472f055c46c8791fe14be6cb8a5`. Verified the parent order, base `2d0524b408a00a578a29c76cfb5caa40db97f547` and reviewed head `1ef6bf4195741dd8c6577912095d827de851daab`. The entire Git tree matched the reviewed head. The [candidate results](#local-verification) stand for that tree. GitHub returned no candidate statuses or workflow runs. Vercel reported success on main.

One Git Production deployment from the merge SHA reached READY at 00:19:11 UTC. The [primary and fallback domains](https://github.com/kswlawclub/ksw-web/issues/39#issuecomment-8054917593) both resolved to that deployment. The following HTTP checks passed **7/7 per domain, 14/14 overall** by 00:20:03 UTC.

| Surface | Requests per domain | Observed |
| --- | ---: | --- |
| [General edition](https://kswlawyersclub.com/competitions/lawyers-cup-28-general) | 2 | GET and HEAD returned 200. GET included 36 teams, eight unstarted groups, 36 unapproved rows, 64 group fixtures and 16 unbound knockout slots. All 80 results were empty. The eight R16 pairings matched |
| [Studio](https://kswlawyersclub.com/lineup-builder) as guest | 3 | GET, HEAD and RSC prefetch returned 307 to the same-origin `/member?step=tactical` |
| Tactical member entry | 2 | GET and HEAD returned 200. GET contained the access notice and email form |

The ten Studio and entry responses used private, no-store caching and contained no protected board or preference markers.

**Runtime observation.** All four public detail requests logged `42501` on the generic group query in [the detail loader](../../../src/lib/competition-data.ts). The same error occurred on the same route at 23:54 UTC on 29 Dec under `2d0524b`. That loader was unchanged. The [organizer projection](../../../src/lib/public-competition-center.ts) returned the full draw on both domains. The permission error remained unresolved at release. [Performance V1.1](../issue-84-v1-1/README.md) records the subsequent investigation. No grants were changed.

**Acceptance.** The designated Chrome profile could not be verified. No signed-in or physical-device PASS, OTP request or form submission. [Owner UAT PASS](https://github.com/kswlawclub/ksw-web/issues/189#issuecomment-8204832498) on 30 Dec 2026 closed #189 on `3ef7cd2` after the [release record](https://github.com/kswlawclub/ksw-web/commit/0d7b579fbe4364f3b513af7c971d2cd2d5c600cd) at `0d7b579`. This acceptance adds no independent signed-in smoke or live scores test. Use synthetic fixtures for tie handling. The organizer still needs to clarify multi-team ties.

**Recovery.** First check for intervening results, rulings, approved snapshots and bound or played dependencies. Stop for impact review if present. Restoring the application to `2d0524b` would also restore the previous ranking behavior. Preserve all competition data and the #181 reader and table. No database rollback.
