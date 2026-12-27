# Admin intake decisions · #162 · Tier C candidate

[Issue and acceptance criteria](https://github.com/kswlawclub/ksw-web/issues/162) · [approved clarification](https://github.com/kswlawclub/ksw-web/issues/162#issuecomment-8119606459). Development evidence only. All captures and writes below use an isolated synthetic fixture, not members or a live inbox.

## Screens

| State | 320 px | 390 px | 1440 px |
| --- | --- | --- | --- |
| Existing access vs new request | | [Mobile](decisions-390.png) | [Desktop](decisions-1440.png) |
| Default member-only | | [Default](default-390.png) | |
| Finance read explicitly selected | [Small mobile](editor-320.png) | [Mobile](editor-390.png) | [Desktop](editor-1440.png) |

## Local results

- **Build + lint:** production-mode Next build with isolated loopback configuration, TypeScript and targeted ESLint passed. 25/25 Node tests in `scripts/member-access/{email-intake,boundaries,replacement-editor,recovery-contract,orchestration}.test.mjs` with DOM support. Includes guest and feature guards, conflicting fields, malformed levels, mismatched receipts and uncertain provider responses.
- **Integration:** [#161 fixture setup](../issue-156/INCIDENT.md#reproduction) with the same safeupdate requirement. Use the intake-only mode of [integration.test.mjs](../../../scripts/member-access/integration.test.mjs) on an isolated loopback build without hosted environment files. The fixture applies [the exact migration](../../../supabase/migrations/20261227000500_member_intake_decisions.sql) after #161, before exercising the built Admin forms. No live mail, OTP, account or Finance writes. Local mail sink empty.
- **PostgreSQL / PostgREST / GoTrue:** pre-fix negative control reproduced SQLSTATE 21000 through the real authenticator. #161 restored HTTP 202 on both URLs (Chrome desktop and Chromium with LINE UA). #162 preserved its complete submit definition, RPC object identities/ACLs for the replaced routines, intake state and all fixture rows including older decisions. [Verifier](../../../scripts/sql/verify_member_intake_decisions.sql) true; [counter](../../../scripts/sql/verify_member_email_intake_counter.sql) fixed and all three checks true. Direct new RPC access denied to anon and authenticated. Both URLs submitted after upgrade, same pair stored once, neutral receipts, no status disclosure. Closed/stale requests, origin checks and quota boundaries passed.
- **UI:** real Chrome headless with touch at 320/390/1440 px, no horizontal overflow. Pending count 2 → 1 → 0 after member approval and rejection, then again after exact-match closure and Finance approval. No standalone reviewed button. Read-only person/address, checkbox required, selected action label and both radio choices verified. Normal register/edit native selects were enabled, accepted touch focus and selection. Only the intake selector was locked by design; no independent normal-editor defect reproduced. This is not physical device UAT.
- **Persistence and conflicts:** built Admin actions saved the two corresponding eligible rights levels and completed only matching decisions. Guest POST redirected to login. Duplicate levels, extra fields, wrong request, stale grant, wrong completion action/level, partial provider failure, mismatched address, disabled, unbound, ambiguous, competing, inactive and canceled history exercised. A concurrent approval race persisted only the winning level. Existing member and Finance matches resolved without replacing grants; concurrent acknowledgement succeeded once, replay failed. Unconfirmed and pre-existing reviews remain for manual reconciliation. Standard cancel and explicit recovery restored a disabled binding only.

## Review and recovery

Migration SHA-256: `af1422e573a995fd370a68b330d8d1bd221dbf83bbb370d355984d39a55a989f`.

1. Separate exact-head review and Owner Production GO required. Verify project, reviewed tree and file digest, previous #161 submission fingerprint, service-only ACLs and production guard. Confirm a current private scoped recovery point and isolated restore. Capture intake state, aggregate counts and prior definitions privately. Coordinate with the Owner to avoid in-flight Admin decisions; do not switch the collection window. Public submissions can continue; reconcile any new rows separately.
2. With approval only, apply the single guarded additive migration once, database first. On drift, lock timeout or failed verification, stop before application rollout. Check both read-only verifiers, six service-only RPCs, private tables, unchanged old decisions and original rights. The earlier five-RPC, closed-window #156 installation check is not a post-#162 verifier.
3. Old member-only `take` / `complete` callers still work. A pre-migration review with no recorded intent stays manual. Do not replay uncertain attempts. After release approval, smoke both public URLs and the authenticated inbox without creating live test grants. Real-device repeat dedup and the actual permission workflow are separate #156 pilot gates.
4. If necessary roll back only the application to the previous known-good version, retaining the compatible additive schema and all decisions. Pause Admin handling and inspect the registry privately on ambiguity. Never reset the intake, replay prior migrations, remove audit rows or bulk-revert rights. Any database repair requires separate review.
