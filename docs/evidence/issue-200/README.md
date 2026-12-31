# Member Admin V1.3.1 · export verification

[Issue #200](https://github.com/kswlawclub/ksw-web/issues/200) · Tier B · 31 Dec 2026. The reviewed candidate started at main `9423cd8` with the [V1.3 release record](https://github.com/kswlawclub/ksw-web/commit/064a341afa158e631fd36422463a3d6d8444addd) and [#196 Owner UAT PASS](https://github.com/kswlawclub/ksw-web/issues/196#issuecomment-8248895144). [Production verification](#production-verification) records the separate #201 GO and remaining Owner checks.

[Standard selection at 1440 px](export-1440.webp) · [Team selection at 390 px](team-390.webp) · [All columns and email notice at 390 px](all-390.webp). These local screenshots use synthetic rows and a club crest. No Owner screenshot, live data or downloaded CSV is included.

## Export behavior

The [existing dialog](../../../src/app/admin/members/export-dialog.tsx) keeps the current tab or both statuses, search, filters, order and all matching pages. The four buttons replace only the selected columns. Manual changes, select all and clear remain available. The checkbox order determines [CSV column order](../../../src/app/admin/members/register-export.ts) for every selection.

| Preset | Count | Fields in CSV order |
| --- | --- | --- |
| ทะเบียนมาตรฐาน · Standard register | 8 | Number, full name, lawyer licence number, birth date, current calendar age, shirt number, nickname, phone |
| สั่งชุดกีฬา · Kit order | 3 | Shirt number, nickname, stored jersey name |
| สมัครแข่งขัน · Competition entry | 5 | Full name, lawyer licence number, birth date, shirt number, reference age |
| จัดทีม · Team selection | 4 | Shirt number, nickname, lineup status, reference age |

The existing 18 keys retain their definitions. The five additions are jersey name, lineup status, reference age, contact email and date added. A saved jersey name is reproduced without case conversion or a guessed nickname. Lineup uses the [resolved #181 preference](../../../src/lib/lineup-preferences.ts), with a distinct ineligible result for inactive members. This is a lineup setting and does not confirm attendance.

The [Tactical Studio functions](../../../src/app/lineup-builder/tactical-age.ts) supply the Bangkok B.E. default, the range from five years before to five after, and validated calendar age. The selected year appears in the dialog and header. Completed age and current calendar age are unchanged. Date added uses the Bangkok date of `created_at` in DD/MM/YYYY B.E. This is when the record was created. Missing or invalid dates and invalid birth years yield a dash.

## Data boundary and recovery

1. The dialog repeats the [guarded register read](../../../src/app/admin/members/lineup-actions.ts), resolves lineup preferences and checks the Bangkok day, member data, order and revisions against the preview before requesting private values.
2. No preset includes contact email. Explicit contact selection or the labeled all-columns button displays a privacy notice. Only a jersey or contact request invokes the [protected read](../../../src/app/admin/members/export-actions.ts). It checks Admin authorization at entry, before each batch and before return. Only the requested saved columns plus ID and update timestamp are read from club members for the selected UUIDs, up to 100 at a time. The response contains only ID and requested values. No access registry, login email fallback or per-member detail calls.
3. Exact counts, unique matching IDs, update timestamps, present text or null values and a second #181 resolution are required. A saved null becomes a dash. A failed read, expired authorization, missing value, changed revision or changed day stops the download. Dismissal prevents delivery. Multiple reads cannot guarantee a transaction-wide snapshot.
4. CSV uses UTF-8 BOM, CRLF, doubled quotes and the existing spreadsheet formula guard. Import phone numbers and identifiers as text in Excel to preserve leading zeros. Handle downloaded files as private. Reverting this application change restores the prior 18 choices. No database or configuration action is required. A rollback cannot recall files already downloaded.

## Local results

| Check | Evidence |
| --- | --- |
| 118/118 Node tests | [Projection and protected batches](../../../scripts/member-export.test.mjs), [original columns and CSV](../../../scripts/member-management.test.mjs), register, private details, access boundaries, member, rating, localization and lineup regressions. Checked 2569/2570 and Bangkok rollover, invalid inputs, nulls, Thai and formula-like text, reversed results and 203 IDs in 100/100/3 batches. Guest and expired calls stopped before private reads. Mid-batch expiry, wrong IDs and changed revisions returned no partial payload. |
| Five isolated browser suites | [Export](../../../scripts/member-export.browser.mjs), [private data boundaries](../../../scripts/member-admin-uat.browser.mjs), existing member admin, age columns and filter panels. Checked actual file contents, 23 active rows from page two, three inactive and 26 combined, filters and order, exact private projections, current and legacy guards, keyboard focus, bounded scrolling and compact layouts. Thai and English, 320 to 1440 px. Stale, truncated, unavailable and expired requests produced no file. |
| Build and static checks | Production build with loopback fixtures, app typecheck, scoped ESLint and whitespace passed. Full typecheck matched all 35 baseline diagnostics. Full ESLint matched the existing team-logo error and five image warnings. |

## Production verification

[PR #201](https://github.com/kswlawclub/ksw-web/pull/201) · [Independent Tier B PASS](https://github.com/kswlawclub/ksw-web/pull/201#issuecomment-8249332698) · [Owner Release GO](https://github.com/kswlawclub/ksw-web/pull/201#issuecomment-8249355867) · [Main merge](https://github.com/kswlawclub/ksw-web/commit/1415fb82d427c83b3cb88ede019e8db4094be6b2) · [Production report](https://github.com/kswlawclub/ksw-web/pull/201#issuecomment-8249545693).

[Candidate `b4e41241ae34618265b3b38f098729596f08b26e`](https://github.com/kswlawclub/ksw-web/commit/b4e41241ae34618265b3b38f098729596f08b26e) on `9423cd8436a5590376f3098dad40bde6490abe90` merged once as `1415fb82d427c83b3cb88ede019e8db4094be6b2`. Both parents match. The merge tree `112d37394ff1bf0d9dafc94fac26f1783be3888e` is identical to the independently reviewed tree.

One normal Git Production deployment reached READY at 09:01:40 UTC on 31 Dec 2026. GitHub's Vercel status passed. Direct lookups for [kswlawyersclub.com](https://kswlawyersclub.com/admin/members) and [ksw-web-rho.vercel.app](https://ksw-web-rho.vercel.app/admin/members) matched the same Production deployment and full merge SHA.

**Guest smoke passed 24/24.** Twelve GET requests per domain completed by 09:02:07 UTC.

| Guest checks on each domain | Count | Result |
| --- | ---: | --- |
| Canonical and legacy register, each as a document, RSC and prefetch | 6 | HTTP 307 to same-host Admin login |
| Admin and member access | 2 | HTTP 307 to same-host Admin login |
| Admin login and session status | 2 | HTTP 200 password form and private no-store guest status without authenticated access |
| Public Team and Lineup Builder | 2 | HTTP 200 roster and HTTP 307 to member sign-in for Tactical Studio |

No guest response set an Admin cookie, returned a CSV or attachment, or contained serialized contact_email or jersey_name keys. The Production log query for this deployment reported no error or fatal entries during the observation window.

**Owner UAT pending.** The designated browser profile could not be verified. Signed-in exports and desktop Excel remain unverified. No live member data was changed or downloaded for testing. The 118 tests and five browser suites above used synthetic data before release. Keep [#200](https://github.com/kswlawclub/ksw-web/issues/200) open for signed-in Owner UAT. Compare the four presets, scoped results, saved jersey names, explicitly selected contact emails and reference ages against known records. Verify Thai headers, selected B.E. year, dates and leading zeros in desktop Excel. Import identifiers and phones as text. Keep downloaded files private. Never post real exports, contact values or member screenshots.

A reviewed application revert to `9423cd8` would restore the previous choices. No database, session or permission rollback is needed. Downloaded files cannot be recalled. The [V1.3 release record](https://github.com/kswlawclub/ksw-web/commit/064a341afa158e631fd36422463a3d6d8444addd) at `064a341` and [#196 Owner UAT PASS](https://github.com/kswlawclub/ksw-web/issues/196#issuecomment-8248895144) reached main with this release. #196 is closed. #197 remains open for actual session UAT. #84 stays deferred.
