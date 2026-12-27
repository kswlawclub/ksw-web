# Email intake incident: counter update rejected

[Incident #156](https://github.com/kswlawclub/ksw-web/issues/156#issuecomment-8118290396) · 27 Dec 2026 · [Production correction verified](https://github.com/kswlawclub/ksw-web/pull/161#issuecomment-8119072503). Source `fbf83c3`, reviewed `e3e696c`, merged `1730346`. Only the counter migration applied, ledger `20261227111738`, exact digest and predicate verified. [Intake CLOSED at release](https://github.com/kswlawclub/ksw-web/issues/156#issuecomment-8119077360). No live submission, pilot or access change during that release. The LINE preview in #158 is independent.

## Production evidence, read only

- During the reported interval there were 21 successful status RPCs and three submission RPCs. All three submissions returned PostgREST 400 with SQLSTATE `21000`. Three corresponding PostgreSQL errors reported an UPDATE without a WHERE clause at the counter statement in `club_intake_submit`. The PostgREST connection role preloads safeupdate. One gate row exists; the deployed counter UPDATE has no predicate.
- The open gate had zero attempts and zero requests. The error aborts the transaction **before** the request insert. A zero counter is not evidence that the client failed to reach the server.
- The route maps an RPC error to empty HTTP 503. The form shows the generic unconfirmed message. That HTTP status is a code inference for Production and an observed response locally. No individual handset or raw browser response was identified in the logs. Do not attribute this to a specific person or to LINE stripping headers.

## Applied change, tested in isolation

```diff
-  update ksw_access.email_intake set window_start=gate.window_start, attempts=gate.attempts+1;
+  update ksw_access.email_intake set window_start=gate.window_start, attempts=gate.attempts+1
+    where singleton = gate.singleton;
```

Scope the counter to the primary key already read under the existing strict row lock. Keep safeupdate enabled. No edit to the shipped migration, function signature, owner, privileges, search path, window/revision, rate limits, deduplication, response contract, browser checks or Admin enrollment. No browser workaround.

## Pinned evidence

[Review scope](https://github.com/kswlawclub/ksw-web/issues/156#issuecomment-8118633868) · [incident findings](https://github.com/kswlawclub/ksw-web/issues/156#issuecomment-8118549746). Source `fbf83c35d6d145f28a23e7e7aa6744baa35f0ccb`. SHA-256, file bytes or exact UTF-8 PostgreSQL function body (`prosrc`, including surrounding newlines):

| Input | Digest |
| --- | --- |
| Original `20261227000300_member_email_intake.sql` (unchanged) | `63a66191b15fc914965c39e6e2172f95737ed48f030c3e1718b31235fe117aeb` |
| New `20261227000400_fix_member_email_intake_counter.sql` | `1053a56c421b758f0a85835bcfcd17cb23995a5f27d72f4f4d8d61dfcea67217` |
| `verify_member_email_intake_counter.sql` | `bb29d797398bc652829e19a96bad27a45ba1548f3cfcf02b919e26db135fb434` |
| Before prosrc | `cdd6263f3e60923885a6b71ac5b58af9c936625b52e977269d86f72b7242a4ea` |
| After prosrc | `5cc6735ce421a6788807b87efc569730ddd6d6916bf29cdf3e7b458c08f17abc` |

The migration refuses a missing, different or already replaced source. The fixture checks the full deparsed function before/after, OID, owner, SECURITY DEFINER, search path, ACL and locked gate state. It also proves a repeat application is refused. [Production evidence](https://github.com/kswlawclub/ksw-web/pull/161#issuecomment-8119072503) separately confirms both verifiers, the ledger and the restricted diff.

## Reproduction

Follow the [original fixture prerequisites](README.md#evidence) in a clean disposable checkout with **no** hosted environment files. Use local Node, npm dependencies, Playwright with Chrome and cached Compose images. No hosted targets. The intake test now requires the guard on the PostgREST **authenticator** connection, not the SQL setup connection. Use a trusted PG17 Alpine module matching the image architecture. To reproduce from [pg-safeupdate 1.4](https://github.com/eradman/pg-safeupdate/tree/1.4) in a disposable shell:

```sh
set -eu
work=$(mktemp -d)
trap 'rm -f "$work/safeupdate.c" "$work/safeupdate.so"; rmdir "$work"' EXIT
curl -q -fsS --proto '=https' https://raw.githubusercontent.com/eradman/pg-safeupdate/1.4/safeupdate.c -o "$work/safeupdate.c"
test "$(shasum -a 256 "$work/safeupdate.c" | cut -d ' ' -f 1)" = "a6bb1ce6e5dee3919c8c0a3fcac75e79f034d78ef28e3385a94d0d38794260f1"
docker run --pull=never --rm -i --entrypoint sh postgres:17-alpine -ec '
  apk add --no-cache gcc musl-dev >&2
  cc -fPIC -shared -O2 -I/usr/local/include/postgresql/server -x c -o /tmp/safeupdate.so -
  cat /tmp/safeupdate.so
' < "$work/safeupdate.c" > "$work/safeupdate.so"
NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49517 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-only npm run build
KSW_TEST_SAFEUPDATE_SO="$work/safeupdate.so" KSW_EMAIL_INTAKE_ONLY=1 NODE_ENV=production \
  node --experimental-strip-types --test --test-force-exit scripts/member-access/integration.test.mjs
```

The [integration runner](../../../scripts/member-access/integration.test.mjs) refuses a missing module before starting Compose, copies it only to the disposable DB, preloads it for the REST login and reconnects PostgREST. The [regression](../../../scripts/member-access/email-intake-safeupdate.mjs) must reproduce 400/21000 from the actual RPC. It then executes the checked-in migration, not a test-generated function. No request mocks or header rewriting for submissions. PostgreSQL 17, PostgREST v13.0.7, local Next production build and synthetic data.

| Local browser | Entry | Before | After |
| --- | --- | --- | --- |
| Touch Chromium, Android LINE UA emulation | /email | 503, unconfirmed | 202, receipt |
| Touch Chromium, Android LINE UA emulation | /member/email-registration | 503, unconfirmed | 202, receipt |
| Desktop Chrome | /email | 503, unconfirmed | 202, receipt |
| Desktop Chrome | /member/email-registration | 503, unconfirmed | 202, receipt |

Both pages returned 200 without redirects. Same-origin Origin and Fetch Metadata, no Referer, form URL encoding with UTF-8 and the required marker were verified. Before: no attempts committed, no requests. After: one attempted-count increment per submission and only one stored request. Function identity, ownership, definer status, config and ACL matched. Null, missing and foreign Origin rejected. Isolated intake integration passed including stale revision, concurrency, quotas, inbox, conflict handling and zero mail.

On the exact candidate SQL: closed even with a current revision, stale after reopening, eight concurrent first submissions of a new pair (one insert), repeated retries, per-target limits, 180-attempt rolling cap/reset, 160 requests in 24 hours and 500 retained rows. Synthetic inbox readback and attested workflow passed. Intake integration 1/1, scoped lint and isolated build passed. The previous 25 focused checks are baseline evidence, not a new run.

## Tier C release hold

**Release steps 1-3 completed.** Historical gates below are not instructions to reapply. Recovery is conditional. [Later pilot status](https://github.com/kswlawclub/ksw-web/issues/156#issuecomment-8119574387): Owner confirmed Android and iPhone LINE submission and Admin readback. Same-pair repeat and actual permission-flow acceptance remain separate outstanding checks.

1. **Now:** pause invitations; recommend the Owner close the window in Admin. Do not toggle it automatically. Real Android and iPhone LINE sessions were unavailable. No device PASS, Production SQL, grant, deployment or live write.
2. **Only after independent review and exact-SHA Owner GO:** verify the target, source and file digests, current private recovery point and restore readiness. Confirm the window is closed. Save the exact current definition, owner, OID, ACL, settings and aggregate gate/request/access state privately. The [read-only verifier](../../../scripts/sql/verify_member_email_intake_counter.sql) must yield `source|t|t|t`; the [closed-window verifier](../../../scripts/sql/verify_member_email_intake.sql) must pass. Stop on drift or a ledger conflict. A configured library alone does not prove runtime behavior.
3. Apply **only** the [new function migration](../../../supabase/migrations/20261227000400_fix_member_email_intake_counter.sql) once. Require `fixed|t|t|t`, the closed-window verifier again, predicate-only definition diff, unchanged function identity/security, collection state, counts and grants. Check the ledger. Keep web, Auth, guard and configuration unchanged. No app redeploy is needed to change the RPC. Verify the two closed links without submitting.
4. **Recovery:** stop on any discrepancy. Before commit, roll back the transaction. After commit, pause invitations and keep intake closed. Under explicit recovery authority restore only the saved prior function if necessary, compare metadata and reverify; the prior function restores the failure, not a usable intake. Never replay the original migration, disable safeupdate, undo unrelated grants or overwrite requests. No automatic retries.
5. **Separate pilot authorization:** prefer an isolated device fixture. If unavailable, obtain explicit permission for a short Owner-supervised window and named consenting pilot submissions only. Opening this window is not an allowlist. Do not circulate the link. Use real in-app LINE on Android and iPhone; check selection, submit, receipt, Admin readback, then repeat the same pair and verify one row. Reconcile ambiguity before retrying. No enrollment, mail, OTP or grants without distinct authorization; verify the existing Admin attestation and permission workflow where authorized. Close promptly, stop on failure and record redacted platform/results only. General invitations wait for both device checks and Owner acceptance.
