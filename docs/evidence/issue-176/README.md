# Tactical Studio: eleven-a-side pitch markings

[Issue #176](https://github.com/kswlawclub/ksw-web/issues/176) · Tier A candidate on `0fe84b1`. These are tactical illustrations, not measured field dimensions. All pictures are synthetic 4-3-3 pitch crops from an isolated local build.

| Viewport and zones | Before | After |
| --- | --- | --- |
| 390 × 844 · ON | ![Before 390 × 844 · ON](before-390-on.webp) | ![After 390 × 844 · ON](after-390-on.webp) |
| 390 × 844 · OFF | ![Before 390 × 844 · OFF](before-390-off.webp) | ![After 390 × 844 · OFF](after-390-off.webp) |
| 1440 × 900 · ON | ![Before 1440 × 900 · ON](before-1440-on.webp) | ![After 1440 × 900 · ON](after-1440-on.webp) |
| 1440 × 900 · OFF | ![Before 1440 × 900 · OFF](before-1440-off.webp) | ![After 1440 × 900 · OFF](after-1440-off.webp) |

## Focused checks

- The [pitch overlay](../../../src/app/lineup-builder/lineup-builder-client.tsx) uses the same inset as the prior lines. Both goal lines meet mirrored, straight-sided boxes. Penalty arcs are separate from the boxes. Lines are hidden from assistive technology and ignore pointer input beneath the markers.
- Compared the field size and all 11 button rectangles relative to the field: identical before/after at both sizes and with zones ON/OFF. No horizontal overflow. Switching to 4-4-2 changed the layout and retained 11 markers.
- [Browser fixture](../../../scripts/lineup-football-rating.browser.mjs): use the candidate runner with `--pitch-only --before` on the baseline build and `--pitch-only` on the candidate. Set `KSW_QA_OUTPUT` outside the checkout. `--gestures-only` passed on Chromium touch emulation (320, 768, 1440) and mouse (1280): tap, small movement, drag, cancel, next tap, picker and Undo. Not physical-device UAT.
- Tactical plan and lineup rating tests 15/15, including 33 formation definitions and transitions. Scoped ESLint, Next production build with loopback fixtures and whitespace checks passed.

No new dependency, route, authorization, roster or plan changes. Only the candidate branch opts out of automatic preview. No live writes or release; wait for separate Owner Release GO. The [#174 release and Owner acceptance](../issue-174/README.md) travel in this PR.
