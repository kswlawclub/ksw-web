# KSW Signature / private design review

The Owner chose one direction, C. A/B remain historical at `4bad514`; they are not regenerated. C is not an app route. See [Blueprint](../../docs/knowledge/WEBSITE_BLUEPRINT_V1.md) and [#47](https://github.com/kswlawclub/ksw-web/issues/47).

1. From the repository root run `node design/home-v1/build.mjs`. Open `design/home-v1/private-preview/C.html` locally. The page is self-contained: no server, account, requests, analytics or install.
2. On mobile, open the menu and use Gallery, Team or Chronicle. Gallery jumps to the photo spread; open any image and browse the three photographs. Other destinations show a local preview, not a live link. Member Access represents the existing signed-out state, not a test account.
3. The illustrative announcement never opens by itself. Inspect or dismiss it; append `?announcement=none` to omit it. Native dialogs support close/Escape. No persistence, form submission or real scheduler.
4. On macOS run `swift design/home-v1/render.swift`. The nonpersistent WebKit renderer checks 360/375/390/430/1440 widths and exports `C-390-full.png` and `C-1440-full.png` to the same ignored private output directory. These are complete documents (masthead to footer), not stitched viewport mockups or physical-device UAT.

**Media.** Crest and club photography come from the existing public Home presentation. The delivered private wall uses raster copies of logos visibly listed on the club's public Partners wall with their existing tier. The optional private local input `partner-marks.json` contains an array with tier, alt text and embedded WebP per mark. A clean checkout without this file omits the wall rather than fetching or inventing a sponsor. No links to storage, member records, private portraits or live uploads. Do not publish the HTML, marks or screenshots. The eventual reference-safe managed-media plan is unchanged.

Icons use the installed lucide-react package (ISC and Feather-derived MIT notices). Its full license is embedded in the standalone page. No new research, code kit or package.
