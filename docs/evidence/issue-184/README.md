# Tactical Studio V1.2 · Tier B Production READY

[Issue #184](https://github.com/kswlawclub/ksw-web/issues/184) · [General Lawyers Cup 28 audit and ranking discrepancy](RULES.md) · [Prior Owner acceptance of #181](https://github.com/kswlawclub/ksw-web/issues/181#issuecomment-8171622808)

[Owner UAT PASS for #184](https://github.com/kswlawclub/ksw-web/issues/184#issuecomment-8203568838) and [#186](https://github.com/kswlawclub/ksw-web/issues/186#issuecomment-8203570414). Both closed on 30 Dec 2026. LINE remains accepted. [Ranking follow-up](../issue-189/README.md).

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

## Local reproduction

Use an environment-file-free checkout with a synthetic loopback build and the existing isolated Studio runner. On the original build run the candidate harness with `--age-reference --before`. On the new build run `--age-reference`, the standard suite, `--layout-only` for the workspace subset, `--controls-only`, `--opponents-only` and `--pitch-only` as applicable. Set `KSW_QA_OUTPUT` outside the checkout for local evidence. No real account, LINE send, physical-device UAT or hosted sign-in.

## Production verification

[Tier B PASS](https://github.com/kswlawclub/ksw-web/pull/185#issuecomment-8182571736) · [Owner Release GO](https://github.com/kswlawclub/ksw-web/pull/185#issuecomment-8182646535) · [Production evidence](https://github.com/kswlawclub/ksw-web/pull/185#issuecomment-8182819748) · [Main merge](https://github.com/kswlawclub/ksw-web/commit/ecfe6f1aa0ed54b716a27815c6f0d12989606012)

PR #185 merged reviewed `667dd701c50cbf4bd7ef21f200afa9c39faa643a` onto `f44377b` as `ecfe6f1aa0ed54b716a27815c6f0d12989606012` on 29 Dec 2026. Both parents and the identical tree were verified. A single Git Production deployment reached READY at 10:41:06 UTC. The canonical and fallback domains both resolved to that deployment and main SHA.

Guest smoke passed 12/12 per domain, 24/24 total, at 10:42 UTC. Checked exact redirect destinations and private, no-store caching on Studio, member entry, Hub and Activity routes.

| Guest request | Observed on both domains | Checks per domain |
| --- | --- | ---: |
| Studio GET, HEAD and RSC prefetch | 307 to the tactical member entry | 3 |
| Tactical member entry GET and HEAD | 200 with the email form on GET | 2 |
| Activity Admin and command endpoint, GET and HEAD each | 307 to Admin login on GET, 403 on HEAD | 4 |
| Admin login GET | 200 with the password form | 1 |
| Member Hub and Member Register GET | 307 to Hub entry and Admin login respectively | 2 |

**[Partial Owner UAT](https://github.com/kswlawclub/ksw-web/issues/184#issuecomment-8183119002).** Guest checks establish route protection only. The designated profile could not be verified during release smoke. The Owner subsequently accepted the formal summary. Studio remains open with competition-specific planning tracked on [#186](https://github.com/kswlawclub/ksw-web/issues/186). No live edits, OTP requests or LINE sends. The [ranking audit](RULES.md) remains **NOT PASS** and outside this release.

**Recovery.** Restore only the application to `f44377b` if needed. Keep the #181 preference reader and table intact. No database changes accompanied this release.
