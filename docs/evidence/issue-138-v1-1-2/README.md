# Tactical Studio V1.1.2 | #138 review

Before: V1.1.1 at `21ae682`. After: this candidate. Local Chromium with synthetic players and opponent only. No Production login, data or physical-device test. [Release baseline](https://github.com/kswlawclub/ksw-web/pull/140#issuecomment-8096826115) · [Unchanged formation mapping](../issue-138-v1-1-1/MAPPING.md).

## Compare

| Scenario | V1.1.1 | V1.1.2 |
| --- | --- | --- |
| Empty XI · 1280 | [Before](before-1280-empty.webp) | [After](after-1280-empty.webp) |
| Move ON · 1280 | [Before](before-1280-move.webp) | [After](after-1280-move.webp) |
| Move ON · 1440 | [Before](before-1440-move.webp) | [After](after-1440-move.webp) |
| Move ON · 768 | [Before](before-768-move.webp) | [After](after-768-move.webp) |
| Move ON · 390 | [Before](before-390-move.webp) | [After](after-390-move.webp) |
| Move ON · 320 | [Before](before-320-move.webp) | [After](after-320-move.webp) |
| Picker · 390 | [Before](before-390-picker.webp) | [After](after-390-picker.webp) |
| Undo + helper · 390 | [Before](before-390-remap.webp) | [After](after-390-remap.webp) |
| Undo + helper · 1280 | [Before](before-1280-remap.webp) | [After](after-1280-remap.webp) |

[Dense 3-6-1 · 320](after-320-dense.webp) · [Swap · 390](after-390-swap.webp) · [Swap · 1440](after-1440-swap.webp) · [Drag · 768](after-768-drag.webp) · [Drag · 1280](after-1280-drag.webp)

## Results

- Move OFF: pick by slot or list, no coordinate drag. Move ON: same picker, including the existing touch actions for an occupied slot. The desktop list remains enabled. ON list search, pick, replace, swap, move to a gap and clear one slot left coordinates and the switch unchanged.
- Native mouse at 6 CSS px opened selection; 7 px moved only the pressed slot. Touch/mouse jitter (4 by 3 px) preserved the plan and undo. An off-centre grab tracked the pointer delta within 1 px. Intentional drag, bounds, release outside, no ghost picker and immediate next tap passed. Tested touch cancellation, mouse capture loss, window blur, secondary button, mismatched pointer events, switch and formation interruption.
- Enter/Space opened selection, arrow keys nudged while ON. Opening and cancelling a picker kept undo; editing retired it. Undo restored the XI and coordinates. Existing rating actions, rating read failure, guide, focus, scrolling, clear confirmation and reset passed. Guest and rejected sessions denied before roster access; linked member and admin allowed (local fixtures).
- Empty list number before: `#bdd4df` on `#f4d58a` (1.08:1), with additional row dimming in Move mode. After: computed `#0b2135` on solid `#f4d58a` (11.48:1), weight 700, tabular, equal widths and undimmed ancestors. Verified 1–11 in empty and populated lists, both switch states, hover and keyboard focus. Also checked pitch badges, picker heading and swap numbers. Shirt numbers retain the # prefix.
- TH, EN, zh-Hans. Workspace and geometry: 320×740, 390×844, 768×1024, 1100×530, 1280×720 and 1440×900. Same starting pitch bounds as baseline, no horizontal overflow, at least 44 px marker targets. All 33 formations empty and filled at 320 and 1280. Additional touch, mouse and hybrid checks. The short viewport uses normal page scrolling.
- 25/25 focused tests including 6,534 remap cases passed, plus [browser checks](../../../scripts/lineup-football-rating.browser.mjs), scoped ESLint, local production build and diff check. No change to route guards, data access or the plan reducer.

## Reproduce locally

Use the existing isolated harness and fixture-only environment. For the comparison use the V1.1.1 application build with the candidate harness and `--before`, then the candidate build without that flag. Set `KSW_QA_OUTPUT` only when capturing images. Use the existing local Playwright installation.

```sh
node --experimental-strip-types --test scripts/lineup-football-rating.test.mjs scripts/localization.test.mjs scripts/member-access/boundaries.test.mjs scripts/tactical-plan.test.mjs
node_modules/.bin/eslint src/app/lineup-builder/lineup-builder-client.tsx scripts/lineup-football-rating.browser.mjs
env NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49517 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-only SUPABASE_SERVICE_ROLE_KEY=fixture-only NEXT_TELEMETRY_DISABLED=1 npm run build
NODE_ENV=production node --experimental-strip-types scripts/lineup-football-rating.browser.mjs
```
