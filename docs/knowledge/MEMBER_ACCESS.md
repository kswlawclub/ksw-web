# Member Access V1: review and release

[Issue #13](https://github.com/kswlawclub/ksw-web/issues/13) remains open for controlled activation after the flag-off releases. No real accounts or grants are seeded. Member Access is **off** unless the server setting `KSW_MEMBER_ACCESS_ENABLED` is exactly `true`.

## Identity and authorization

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
