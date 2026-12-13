# Member Admin V1.1.3: compact age columns

[Owner-approved layout](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7674674882). These are screenshots of the register running locally with synthetic members, not hosted or Owner data.

| Language | Mobile, 390 x 844 | Desktop, 1440 x 900 |
| --- | --- | --- |
| Thai | [Mobile TH](mobile-th.webp) | [Desktop TH](desktop-th.webp) |
| English | [Mobile EN](mobile-en.webp) | [Desktop EN](desktop-en.webp) |

The first column shows birthday age to the month, the second age by birth year this year, and the third age by birth year next year. Each short heading sits above its value. The tooltip and screen-reader term retain the full description and unabbreviated calendar years.

**Focused evidence:** On 20 register rows in each of TH/EN at 320, 390, 1280 and 1440 px, the browser verified three adjacent tracks, centered labels and values, single-line values, a wider first column, and no page overflow. The minimum measured text contrast against the rendered row background was 5.11:1.

On 20 April 2026, the synthetic member born on 14 February 1995 showed `ปจบ. | 69 | 70` above `31 ปี 2 ด. | 31 ปี | 32 ปี` or `Now | 26 | 27` in English. Missing ages remained dashes; the full profile still showed 31 years, 2 months, 6 days. The browser clock crossed Bangkok New Year on the open register in both languages: the year headings advanced to 70/71 (TH) and 27/28 (EN), without a page reload.

Browser entry point: `node scripts/localization.browser.mjs --member-age-columns` with the existing production-mode loopback fixture. Only the two calendar regression cases, affected ESLint targets, production-mode fixture build and whitespace checks were run alongside it. No migration, application release or real member changes.
