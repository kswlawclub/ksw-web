# Tactical Studio: eleven-a-side pitch markings

[Issue #176](https://github.com/kswlawclub/ksw-web/issues/176) · Tier A Production READY. These are tactical illustrations, not measured field dimensions. All pictures are synthetic 4-3-3 pitch crops from an isolated local build.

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

No new dependency, route, authorization, roster or plan changes. Only the candidate branch opts out of automatic preview. The [#174 release and Owner acceptance](../issue-174/README.md) shipped in the same PR.

## Production verification

[Review PASS](https://github.com/kswlawclub/ksw-web/pull/177#issuecomment-8152568791) · [Owner GO](https://github.com/kswlawclub/ksw-web/pull/177#issuecomment-8152641243) · [Release evidence](https://github.com/kswlawclub/ksw-web/pull/177#issuecomment-8152822515)

Verified merge parents `0fe84b1` and `13ff4be`, identical candidate and merge trees. One Git deployment of `8d784f7` READY on kswlawyersclub.com and ksw-web-rho.vercel.app at 14:03:07 UTC, 28 Dec 2026. Guest smoke 10/10 across both hosts: home GET 200; /lineup-builder GET and HEAD 307 to /member?step=tactical; that sign-in GET 200; /admin GET 307 to /admin/login. Tactical responses retained private, no-store and noindex. No writes or OTP. The designated browser profile was not verifiable during smoke. If needed restore only the previous application at `0fe84b1`.

[Owner UAT PASS · #176 closed](https://github.com/kswlawclub/ksw-web/issues/176#issuecomment-8153225470). The Owner accepted the live appearance. No additional physical-device gesture checks are inferred.
