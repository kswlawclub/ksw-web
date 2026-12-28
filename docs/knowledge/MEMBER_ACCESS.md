# Member Access V1: review and release

[Issue #13](https://github.com/kswlawclub/ksw-web/issues/13) is complete: the Owner confirmed [final V1.3.2 acceptance](https://github.com/kswlawclub/ksw-web/pull/38#issuecomment-7442497312). No real accounts or grants are seeded. Member Access is **off** unless the server setting `KSW_MEMBER_ACCESS_ENABLED` is exactly `true`.

## #172: First confirmed member access

**[Member Access V1.2 · #172](https://github.com/kswlawclub/ksw-web/issues/172) · Tier C Production READY · first confirmation ON · 28 Dec 2026.** [Release](https://github.com/kswlawclub/ksw-web/pull/173#issuecomment-8148002656) · [Owner UAT PASS · closed](https://github.com/kswlawclub/ksw-web/issues/172#issuecomment-8148471251). Production `81be32a` includes the once-only migration (ledger `20261228105447`); no separate flag or backfill. Do not reapply. This report does not replace the V1.4 identity workflow. Count only current active members with an eligible linked account and login permission. The first loaded, visible Hub, signed-in account or protected activity page acknowledges once for that binding. No receipt for OTP, redirect, guest, link preview or a provider timestamp. Existing sessions qualify on their next successful visit without signing in again. A failed receipt never changes access. There is no historical backfill or online status.

The private receipt key is the grant plus provider identity. Ordinary logout, expiry and rights-only revisions preserve it; a new account starts without proof. Confirmed requires a matching current snapshot and verified provider identity. Waiting means no confirmation yet for that binding, not that a person never logged in. Missing, inconsistent or unreadable evidence is unknown. No receipt timestamp is sent to the register.

One service-only report accompanies the existing registry. Reuse each required provider lookup once per snapshot, at most four concurrently. Cancellation eligibility remains independent. Filter the view, refresh the snapshot or manually copy all eligible groups with names, counts and one Bangkok as-of time. No individual times, addresses, roles, IDs or automatic messages. [Verification, limitations and recovery](../evidence/issue-172/README.md).

## V1.4: used-member email replacement

For the separately released canceled-registration recovery and its Owner UAT, see [#93 recovery](MEMBER_ACCESS_RECOVERY.md). It is not part of the V1.4 release below.

Released 7 Dec 2026. [Production evidence](https://github.com/kswlawclub/ksw-web/pull/42#issuecomment-7483340650): scoped restore passed, migration installed once (hosted ledger `20261207131746`), and canonical Production served the reviewed tree at main `3f6175d`. Signed-out Member, Admin and Finance checks passed. No real email was replaced or OTP sent during release smoke. The [Owner subsequently reported real-use UAT PASS](https://github.com/kswlawclub/ksw-web/pull/43#issuecomment-7483630523), completing [#41](https://github.com/kswlawclub/ksw-web/issues/41).

In the existing Admin editor, verify the person and their control of the new mailbox independently, enter the address, select the desired level, attest once and save. Changing the address resets the dropdown to no access. On interruption, inspect the disabled reservation and use **บันทึกต่อ**. Never create a second member or restore the old grant to finish a retry.

The service-only RPC locks the addresses, member, grant revision and provider identity. It checks durable ownership, permanently retires the old binding under a distinct audit reason, invalidates all KSW sessions, and reserves the replacement disabled in one transaction. The old Auth user remains intact. Provisioning may bind only an unused, email-only provider identity born for this reservation. Conflicts, ambiguous histories and pending challenges on the new identity fail closed. Only a fresh OTP on the replacement can issue a KSW cookie. Neither the 180-day ceiling nor Finance policy changes. See [server-only user creation](https://supabase.com/docs/reference/javascript/auth-admin-createuser), [email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless) and [session semantics](https://supabase.com/docs/guides/auth/sessions); denial does not depend on provider JWT expiry.

**Evidence:** In the disposable loopback build below, run `KSW_MEMBER_REPLACEMENT_ONLY=1 node --experimental-strip-types --test scripts/member-access/integration.test.mjs`. It uses actual GoTrue, Mailpit, Postgres and built Next actions. For the React DOM test, run `node --experimental-strip-types --test scripts/member-access/replacement-editor.test.mjs` with `KSW_TEST_DOM_MODULE` pointing at a test-only installation of jsdom 26.1.0. No hosted environment or real profile is needed.

**Release/recovery:** Independent exact-candidate review and separate Owner authorization first. Verify private restore point, preceding migrations, function-owner evidence access and checksum. Apply only the new migration, verify private ACLs, then release the matched app and smoke signed-out boundaries. No real replacement or rollout without separate scope. If release fails, roll back the app and retain the migration, tombstones and history. Retry a disabled reservation only after verification; unresolved ownership stays denied. Never undo a tombstone or regrant the old identity as rollback.

Operational context: the Owner [accepted the legacy-site redirect](https://github.com/kswlawclub/ksw-web/issues/39#issuecomment-7481484338); DNS migration is suspended, provider rollback unverified. The Owner [reported saving SMTP and signing in via OTP](https://github.com/kswlawclub/ksw-web/issues/40#issuecomment-7482341100); not independent sender/header or configuration readback.

## V1.3.2 single-entry email (accepted)

[Canonical release and smoke evidence](https://github.com/kswlawclub/ksw-web/pull/37#issuecomment-7442362192): Production verification was read-only; the secret's Production assignment was confirmed without reading its value. The desktop/mobile browser journey was tested in isolation on the reviewed tree. Final UAT was subsequently accepted by the Owner, not inferred from those checks.

When access is enabled, use **Member Access** in the footer or go directly to `/member`. After member sign-in, **My Account** in the footer and **Member Hub** in the header both open the existing account page. Signed-out visitors see no login prompt in the header. An Admin-only session retains its Admin and Finance links without being shown as a signed-in member.

Request a code once. The next screen displays the requested address as text and focuses the six-digit code field. Refreshing or retrying does not send mail. **ขอรหัสใหม่** makes a new, rate-limited request for the same address; **เปลี่ยนอีเมล** returns to a blank form. A missing or expired request also starts over with an explanation. None of these screens confirms whether an account exists.

The encrypted HTTP-only flow cookie is scoped to the member route, expires after ten minutes, and contains no OTP or permission. Verification and resend use the address from this cookie, not posted email. A resend rotates the flow reference; success, explicit change and logout clear it. The authenticated session, its absolute deadline and live grant checks are separate. Review against isolated GoTrue/Mailpit and the built application; no Production email, database change, provider configuration or backup is required. Rollback target: V1.3.1 application only.

## V1.3.1 sign-in feedback (released)

The member page shows progress while requesting an OTP, verifying it or logging out. A request leads to neutral inbox/Spam/Junk guidance; it does not confirm eligibility or delivery. The six-digit code is valid for 10 minutes; that is distinct from the unchanged 180-day maximum for an authenticated member session.

[Production evidence](https://github.com/kswlawclub/ksw-web/pull/35#issuecomment-7441665541) covers the canonical deployment and four signed-out, GET-only states. The [reviewed browser evidence](https://github.com/kswlawclub/ksw-web/pull/35#issuecomment-7441596440) covers pending feedback, suppression of repeat submissions, retry and logout on desktop/mobile. No database, backup or provider operation is part of this release. If application rollback is required, the preceding V1.3 application is the rollback target; do not revert grants or member sessions.

## V1.3 Admin workflow (released)

Open the selected person's access editor, check their name and current address, enter the correct email once, and select **no access**, **member login**, or **member login with Finance read**. For a new or changed binding, independently verify the person and the mailbox and attest once. Save once. A disabled enrollment is not permission to carry over the old rights. Disabling access retains the registration and invalidates sessions; canceling an erroneous unused registration is distinct and does not delete the member or provider account.

If retirement succeeds but provisioning is interrupted, the former identity stays denied. Use the replacement reservation and its current revision to retry; never grant the former identity as a fallback. A conflict, stale edit, successful prior use or uncertain history is not permission to bypass the database checks. OTP, live authorization, Finance projection and the absolute 180-day limit are unchanged.

Release gate: independently review the exact candidate and isolated browser evidence, then obtain separate Production approval. No SQL or provider configuration change. For rollback, restore the reviewed V1.2 application; retain grants, revocations and audit history. Do not replay a migration or undo a retirement. Any actual pilot correction requires separate authorization and confirmation of current denial through the designated KSW profile.

Candidate evidence: [synthetic Admin screenshots](../evidence/issue-13-v13/). In a disposable checkout with no hosted environment files, run the loopback build and three modes below; add `KSW_MEMBER_BROWSER_REENABLED=1` to the browser mode to exercise a separately re-enabled legacy binding. Use only local Mailpit and a temporary Chromium profile. Unit checks: `node --experimental-strip-types --test scripts/member-access/boundaries.test.mjs scripts/member-access/orchestration.test.mjs`. The full integration fixture checks protected Finance reads, not accounting operations.

## Identity and authorization (V1.0–V1.2 history)

- Manage Members → สิทธิ์เข้าใช้งานสมาชิก. The shared Admin verifies the person and mailbox out of band and selects an active member by stable ID or explicitly selects a non-member viewer. First reserve the unique normalized email and optional unique member ID in the database, with no permissions. Only the winning reservation may look up a verified Auth identity or provision one without an invitation. Binding and subsequent edits check the current revision. A provider success followed by an interrupted bind is **not** an atomic cross-service transaction: the reservation stays disabled and recoverable. An Auth account alone cannot read anything; login still requires OTP.
- Hard deletion clears the Auth ID, permissions and sessions, but retains the private reservation and immutable member/viewer association. To recover, Admin independently re-verifies the person, re-enters the original email and explicitly confirms recovery on that reservation. The replacement identity is bound with **neither login nor Finance rights**; a separate Admin edit and fresh OTP are needed. Never create a viewer to replace a member. An inactive member or mismatched/pending/unverified identity cannot be enabled, including through a stale form. For a changed mailbox, reconcile the original identity through a separately reviewed procedure; this screen cannot change the reserved email or member ID.
- Supabase generates, mails and verifies the one-time code; sign-in explicitly disables user creation. The same send response is returned for known, unknown and rate-limited addresses. Each eligible grant has an atomic ten-minute budget of three sends and eight verification attempts. Provider limits still apply. Redirects are fixed internal routes.
- The app needs no browser Supabase client or stored provider refresh token. The server exchanges a successful OTP response for a random HttpOnly, SameSite=Lax cookie (Secure in production). Only its digest is stored alongside the Auth session ID, grant revision and expiry. V1.0 sessions expire at the earlier of JWT expiry or one hour. Each private read checks current grant, Auth identity/email/ban/session, expiry and active membership. Member record updates conservatively require a fresh login. Changing permissions invalidates existing sessions; logout deletes only that browser's member session. Already viewed content cannot be recalled.

### V1.1 persistent login

- A fresh OTP creates a GoTrue session. Only at issuance, verify the returned access token is still current. The new service-only issuer returns the absolute database deadline: the earlier of Auth session creation plus 4,320 hours and any provider `not_after`, rounded down to a whole second for HTTP cookie precision. The cookie expires at that same instant. No read renews it. Existing V1.0 sessions are not extended. The individual grant itself has no 180-day expiry.
- [Supabase session lifecycle](https://supabase.com/docs/guides/auth/sessions): on the default Free settings, independent sessions may coexist and a JWT expiring does not itself end its Auth session. The application neither refreshes that JWT nor treats it as authority for later reads. A missing provider row or earlier provider deadline denies access. Paid inactivity, time-box and single-session controls can be enforced on refresh: reassess compatibility **before** enabling such settings; do not assume this non-refreshing design implements them.
- A lost cookie, logout, expiry or invalidation requires OTP again. For a lost/shared device, Admin revokes the person's grant to invalidate **all** devices immediately. Regrant never revives an old cookie. Removing a cookie locally does not invalidate a copy on a different device.
- **[Production release: PASS, feature OFF](https://github.com/kswlawclub/ksw-web/pull/29#issuecomment-7438924183).** The restore-tested archive and current pre-change schema/ledger/ACL supplement covered this additive issuer. Owner's dashboard readback confirmed single session OFF, time-box 0 and inactivity timeout 0. Applied only `20261205140000_member_session_lifetime.sql`. Supabase assigned ledger version `20261205133709`, name `member_session_lifetime`, SHA-256 `ae68d01da6b1c5d80945e58d7cba677b132db7d2e089d7d1070f5650bf9c76ee`. Do not replay either migration. Verified service-only application access, unchanged prior issuer/reader/logout ACLs and definitions, zero enrollment, canonical READY and anonymous access smoke. Activation/individual access require separate approval.
- **Rollback:** keep/turn the feature OFF. If the issuer has been used, invalidate outstanding member-session digests under recovery authorization before restoring V1.0; its shared read gate would otherwise accept their longer deadlines. Keep identities, grants and Admin sessions. The old issuer remains available; the new function is additive and can be left unused.
- Registry and service-only RPCs are inaccessible to anonymous and authenticated database roles. Audit records record shared Admin or Auth email-change events, not invented personal actor IDs. The proxy gates navigation; the server reader independently authorizes before the existing privileged cashbook RPC. Only the existing safe projection leaves the server. Admin authentication, evidence access, Finance math and posting are unchanged.

## V1.2 Admin corrections (candidate only)

**Pilot paused.** Keep the real revoked binding denied; the existence of an attempt record does not prove either delivery or successful authentication. Do not enroll a substitute. This candidate does not authorize production migration, cleanup, a flag change, another OTP or a financial transaction.

**Ordinary Admin workflow after a separately approved release:**

1. Identify the original reservation by member and existing mailbox. Verify the correct mailbox through an independent channel. Keep the pilot revoked while correcting it.
2. Choose **แก้ไขอีเมล**, re-enter the old address, enter the verified new address and confirm. A successful correction retires the old binding and reserves the new address for the same person with no rights. To abandon a mistake without a replacement, choose **ยกเลิกการลงทะเบียน** instead; the member slot becomes available, but the old address cannot be reused as a viewer shortcut.
3. For a V1.1 revoked pilot, expect ordinary correction to make **no change**. Only a continuous, bound, revoked member reservation witnessed at upgrade, with no positive use or conflicting identity evidence, may offer **เปลี่ยนอีเมลทะเบียนเดิมหลังตรวจตัวสมาชิก**. Reverify the person independently of both mailboxes, match the membership reference, re-enter both addresses and explicitly confirm. This separately recorded replacement is not a declaration that pre-migration history was complete. Legacy cancellation has no such exception. If the option is absent, stop and keep the grant denied.
4. For the new reservation, use **กู้คืนการผูกบัญชี** to bind the identity without permissions. Confirm the resulting status, then separately select and confirm only the approved rights. A new login requires a fresh OTP; do not resume actual pilot UAT without explicit authority.
5. A previous successful sign-in, conflicting identity or stale form is not permission to delete a user, override an address, or alter membership directly. Re-read the registry after any interruption. A new unbound Auth account needs a server-controlled creation receipt for its specific reservation; matching email alone does not prove who provisioned it.

**Release/recovery gate:** independent Tier C review of the exact candidate and migration hash; separate Owner approval. Confirm scoped restore point, pause registry edits and preflight using the actual migration/function owner: run the migration's initial read-only privilege checks, confirm ownership/DDL rights on the registry and eligibility view, and ability to take the required Auth table/row locks. A local superuser test is not proof of hosted privileges. Stop on unexpected permissions or lock contention; do not grant Auth DML to application roles. Apply only the V1.2 migration once in a bounded lock-timeout window. Check trigger targets, retirement RPC ACLs, uniqueness, live eligibility denial, unchanged session deadline and zero unexpected active rights before allowing Admin edits. If reverting the app, freeze registry edits first and retain all audit records and deny rules; do not drop tombstones, reconstruct grants or restore over current identities. Keep the pilot paused until separately authorized.

**Reproduce in isolation only.** Use a clean checkout without hosted environment files, a production-mode Next build pointing exclusively at the Compose fixture (`http://127.0.0.1:49517`), fixture-only build keys, the enabled member flag, and preloaded images from `scripts/member-access/compose.yaml`. Run the following in sequence; the modes share one loopback port. For browser mode provide local `KSW_PLAYWRIGHT_MODULE` and `KSW_CHROMIUM` paths. The suite creates and tears down its own Compose project and volumes. No external mailbox, real profile, or hosted service is needed.

```sh
node --experimental-strip-types --test scripts/member-access/boundaries.test.mjs
NODE_ENV=production KSW_MEMBER_UPGRADE_ONLY=1 node --test --test-force-exit scripts/member-access/integration.test.mjs
NODE_ENV=production node --test --test-force-exit scripts/member-access/integration.test.mjs
NODE_ENV=production KSW_MEMBER_BROWSER_ONLY=1 node --test --test-force-exit scripts/member-access/integration.test.mjs
```

## Delivery evidence

**Isolated Hostinger SMTP/OTP: PASS, 5 Dec 2026.** Tested against application HEAD `bd539e92057514527b363d5e449e0fb74703070d`. GoTrue accepted one manually requested OTP via authenticated Hostinger SMTP to the Owner-controlled Gmail inbox. The Owner confirmed receipt, From and SPF/DKIM/DMARC alignment at 96 seconds (human confirmation time, not SMTP transit time). The code verified against the same identity at 119 seconds, within the 600-second expiry. Cleanup completed. The earlier test-identity failure made zero send requests. No Production data or member grants were involved. The numeric pilot template was not a test of the proposed Thai copy below.

Retain the [pilot authorization](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7436246076), [browser evidence](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7435670638) and [lifecycle review](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7435535846). No repeat test or email is needed for this review. Do not publish addresses, headers, passwords, OTPs or tokens.

## Production release plan

**Steps 1–5 completed; step 6 not authorized.** See the [Production release evidence](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7438361139) for the exact commit, configuration and smoke results. Retain the runbook for reference; do not replay the migration, send an OTP or enable access on its account.

1. **Authorize the exact candidate.** Independent Tier C review of the final PR HEAD and migration hash, then separate Owner authorization for the migration, project-wide Auth changes, merge and flag-off deployment. Confirm KSW GitHub/Supabase/Vercel bindings, main baseline, previous READY deployment, recovery point and pre-change non-secret settings. Assess impact on other Auth flows. Stop on mismatch or unexpected drift.
2. **Migrate with access off.** Check `KSW_MEMBER_ACCESS_ENABLED` is absent or false. Inspect ledger, object/name collisions, Auth user/session columns, and the actual executor's CREATE/REFERENCES/TRIGGER privileges and compatibility on `auth.users`. Apply only [20261205083708_club_member_access.sql](../../supabase/migrations/20261205083708_club_member_access.sql) transactionally, once; SHA-256 `e5de563b26f3f0e2cd77ae725f8356d92bf4a233e83ee83c27138419e2140773`. Do not replay history. Verify ledger and catalogs read-only: registry RLS, private schema denied to public roles, service-only RPC privileges, Auth identity FK, enabled email-change trigger, zero seeded grants. No test member or Finance write.
3. **Close public signup.** Leave Email authentication enabled; turn **Allow new users to sign up** off and verify effective `disable_signup=true` before enabling external delivery. Keep `shouldCreateUser:false`; the app alone cannot block direct provider signup. Confirm canonical HTTPS Site URL and redirect allowlist. Stop if signup remains on.
4. **Configure mail.** Apply and read back the non-secret settings below. Preview the Thai template with a dummy code; do not send a test email. Owner enters the dedicated mailbox password privately into Supabase. No DNS, billing, Admin credential or cashbook changes.
5. **Deploy without activation.** Merge the reviewed candidate and confirm main and the READY Production deployment match the merge SHA. Check the effective flag is off: member login is unavailable, anonymous Finance access is denied and existing Admin access remains intact. Read-only smoke only. Record deployment SHA and gate outcome; stop before enrollment.
6. **Activate separately.** Require explicit Owner approval for the flag, named initial recipients, access level and first-use window. After enabling, Admin independently verifies each mailbox and active member ID, or explicitly selects an authorized non-member viewer. Grant login individually; Finance read is a separate opt-in, never implied by membership, role or OTP. No bulk grants. Monitor delivery errors, throttling and unexpected grants; expand only after Owner acceptance of controlled first use.

### SMTP and OTP settings

| Control | Initial Production target (verify after approval) |
| --- | --- |
| Hostinger | `smtp.hostinger.com:465`, implicit TLS with certificate validation. From name `KSW L.C.`; SMTP username and From address both equal the dedicated mailbox in the private binding. Use its mailbox password, never a hosting-account password or application-side mail key. [Hostinger SMTP](https://www.hostinger.com/support/1575756-how-to-get-email-account-configuration-details-for-hostinger-email/) · [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) |
| Capacity | Observed trial ceiling: 100 outbound messages per mailbox per rolling 24h, shared with other mailbox traffic. Recheck usable quota, suspension, expiry and renewal privately. Do not treat the ceiling as a current balance. |
| Email OTP | Six numeric digits, valid 600 seconds, minimum resend interval 60 seconds per address. Use the **Magic Link** [email template](https://supabase.com/docs/guides/auth/auth-email-templates) with `{{ .Token }}`, not a sign-in link. |
| Provider limits | Proposed rollout cap: 4 Auth emails/hour project-wide; sign-in and verification each at most 30 requests per 5 minutes per IP. Verify actual values and time units before activation. Account for shared server egress; do not trust client-supplied IPs or relax throttling to bypass the limit. [Provider controls](https://supabase.com/docs/guides/auth/rate-limits) |
| Application limits | Existing per-binding budget: 3 sends and 8 verifies per 10 minutes. These supplement, not replace, provider controls. |

**Thai subject:** `รหัสเข้าสู่ระบบ KSW L.C.`

```html
<div lang="th">
  <p>ใช้รหัสนี้เพื่อเข้าสู่ระบบสมาชิก KSW L.C.</p>
  <p><strong>{{ .Token }}</strong></p>
  <p>รหัสใช้ได้ครั้งเดียวภายใน 10 นาที โปรดอย่าส่งต่อให้ผู้อื่น</p>
  <p>หากคุณไม่ได้ขอรหัสนี้ ไม่ต้องดำเนินการใด ๆ</p>
</div>
```

### Stop and recovery

If a gate fails, stop and record the stage without secrets. Before activation, leave access off. For an incident after activation, revoke affected grants, disable the flag, verify effective denial and roll back the app to the last known-good release if necessary. Preserve the registry, audit history and Finance data. Disabling the flag does not undo Auth/SMTP settings or the email-change trigger. A trigger failure can block Auth email updates; obtain separate approval for targeted database/configuration recovery. Do not reopen signup as a fallback.
