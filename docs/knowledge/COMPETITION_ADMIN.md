# Competition Admin Center V1.1

[Issue #117](https://github.com/kswlawclub/ksw-web/issues/117) · Review candidate only. Based on application `144a62b` with the #116 release notes (`6b8ce4a`). The deployed application does not depend on this proposal.

## Register and matchday

- [Register](../../src/app/admin/competitions/competition-register.tsx): search name, season or slug. Filter format, season, publication and classification. Sort by creation, start date or name. An exact count and a stable ID tiebreaker bound each request to 20 rows. Return from the workspace in the same tab restores filters, page and scroll when session storage is available.
- Names and the more button open details first. The existing editor handles the competition and cover. After creation, classification has a separate save. An unsuccessful classification leaves the created competition intact; retry the classification on that ID, not creation. Existing records can be classified from details. The default excludes only explicit test records.
- [Workspace](../../src/app/admin/competitions/%5Bid%5D/page.tsx): compact context, separate publication and season state, format-specific shortcuts and collapsible setup. Cup group match inputs use Bangkok local time. No changes to engine, draw, scoring, advancement, matchweek, publication or deletion contracts.
- [Organizer](../../src/components/admin-organizer-cup.tsx): search and filter by date, venue, stage/group and result availability. Unbound slots show sources and cannot be scored. Filter state survives revisions; stale decisions close. Corrections, tie decisions, rescheduling and completion still use the [Standard Cup](STANDARD_CUP.md) checks.
- Count distinct active competition entries, not all teams. Count cup groups independently. Organizer progress uses slots (including pending and bronze) once; only completed/finished linked results with both scores advance the numerator. Other formats use fixtures, scoped to the current version for a configured Standard League. Missing schedule and failed reads are not played matches.

## Data and release gate

[Guarded actions](../../src/app/admin/competitions/register-actions.ts) require the Admin session before service access. Hosted catalog inspection found no classification on competitions. The [proposed migration](../../supabase/migrations/20261218103000_competition_admin_register.sql) adds only:

1. `competition_admin_classifications`: one row per league ID, real or test, removed with its parent. RLS enabled, service select/insert/update only. Missing = unknown. No inference, seed, backfill or change to eligibility, publication, public pages or overview.
2. `admin_competition_register`: service-only SELECT, security invoker. Separate counts avoid join fan-out. No changes to underlying policies or grants.

Tier B presentation plus Tier C schema dependency. Stop at Draft PR. For a separately authorized release, confirm target, approved SHA, recovery point and schema prerequisites, apply only the new migration once, then run the [read-only verifier](../../scripts/sql/verify_competition_admin_register.sql). Require true and no failures, plus a guarded Admin read through the actual API before release. Stop on failure; do not broaden grants. An error in the transaction rolls back both additions. After a release, restore application `144a62b` on regression, retaining the isolated table/view and classifications. Any later removal needs separate review.

Keep [#87](https://github.com/kswlawclub/ksw-web/issues/87) open: authenticated projection pending. Organizer activation still requires a positive authorized read RPC, confirmed rules and data, and separate Owner approval. No actual competition or activation is needed for this review.

## Local evidence

The [focused suite](../../scripts/competition-center.test.mjs) uses a fresh socket-only PostgreSQL cluster, not a hosted database. With local PostgreSQL binaries in PGBIN, a loopback-only production build and a local Playwright module in KSW_PLAYWRIGHT_MODULE, run `NODE_ENV=production node --experimental-strip-types scripts/competition-center.test.mjs --competition-center`. The [browser fixture](../../scripts/competition-center.browser.mjs) uses a local REST adapter; organizer writes execute against the isolated SQL contract. This does not certify hosted access.

Synthetic views: [mobile register](../evidence/issue-117/register-390.webp), [details](../evidence/issue-117/details-375.webp), [matchday](../evidence/issue-117/workspace-390.webp), [score entry](../evidence/issue-117/score-390.webp), [desktop register](../evidence/issue-117/register-1440.webp), [schedule](../evidence/issue-117/workspace-1440.webp), [Council](../evidence/issue-117/council-1440.webp).
