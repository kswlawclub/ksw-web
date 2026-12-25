# Dialog scroll reliability · #132

Synthetic only. No hosted data, sessions, Owner captures, or real uploads. The visible example amounts and PRIVATE_NOTE string come from the local Finance fixture. Baseline application: `491b1af`. Measured CSS pixels, not screenshot pixels.

## Defects reproduced

| Surface | Before | After |
| --- | --- | --- |
| Sponsor Add and Edit, selected SVG, 1280×650 | [Outer dialog moved](sponsor-1280-before.webp), middle stuck at 0/143, header lost; order/active ended at y610 below footer start y483. | [Wheel 143/143](sponsor-1280-after.webp), header stays visible, order/active end y549 before footer y565. |
| Same form, 320×568 | [Already reachable](sponsor-320-before.webp), touch 196/196. | [Preserved](sponsor-320-after.webp), 196/196, y491 before y507. |
| Finance edit and income, 1280×650 | [Edit](finance-edit-1280-before.webp): 0/303, reason 289px past the visible area. Income attachment 130px past. | [Edit](finance-edit-1280-after.webp): 302/303 within rounding, 13px clear. Income 144/144, 14px clear. |
| Gallery portrait and long caption, 320×568 | [Top close control clipped and caption 18px beyond viewport](gallery-320-before.webp). | [Pinned close and complete caption](gallery-320-after.webp), touch 104/104 with 16px clearance. |
| League recent form, synthetic long team and venue names, bottom anchor | [Panel extended 16px below screen](league-320-before.webp) on both short viewports. | [Entire panel in view](league-320-after.webp), 8px bottom margin, minimum translation only when needed; long text wraps inside bounded content. |

## Coverage

Isolated Chromium. Short pair: 320×568 touch and 1280×650 wheel. Fixed surfaces also checked at 390×844 and 1440×768. Sponsor, Finance and Gallery at 960×512 CSS (zoom-equivalent). Last item measured against the scroll frame, without assigning scrollTop; page offset compared before and after the gesture. The league, correction, template and reschedule checks used isolated real JSX with compiled application CSS and synthetic props, not live competition operations.

| Inventory | Outcome |
| --- | --- |
| Sponsor Add/Edit | FIX. Short pair above. Both modes at 1440×768: 25/25; zoom-equivalent: 281/281. Name, tier, URLs, long mixed-language logo name, invalid file then preview, order, active, Tab, Escape keep/discard, draft and preview, opener focus and original list offset. Separate local fixture exercises TH/EN saves, retry, delete/cancel and upload errors. |
| Finance editor (shared entry and correction shell) | FIX. Touch at 320: edit 439/439, income 280/281. Tab from reason to confirmation. Existing local retry and access tests passed. No ledger/action changes. |
| Public Gallery | FIX. Close stays visible, touch/wheel, Tab, Home/End, Escape and focus return. |
| Public league form | FIX. Four viewport sizes using a bottom-edge trigger and wrapped venue. No standings changes. |
| Admin menu, Members profile, expanded editor, rating and access | PASS. Drawer fits; mobile profile 19px scroll, expanded editor 698px, rating 377px, access action visible. Desktop editor 605px and rating 161px. |
| Teams profile/editor; competition profile and registration drawer | PASS. Team controls fit, competition details scroll 85px on mobile; expanded editor 1874px mobile and 1832px desktop to submit. |
| Match reschedule, result correction, knockout template change | PASS. Extra choices, conflicts, errors and winner-impact warning; reschedule 432px/132px, correction 156/157px mobile, template confirmation fits with warning. |
| Home album and announcement; competition/team shares | PASS. Album 113px mobile. Long event name, single CTA activation, no second display that day, last button and correct share destinations on short pair. |
| Public Team rating and Tactical Studio | PASS. Rating fits. Formation guide 311px/236px; mobile-only settings, 28-player picker (1487px) and nested rating reachable. |
| Other controls | N/A: inline Admin Gallery, registration/CSV, match/score forms and expandable site navigation are not custom modal forms. Native confirmations, system file/select/share pickers, language menu, toasts and inline filters are not modal scroll hosts. |

At 390px width the simulated visual viewport was reduced to 348px height and panned 44px. Sponsor Add/Edit ended at y315 above footer y331; Finance edit scrolled 637/637. In a separate compiled-CSS check, emulated safe areas of 30px top and 34px bottom produced matching header/footer padding in both editors. Wheel covers the trackpad scroll path; this is not physical trackpad, keyboard or iOS testing.

## Focused checks

Use the existing isolated fixture build (loopback only), not hosted environment variables. Run the browser suites serially; they share a local fixture port.

- `scripts/localization.browser.mjs --sponsor-admin --dialog-scroll` and the existing `--sponsor-admin` suite
- `scripts/localization.browser.mjs --dialog-inventory` and the existing `--finance-register` suite
- `scripts/competition-center.test.mjs --public-center --announcement-cta --dialog-scroll` with temporary local PostgreSQL
- `scripts/finance-register.test.mjs`, scoped ESLint, production build and diff checks

Authenticated Production UAT is separate. Open Add/Edit, select a sample logo locally, scroll to order/active, cancel and discard. Do not save a test entry.
