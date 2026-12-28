# Activity Center V1.1.2 | Tier C release

**[Activity Center V1.1.2 · Production ON · 28 Dec 2026](https://github.com/kswlawclub/ksw-web/pull/169#issuecomment-8139736897).** [Review PASS](https://github.com/kswlawclub/ksw-web/pull/169#issuecomment-8139322558) · [Owner GO](https://github.com/kswlawclub/ksw-web/pull/169#issuecomment-8139448569) · [Owner UAT PASS](https://github.com/kswlawclub/ksw-web/issues/168#issuecomment-8139967734). PR #169 `112fad8` merged at `bbf8690` (identical tree). One Git deployment READY on both domains at 04:59:59 UTC.

Private scoped recovery and isolated PG17 restore passed 26/26. Installed only `20261228034820` once (ledger `20261228045804`). **Do not replay.** Use [the deadline verifier](../../../scripts/sql/verify_activity_multiday_deadline.sql) after this upgrade, not the superseded Activity fingerprints. Result true/[]; Hub, fixed counter and intake decisions PASS. Old-client service readback before merge and after deployment PASS. 34/34 no-write HTTP checks before and after. Activity rows, replies, log, roster, grants, intake requests and window matched at comparison. Hub and Activity remain ON. The canonical intake window remains open.

Seven service-only RPCs, one private helper and three private RLS tables retained. Both file digests below verified. The approved deadline constraint and management routine were the only observed Activity definition changes. No additional deploy, configuration change, live test, grant or outreach. No rollback required.

[Owner UAT PASS · #168](https://github.com/kswlawclub/ksw-web/issues/168#issuecomment-8139967734). Owner accepted the signed-in date editor and LINE copy on `bbf8690`; #168 is closed. [Subsequent LINE check](https://github.com/kswlawclub/ksw-web/issues/166#issuecomment-8140431130): Thai Activity card and KSW art confirmed for one new formal link, alongside a Maps card and a 40–44 entry. Not proof of recovery on the earlier URL. Android, OTP/return and remaining retry/rejoin checks stay separate under #164/#166.

## Original candidate

[Combined work order](https://github.com/kswlawclub/ksw-web/issues/168#issuecomment-8138018294). Baseline `c33c737` with the pending [#166 release record](../issue-166/README.md). Candidate only. No hosted SQL writes, changes to settings, live registrations or outbound messages. No new package or service. Branch Git deployments disabled.

## Screens

Isolated Chrome, touch and keyboard, synthetic data. Viewport widths in CSS pixels. Calendar images show the dialog itself. The old draft has an earlier cutoff; the new one shows a same-evening cutoff **after** start. The same explicit reference year is retained. The other rows are disposable fixtures.

| Width | Draft | Link copied | Thai calendar |
| --- | --- | --- | --- |
| 320 | [Before](before-draft-320.png) / [After](draft-320.png) | [Before](before-copy-320.png) / [After](copy-320.png) | [Open](calendar-320.png) |
| 390 | [Before](before-draft-390.png) / [After](draft-390.png) | [Before](before-copy-390.png) / [After](copy-390.png) | [Open](calendar-390.png) |
| 1440 | [Before](before-draft-1440.png) / [After](draft-1440.png) | [Before](before-copy-1440.png) / [After](copy-1440.png) | [Open](calendar-1440.png) |

English examples: [one-day default](default-en-320.png) · [summary copied](copy-en-320.png).

## Checks

- Next production build with loopback endpoints; scoped ESLint. 40 passing Node tests across activities, Hub, access, OTP flow, intake, editor, recovery and orchestration. [Formatter and date cases](../../../scripts/member-access/activities.test.mjs): BE/CE, leap day and midnight, invalid date/minute/24:00, invitations vs summaries, 0 and 180 entries, numbering across formal groups, unclassified members, warnings, canonical links, map allowlist and privacy.
- [Browser](../../../scripts/member-access/activity-browser.mjs): 320/390/1440, Thai and English, touch and keyboard navigation, saved same-day end, edited default cutoff follows start, custom retained after toggle/edit, failed save retains fields, blocked duration removal after publication. No document overflow; control heights and button geometry checked. All three copy actions waited for clipboard resolution; only the target confirmed for 2.5 seconds. Rapid repeat, event switch, failed snapshot and unavailable/denied clipboard tested. Direct URL only. No actual LINE sending.
- [Upgrade fixture](../../../scripts/member-access/activity-fixture.mjs): disposable PostgreSQL 17 and PostgREST with authenticator loading safeupdate. Negative control (unguarded update in a disposable scratch table) refused with SQLSTATE `21000`. Installed the exact new file over V1.0 and V1.1 state. Compared full activity rows, replies, log, grants, access contracts, owners, routine OIDs and ACLs before/after. Reapplying fails the predecessor guard. Prior create/edit/publish/answer payloads work after upgrade. New Activity verifier returned `true | []`; Hub, fixed intake counter and intake decisions passed. Guest, session, origin, revocation and role restrictions retained.
- [Boundary tests](../../../scripts/member-access/activity-deadlines.mjs): 8 Jan 07:00 start, 18:00 cutoff, 10 Jan 18:00 end; exact end accepted, one minute late rejected. Bangkok midnight crossing vs UTC-only day change; ordinary, absent, same-day and invalid ends rejected for late cutoff at HTTP and DB boundaries. Create/edit/publish deadlines checked by DB clock. Frozen terms, shortened/removed end, post-start registration, concurrent duplication, change and stale requests checked against persisted replies/receipts. Close, cancellation, expiry and edit/answer races covered. Member return via simulated LINE user agent and local inbox is not native-device acceptance.

## Release and recovery

Steps 1–4 completed through no-write smoke. Owner acceptance is recorded above. This is the original plan for audit, not an instruction to reinstall.

1. Require independent review and separate Owner Production GO for the exact head. Verify project, main, target, recovery and current Activity/Hub/intake contracts. Confirm prior migrations already installed and this change absent. Compare live guard definitions and service readback before proceeding. Stop on mismatch, lock timeout, missing recovery or ambiguous ledger.
2. Database first: apply only [20261228034820](../../../supabase/migrations/20261228034820_activity_multiday_deadline.sql) once (SHA-256 `2fa03068e17d4adbb65cf61d7a567b2850af078efe6c9c3f415917e39a235fa5`). One transaction, 3s lock timeout. Only the old cutoff check and the existing V1.1 management routine change. Atomic create includes end and map. No backfill, permission change or member RPC change.
3. Run the [read-only verifier](../../../scripts/sql/verify_activity_multiday_deadline.sql) (SHA-256 `5ac83d7b086074559833e15e47f7391d288cf1870959cbe0bf80d3e862b427d5`) **instead of** the V1.1 fingerprint verifier after upgrade. Require true/empty failures, unchanged history and permissions, prior Hub and intake checks and old-client readback before merge. If commit outcome is uncertain, reconcile ledger, routine and constraint fingerprints; never retry blindly.
4. Only under release approval: merge the reviewed head, verify one READY deployment, both hosts and authorized read-only Admin/member smoke. Confirm flags and replies unchanged. No real test events or unsolicited messages. Owner device UAT is separate.
5. On transaction failure leave the old app in place. If the new schema is installed, preserve it and all current records. Pause organizer writes and sharing on any mismatch. An application rollback to the previous READY version can still read existing records, but V1.1 forms/server may reject drafts with later deadlines or block valid amendments. Do not truncate deadlines, replay migrations, restore stale answers or reinstate the old constraint over valid new rows. Resume only with a verified compatible application.

The device record above supersedes the original preview checkpoint for the new URL only.
