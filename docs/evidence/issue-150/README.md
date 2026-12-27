# Tactical Studio: mobile position drag (#150)

Tier B, review candidate based on [main c342ab0](https://github.com/kswlawclub/ksw-web/commit/c342ab01079e78e0d009392b1f2ca7a005124a55). Local production build, isolated synthetic roster and opponents only. No live session, member data or writes.

## Reproduction

The switch toggled correctly and the movable marker already computed to `touch-action: none`. A normal Chromium touch drag worked. Releasing pointer capture during the first 5 CSS px on the baseline ended the press via `lostpointercapture`. Pointer events then hit other elements while `touchmove` still targeted the original child. A requested (+36, -42) drag moved the empty slot (0, 0). The same failure reproduced with a selected player's image. Capture loss was deliberately induced; the trigger on the reporting phone is not known.

Touch now owns a press by its original contact ID when touch events arrive. Pointer events cannot apply the same movement again. Pointer-only input still works; mouse and pen keep explicit capture. WebKit's emulated tap also produced touch pointerdown followed by a mouse-labelled click: the press takes precedence for player actions, not the compatibility click. Keyboard activation stays separate.

## Local results

[Fixture runner](../../../scripts/lineup-football-rating.browser.mjs), using the existing loopback build fixture and Playwright. Run one flag at a time. Deltas are pitch-relative CSS px, rounded to two decimals; expected (+36, -42) empty and (-76, +54) occupied. The other ten slots stayed fixed.

| --mobile-drag | Empty | Occupied | Input |
| --- | ---: | ---: | --- |
| Chromium 390 x 844 | +36.13, -42.03 | -75.92, +53.97 | CDP touch with forced capture loss |
| Chromium 768 x 1024 | +36.00, -41.88 | -76.00, +54.16 | CDP touch with forced capture loss |
| WebKit 390 x 844 | +36.13, -42.03 | -75.92, +53.97 | Synthetic touch-event drag and Playwright taps |

| Occupied slot 6 before drag | Same slot after drag |
| --- | --- |
| ![Start, synthetic player above halfway](start.webp) | ![End, same player left of centre](end.webp) |

- Mobile: no page movement during drag, no unintended picker/actions, next tap works, actions available ON and OFF. Chromium also checked movement before lift, 7 px, pitch bounds and page scrolling away from markers.
- `--gestures-only`: 320, 768, 1280, 1440; touch jitter, cancellation, subsequent tap, undo, mouse, keyboard, blur, lost mouse capture, list transfers and swaps.
- `--ratings-only`: touch, mouse and hybrid, changing/removing a player and unavailable ratings. `--opponents-only`: six viewports, search, dismissal and preserved plan.
- `tactical-plan.test.mjs` and `lineup-football-rating.test.mjs`: 15/15. Targeted ESLint and Next production build passed.

## Review gate

No physical iPhone, LINE webview or Production test claimed. On the reporting device, check OFF selection, enable Move Positions, drag an empty slot and a player, lift, tap again for actions, then scroll from bare turf. Review and separate release authorization required. Application-only recovery: revert the candidate to the baseline above. No data migration or changes to access, dependencies or configuration.
