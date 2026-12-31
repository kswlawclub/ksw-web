# Member Admin V1.3 · one register

[Issue #196](https://github.com/kswlawclub/ksw-web/issues/196) · Tier B · 31 Dec 2026. Production and upstream matched `0df8304` at intake. The original register scope was reviewed separately. The later combined GO below governs this release.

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

## Combined verification

[Member Admin #196](https://github.com/kswlawclub/ksw-web/issues/196) · [Admin session #197](https://github.com/kswlawclub/ksw-web/issues/197) · [Integration PR #199](https://github.com/kswlawclub/ksw-web/pull/199) · [Resume PR #198](https://github.com/kswlawclub/ksw-web/pull/198) · [Owner combined Release GO](https://github.com/kswlawclub/ksw-web/issues/197#issuecomment-8247498291).

The two starting heads were [#198](https://github.com/kswlawclub/ksw-web/commit/34b88a11fa6b3ebf853ef3e542644b267cda5d60) and [#199](https://github.com/kswlawclub/ksw-web/commit/690f728fd879fce7108508c8dda361737a124ec7) on [main](https://github.com/kswlawclub/ksw-web/commit/0df830442c86b71ad341feb39fcc01deed69bbe2). The integration retains both histories. The only additional runtime edit is the [shared lifetime](../../../src/lib/admin-auth.ts). Earlier component reviews do not establish PASS for the combined seven-day policy.

| Check | Result on the isolated combined build |
| --- | --- |
| [Issuer, guards and compatibility](../../../scripts/admin-session-policy.test.mjs) | Only successful password entry issued a cookie. The signed deadline and Max-Age both used 604800 seconds. A session passed at seven days minus 1 ms and failed at seven days and 1 ms later. An eight-hour fixture retained its earlier deadline. Missing, malformed, modified and expired values were denied. Logout cleared the host cookie. An independently retained synthetic token still validated before expiry. |
| [Admin browser](../../../scripts/admin-resume.browser.mjs) | Secure, HttpOnly, SameSite Lax, host-only and path / checked on a production-mode loopback build. Verified documents, RSC, prefetch, second-host denial, history, stale sibling recovery, simulated resume, offline failure, logout and refusal of an expired action before a member read. The original cookie and expiry remained unchanged on resume. |
| [Register browser](../../../scripts/member-export.browser.mjs) | Protected old URL, canonical register, history, present/broken/missing portraits, eight defaults, 18 choices, all matching pages, active 23, inactive 3 and combined 26. Verified scoped order, #181 readback, rating outage, denied stale/failed/expired export and unchanged session after downloads. |
| Regression | 113 Node checks passed, including 86 original checks, four policy tests and 23 additional member and lineup tests. All nine register browser suites above and the Admin resume suite passed. Inputs, stored images, cookies and sessions were synthetic. |
| Tooling | Production build, application typecheck, changed-file lint and diff checks passed against the baseline. Full typecheck retained the same 35 diagnostics. Full ESLint retained one team-logo effect error and five image warnings. The login logo warning moved with the new effect. |

The original URL-filtered loopback test did not find the Secure cookie on HTTP. The final checks inspect the disposable browser jar by exact synthetic host and name and independently validate the response attributes and second-host denial. The application flags are unchanged.

## Production verification

[Independent Tier C PASS](https://github.com/kswlawclub/ksw-web/pull/199#issuecomment-8247833602) · [Owner combined Release GO](https://github.com/kswlawclub/ksw-web/issues/197#issuecomment-8247498291) · [main merge](https://github.com/kswlawclub/ksw-web/commit/9423cd8436a5590376f3098dad40bde6490abe90) · [Production verification](https://github.com/kswlawclub/ksw-web/pull/199#issuecomment-8247944311).

Candidate [`caf6d5ca8e9ae046f8680410e281c7587cefebaf`](https://github.com/kswlawclub/ksw-web/commit/caf6d5ca8e9ae046f8680410e281c7587cefebaf) · tree `5afe42de17776373174a376984d8af2dd19c2a25` · base `0df830442c86b71ad341feb39fcc01deed69bbe2`. PR #199 merged `caf6d5c` on `0df8304` as `9423cd8`. Both parents and the identical reviewed tree were verified. GitHub records #198 through the preserved integration at `38e77a6`. Only #199 went to main. One Git Production deployment reached READY at 07:41:11 UTC on both intended domains. The Vercel check succeeded. Both [primary](https://kswlawyersclub.com/admin/members) and [fallback](https://ksw-web-rho.vercel.app/admin/members) resolved to the same READY deployment with source `9423cd8436a5590376f3098dad40bde6490abe90`.

Guest smoke passed 24/24. The designated browser profile could not be verified. Signed-in Production behavior remains unverified. No live member edits or exports. Twelve guest GETs per domain completed by 07:44:18 UTC. No Admin cookie was issued. The deployment log query returned no error or fatal entries during this observation window.

| Check per domain | Observed result |
| --- | --- |
| Admin, Members, old registration, Access and Admin Finance | Five HTTP 307 redirects to same-host login |
| Members RSC and legacy prefetch | Two HTTP 307 redirects to same-host login |
| Login and session | HTTP 200 password form and HTTP 200 private no-store status without Admin, member, Finance, Tactical or Hub access |
| Team | HTTP 200 with public roster content |
| Club Finance and Lineup Builder | Two HTTP 307 redirects to the respective member entry points |

[#196 Owner UAT PASS](https://github.com/kswlawclub/ksw-web/issues/196#issuecomment-8248895144) on `9423cd8` closed the original register work. The subsequent [export enhancement](../issue-200/README.md) is separate. No independent Excel file or private screenshot is included. Keep [#197](https://github.com/kswlawclub/ksw-web/issues/197) open for fresh password sign-in, an old login tab on the same host, real sleep/resume and logout. Time asleep counts. No further release under this GO. The signed-in redirect, real data, duration and physical device checks cannot be inferred from guest responses or synthetic tests.

## Recovery

Use a reviewed application rollback to `0df8304`, retain #181 and follow the [signed deadline and logout limits](../../knowledge/ADMIN_CENTER.md#admin-login-on-resume). Reverting the issuance constant alone does not invalidate seven-day tokens. There are no schema, data, permission, secret or hosting changes to undo. #84 stays deferred.
