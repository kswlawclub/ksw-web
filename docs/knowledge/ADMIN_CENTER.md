# Admin Management Center V1.0

Released for [#88](https://github.com/kswlawclub/ksw-web/issues/88): the management shell via #89 and the read-only overview via #91. [Owner acceptance](https://github.com/kswlawclub/ksw-web/issues/88#issuecomment-7651155570) supersedes the release-time UAT request. There was no independent reconciliation of hosted aggregates or authenticated mobile rendering.

## Admin login on resume

**Production READY · 31 Dec 2026.** [Independent Tier C PASS](https://github.com/kswlawclub/ksw-web/pull/199#issuecomment-8247833602) · [Owner combined Release GO](https://github.com/kswlawclub/ksw-web/issues/197#issuecomment-8247498291) · [main merge](https://github.com/kswlawclub/ksw-web/commit/9423cd8436a5590376f3098dad40bde6490abe90) · [Production verification](https://github.com/kswlawclub/ksw-web/pull/199#issuecomment-8247944311). The integrated seven-day policy and register shipped together at `9423cd8`. Guest smoke passed 24/24. The designated browser profile could not be verified. Signed-in Production behavior remains unverified. No live member edits or exports.

[Owner combined Release GO](https://github.com/kswlawclub/ksw-web/issues/197#issuecomment-8247498291) for [#197](https://github.com/kswlawclub/ksw-web/issues/197) and [#196](https://github.com/kswlawclub/ksw-web/issues/196) · Tier C. The [original review](https://github.com/kswlawclub/ksw-web/pull/198#issuecomment-8247428665) covered the eight-hour candidate only. Use the [combined evidence](../evidence/issue-196/README.md#combined-verification) for the revised decision.

**Lifetime.** Each successful new password sign-in uses [one lifetime](../../src/lib/admin-auth.ts) of seven days (604800 seconds) for both the signed deadline and [cookie Max-Age](../../src/lib/admin-server-auth.ts). Time asleep counts. The deadline is absolute. Activity, export and resume never renew it. Already-issued eight-hour tokens retain their signed expiry. There is no automatic extension on deployment.

**Observed failure.** A restored login document could keep asking for a password after another tab signed in on the same host. On the earlier build the no-store status endpoint already confirmed authentication. A normal reload removed the prompt. A valid protected tab did not reproduce an unexpected logout. These isolated observations cannot establish the cause of every real wake-up prompt.

**Recovery of a stale tab.** The [login screen](../../src/app/admin/login/page.tsx) checks the existing same-origin session endpoint at mount, pageshow, visibility change and focus. Only a fresh affirmative response while visible can replace the login page with a protected Admin request. Obsolete checks are cancelled. Offline and negative results leave the form usable. No global keepalive or new sign-in mechanism. [Proxy](../../src/proxy.ts) guards requests including RSC and prefetch. Server actions separately require a valid session. Browser history can retain a rendered page until the next request.

**Exposure and logout.** A shared Admin password and signed bearer cookie remain in use. A longer deadline also increases the exposure of an unattended browser or a copied valid cookie, including access already available to Admin. Use trusted devices and log out when finished. The cookie is host-only, HttpOnly, Secure in Production, SameSite Lax, path /. The two Production hosts have separate cookie jars. [Logout](../../src/app/admin/actions.ts) clears the current host cookie for this browser, including sibling tabs on their next request. There is no per-device revocation. Other devices and copied tokens can remain valid to their signed deadline.

**Rollback.** A reviewed application revert can restore the previous issuance constant or login page. The unchanged validator honors the signed deadline, so reverting the constant alone does not revoke seven-day tokens already issued. Do not rotate secrets without separate authority. No data rollback. If a prompt recurs, record only elapsed time, host continuity, tab state, other-tab sign-in/logout and whether reload restores access. Keep credentials, cookies and private screenshots out of reports.

## Analytics V1.1

**Production READY · 28 Dec 2026.** [Tier A review PASS](https://github.com/kswlawclub/ksw-web/pull/182#issuecomment-8156887790) · [Production evidence](https://github.com/kswlawclub/ksw-web/pull/182#issuecomment-8156945917). PR #182 released `fbe5e0a` as `e131c05` with identical files. Both hosts passed guest Admin checks. Signed-in Owner UAT is pending. Application-only recovery point is `9d826b2`.

[Admin Analytics V1.1 · #180](https://github.com/kswlawclub/ksw-web/issues/180) · [Dashboard](../../src/components/admin-analytics-dashboard.tsx) · [Local before and after](../evidence/issue-180/README.md). The existing [reader](../../src/lib/analytics/analytics-dashboard.ts) and [calculations](../../src/lib/analytics/analytics-dashboard-math.ts) supply the displayed measures. Unique visitors count distinct browser identifiers across the period. Daily counts can include the same identifier on several days. Sessions use session IDs. Page views, competition views and sponsor clicks count their respective events.

Today, 7 days and 30 days use UTC calendar dates through the snapshot time. Comparison covers the preceding complete UTC dates. The last update uses Bangkok time. A zero previous total has no comparison percentage. Expand the daily figures to read every point, including coincident values. Source and device counts use events, with bars drawn at their supplied percentages. Direct means no recorded referrer. It cannot establish how a visitor opened the site.

The [known row limit risk](#overview-release) remains separate. The dashboard issues one event query for both periods. Overview reads ordered pages. No production totals were inspected or reconciled in this presentation change.

## Dialog Scroll Reliability V1.0

**25 Dec 2026 · Production READY.** [PR #133 smoke](https://github.com/kswlawclub/ksw-web/pull/133#issuecomment-8057391870): candidate `e617003` and merge `a9d0a32` have the same tree. Both origins on one Git release. Signed-out Sponsors and Finance redirect to login without editor content. No authenticated Production or physical device claim. [Owner UAT PASS · #132 closed](https://github.com/kswlawclub/ksw-web/issues/132#issuecomment-8057702620). Application-only fallback: `491b1af`.

[#132](https://github.com/kswlawclub/ksw-web/issues/132) · [Synthetic inventory and before/after evidence](../evidence/issue-132/README.md). Sponsor Add/Edit and Finance use a bounded native dialog with the Member Admin scroll pattern: header and actions stay available while a separate middle container scrolls around the disabled-capable fieldset. The open panel follows visual viewport height and offset and releases listeners on close. Do not make the fieldset or outer dialog the desktop scroll host again. Gallery bounds its image/caption and keeps Close reachable; the league form popover shifts only if wrapped content would extend past the bottom edge.

No changes to submissions, data, access, accounting or competition rules. For a future check open [Sponsors](https://kswlawyersclub.com/admin/sponsors), choose a local logo, scroll to display order and active, cancel and discard. Check return to the same list position without saving a test record.

## Team Center V1.1 production

[Release and focused smoke](https://github.com/kswlawclub/ksw-web/pull/114#issuecomment-7676340689). The Owner saw real teams and the unclassified label on the protected build. Reviewed `a38c392` and released main `3d848ce` have the same tree. The [canonical register](https://ksw-web-rho.vercel.app/admin/teams) serves the READY Git deployment. Signed-out register, prefetch and competition context redirected to login (307); the login form returned 200. [Owner Production UAT PASS](https://github.com/kswlawclub/ksw-web/issues/113#issuecomment-7676634095) on #113; issue closed. This is distinct from the staged read and signed-out smoke. The custom apex returned 404 from a different web server; no domain change was made.

The [approved migration](https://github.com/kswlawclub/ksw-web/pull/114#issuecomment-7676030962) was installed once; verifier and public access denials passed. No backfill or real team edits. Do not rerun the migration. For application rollback use `130fc87` and retain metadata and the RPC.

## Team Center V1.1 candidate

[Issue #113](https://github.com/kswlawclub/ksw-web/issues/113), Tier C. The canonical register opens list-first; the default excludes only explicit test teams. Admins can see legacy unclassified teams, choose classifications intentionally, search and page locally, and manage details/logo from a compact profile/editor. The competition query parameter still opens the existing participant workspace. Classifications do not affect assignment, eligibility or public reads.

Table-level public SELECT on teams makes a new team column unsuitable for internal labels. A separate RLS-protected metadata table and service-only invoker RPC keep explicit saves atomic without edits to existing grants or rows. Tested application `b946fbd`; see [synthetic evidence, migration, verifier and recovery](../evidence/issue-113/README.md). Draft review only, not applied or deployed.

## Member Profile V1.1.4 production

**Final acceptance:** [Owner UAT PASS](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7675434432); #102 closed. The release-time guest-only check below remains recorded separately from the Owner's signed-in observation.

Released 13 Dec 2026. [Review PASS](https://github.com/kswlawclub/ksw-web/pull/111#issuecomment-7675234947) on #111 head `88bfdc6`; main `130fc87` has the identical Git tree. The canonical Production alias was READY on that SHA after one Git-integrated deployment. [Release and guest smoke](https://github.com/kswlawclub/ksw-web/pull/111#issuecomment-7675326328): the register document and RSC prefetch redirected to Admin login; the login form returned 200. No tested private field keys or profile markup appeared in those responses. Prior application: `9ea2863`.

Authenticated hosted appearance was not established by the release-time guest smoke or candidate images. The Owner subsequently accepted the workflow and compact profile. No independent signed-in Production smoke, live member writes, repeat local tests, migration, backup or separate docs deployment.

## Member Profile V1.1.4 candidate

The [approved compact profile](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7675008162) changes only the read-only dialog. Desktop uses a 432px content-height card at the right; on short displays only the body scrolls. It uses the member's current saved image (or the existing icon), a single identity row, three precise age metrics, eight details in pairs, separately labeled roster/lineup states and the same Rating/Edit actions. List and editor retain their existing presentation and data paths.

Tested application `27f28d2`: [eight synthetic before/after images and input results](../evidence/issue-102/v114/README.md). At 390 x 844 and 1440 x 900 the populated card needed no internal scroll in either language. Draft review only; carries #110 at `709bb03`. No merge, deployment or database changes.

## Member register V1.3.1 export

**Production READY · 31 Dec 2026.** [PR #201](https://github.com/kswlawclub/ksw-web/pull/201) · [Independent Tier B PASS](https://github.com/kswlawclub/ksw-web/pull/201#issuecomment-8249332698) · [Owner Release GO](https://github.com/kswlawclub/ksw-web/pull/201#issuecomment-8249355867) · [Main merge](https://github.com/kswlawclub/ksw-web/commit/1415fb82d427c83b3cb88ede019e8db4094be6b2) · [Production report](https://github.com/kswlawclub/ksw-web/pull/201#issuecomment-8249545693). The reviewed export shipped as `1415fb8`. [Guest smoke](../evidence/issue-200/README.md#production-verification) passed 24/24.

[Issue #200](https://github.com/kswlawclub/ksw-web/issues/200) · Tier B. The [existing export dialog](../../src/app/admin/members/export-dialog.tsx) offers 23 columns and four column presets. Standard register keeps the original eight. Kit order selects three, competition entry five and team selection four. Choose individual fields or all columns without changing filters or status scope. The checkbox order is the file order. The selected reference year uses the Bangkok B.E. year by default, supports five years either side and appears in the header. Inactive members are ineligible for the current lineup. The added date is the Bangkok creation date of the record.

Only explicit selection requests stored jersey name or contact email. No preset includes contact email. The [export action](../../src/app/admin/members/export-actions.ts) checks authorization, requested fields, IDs, timestamps and resolved preference revisions. A dash represents an absent saved value. Failed verification requires reloading the register. Keep downloads private and import identifiers and phone numbers as text in Excel. [Synthetic evidence and recovery](../evidence/issue-200/README.md). The designated browser profile could not be verified. Signed-in exports and desktop Excel remain unverified. Keep #200 open for Owner acceptance of actual exported values and the four presets.

## Member register V1.3

**[#196 Owner UAT PASS](https://github.com/kswlawclub/ksw-web/issues/196#issuecomment-8248895144) · 31 Dec 2026.** The Owner accepted the register on `9423cd8` and closed #196. Actual session UAT remains separate under #197.

[Production verification](../evidence/issue-196/README.md#production-verification) · [Register and local evidence](../evidence/issue-196/README.md). Use /admin/members for both profile work and Excel-compatible CSV. Email and Access stays separate. Old registration bookmarks require Admin and redirect here. Choose the current tab or both statuses, then the standard eight or a subset of 18 columns. The count covers all matching pages in the current order. A fresh authorized list and complete lineup resolution are required at download. Reload and review the scope if records change. Do not bypass #181 when its source is unavailable. The production smoke covered guests. No independent signed-in or desktop Excel verification was recorded.

## Lineup inclusion and member sessions

**Member Register V1.2 · [#181](https://github.com/kswlawclub/ksw-web/issues/181) · [Tier C Production READY](https://github.com/kswlawclub/ksw-web/pull/183#issuecomment-8171264356) · [Owner UAT PASS · #181 closed](https://github.com/kswlawclub/ksw-web/issues/181#issuecomment-8171622808).** On `e131c05`, the old editor saved lineup changes on the member row and invalidated earlier sessions. [Original finding](https://github.com/kswlawclub/ksw-web/issues/181#issuecomment-8157232422) · [Design](https://github.com/kswlawclub/ksw-web/issues/181#issuecomment-8157560768) · [Development GO](https://github.com/kswlawclub/ksw-web/issues/181#issuecomment-8157650285) · [Migration, checks and recovery](../evidence/issue-181/README.md).

The active register and [editor](../../src/app/admin/members/member-editor.tsx) share the same [Admin action](../../src/app/admin/members/lineup-actions.ts). “จัดตัวได้” and “ไม่จัดตัว” set a persistent Tactical Studio preference. It saves immediately and independently of profile drafts. The current and inactive tabs show membership status. Deactivation excludes a member and keeps the saved choice for reactivation. The [public team](../../src/app/team/page.tsx) continues to show active members regardless of this choice.

The [server resolver](../../src/lib/lineup-preferences.ts) applies the independent value to register, profile, editor, filter and [Studio](../../src/app/lineup-builder/page.tsx). Only confirmed absence inherits the initial `lineup_enabled` value, including false. Unavailable or incomplete preference reads block editing and roster exposure. No backfill. Lineup-only saves leave the member timestamp untouched. Other member edits still follow the [existing session check](../../supabase/migrations/20261205083708_club_member_access.sql#L144-L152). After the first independent save, retain a compatible reader during recovery to avoid reinstating excluded players.

PR #183 shipped as `f44377b` on 29 Dec 2026. Refresh any old register tabs before use. The migration is installed. See [Production checks and recovery](../evidence/issue-181/README.md#production-verification) before considering rollback.

## Register filters

[#147](https://github.com/kswlawclub/ksw-web/issues/147) · Tier B. The [Members](../../src/app/admin/members/page.tsx) and [Teams](../../src/app/admin/teams/team-register.tsx) floating filter panels use [the same callback ref](../../src/lib/filter-panel.ts). Native summary activation is unchanged. A completed outside primary click or tap dismisses without consuming the action or returning focus; Escape inside returns focus to summary. Only the disclosure closes, not the filters. React removes document listeners on unmount.

The existing shirt sort is numeric, low to high. Zero and blank display as unassigned and share last place. Equal values use the existing full-name comparison and stable source order. Both status tabs use the same local sort before paging. [Inventory and synthetic screenshots](../evidence/issue-147/README.md).

## Member birth year compatibility

[#145 final Owner UAT passed](https://github.com/kswlawclub/ksw-web/issues/145#issuecomment-8101006131); closed. The migration and the private data operation are complete.

[Production evidence](https://github.com/kswlawclub/ksw-web/pull/146#issuecomment-8100723672): the aligned database rule is validated, with a single hosted ledger entry. Prior to any data batch all rows, relationships, privileges and policies matched the protected snapshot. On each domain the anonymous register redirect returned 307 with max-age=0/must-revalidate and no roster; the access route returned a private/no-store 307 and the login page a private/no-store 200. The Owner confirmed the signed-in register and selector before the data transaction. [R2-B postchecks](https://github.com/kswlawclub/ksw-web/pull/146#issuecomment-8100810415) matched 37 distinct roster entries and 45 active / 23 inactive records. Both public Team totals and category subtotals agreed. No repeat batch, migration or deployment.

[#145](https://github.com/kswlawclub/ksw-web/pull/146#issuecomment-8100554121) · Tier C, **schema and application released**. The [shared Add/Edit selector](../../src/app/admin/members/member-editor.tsx) offers 2508 through 2545 BE in descending order plus blank. The [migration](../../supabase/migrations/20261227000100_expand_member_birth_year_range.sql) checks the installed expression under a bounded exclusive lock, validates all rows before retiring the old check, and retains its name. An unexpected predicate, invalid data or lock failure must stop the change. The payload parser converts no dates and does not enforce the range; the database remains authoritative. Existing calendar, age, sort, registration, CSV and lineup behavior stays unchanged.

- Evidence: [disposable PostgreSQL migration and restore](../../scripts/sql/member-birth-year-db.test.mjs), [Bangkok age tests](../../scripts/member-register.test.mjs), [loopback Add/Edit and old-application compatibility](../../scripts/member-birth-year.browser.mjs). Exact revision, checks and exceptions belong on the review PR. No live write tests.
- Completed before release: target and source verification, collision and snapshot checks, scoped backup and isolated restore. The designated signed-in register and selector gate was met via Owner verification without live test writes.
- Completed once after those gates: one locked transaction with exact snapshot, ID, old-value and postcondition guards. Independent readback confirmed all 61 original IDs, 35 entirely unchanged prior rows, intended field deltas and no access or relationship changes. Keep recovery material, new-row mapping, personal evidence and fingerprints private.
- Recovery: before commit, abort the data transaction on any mismatch. After commit, use reviewed scoped recovery with dependency and drift checks. Roll the application back independently to the verified pre-release build. Never shrink the database check while stored years fall outside the old range. A separate authorized rollback requires a fresh preflight; never clear or falsify dates.

## Member Admin V1.1.3 production

Released 13 Dec 2026. Approved #109 head `a110167` and main `9ea2863` have the same Git tree. One Git-integrated deployment, canonical READY. [Production release and smoke](https://github.com/kswlawclub/ksw-web/pull/109#issuecomment-7674873566): signed-out register HTML and RSC prefetch both redirected to Admin login; the login form loaded. No register/age markup or tested private field keys appeared in these responses. Prior application rollback point: `9c2f8ab`.

The hosted three-column layout has not been independently observed after login: the designated browser profile was not verifiable. Earlier synthetic screenshots below are candidate evidence, not Production UAT. Owner: inspect the three compact headings above the values on mobile and desktop in the existing Admin session. No save is needed. Keep #102 open for final acceptance. No local retest, migration, backup, live member writes or standalone documentation deployment.

## Member Admin V1.1.3 candidate

[Approved age-column refinement](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7674674882), Tier A. On register cards and desktop rows only, compact ages use three aligned label/value pairs: birthday (blue), current calendar year (green), and following year (gold). The two-digit year headings are Buddhist in Thai and Gregorian in English; descriptive terms and tooltips include full years. The wide first column accommodates years and months. No change to detailed profile/editor presentation, calculations, Bangkok midnight refresh, sorting or access.

Tested application `c4d9a42`; [synthetic screenshots and measurements](../evidence/issue-102/v113/README.md) cover both languages, four widths and the Bangkok New Year transition. Carries forward #108 at `7522d63`; single draft for independent review, no release or docs-only deployment.

## Member Admin V1.1.2 production

Released on 13 Dec 2026: verified #107 head `1a3c720` and Production main `9c2f8ab` have the same tree. One Git-triggered deployment reached READY on the canonical alias. [Production release and guest smoke](https://github.com/kswlawclub/ksw-web/pull/107#issuecomment-7674395200): the signed-out register (document and RSC prefetch) redirected to Admin login; the login form returned 200. No member UI or tested private field keys appeared in the guest responses.

Authenticated hosted interaction was not verified: the connected browser could not be identified as the designated profile. The candidate's synthetic measurements below are not Production evidence. Keep #102 open. Owner UAT: View details, check the three ages and special role labels, scroll an expanded editor on mobile and desktop, cancel and return to the original row without saving. Prior application/rollback point: `3340ebb`; no migration, backup, real member write or standalone documentation deployment.

## Member Admin V1.1.2 candidate

[Owner UAT follow-up](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7674012686). Tested application `f6cd3a0`, Tier B, Draft review only. From the register, View details or the member name opens the existing authorized profile. Edit and Rating can return to it; saving reads fresh details, cancelling preserves the original context. Direct Add and existing lifecycle, rating, access and photo semantics are unchanged. The generic role is no longer a badge; special role badges and all editable/filterable roles remain.

The register, profile and live editor show age at next calendar year as well as the two existing ages. The actual Bangkok calendar year drives the localized label and rollover. There is no stored age. The dialog owns its central scroll area, keeps header/footer visible, accounts for visual viewport height, and preserves register offset and focus. See [synthetic evidence and input matrix](../evidence/issue-102/v112/README.md) for the original failure, touch/wheel measurements and limitations. No migration, real member writes or new private-data path. Includes #106 at `e96be7a`; no separate docs deployment.

## Member Admin V1.1

[Issue #102](https://github.com/kswlawclub/ksw-web/issues/102), Tier B, released on 13 Dec 2026. Tested application and images: `0108f2c50b2b08f59e24c61b5df5cf70b1452b1d`. The register is the first screen. Name opens a read-only profile; Edit and Football Rating are separate actions. Registration/export and email/access retain their own routes. A profile uses the authorized in-memory record; it adds no fetch or entitlement fields.

Search, tab, classification, role, lineup and the six original sort choices operate on the loaded roster before slicing 20 records. Page changes do not read the backend. Counts cover the loaded roster, not an independent database total: the existing list action is one ordered PostgREST select subject to the configured response cap; this is not server pagination. Age and public names use the existing rules.

The single Add/Edit dialog protects unsaved changes, focuses invalid fields and retains inputs and photo after failure. Confirmed removal of a saved photo writes immediately, even if the draft is later cancelled. Active state remains independent of lineup and access. No hard delete, new storage, schema or server action.

**Synthetic evidence:** [mobile register](../evidence/issue-102/mobile-register.webp), [profile](../evidence/issue-102/mobile-profile.webp), [editor](../evidence/issue-102/mobile-editor.webp); [desktop register](../evidence/issue-102/desktop-register.webp), [profile](../evidence/issue-102/desktop-profile.webp), [editor](../evidence/issue-102/desktop-editor.webp). The local loopback build with `node scripts/localization.browser.mjs --member-admin` checked 127 fictitious records at 320/390/1280/1440 in TH/EN. No live data used. These pre-release checks were not repeated and are not hosted authenticated UAT.

[Production release and guest smoke](https://github.com/kswlawclub/ksw-web/pull/103#issuecomment-7672822172): approved head `595bffa` and main `9344fa4` share tree `5fdf9ca`. One Git-triggered Production deployment was READY. Signed-out document and prefetch requests to the register and document requests to both linked Admin routes redirected to Admin login without register markup. The login form returned 200. No signed-in UI inspection was possible in the designated browser profile; keep #102 open for Owner UAT. Open and close a profile, editor and Football Rating without saving or removing a photo. Previous Production app: `6567b8a`; no database changes.

## Sponsor Logo Auto Optimization V1.0

[#134](https://github.com/kswlawclub/ksw-web/issues/134) · **Production READY · 25 Dec 2026 · Tier B.** [PR #135 release and smoke](https://github.com/kswlawclub/ksw-web/pull/135#issuecomment-8059362663): reviewed `657aa35` merged as `621f501` (identical tree `af65a2a`). Both domains serve the same Git deployment. Home and Partners returned matching logo sets with readable public images. Guest Sponsors document and prefetch redirected to login without editor content; login returned 200. No authenticated live editor check, upload or write. [Owner UAT pending](https://github.com/kswlawclub/ksw-web/issues/134#issuecomment-8059368269). Application-only recovery point: `a9d0a32`.

[Isolated evidence](../evidence/issue-134/README.md). Sponsor Add/Edit validates local files before upload. Valid files at or below 2 MiB keep their bytes; larger SVG is rejected. Larger PNG/JPEG/WebP use native browser decoding and an alpha-capable canvas. No crop or upscale. Safety limits for rasters: 16 MiB input, 8192px per side, 16,777,216 pixels, bounded header inspection (JPEG up to 2 MiB). Try at most four long-edge budgets (1600, 1280, 960, 640), with a lossless first attempt for PNG. Accept only an actual supported result up to 2 MiB. Browser encoders can differ.

During processing or after an invalid selection, Save is blocked. Reselect or cancel the selection to keep the last valid draft. The new file takes precedence unless explicitly discarded in favor of the URL. Object URLs are temporary. The server action, Admin gate, bucket, MIME mapping, public rendering and upload cap are unchanged. No external optimizer.

## Sponsor Admin V1.1

[#96](https://github.com/kswlawclub/ksw-web/issues/96) was released on 13 Dec 2026. [Owner UAT PASS](https://github.com/kswlawclub/ksw-web/issues/96#issuecomment-7671689779) is recorded. The same register becomes cards on narrow screens and aligned rows on desktop. Add or edit in a native dialog; cancellation protects changes, errors retain the draft and successful saves return to the register. The status switch changes only the active flag. Confirmed deletion stays in the editor. A new logo upload takes precedence over the optional manual URL.

**[Production release and smoke](https://github.com/kswlawclub/ksw-web/pull/97#issuecomment-7671605861).** Approved `5bc4409` and merged main `09bc723` share tree `b68b025`. The canonical [Sponsor Admin](https://ksw-web-rho.vercel.app/admin/sponsors) points to the READY Git deployment. Signed-out document and prefetch requests both returned 307 to Admin login without register markup. Login (password form) and public Partners returned 200. No hosted sponsor write, upload or delete. No separate deployment for #95. Previous Production point: `6676ba8`; no data rollback.

**Acceptance:** Owner confirmed the released Sponsor Admin scope. The read-only release smoke and local screenshots remain separate from Owner acceptance; no live sponsor writes were performed.

**Local evidence, fictitious sponsors:** [mobile register](../evidence/issue-96/mobile-th-register.webp), [mobile editor](../evidence/issue-96/mobile-th-editor.webp), [desktop register](../evidence/issue-96/desktop-th-register.webp), [desktop editor](../evidence/issue-96/desktop-th-editor.webp), [English register](../evidence/issue-96/desktop-en-register.webp), [English editor](../evidence/issue-96/desktop-en-editor.webp). Use the loopback build under Review evidence, then `NODE_ENV=production node scripts/localization.browser.mjs --sponsor-admin`. Both languages are exercised at 320/390/1280/1440px through the existing routes and Server Actions. The fixture owns its records and uploads. No live sponsor, schema, permission, tracking or public rendering change.

## Overview release

[Production evidence](https://github.com/kswlawclub/ksw-web/pull/91#issuecomment-7650893896). Reviewed `6caf6f1` and main `9c64ba8` have the same tree (`0fd8f7f`). One Git-integrated Production deployment; the [canonical Admin entry](https://ksw-web-rho.vercel.app/admin) resolves to READY main. Rollback point: `70ebc98`. No database, configuration or financial changes. The #90 documents are included; superseded PRs #90 and #92 are closed, with no separate documentation deployment.

- Hosted guest HTML and RSC: 307 to the dedicated login, no overview payload. The empty redirects require revalidation (max-age zero); only the 200 login response was confirmed private/no-store. The overview stylesheet and all three Thai WOFF2 files (400/600/700) were delivered.
- **Not yet verified on authenticated Production:** rendered metrics versus the source screens, response cache headers, actual Thai glyphs, wide desktop/sidebar and narrow mobile/drawer. Browser control did not expose the designated profile. Do not substitute local screenshots or publish live amounts, identifiers or authenticated screenshots.
- The release-time request for an authenticated comparison was superseded by the Owner acceptance above. The older detailed Analytics read could undercount at the row cap; do not change the overview to match a truncated result. #87 is separate.

## Club overview candidate

[Owner's UAT refinement](https://github.com/kswlawclub/ksw-web/issues/88#issuecomment-7650470108), reviewed in #91. The center of `/admin` no longer duplicates the Sidebar. The four non-navigation metrics are:

- Active member records, including coaches once. The exact total is independent of the optional type split; the split is shown only when the first 100 projected records cover the whole active roster. Sponsors use a separate exact, active-only count without fetching rows.
- The cashbook's recorded closing balance for the current Bangkok month, not a bank balance. The existing scalar JSON history RPC is folded by `cashStatement` and formatted by `money` on the server. An uninitialized book, an initialized zero and a failed read render differently.
- Unique anonymous visitor IDs over the same 30-day window as Analytics. Page views, competition views and sponsor clicks reuse that read. Ordered pages project only event type and visitor ID, with a single request-time cutoff and one exact count; an incomplete read is unavailable rather than a partial total. Work scales with events in the window, not all historical events.
- Below the metrics: up to five active/upcoming competitions by recorded start date (undated last), each linking only to its own workspace. Empty and unavailable are distinct. No event was created.

Five sources start after server session authorization. The route is dynamic/no-store; independent results can stream. The browser receives totals and displayable competition information, not raw member, finance or visitor records. No new endpoint or database object.

**Local evidence:** [Desktop TH](../evidence/issue-88/overview/desktop-th.webp), [mobile TH](../evidence/issue-88/overview/mobile-th.webp), [mobile EN](../evidence/issue-88/overview/mobile-en.webp). Run the loopback build described below, then `node --experimental-strip-types scripts/localization.browser.mjs --club-overview`. TH/EN at 320, 390, 768, 1280 and 1440px; actual Thai font, rail/drawer, session gate, uncached HTML/RSC privacy, reference counts, corrections, cancellation, empty/zero/failure and partial reads checked. One warm local navigation: 16 ms TTFB / 78 ms through populated content, six reads for five sources (1,003 events with a simulated 600-row response cap). Not Production timings or hosted visual acceptance.

This candidate incorporates the documentation from #90 at `cf12f1c` without a separate deployment. Keep #88 open for review; #87 readiness and authenticated Production acceptance are separate.

## Production checkpoint

Reviewed commit `f0ee0db` and released main `70ebc98` have identical trees (`da3c464`). The canonical [Admin entry](https://ksw-web-rho.vercel.app/admin) points to the READY main deployment in iad1. The previous guarded release `29b73c1` is the rollback point; no database or data rollback is involved.

- Hosted guest smoke: Home and dedicated Admin login return 200; login has no protected sidebar or public footer. The dashboard, competition register and Admin finance redirect guests to Admin login. Tactical Studio and member finance redirect guests to the member entry.
- The hosted Admin stylesheet includes the module and status treatments. All three referenced Thai font files (400/600/700) returned WOFF2. Delivery is not proof of rendered glyphs.
- Authenticated Production smoke **pending**: the approved browser profile was not available to browser control at this checkpoint. Resume in its session: check actual rendered Thai on headings and form controls, module accents, expanded/collapsed rail, mobile drawer, status/visibility labels, list filters, open/cancel the editor and verify logout. Do not save a real record. Local screenshots below are not hosted evidence.

## Design and boundaries

- The public frame still owns public navigation, footer and member navigation provider. The nested Admin layout owns the management shell. Both consume the existing document-level locale; neither authorizes access. Login has language and public-site access only. Logout, proxy, server session validation and database actions are unchanged.
- A single module registry supplies dashboard destinations, sidebar, current context, subnavigation and accent. Prioritize competitions; blue teams, teal members, green finance, purple sponsors, orange gallery, indigo analytics, neutral overview. State is labeled, not encoded by module color. Registration and access sit under Members. The internal test workspace remains unlisted. The retired matches route still redirects, so it is not a second register link.
- Persistent rail on desktop; below 960px a modal navigation drawer (native focus containment, Escape, focus restoration). Workspace-specific schedule/bracket controls stay in the event workspace. Local IBM Plex Sans Thai/Latin applies inside Admin, including overlays. Native OS select popups, file pickers, password manager and confirmation dialogs can use platform typography.
- Competitions: list first; search, type, season status and publication are intersected locally without refetching. Row details retain dates, venue, order, slug and creation time. Add/edit opens the same form in a native modal. Cancel/Escape confirms dirty changes; pending saves cannot be cancelled. Completed restrictions, Buddhist Era dates, cover, Maps URL, publication and destructive confirmations remain with their original validators/actions.
- Scope of other modules: shell, outer page titles and type only. Their registers, finance writes, Member Access, data model and competition engines are not redesigned here.

## Review evidence

[Synthetic screenshots](../evidence/issue-88): desktop Dashboard, register, open editor and Gallery; mobile register and navigation drawer. No real members or events.

Fixture command: build with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49517` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-only` in a clean checkout without hosted environment files. Run `node scripts/localization.browser.mjs --admin-center`, using the existing local Playwright module via `KSW_PLAYWRIGHT_MODULE` if necessary. Set `KSW_QA_OUTPUT` only to capture synthetic screenshots. The loopback harness exercises actual Next routes/actions, a temporary session and an in-memory league store; it does not contact a hosted service. Selector and navigation typography checks remain separate.

## Handoff

[#87 readiness matrix](https://github.com/kswlawclub/ksw-web/issues/87#issuecomment-7649513859): two independent ordinary cups support both fixed winner paths; no loser-of-semifinal dependency for the two bronze fixtures. Do not certify the full event or use an unlinked match workaround. Confirm organizer-specific rules separately. Consider a separately reviewed competition-runtime change; no such change or event creation in this candidate.

[#86 performance closeout](PERFORMANCE.md#final-region-experiment-retain-iad1) was incorporated into #89. Redundant PR #86 was closed without another deployment, not accepted as performance UAT. Future register conversions, bronze routing and sponsor work require separate scope.

## Member Admin V1.1.1 review

[Scope and Owner UAT](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7673200751) · [Final Jersey name rule](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7673295776) · [TH/EN evidence and test matrix](../evidence/issue-102/v111/README.md). Tested application `44d23ce8e8ab3b96655ba900920bb7780cfc72ab`. Development only.

- Register shows two age lines. Profile and live editor use complete calendar years, months and days in Bangkok. Anchor each month to the original birth day or the last day of a shorter month (29 Feb → 28 Feb in a non-leap year). A partial, invalid or future date has no precise age. A valid Buddhist year still has its own year-based value. Eligibility, registration and CSV ages remain unchanged.
- Admin-only, on-demand fields: optional contact email and jersey name. A single member-ID-bound detail action reads the private fields and current registry projection. Only a verified linked login address is shown; pending/absent is not linked; inaccessible, ambiguous or unverified is unavailable. Change login at Member Access, never by editing contact email. No Auth, role, session or grant mutation.
- Latin letters in jersey names uppercase immediately during typing/paste and again at save. Trim outer whitespace, retain Thai, punctuation and internal spacing; cap at 40 Unicode code points after casing. Neither field is unique or backfilled. Explicit clear saves null, omission leaves data untouched. New columns never enter the shared list/registration serialization, public Team, Tactical Studio or CSV.
- Status and classification use labeled chips; enabled/active green, hidden/inactive gray. Existing list, profile and editor remain in place.

**Reviewed release procedure (execution recorded below).** Before any release, obtain independent review, explicit Owner authorization and the required recovery point. Reconfirm existing column ACLs and reviewed candidate. Apply only `20261213133830_member_private_contact_and_jersey.sql` then run `scripts/sql/verify_member_private_details.sql` (metadata only, read-only, rollback). Stop unless it passes. Then deploy the reviewed application once and smoke only the changed Admin surfaces. No real member writes in a smoke test. If application rollback is needed, restore the prior app (`9344fa4`); leave the private nullable columns in place to preserve entered data. Do not drop columns or broaden grants as a rollback shortcut.

## Member Admin V1.1.1 Production

[Release evidence](https://github.com/kswlawclub/ksw-web/pull/105#issuecomment-7673818920). Approved `a91b625` and merge `3340ebb` share the same tree. Canonical Production READY after one deployment. Recovery archive integrity and member-table fingerprint matched the restored snapshot. Exactly one hosted ledger entry (`20261213140621`); both fields passed the reviewed nullable/no-default, effective privilege and RLS verifier. The heap and old-column data fingerprint were unchanged.

Eight signed-out requests passed, including protected register redirects, public Team HTML/RSC and session denial. Authenticated UI remains unverified in Production because the designated browser profile could not be established on the connected sessions. [Owner UAT](https://ksw-web-rho.vercel.app/admin/members): inspect the two ages, labeled status colors, contact vs read-only login email and the jersey-name input; close without saving a real record. Keep #102 open for acceptance. No repeated suite, OTP, or change to real member data. App-only rollback target: `9344fa4`; retain the two private columns.
