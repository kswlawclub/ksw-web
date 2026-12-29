# Tactical Studio V1.3.1 · Tier B review

[Owner UAT and corrective scope](https://github.com/kswlawclub/ksw-web/issues/186#issuecomment-8184545488) · [V1.3 release record](../issue-186/README.md#production-verification) · [Implementation](../../knowledge/SYSTEM_INDEX.md#tactical-studio-v131)

The Owner rated V1.3 usability **NOT PASS**. This correction starts from Production `5f52e5f` and carries the release handoff `b340531`. The exact candidate is recorded on the [#186 review thread](https://github.com/kswlawclub/ksw-web/issues/186). Release and acceptance are pending.

## Picker comparison

Both Cup captures use the same synthetic roster and empty centre-back slot at the top of the list. The V1.2 captures use the earlier synthetic GK example to compare row density. Counts below include only completely visible rows before scrolling.

| Viewport | V1.2 reference | V1.3 before | V1.3.1 candidate |
| --- | --- | --- | --- |
| Thai 390 × 844 | [8 rows](../issue-184/after-th-390-picker.webp) | [2 rows](th-390-before.webp) | [8 rows](th-390-after.webp) |
| English 1440 × 900 | [9 rows](../issue-184/after-en-1440-picker.webp) | [2 rows](en-1440-before.webp) | [9 rows](en-1440-after.webp) |

[Full XI at 390px](th-390-cup.webp) · [Full XI at 320px](en-320-cup.webp) · [Expanded short rules](th-390-rules.webp)

1. Open an empty position. Tap or click one available row to select. Reopen an occupied position and choose another available row once to replace. Search, move, swap, clear and rating actions retain their V1.2 behavior.
2. In Cup, replace a 30–34 outfielder with a third 50+ player. The totals change from 1/1/2/2/2/2 to 1/0/2/2/2/3. Moving that player into goal takes them out of the counts. An unknown age moving out of goal shows a dash and adds one unknown.
3. Change the General year, move a marker and switch modes. Check the same XI, coordinates, opponent and switches. Cup uses BE 2570. Returning to General restores its year. Change formation and Undo. Reload starts a fresh plan.

## Sporting reference

The [official age, wristband and return table](../issue-186/README.md#rules-and-state) records LCFC clauses 2.7–2.8 supplied in #186. Only the table and sporting rules carry forward. The V1.3 assignment workflow is historical. Cup counts each outfielder once at calendar age. The first five maxima are 1/1/2/2/2. Age 50+ has a minimum of two and no maximum. The neutral 50+ outline represents no wristband. GK can be any age.

The coach decides whether an older player covers a younger band. That assignment lasts for the match. Return rules follow the assigned band. Under 40 cannot return after leaving, 40+ may rotate, and a goalkeeper may return only in goal. Studio never records or infers these choices. Counts cannot establish eligibility.

## Local verification

- **24/24** across [natural ages and counts](../../../scripts/studio-rules.test.mjs), [formation and Undo](../../../scripts/tactical-plan.test.mjs) and [access and ratings](../../../scripts/lineup-football-rating.test.mjs). Covered all boundaries, invalid ages, duplicates, each upper limit exceeded, 0/1/2/3/4/10 aged 50+, GK and unknowns.
- [Cup checks](../../../scripts/lib/studio-rules.browser.mjs) passed in Thai and English at 320, 375, 390 and 1440px. Checked one-action selection and replacement, search, transfer, color values, actual ages, no verdicts, disclosure, clear, drag, mode changes and reload. All 33 formations × two modes × empty and filled × 320 and 1440px passed 264 layout checks with round, tailless markers and hit areas of at least 44 × 44px.
- [Existing browser checks](../../../scripts/lineup-football-rating.browser.mjs) passed for access, rating interactions and failure, picker, gestures, workspace, General reference year, controls, pitch and opponent. The picker function matches V1.2 apart from its Cup color attribute.
- Next production build with synthetic settings, application TypeScript, scoped ESLint and diff checks passed. Full repository TypeScript still reports 35 pre-existing test diagnostics, identical byte for byte to the baseline (33 TS5097, one TS2345 and one TS2353).
- To reproduce locally, run the three focused test files with Node type stripping. Use the browser runner after an isolated production build with synthetic loopback configuration, first with no flag, then separately with `--cup-rules`, `--age-reference`, `--controls-only`, `--pitch-only` and `--opponents-only`. For the before images, run the candidate Cup harness against the V1.3 build with `--cup-rules --before`. Keep screenshot output outside the checkout.

Only local fixtures and emulated viewports were used. No hosted or physical-device acceptance. No schema, data, access, LINE, Activity or ranking changes. A future release requires separate authority. If recovery is needed after release, restore the application to `5f52e5f` and retain the #181 reader and table.
