# Member Admin V1.3 · one register

[Issue #196](https://github.com/kswlawclub/ksw-web/issues/196) · Tier B · 31 Dec 2026. Production and upstream matched `0df8304` at intake. This record describes an isolated candidate. Keep #197 independent.

| Local synthetic data | Desktop | Mobile |
| --- | --- | --- |
| Register | [1440 px](register-1440.webp) | [390 px](register-390.webp) |
| Column selection | [1440 px](export-1440.webp) | [390 px](export-390.webp) |

The crest is a non-person fixture at a loopback object URL. Production continues to render each row's own stored photo_url. No member portraits or records were taken from a live session. Existing and broken URLs and missing values were checked in both list and profile. Only a neutral local icon replaces a missing or failed image. The member editor retains its existing photo lifecycle.

## Route and data inventory

| Surface on the baseline | Candidate |
| --- | --- |
| Register and standalone registration page | [One register](../../../src/app/admin/members/page.tsx). The [old bookmark](../../../src/app/admin/members/registration/page.tsx) retains Proxy protection and requires Admin before redirect. Its client, list read, sorting, age helpers, CSV builder and table were deleted. |
| Module child, in-page link, invalidation | Both registration links and the old revalidation path are removed. Email and Access remains distinct. The old URL survives in redirect/denial tests. The shell, localization, panel and profile tests follow the canonical UI. Removed obsolete translation keys. |
| Independent legacy list for CSV | [List read](../../../src/app/admin/members/actions.ts) checks Admin, uses stable ordered ranges and checks the total. [Resolved reader](../../../src/app/admin/members/lineup-actions.ts) applies #181. The current tab, matching records and both-status option share search, classification, lineup filter and ordering before the 20-row display slice. |
| Export | [Dialog](../../../src/app/admin/members/export-dialog.tsx) invokes the same protected server read again at download. Compare fresh scope, order, row values, revisions and Bangkok day with the preview. Changes or failed reads stop download and require a reload. Dismissal cancels delivery. |
| Excel CSV | [Column projection](../../../src/app/admin/members/register-export.ts) retains the 18 existing choices, original eight defaults and category codes. Thai and English headers, UTF-8 BOM, CRLF, quoted fields, doubled quotes and text protection for formula prefixes. Import identifier/phone columns as text to preserve leading zeros in Excel. No contact email, login, jersey name, rating, photo or new sensitive columns. |
| Dates and identity | [Shared helpers](../../../src/app/admin/members/member-register.ts) use Bangkok day/year, completed years from a valid birthday, calendar age from a valid birth year, and dashes for missing values. Unassigned and zero shirt numbers sort last. The existing public name helper remains authoritative. |

**Tradeoff.** A download costs a fresh member and preference read. The old independent page could export while the preference source was down. In this version unresolved or incomplete lineup data blocks register/export. It cannot silently inherit an unconfirmed legacy flag. Rating failure disables rating only. Range reads detect changed totals and duplicate identities. They provide no cross-request database snapshot guarantee.

## Local verification

Use a clean checkout without environment files and the loopback build settings in [the #181 checks](../issue-181/README.md). Use Node 22 with type stripping, the existing local Playwright module, blocked external traffic and disposable contexts. No live writes.

- 86/86 Node checks across member management, register, private details, football rating, rating save and guide, member access boundaries and localization. Includes the eight defaults, 18 keys, formula text, embedded quotes and line breaks, partial and invalid dates, midnight on 31 Dec / 1 Jan, page caps, read drift, status lifecycle, guest guards and #181 revision checks.
- Production build, application-only typecheck, scoped ESLint and whitespace passed. Full TypeScript output matches the 35 existing test diagnostics. Full ESLint retains one team-logo effect error and five image warnings. No new dependency or config change.
- Run [the harness](../../../scripts/localization.browser.mjs) with each of `--member-export`, `--member-admin-uat`, `--member-admin`, `--member-age-columns`, `--member-profile-card`, `--member-birth-year`, `--filter-panels`, `--admin-center` and `--member-profile-scroll`. All nine passed. Checks cover direct entry, previous URL, guest and expired denial, history, add/edit/profile/rating, switch readback, deactivate/reactivate, 320–1440 px, TH/EN, viewport scroll, Tab, Escape and returned focus.
- [Download test](../../../scripts/member-export.browser.mjs) reads real browser downloads. From page two it found all 23 active rows. Inactive returned 3, both 26. Combined search/type/role and shirt order returned the two expected names. Resolved lineup returned one. Rating failure allowed export. Changed preview, failed read, incomplete preference resolution and expired credentials produced no file. The private-field check also verifies the all-column result.
- Browser checks used emulation and synthetic HTTP data. No signed-in Production, real-device, live storage or Excel desktop acceptance claim.

## Release and recovery

Independent Tier B review of the exact head and separate Owner Release GO precede merge. After authorization verify one normal Git deployment and READY/source SHA, guest redirects for both URLs and public Team smoke. Owner UAT should verify actual member portraits, selected columns and the downloaded file in Excel. Keep #84 paused. If needed, revert this scoped application diff through review. No schema or data rollback. Keep #181 resolution intact.
