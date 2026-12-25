# Competition Center sponsor display · #136

Local Chromium, synthetic event and sponsor artwork only. Compare the same Thai overview using the app from `621f501` and the candidate. Select any image for the original viewport.

### Mobile · 390px

| Logos | Before | After |
| ---: | --- | --- |
| 1 | [![before, 1 at 390](before-1-390.webp)](before-1-390.webp) | [![after, 1 at 390](after-1-390.webp)](after-1-390.webp) |
| 4 | [![before, 4 at 390](before-4-390.webp)](before-4-390.webp) | [![after, 4 at 390](after-4-390.webp)](after-4-390.webp) |
| 16 | [![before, 16 at 390](before-16-390.webp)](before-16-390.webp) | [![after, 16 at 390](after-16-390.webp)](after-16-390.webp) |

### Desktop · 1440px

| Logos | Before | After |
| ---: | --- | --- |
| 1 | [![before, 1 at 1440](before-1-1440.webp)](before-1-1440.webp) | [![after, 1 at 1440](after-1-1440.webp)](after-1-1440.webp) |
| 4 | [![before, 4 at 1440](before-4-1440.webp)](before-4-1440.webp) | [![after, 4 at 1440](after-4-1440.webp)](after-4-1440.webp) |
| 16 | [![before, 16 at 1440](before-16-1440.webp)](before-16-1440.webp) | [![after, 16 at 1440](after-16-1440.webp)](after-16-1440.webp) |

## Measured results

Fully contained logo boxes at initial horizontal position; excess width is list scroll width minus client width. The page can grow vertically.

| Width | Logos | Fully contained before / after | Excess px before / after | New section height (px, rounded up) |
| ---: | ---: | ---: | ---: | ---: |
| 390 | 1 | 1 / 1 | 0 / 0 | 108 |
| 390 | 4 | 2 / 4 | 126 / 0 | 164 |
| 390 | 16 | 2 / 16 | 1217 / 0 | 364 |
| 1440 | 1 | 1 / 1 | 0 / 0 | 118 |
| 1440 | 4 | 4 / 4 | 0 / 0 | 118 |
| 1440 | 16 | 10 / 16 | 444 / 0 | 172 |

- All 90 overview combinations passed: 0, 1, 3, 4 and 16 eligible logos at 320, 375, 390, 440, 1280 and 1440 CSS px in Thai, English and Simplified Chinese. Zero omits the section and title. Three logos fit one row; four form two pairs on mobile.
- Reversed fixture order, mixed tiers and aliases, long alt text, landscape, square and portrait images. Checked order, names, original URLs, larger Main boxes, image decode, contain, no clipping or page overflow. Inactive and missing ID/name/logo entries excluded.
- All five tabs at 375 and 1280: one non-sticky placement before content. At 375 the full bracket still scrolls independently. External links open in a new tab with opener protection and at least 44px targets. Non-web and missing URLs stay unlinked. Prevented outbound navigation; repeated activation across tab changes produced one local sponsor click and no extra view.
- The existing two-logo and no-partner team-history checks also passed. No production traffic, real sponsor edits or Owner UAT inferred.

## Reproduce

Use the [isolated harness](../../knowledge/COMPETITION_ADMIN.md#local-evidence) and a loopback-only production build. Run each command separately. To capture screens, set `KSW_QA_OUTPUT` to a fresh local directory for the first command. For the baseline only, use the same test harness against the unmodified app build with `--before` appended.

```sh
NODE_ENV=production node --experimental-strip-types scripts/competition-center.test.mjs --public-center --sponsor-grid
NODE_ENV=production node --experimental-strip-types scripts/competition-center.test.mjs --public-center --team-history
```
