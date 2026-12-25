# Sponsor Logo Auto Optimization V1.0 · #134

Tier B candidate only. Isolated local Next.js production build and Chromium with synthetic artwork, sponsor records and loopback storage. No hosted requests, live credentials, Production changes or physical-device claims.

## Screens

| Viewport | Add | Edit |
| --- | --- | --- |
| 390×844, Thai | [Optimized preview](mobile-add.webp) | [Optimized preview](mobile-edit.webp) |
| 1280×650, English | [After scrolling](desktop-add.webp) | [After scrolling](desktop-edit.webp) |

[Processing with Save disabled](desktop-processing.webp): the test paused the encoder callback to exercise cancellation and out-of-order completion. The existing logo stays visible until the new preview is ready.

## Browser to storage

The real Sponsor Add/Edit submit path sent a File to the existing action. The loopback storage handler captured the posted body, content type and object path. The browser preview digest matched the uploaded bytes. Independent metadata reads validated MIME, extension, orientation and aspect ratio; transparent and opaque pixel samples were checked on the optimized alpha fixtures. Observed sizes below are bytes for this run, not fixed compression promises.

| Fixture | Input | Output | Decoded result |
| --- | ---: | ---: | --- |
| PNG, alpha | 11,539,676 | 76,344 | PNG 1600×800, alpha |
| JPEG, EXIF orientation 6 | 8,409,292 | 1,066,329 | JPEG 800×1600 from stored 2400×1200 |
| WebP, alpha | 6,270,642 | 714,652 | WebP 1600×800, alpha |
| PNG below the resize dimensions | 2,424,519 | 36,950 | PNG 1100×550, no enlargement |
| WebP, simulated PNG-only encoder | 6,270,642 | 1,974,372 | First PNG 3,150,747 rejected; second PNG 1280×640 retained alpha |
| Small PNG / JPEG / WebP / SVG | 2,805 / 3,908 / 2,076 / 302 | Identical | Byte-for-byte pass-through, original MIME |

## Focused acceptance

- PASS: corrupt JPEG/SVG, unsupported type, oversize SVG, source-byte and pixel/edge limits. No submission with an unresolved error. A held encode, null encode, replacement, cancellation, dialog close/reopen and upload retry preserved the draft or previous selection as appropriate. The explicit URL override did not upload. A valid selected file won over the URL. Double submission produced one write. Tracked object URLs returned to zero.
- PASS: short-screen Add/Edit order and Active controls clear the footer by 16px at 320×568 and 1280×650. Also checked 390×844, 1440×768, 960×512 and a simulated 348px visual viewport. Touch, wheel, keyboard, Escape, draft, focus return and list offset preserved. The screenshots show the optimized file; the separate #132 scroll suite uses a long SVG filename.
- PASS: unchanged direct upload action rejects unauthorized calls before acquiring a privileged client, blocks four MIME variants at 2 MiB + 1 and unsupported content types. Exactly 2 MiB accepted by the existing size check. Bucket, extension, MIME and no-overwrite contract preserved.
- PASS: existing Sponsor Admin fixture including guest denial, TH/EN, tiers, order, toggling, upload/write failure recovery, cancel, delete and retry. Expected simulated failures are not hosted writes.

## Reproduction

Use the existing loopback build and browser harness, never live service values. Run the three browser modes separately as they own the same fixture port.

- `npm run build` with the local fixture binding
- `node --experimental-strip-types --test scripts/sponsor-logo.test.mjs scripts/localization.test.mjs` (11/11)
- `node --experimental-strip-types scripts/localization.browser.mjs --sponsor-admin --logo-optimization`
- `node --experimental-strip-types scripts/localization.browser.mjs --sponsor-admin --dialog-scroll`
- `node --experimental-strip-types scripts/localization.browser.mjs --sponsor-admin`
- Scoped ESLint and Git diff whitespace check

Review the [editor](../../../src/app/admin/sponsors/sponsor-editor.tsx), [preparation helper](../../../src/app/admin/sponsors/sponsor-logo.ts) and unchanged [server action](../../../src/app/admin/sponsors/actions.ts). No release without separate Owner authorization.
