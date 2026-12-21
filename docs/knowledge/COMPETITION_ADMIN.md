# Competition Admin Center V1.1

[Issue #117](https://github.com/kswlawclub/ksw-web/issues/117) · [Reviewed PR #118](https://github.com/kswlawclub/ksw-web/pull/118#issuecomment-7838410307) · [Owner release authorization](https://github.com/kswlawclub/ksw-web/pull/118#issuecomment-7838509319). Based on application `144a62b` with the #116 release notes (`6b8ce4a`). **Production READY on 21 Dec 2026.** [Release record](https://github.com/kswlawclub/ksw-web/pull/118#issuecomment-7911101841).

## Cup Workspace V1.2

[Issue #119](https://github.com/kswlawclub/ksw-web/issues/119) · **Tier B · Production READY 21 Dec 2026, Owner UAT pending.** [Independent PASS](https://github.com/kswlawclub/ksw-web/pull/120#issuecomment-7917174725) and [Owner authorization](https://github.com/kswlawclub/ksw-web/pull/120#issuecomment-7917224763) apply to `cb35edd`. Standard Cup, organizer mode and Council Cup use one [workspace](../../src/components/admin-cup-competition-workspace.tsx). The register, other formats, public pages, engine, guarded actions and data contracts are unchanged.

- [Navigation](../../src/components/admin-cup-navigation.tsx) distinguishes the selected view from workflow progress. Select a single section on mobile or desktop. Existing fragment links still select the right context. Changing views does not submit edits. Save a quota explicitly.
- [View helpers](../../src/lib/admin-cup-view.ts) keep search, sorting and filtering separate from draw order. Only authoritative mappings supply draw codes. Select one group to inspect progress and standings. A provisional cutoff is not approval; unresolved and zero-result cases do not confer qualification.
- Ordinary fixture creation and organizer preview/lock are distinct. The estimate excludes optional unconfigured placement. After lock, distinguish planned slots, bound fixtures and played results. Use the existing score and correction path, never score an unbound slot.
- Choose a knockout round and, for Council, a division. Pending sources stay visible. Only configured placement matches count. Read titles separately for Council. Keep all approvals, ties, routing and close/reopen guards in the existing engine.

Focused local evidence (synthetic only): [view tests](../../scripts/cup-workspace.test.mjs), [workspace browser checks](../../scripts/cup-workspace.browser.mjs) via the local suite below with `--competition-center --cup-workspace`, and [organizer lifecycle](../../scripts/standard-cup.browser.mjs) with `KSW_CUP_BROWSER=1`. Covered 320/375/390/1280/1440 px. [Mobile](../evidence/issue-119/workspace-390.webp) · [Desktop](../evidence/issue-119/workspace-1440.webp) · [Groups](../evidence/issue-119/group-375.webp) · [Council](../evidence/issue-119/council-1440.webp).

### Cup Workspace release and recovery

[PR #120 release and smoke](https://github.com/kswlawclub/ksw-web/pull/120#issuecomment-7917386707): merged with an expected-head check onto `8324984` as `272f927`. The reviewed and merged Git trees match. One Git-triggered Production deployment; canonical alias READY on the merge SHA at 15:31 UTC. No preview or database step. If needed, restore only the application to `8324984`.

Guest checks: archive 200 without the private draft; its public detail returned the expected Next.js 404 boundary, not a server error. Register and draft workspace each redirected to Admin login (307), form 200. No signed-in Production UI claim at release. Later [#87 organizer use](https://github.com/kswlawclub/ksw-web/issues/87#issuecomment-7918899601) verified the authorized reader and one successful lock, not general UAT.

Owner next: inspect the existing hidden draft privately. Switch teams, groups and program views without saving. Do not change rules, generate fixtures, lock, activate, score or publish. Keep #119 and #117 acceptance separate. The [#87 program](STANDARD_CUP.md#draft-preparation-gate) is now locked at revision 1, still private. Official rule differences remain pending.

## Score Entry Refinement V1.0

[Owner scope #121](https://github.com/kswlawclub/ksw-web/issues/121) starts at `272f927`. [Organizer editor](../../src/components/admin-organizer-cup.tsx) only. Collapsed rows retain the matchup. Expanded rows keep fixture context and the existing result; each team name labels the column bound to that match's team ID. A non-group tie with both scores filled exposes a second aligned row. No draw-order inference, engine, save, scheduling or ordinary home/away changes.

Run the local harness below with `--score-entry` after `--competition-center`. [Synthetic browser checks](../../scripts/score-entry.browser.mjs): keyed readback of 2-1, 0-3 and 0-0 group scores, knockout 0-0 (3-5), placement 1-1 (5-4), protected corrections, pending sources, double submit, keyboard and filter/focus retention. Inspect [group](../evidence/issue-121/score-390.webp) and shootouts at [320](../evidence/issue-121/shootout-320.webp), [390](../evidence/issue-121/shootout-390.webp) and [1440](../evidence/issue-121/shootout-1440.webp). All writes and screenshots are synthetic. No live result-entry test.

### Score entry release and recovery

[PR #123](https://github.com/kswlawclub/ksw-web/pull/123#issuecomment-7919630310) · 21 Dec 2026 16:47 UTC. Focused tests 2/2, lint, build and diff passed. Exact-head merge of `484c240` as `6e19cec`, identical tree. One Git deployment READY on canonical main. Restore application only to `272f927` if necessary.

Signed-in read-only Production: both visible labels and numeric accessible names matched the bound pair in order. Group filter and fixture metadata remained. Both fields blank, save disabled, no group shootout. No input or save. Guest register/workspace 307 to login, login 200, archive 200 without draft, hidden detail 404. Scoped before/after: revision 1, 80 planned, 64 scheduled, zero results, hidden. [Owner UAT PASS, #121 closed](https://github.com/kswlawclub/ksw-web/issues/121#issuecomment-7919861071); do not use the live draft for shootout testing.

## Register and matchday

- [Register](../../src/app/admin/competitions/competition-register.tsx): search name, season or slug. Filter format, season, publication and classification. Sort by creation, start date or name. An exact count and a stable ID tiebreaker bound each request to 20 rows. Return from the workspace in the same tab restores filters, page and scroll when session storage is available.
- Names and the more button open details first. The existing editor handles the competition and cover. After creation, classification has a separate save. An unsuccessful classification leaves the created competition intact; retry the classification on that ID, not creation. Existing records can be classified from details. The default excludes only explicit test records.
- [Workspace](../../src/app/admin/competitions/%5Bid%5D/page.tsx): compact context, separate publication and season state, format-specific shortcuts and collapsible setup. Cup group match inputs use Bangkok local time. No changes to engine, draw, scoring, advancement, matchweek, publication or deletion contracts.
- [Organizer](../../src/components/admin-organizer-cup.tsx): search and filter by date, venue, stage/group and result availability. Unbound slots show sources and cannot be scored. Filter state survives revisions; stale decisions close. Corrections, tie decisions, rescheduling and completion still use the [Standard Cup](STANDARD_CUP.md) checks.
- Count distinct active competition entries, not all teams. Count cup groups independently. Organizer progress uses slots (including pending and bronze) once; only completed/finished linked results with both scores advance the numerator. Other formats use fixtures, scoped to the current version for a configured Standard League. Missing schedule and failed reads are not played matches.

## Data and release gate

[Guarded actions](../../src/app/admin/competitions/register-actions.ts) require the Admin session before service access. Hosted catalog inspection found no classification on competitions. The [migration](../../supabase/migrations/20261218103000_competition_admin_register.sql) adds only:

1. `competition_admin_classifications`: one row per league ID, real or test, removed with its parent. RLS enabled, service select/insert/update only. Missing = unknown. No inference, seed, backfill or change to eligibility, publication, public pages or overview.
2. `admin_competition_register`: service-only SELECT, security invoker. Separate counts avoid join fan-out. No changes to underlying policies or grants.

Tier B presentation plus Tier C schema dependency. [Database checkpoint](https://github.com/kswlawclub/ksw-web/pull/118#issuecomment-7838751544), 18 Dec 2026: the previously restored archive and #116 supplement matched all nine relevant tables. Applied only the new migration once; one hosted ledger entry `20261218111204`, one statement, SHA-256 `3cf0a848970a700c476e2745d074c058ecd7b43b3c419013774b9af71a5b0cef` matching reviewed head `b599185`. [Read-only verifier](../../scripts/sql/verify_competition_admin_register.sql) passed under the service role with no failed checks. All source fingerprints unchanged, labels unknown, no opt-ins. Anonymous REST control 200; restricted view and metadata each 401 / 42501. Do not repeat the migration or recovery work.

## Production release and recovery

[Signed-in check](https://github.com/kswlawclub/ksw-web/pull/118#issuecomment-7911027202) on 21 Dec 2026: the Owner verified populated register rows, classifications, metrics and an existing Council Cup workspace on the protected build. REST returned 200 for the register projection, workspace metrics and the cup configuration including `organizer_revision`. No private screenshots published.

[Production release and smoke](https://github.com/kswlawclub/ksw-web/pull/118#issuecomment-7911101841): merged reviewed `b599185` as `8324984`, identical tree. One Git deployment, canonical Production READY at the merge SHA. Archive and published league with standings/results 200. Unpublished cup absent and 404. Guest register and existing cup workspace redirected to login (307), login form 200. Release smoke covered guest access only. Later signed-in Owner observations led to [Issue #119](https://github.com/kswlawclub/ksw-web/issues/119); this is partial evidence, not full acceptance. Keep #117 open for [Owner UAT](https://ksw-web-rho.vercel.app/admin/competitions). No changes to competition records, classification, scoring or publication.

On compatibility failure restore the application to `144a62b` and retain the isolated table/view and classifications. Do not broaden grants, replay SQL or drop metadata.

Keep [#87](https://github.com/kswlawclub/ksw-web/issues/87) open: authenticated cup projection verified on the protected build. Organizer activation still requires a positive authorized read RPC, confirmed rules and data, and separate Owner approval. Preserve the [private draft](STANDARD_CUP.md#draft-preparation-gate). Do not recreate, configure, lock or activate it for #119.

## Local evidence

The [focused suite](../../scripts/competition-center.test.mjs) uses a fresh socket-only PostgreSQL cluster, not a hosted database. With local PostgreSQL binaries in PGBIN, a loopback-only production build and a local Playwright module in KSW_PLAYWRIGHT_MODULE, run `NODE_ENV=production node --experimental-strip-types scripts/competition-center.test.mjs --competition-center`. The [browser fixture](../../scripts/competition-center.browser.mjs) uses a local REST adapter; organizer writes execute against the isolated SQL contract. This does not certify hosted access.

Synthetic views: [mobile register](../evidence/issue-117/register-390.webp), [details](../evidence/issue-117/details-375.webp), [matchday](../evidence/issue-117/workspace-390.webp), [score entry](../evidence/issue-117/score-390.webp), [desktop register](../evidence/issue-117/register-1440.webp), [schedule](../evidence/issue-117/workspace-1440.webp), [Council](../evidence/issue-117/council-1440.webp).
