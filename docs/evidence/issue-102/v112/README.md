# Member Admin V1.1.2: scroll and view-first evidence

[Owner UAT requirements](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7674012686). Local Chromium against a production-mode build and a loopback fixture of 127 fictitious records. No Owner screenshots, live data, hosted member reads or writes.

| Surface | Mobile (Thai, 390 px) | Desktop (English, 1280 px) |
| --- | --- | --- |
| Register: View details, classification and ages | [Mobile register](mobile-register.webp) | [Desktop register](desktop-register.webp) |
| Read-only member profile | [Mobile profile](mobile-profile.webp) | [Desktop profile](desktop-profile.webp) |
| All editor sections expanded, scrolled to end | [Mobile editor](mobile-editor-bottom.webp) | [Desktop editor](desktop-editor-bottom.webp) |

## Reproduction and fix

On the V1.1.1 layout at 1280 x 530, overflow existed but a wheel gesture did not advance the content; a backdrop wheel moved the document from 489 to 1231 px. The expanded form had 718 px of scroll range and the final fields/actions were unreachable. Mobile touch could already move the old form. The correction constrains the dialog itself, gives its middle grid track a real scrollport outside the disabled fieldset, and locks the scrolling document throughout a popup transition. Header and footer remain in view; dismissing restores list position and focus.

## Measured on the candidate

Real Chromium input events, not scripted scroll-to-bottom: wheel (including a separate backdrop wheel attempt) or touch drag. Each entry is the final profile/editor scrollTop in CSS px; each matched its maximum. The background difference was **0 px** in every case. TH and EN had no horizontal overflow; headers, footers and the last content were reachable without overlap.

| Viewport | Input | TH profile / editor | EN profile / editor |
| --- | --- | ---: | ---: |
| 320 x 568 | Touch | 479 / 698 | 479 / 719 |
| 390 x 660 | Touch | 368 / 583 | 368 / 606 |
| 1280 x 530 | Wheel, short desktop | 455 / 725 | 455 / 725 |
| 1440 x 760 at 150% equivalent | Wheel, CSS viewport and device scale emulation | 478 / 748 | 478 / 748 |

- Direct Add: at 390 x 370 with the contact input focused, touch reached the bottom of an expanded editor. Declining discard retained the typed nickname; accepting closed the dialog and unlocked the page. This simulates reduced keyboard space, not a physical phone or OS keyboard.
- View on a filtered second page -> edit -> cancel or save -> refreshed profile -> original register. The browser checked a longer jersey name and updated private detail returned by the fixture, the profile scroll position and focused action, the original row trigger/page offset, and one open dialog. Rating returned to the profile.
- Roles: the general member badge was absent, each special role remained filterable and labeled, and the editable member option remained. Age: three values on all surfaces; selecting a missing birth year showed a dash, a valid year updated the preview. Pure tests also crossed midnight in Bangkok on New Year's Day.
- Focused validation: `node --experimental-strip-types --test scripts/member-register.test.mjs`; five relevant Admin cases from `scripts/member-management.test.mjs`; targeted ESLint; `npm run build`; `git diff --check`.
- Reproduce the browser run with the existing offline harness: supply the local Playwright module via `KSW_PLAYWRIGHT_MODULE`, set `NODE_ENV=production`, and run `node scripts/localization.browser.mjs --member-profile-scroll` after building with the harness's loopback Supabase URL and dummy keys. No Production session is used.
