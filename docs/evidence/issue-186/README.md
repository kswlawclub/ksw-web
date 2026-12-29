# Tactical Studio V1.3 · Tier B candidate

[Owner-approved scope](https://github.com/kswlawclub/ksw-web/issues/186) · [Prior release](https://github.com/kswlawclub/ksw-web/pull/185#issuecomment-8182819748) · [Partial Owner UAT](https://github.com/kswlawclub/ksw-web/issues/184#issuecomment-8183119002)

The Owner accepted the formal LINE report. Studio acceptance remains open. This candidate adds a local pre-match planner using the General division rules supplied in #186 from the LCFC circular of 15 Dec 2569, clauses 2.7–2.8. The base is `ecfe6f1` with the #185 release record from `9b56524`. No data or access changes.

## Synthetic review

These local captures use fictional players and an isolated browser. The club crest stands in for one player photo.

| Review surface | What to verify |
| --- | --- |
| [General](th-390-general.webp) and [Cup 28](th-390-cup.webp) · Thai, 390px | Same moved XI, opponent, formation and view switches. General shows the chosen BE 2568. Cup locks BE 2570. The same player goes from age 22 to 24 and counts in B1. |
| [Empty 3-6-1](th-390-empty.webp) | Round slots, tactical numbers, missing GK, ten open places and a shortage of two in B6. |
| [Dense 3-6-1](en-320-3-6-1.webp) and [desktop XI](en-1440-cup.webp) | Check numbers, B1–B6 labels, circular borders and the separate GK. A keeper without a known age is allowed. |
| [Replacement filter](th-390-cover.webp) and [overage preview](th-390-warning.webp) | Two available players can cover B2. Assigning the 55-year-old to B2 keeps the XI within age quotas. Selecting B1 instead would exceed its cap by one. |
| [Rules key](th-390-rules.webp) | Check the return guidance, wristband labels and limits of pre-match planning. |

## Rules and state

| Assigned group | Age | Concurrent outfield places | Wristband | Return after substitution |
| --- | --- | --- | --- | --- |
| B1 | ≤29 | Maximum 1 | White | No |
| B2 | 30–34 | Maximum 1 | Blue | No |
| B3 | 35–39 | Maximum 2 | Yellow | No |
| B4 | 40–44 | Maximum 2 | Red | Rolling |
| B5 | 45–49 | Maximum 2 | Green | Rolling |
| B6 | 50+ | Minimum 2 | None | Rolling |
| GK | Any | One separate slot | Exempt from outfield quotas | GK only |

- In the [rule model](../../../src/app/lineup-builder/studio-rules.ts), Cup age equals 2570 minus a valid registered BE birth year. The first band includes under-25 players. Each outfielder counts once. Unknowns stay unresolved. Only a full XI with a keeper, ten resolved outfielders and all limits met receives the age-only success message.
- In the [picker](../../../src/app/lineup-builder/cup-planner.tsx), All players defaults new choices to their natural group. Selecting a younger group explicitly is allowed. Filtering for a particular group shows only unselected players who can cover it. Check the proposed group and quota preview before confirming. A move or swap keeps existing outfield choices. The planner permits incomplete and over-quota drafts.
- Assignments follow player identity through drag, remapping, formation Undo and changes of viewing mode. Removing, replacing or moving a player into goal clears their choice, including when editing in General. Leaving goal starts at the natural group. Clear removes every override. Reload discards the local plan and starts in General.
- In an actual match an older substitute who takes a younger group stays in it for that match and returns to the natural group next match. The board does not verify match history, reentry, referee clearance, licensing or professional and representative player limits.

## Verification

- **26/26 focused tests passed** across [age quotas and assignments](../../../scripts/studio-rules.test.mjs), [formation history](../../../scripts/tactical-plan.test.mjs) and [protected roster and ratings](../../../scripts/lineup-football-rating.test.mjs). Includes all age boundaries, every cap, zero through three or more B6 players, direction of assignment, duplicate protection, GK changes and removal.
- [Cup browser checks](../../../scripts/lib/studio-rules.browser.mjs) passed Thai and English at 320, 375, 390 and 1440px. Verified preview before confirmation, moving versus replacing, return guidance, actual marker colors and text, keyboard, touch, drag, remap, Undo, GK transitions and reload. The 390 and 1440px English cases also remove, reselect, clear and pick an unknown age.
- 33 shapes × two modes × empty and filled × 320 and 1440px yielded 264 layout checks. All 11 markers stayed round with no tail and at least 44 × 44px hit areas. The [existing browser suite](../../../scripts/lineup-football-rating.browser.mjs) also checked General reference years, picker and opponent isolation, guest denial, rating failure, gesture cancellation, pitch geometry, six workspace sizes and controls in 18 size and language combinations.
- Early checks caught a 47px desktop scroll when opening the guide and a missing accessible XI label. The compact header restored the original guide position and keeps the XI label available. The narrow quota display now keeps each count and limit together.
- Production build with synthetic configuration, application-only TypeScript, scoped ESLint and whitespace checks passed. Full repository TypeScript still reports 35 pre-existing test diagnostics, byte-identical to the base output (33 TS5097, one TS2345 and one TS2353). No changes to compiler settings or unrelated tests.

### Reproduction and release boundary

Use an environment-file-free checkout with synthetic loopback configuration as in the existing runner. Run the three test files above with Node's TypeScript stripping and test runner. After a local production build, run the browser suite separately with `--cup-rules`, `--workspace-only`, `--ratings-only`, `--age-reference`, `--controls-only`, `--pitch-only` and `--opponents-only`. Point `KSW_QA_OUTPUT` outside the checkout for screenshots. No real session, physical device or hosted acceptance was used.

Review the exact PR head. No merge or deployment under this order. Any subsequent release requires separate Owner GO. Application recovery would restore `ecfe6f1` with the existing #181 preference reader and table. The ranking audit remains **NOT PASS** and separate. No changes to competition settings, qualification, results, LINE or Activity behavior.
