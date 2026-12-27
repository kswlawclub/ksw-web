# Tactical Studio: compact controls (#152)

Review only, based on [c5a1165](https://github.com/kswlawclub/ksw-web/commit/c5a11658b145cba0db6edfbcb9dd96d30128efed). Local production build with synthetic fixtures, no real account or data. The layout uses the existing controls, handlers and translated strings.

| 390 px: initial | Zones off, Undo available | Tools |
| --- | --- | --- |
| ![Move off and Zones on](default-390-th.webp) | ![Move on, Zones off, Reset and Undo visible](controls-390-th.webp) | ![Age legend and Clear Players only](tools-390-th.webp) |

More screens: 320 [TH](controls-320-th.webp) / [EN](controls-320-en.webp), 768 [TH](controls-768-th.webp) / [ZH](controls-768-zh-Hans.webp), [1280](controls-1280-th.webp), [1440](controls-1440-th.webp).

## Layout and behavior

[Browser runner](../../../scripts/lineup-football-rating.browser.mjs) with the existing loopback fixture. Run each flag separately; set `KSW_QA_OUTPUT` for screenshots with `--controls-only`.

- **Controls:** 18/18 combinations (320, 390, 640, 768, 1280, 1440 in TH/EN/ZH). Primary controls at least 44 x 44 CSS px; no overlap or horizontal overflow. Default Move OFF, Zones ON. Both switches, Reset and contextual Undo are reachable without Tools. On mobile, Clear is only in Tools and disabled for an empty lineup.
- **Workspace:** `--workspace-only` passed at 320, 390, 768, 1100, 1280 and 1440. With a full XI, move a player, change formation, select an opponent and toggle Zones. Undo restores the original shape and custom coordinates. Reset then restores default coordinates without changing the XI, opponent, formation, Move or Zones. Clear still requires confirmation; cancel preserves the XI and confirm removes it without resetting positions. Also checked the age legend, guide, picker and keyboard.
- **Touch:** `--mobile-drag` passed on Chromium 390/768 with forced capture loss and WebKit 390 with touch-event replay and browser taps. Empty and occupied markers, follow-up tap, rating actions and outside scrolling covered across the suite. No physical-device UAT claimed for this candidate.
- **Opponent:** `--opponents-only` passed at six sizes, including preservation of switches, player assignments, custom positions and Undo. Synthetic access checks passed.
- **Other:** 15/15 targeted tactical plan and lineup rating tests, targeted ESLint and Next build passed.

No API, dependency, configuration, data or authorization changes. Recovery is application-only to `c5a1165`. No release without separate approval.
