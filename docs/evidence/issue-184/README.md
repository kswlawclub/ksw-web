# Tactical Studio V1.2 · Tier B review

[Issue #184](https://github.com/kswlawclub/ksw-web/issues/184) · [General Lawyers Cup 28 audit and ranking discrepancy](RULES.md) · [Prior Owner acceptance of #181](https://github.com/kswlawclub/ksw-web/issues/181#issuecomment-8171622808)

## Synthetic comparison

Same synthetic roster on the pre-change application at `f44377b` and the candidate, using local Chromium with external traffic blocked. The setup uses the current Bangkok year, BE 2569 at capture.

| View | Before | After |
| --- | --- | --- |
| Thai pitch, 390 × 844 | [Age colors](before-th-390-pitch.webp) | [Neutral XI](after-th-390-pitch.webp) |
| Thai player picker | [Age bands](before-th-390-picker.webp) | [Numeric ages](after-th-390-picker.webp) |
| English pitch, 1440 × 900 | [Age colors](before-en-1440-pitch.webp) | [Neutral XI](after-en-1440-pitch.webp) |
| English player picker | [Age bands](before-en-1440-picker.webp) | [Numeric ages](after-en-1440-picker.webp) |
| Formal LINE, synthetic text | [Five markers](line-before.txt) | [Plain headings](line-after.txt) |

[BE 2569](after-th-390-pitch.webp) → [BE 2570](after-th-390-next-year.webp) keeps the same players and positions. Keeper changes from 42 to 43 and River from 34 to 35. Unknown ages stay unassigned. The [six-player row](after-320-dense.webp) and [six-line diamond](after-320-diamond.webp) show how the 320px layout preserves numbers, ages and goalkeeper identification.

## Checks

- 52/52 focused tests across [tactical plans](../../../scripts/tactical-plan.test.mjs), [Studio loading and ratings](../../../scripts/lineup-football-rating.test.mjs), [activities](../../../scripts/member-access/activities.test.mjs) and [member handling](../../../scripts/member-management.test.mjs). Bangkok rollover, birth years 2527 and 2535, zero, missing, invalid, future and pre-birth references covered.
- [Browser runner](../../../scripts/lineup-football-rating.browser.mjs) with `--age-reference` passed Thai and English at 320, 375, 390 and 1440px. Checked age order, search by shirt and name, markers, status, tooltips, accessible descriptions, moved XI, opponent, switches, formation change, Undo and reset on reload. Player selection and age reference remain independent.
- Guest denial, rating failure, touch and mouse, drag cancellation, search, swap, focus, opponent and pitch regressions passed. The first desktop layout run exposed a 66px scroll when centering the guide opener. Placing the year beside formation restored the pitch position. The unchanged geometry check then passed. Workspace checks cover six sizes including the short desktop. All 33 formations were checked empty and filled at 320 and 1280px, with additional checks for label and badge fit. The separate controls run covered 18 viewport and language combinations.
- [Formal summary](../../../src/lib/activities.ts) compared against the previous implementation for open, edited, closed and canceled events. In all eight combinations across ordinary and formal, invitations matched, ordinary text matched, and only the five heading prefixes changed in formal text. Exact text tests cover order, zero groups, counts, review, numbering, timestamps and link. The web list and group assignments remain unchanged.
- Production build with synthetic configuration, application-only TypeScript check, scoped ESLint with zero warnings and diff checks passed. Whole-repository `tsc --noEmit --incremental false` returned the same 35 test-file diagnostics as `f44377b` byte for byte. These comprise 33 TS5097 diagnostics plus one TS2345 and one TS2353. No compiler configuration or unrelated tests changed.

## Reproduction and gate

Use an environment-file-free checkout with a synthetic loopback build and the existing isolated Studio runner. On the original build run the candidate harness with `--age-reference --before`. On the new build run `--age-reference`, the standard suite, `--layout-only` for the workspace subset, `--controls-only`, `--opponents-only` and `--pitch-only` as applicable. Set `KSW_QA_OUTPUT` outside the checkout for local evidence. No real account, LINE send, physical-device UAT or hosted sign-in.

Review the exact candidate SHA recorded in the PR. No release under this development order. After any future authorized release, recovery for these changes is application-only to `f44377b`. Keep the #181 preference reader and table intact.
