# Activity Center V1.1 | Tier C review

[Issue #166](https://github.com/kswlawclub/ksw-web/issues/166). [Production record](https://github.com/kswlawclub/ksw-web/pull/167#issuecomment-8137428695) · [Owner UAT pending](https://github.com/kswlawclub/ksw-web/issues/166#issuecomment-8137436514).

**[Activity Center V1.1 · #166](https://github.com/kswlawclub/ksw-web/issues/166#issuecomment-8137436514) · Production ON · 28 Dec 2026.** [Exact-head Owner GO](https://github.com/kswlawclub/ksw-web/pull/167#issuecomment-8137126744) · [#167 evidence](https://github.com/kswlawclub/ksw-web/pull/167#issuecomment-8137428695). `3a70bd7` merged as `c33c737` (same tree). One Git deployment READY on both domains at 03:02:01 UTC. No additional deployment or configuration change. Supersedes the development-only checkpoint.

Protected Activity recovery and isolated PG17 restore passed 26/26. Installed only `20261228000100` (ledger `20261228030004`) once; **do not replay**. Use the [V1.1 verifier](../../scripts/sql/verify_member_activity_refinements.sql) instead of V1.0 after upgrade. V1.1 true/[], Hub, counter and intake-decision verifiers PASS. Old service readback before merge and extended readback after deploy PASS. 34/34 public GET checks before and after; 6/6 additional LINE-agent HTTP checks. All prior activity data, receipts, original ACLs, grants, roster, intake requests and window unchanged at comparison. Activity and Hub remain ON; email intake open on canonical site.

**Next: Owner acceptance, not a general rollout.** Refresh existing sessions after deployment. Signed-in browser inspection pending (designated profile not verified). HTTP metadata is not native LINE acceptance. Keep #164 and #166 open for actual preview, Maps, date range, sign-in return, retry/rejoin and Admin reconciliation on iPhone and consenting Android. No new pilot, actual tournament, invitation, OTP or grant under this release. Preserve all additive fields and receipts on application fallback; pause organizer edits/sharing until the compatible app is restored. [Scoped recovery and limitations](../evidence/issue-166/README.md#db-first-gate-and-recovery).

## Original development checkpoint

Baseline `3cbced9`, V1.0 ON. No hosted writes, outreach, tournament, rollout, feature switch, package or service change.

## Touch evidence

Synthetic records and a dummy pin. No real names, links to activities, cookies or OTPs. Screenshots from the local production build:

| Surface | Evidence |
| --- | --- |
| Mode first, Thai date controls, optional range and pin | [320](draft-320.png) · [1440](draft-1440.png) |
| Admin follow-up with refreshed totals and a list expanded | [390](admin-390.png) |
| Published change, retained reply, deadline, bands and map | [320](updated-320.png) · [390](updated-390.png) · [1440](updated-1440.png) |
| Irreversible cancellation with historical reply, no controls | [390](canceled-390.png) |

The example deliberately keeps BE 2570 after changing the suggested start year (2030 CE / 2573 BE). A reference year is not a quota or a playing assignment. Event time is Bangkok; a multi-day tournament or a league day with multiple matches uses one event and the existing note. A blank venue uses a neutral “ไม่ระบุสถานที่” label for the required V1.0 venue field. Search constructs a Maps query, not a pin. Only an explicitly saved URL is shared. The host/path and query are checked without network resolution; the organizer must verify the actual pin.

## Local acceptance

- **Build and regression:** isolated checkout, no hosted configuration, Next production build, scoped ESLint (14 files), 38/38 focused Node tests, diff check. Repeat the [V1.0 local setup](../issue-164/README.md#local-proof) with the [pinned PG17 module](../issue-156/INCIDENT.md#reproduction) and the current scripts. Run the three modes serially. No external provider delivery. Local OTP and clipboard emulation do not establish delivery or native share behavior.
- **KSW_ACTIVITY_ONLY:** [upgrade fixture](../../../scripts/member-access/activity-fixture.mjs) on PostgreSQL 17 and PostgREST. Actual authenticator negative control 400 / 21000. V1.0 installed first; created ordinary, formal, closed, draft and pilot-like join then decline. Compared stored old fields, answers and audit before/after; retry of migration refused. Service-only RPCs, direct role denial, original grants and Hub/intake contracts verified. Invalid or non-finite ranges and spoofed pins rejected. Old draft edit preserved new end and map. Old reads still see closed and a cancellation label; both writers reject a canceled event.
- **Concurrency:** duplicate retries retained one receipt; competing answers, close, published edit, cancellation and revocation serialized. A reply that committed before a competing change may require a refresh instead of a success notice. Tested stale revision and stamp, forged member, missing Admin session, illegal fields, cutoff, draft, inactive and expired credentials. Same URL, references, cutoff and receipts survived edits; closed stayed closed. Roster snapshot is Admin-only, live eligibility is not enrollment history. Active respondents with lost access remain in their original groups; inactive responses are separate. All joins still count, inactive display names are masked outside Admin.
- **[Browser](../../../scripts/member-access/activity-browser.mjs):** isolated Chrome touch at 320/390/1440, no viewport overflow; button/input/summary controls at least 44px. Draft, edit, publish, direct return after bad code and resend, join/decline/rejoin, reload, Hub, all bands (2/2/2/2/3/2 and 2 for review), stale tab after edit/close, cancel confirmation and dismissal. Checked encoded search and saved pin href, not third-party navigation. Fresh summary despite older Admin screen, invitation, direct link and denied clipboard fallback. [Pure checks](../../../scripts/member-access/activities.test.mjs) include empty and 180-name lists, grouping, map allowlist and redaction.
- **KSW_MEMBER_HUB_ONLY / KSW_EMAIL_INTAKE_ONLY:** both passed separately on loopback. Existing session, OTP, viewer, dual-session, Finance/Tactical navigation and revocation checks; intake guard failure, counter fix, collection window, conflict, eligibility and enrollment decisions. No changes to these policies.
- **Preview diagnosis:** public guest GET with a synthetic UUID on the canonical domain returned 307 private/no-store to typed login, then 200 no-store/noindex with account title and no OG card. Candidate fixture checks a Line-Poker user agent with both present and absent IDs: same redirect, Thai generic activity title in the initial login head, Home artwork, no event facts. No extra route, public lookup or crawler-specific access. Native LINE preview remains unverified.

## DB-first gate and recovery

Approved sequence below has already been executed through deployment and HTTP checks. Do not replay migration or deploy again for documentation. Remaining acceptance is separate.

| File | SHA-256 |
| --- | --- |
| [20261228000100](../../../supabase/migrations/20261228000100_member_activity_refinements.sql) | `6fe0b1bd6a78e0a9a349992f4a4c5d806fe86aafb6e799ba86d6518ab0dcdb01` |
| [V1.1 verifier](../../../scripts/sql/verify_member_activity_refinements.sql) | `021215052d660bd7078d290b802af1ad3e678fece4dce66d4dbf4a44fe9956eb` |

1. **Stop at review.** Separate Owner GO for an exact SHA. Reconfirm KSW identity, deployed baseline and feature ON, migration ledger, safeupdate, intake window, current grants and private counts including the pilot. Verify no drift, old [V1.0 contract](../../../scripts/sql/verify_member_activity_center.sql) and a usable protected recovery point. Do not replay installed SQL.
2. Before applying, capture the three private Activity relations, their constraints, routines and ACLs in protected storage. Rehearse restoration in isolation against matching member references: restore activities before responses and log, compare IDs, versions, receipts, counts and access boundaries. Never overwrite unrelated schemas or post-snapshot answers.
3. Apply only the reviewed migration once, before the application. It checks the prior function digests, ACLs, keys, RLS and connection guard, adds nullable fields, widens the operation check and preserves V1.0 signatures. The V1.1 verifier replaces the old hashes for snapshot and upcoming reads. Require `t|[]`, unchanged counts and prior [Hub](../../../scripts/sql/verify_member_hub_subject.sql), [intake](../../../scripts/sql/verify_member_intake_decisions.sql) and [counter](../../../scripts/sql/verify_member_email_intake_counter.sql) checks. Verify service API readback under the old app before merge.
4. On GO only, deploy the approved app once. Verify both aliases, signed-in access and guest redirects without changing live responses. On failure before commit the migration rolls back atomically. After commit, retain the additive DB and roll back **application only**. V1.0 lacks the new editor and revision stamp; pause corrections and sharing during fallback. It does not assign extension fields, cannot reopen a closed row, and sees canceled as closed with a prefixed title. Old tabs may need reload. If integrity is in question, stop writes under incident authority; recover only affected Activity objects from isolated restore after reconciling newer replies. No destructive down migration.
5. [Pilot update](https://github.com/kswlawclub/ksw-web/issues/164#issuecomment-8136181592): actual iPhone V1.0 join, decline, Admin readback and copy/share observed. Not a full repeat/rejoin/login-return pass; Android pending. Reuse the one authorized test only if still open and permitted, otherwise obtain separate pilot authorization. Before broad invitation require consenting iPhone and Android LINE checks of preview, signed-in and OTP return, date/map, change, retry, persistence and Admin readback. No general invitation authorized.
