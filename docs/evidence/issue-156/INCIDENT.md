# Email intake incident: counter update rejected

[Incident #156](https://github.com/kswlawclub/ksw-web/issues/156#issuecomment-8118290396) · 27 Dec 2026 · Production source `fbf83c3`. Tier C investigation only. **Not fixed on Production.** No real submission, migration, live switch change or permission change. The LINE preview check in #158 is independent.

## Production evidence, read only

- During the reported interval there were 21 successful status RPCs and three submission RPCs. All three submissions returned PostgREST 400 with SQLSTATE `21000`. Three corresponding PostgreSQL errors reported an UPDATE without a WHERE clause at the counter statement in `club_intake_submit`. The PostgREST connection role preloads safeupdate. One gate row exists; the deployed counter UPDATE has no predicate.
- The open gate had zero attempts and zero requests. The error aborts the transaction **before** the request insert. A zero counter is not evidence that the client failed to reach the server.
- The route maps an RPC error to empty HTTP 503. The form shows the generic unconfirmed message. That HTTP status is a code inference for Production and an observed response locally. No individual handset or raw browser response was identified in the logs. Do not attribute this to a specific person or to LINE stripping headers.

## Proposed change, isolated fixture only

```diff
-  update ksw_access.email_intake set window_start=gate.window_start, attempts=gate.attempts+1;
+  update ksw_access.email_intake set window_start=gate.window_start, attempts=gate.attempts+1
+    where singleton = gate.singleton;
```

Scope the counter to the primary key already read under the existing strict row lock. Keep safeupdate enabled. No edit to the shipped migration, function signature, owner, privileges, search path, window/revision, rate limits, deduplication, response contract, browser checks or Admin enrollment. No browser workaround.

## Reproduction

Use the disposable loopback build and intake-only integration runner. Set `KSW_EMAIL_INTAKE_ONLY=1` and `KSW_TEST_SAFEUPDATE_SO` to the absolute path of a trusted [pg-safeupdate 1.4](https://github.com/eradman/pg-safeupdate/tree/1.4) library built for the fixture's PostgreSQL 17 Alpine image/architecture. Do not commit a binary. The opt-in runner copies it into the ephemeral database container, preloads it for the fixture authenticator and reconnects the fixture REST service. The ordinary PostgreSQL image does not include this guard.

The [reproduction](../../../scripts/member-access/email-intake-safeupdate.mjs) requires the actual 400/21000 error before testing the proposed one-statement change **only** in the disposable database. No mocked HTTP responses or browser header rewriting. The same synthetic pair is used for each browser submission.

| Local browser | Entry | Before | After |
| --- | --- | --- | --- |
| Touch Chromium, Android LINE UA emulation | /email | 503, unconfirmed | 202, receipt |
| Touch Chromium, Android LINE UA emulation | /member/email-registration | 503, unconfirmed | 202, receipt |
| Desktop Chrome | /email | 503, unconfirmed | 202, receipt |
| Desktop Chrome | /member/email-registration | 503, unconfirmed | 202, receipt |

Both pages returned 200 without redirects. Same-origin Origin and Fetch Metadata, no Referer, form URL encoding with UTF-8 and the required marker were verified. Before: no attempts committed, no requests. After: one attempted-count increment per submission and only one stored request. Function identity, ownership, definer status, config and ACL matched. Null, missing and foreign Origin rejected. Isolated intake integration passed including stale revision, concurrency, quotas, inbox, conflict handling and zero mail. Focused tests 25/25, lint and isolated Next build passed.

## Hold

No Android LINE instance was connected. UA emulation is not WebView acceptance. Before recommending release, use a designated Android LINE client against an isolated synthetic fixture only. Check both paths, one receipt and one inbox row on retry; no real recipients, sign-ins, mail or grants. A future function-only correction requires explicit Tier C authorization, an exact definition/ACL comparison and a recovery point. Do not replay the original migration or switch the live window. Retain requests and permissions on recovery; restoring the prior function would restore the failure.
