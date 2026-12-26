# Tactical Studio V1.1: local review

[Issue #138](https://github.com/kswlawclub/ksw-web/issues/138) · Tier B · **Review only**. Before: application at `e5a40e9`. After: this candidate. Same synthetic lineup, opponent and Thai UI. No member records, remote sessions or live writes. These are isolated Chromium viewports, not physical-device or Production checks.

## Mobile 390 x 844

State | Before | After
--- | --- | ---
11 players | ![before 390 populated](before-390-populated.webp) | ![after 390 populated](after-390-populated.webp)
Empty | ![before 390 empty](before-390-empty.webp) | ![after 390 empty](after-390-empty.webp)
Select GK | ![before 390 picker](before-390-picker.webp) | ![after 390 picker](after-390-picker.webp)

[Search](after-390-search.webp) · [Move mode](after-390-move.webp) · [Formation guide](after-390-guide.webp) · [Change formation](after-390-confirm.webp) · [Clear lineup](after-390-clear.webp) · [Tools: zones off](after-390-tools.webp)

## Desktop 1280 x 720

State | Before | After
--- | --- | ---
11 players | ![before 1280 populated](before-1280-populated.webp) | ![after 1280 populated](after-1280-populated.webp)
Empty | ![before 1280 empty](before-1280-empty.webp) | ![after 1280 empty](after-1280-empty.webp)
Select GK | ![before 1280 picker](before-1280-picker.webp) | ![after 1280 picker](after-1280-picker.webp)

[Search](after-1280-search.webp) · [Move mode](after-1280-move.webp) · [Formation guide](after-1280-guide.webp) · [Change formation](after-1280-confirm.webp) · [Clear lineup](after-1280-clear.webp)

## Workspace checks

Viewport | 11 players | Pitch in CSS px (before to after, rounded)
--- | --- | ---
320 x 740 | [Before](before-320-populated.webp) / [After](after-320-populated.webp) | 283 x 378, unchanged; bottom now at 728
390 x 844 | [Before](before-390-populated.webp) / [After](after-390-populated.webp) | 353 x 471, unchanged
768 x 1024 | [Before](before-768-populated.webp) / [After](after-768-populated.webp) | 560 x 747 to 520 x 693; bottom now at 991
1280 x 720 | [Before](before-1280-populated.webp) / [After](after-1280-populated.webp) | 455 x 607, unchanged
1440 x 900 | [Before](before-1440-populated.webp) / [After](after-1440-populated.webp) | 590 x 786, unchanged

The filled 4-3-3 kept all 11 marker targets at least 44 x 44 px, inside the proportional pitch. No horizontal page overflow. The pitch fits the five viewports above. At 1100 x 530 the page scrolls vertically instead of clipping the field. At 320 x 450 the picker search and last result remain reachable with reduced height.

## Focused checks

- [Local browser fixture](../../../scripts/lineup-football-rating.browser.mjs): guest and denied sessions redirected before roster access. Mock linked-member and Admin sessions received the protected page. All four responses used no-store. No change to permission checks or data queries.
- TH / EN / zh-Hans: choose adjacent CB slots independently, replace from the desktop list, filter displayed names or shirt numbers, clear, recover from no match, reject a duplicate, restore focus to the opener. Touch, mouse, keyboard, tablet input switching and mobile sheet exercised.
- Select all 33 formations on empty plans at 320 and 1280. Check progress, zone switch and overlay, age legend, guide scroll and focus, bounded movement and disabled picking. Cancel protects the plan. Confirm a formation change to reset the plan; clear retains positions, reset retains players, changing opponent retains both.
- Player and GK ratings, role guide, no rating and simulated rating-read failure: selection stays available. No new eligibility, sorting or rating logic.
- 19 focused tests passed (lineup ratings, localization, member access boundaries); scoped ESLint and production build passed with loopback fixtures.

To reproduce locally, use a fixture-only build and the browser script with Playwright available. `KSW_QA_OUTPUT` is optional; omit it to verify without writing images. Only use `--before` against the baseline build for comparison captures.
