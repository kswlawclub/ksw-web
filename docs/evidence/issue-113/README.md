# Team Center V1.1: candidate evidence

[Approved scope #113](https://github.com/kswlawclub/ksw-web/issues/113). Synthetic data only. TH/EN in isolated Chromium, at 320, 390, 1280 and 1440 CSS px; short-screen editor additionally exercised at 350px high. These are not hosted or physical-device screenshots.

| View | Thai mobile / desktop | English mobile / desktop |
| --- | --- | --- |
| Register | [390](register-th-390.webp) / [1440](register-th-1440.webp) | [390](register-en-390.webp) / [1440](register-en-1440.webp) |
| View profile | [390](profile-th-390.webp) / [1440](profile-th-1440.webp) | [390](profile-en-390.webp) / [1440](profile-en-1440.webp) |
| Editor | [390](editor-th-390.webp) / [1440](editor-th-1440.webp) | [390](editor-en-390.webp) / [1440](editor-en-1440.webp) |

**Register.** 108 synthetic teams (36 real, 36 test, 36 without metadata); default matched 72. Verified search by short name, classification/affiliation/active filters, count, ordering, reset and 20 per page. Search/filter/page generated no new register reads. Save returned to the profile, refreshed once and preserved page two. Unit tests cover numeric name sorting, newest/oldest, missing dates and page clamp.

**Dialogs.** Saved logo uses contain or a fallback; no storage changes. Name/eye opens the same profile; changing to Edit does not submit. Tested dirty cancel, blank classification on new team, explicit create, edit, duplicate submit prevention, save failure/retry retaining a compressed file and using the existing upload result once. Tested wheel/touch internal scrolling to the end, persistent footer, fixed backdrop, Escape, focus and scroll return. No real member/team media or identifiers in evidence.

**Competition context.** Exercised the existing active participant + order display, search/selection source independent of classification, multi-assign/reactivate and soft remove using fixture relations. Match-referenced removal, match-referenced deletion and participant-referenced deletion were denied by the real server actions with a fake backend. No team deleted. Also ran the three existing public competition read-efficiency regressions. No changes to public queries or the competition engine.

## Tier C: database and release

- Read-only hosted catalog and caller inspection: `public.teams` has no classification and both guest roles have table-level SELECT. Its columns and grants are unchanged. No hosted rows were read for classification. Public participant/competition readers still use their original projections.
- [Migration](../../../supabase/migrations/20261213160404_admin_team_classification.sql): new service-only metadata relation, one explicit real/test per team ID; missing row = unclassified. RLS enabled, no public policy or privileges; service-only security-invoker transactional RPC. FK cascades only the metadata if a legitimate parent deletion ever occurs. No existing team/participant update, no seed or inferred classifications. New UI requires a type. Older payloads omit the type and never change metadata.
- Isolated PostgreSQL contract: applied migration against a fresh private Unix-socket cluster with synthetic references and permissive default ACLs. Physical row snapshots of existing teams/matches/participants survived installation. Guest roles retained old team reads but were denied private metadata SELECT/INSERT and RPC. Service classified save/retry worked; the same create ID cannot overwrite another team. Forced second-write failure rolled back canonical insert/update. Previous-style updates/creates still worked without losing classifications. [Read-only verifier](../../../scripts/sql/verify_team_admin_classification.sql) passed in the isolated DB.
- Before release: independent Tier C review and separate explicit Owner approval for exact candidate and Production migration. Reconfirm target, existing recovery point and current schema/ACLs; apply only the approved migration once, run the read-only verifier, and release the app only after PASS. Stop on schema drift or privilege failure. Application rollback: return to `130fc87`, **leave the additive metadata and RPC in place**; do not drop data or attempt automatic reclassification. No hosted apply, real writes, migration rollback, standalone docs deployment or release in this candidate.
