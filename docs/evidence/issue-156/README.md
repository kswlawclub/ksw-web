# Temporary member email intake · Tier C candidate

[#156 temporary email intake](https://github.com/kswlawclub/ksw-web/issues/156). Base `7819aa9`. Synthetic development evidence only. No deployment, hosted SQL, real address collection, grants, provider changes, LINE messages or external email. [Hub activation](https://github.com/kswlawclub/ksw-web/issues/154#issuecomment-8115534710) remains separate and awaits Owner UAT.

## Screens

| Local synthetic flow | Mobile | Desktop |
| --- | --- | --- |
| Guest | [320](form-320.png) · [390](form-390.png) · [Search](search-390.png) · [Receipt](receipt-390.png) | [1440](form-1440.png) |
| Admin | [320](inbox-320.png) · [390](inbox-390.png) · [Attestation](editor-390.png) | [1440](inbox-1440.png) |

Headless Chrome on loopback. Public captures stop before the existing contact footer. No real names, contact details or browser sessions. Not LINE/device UAT.

## Contract

- Share only the canonical `https://kswlawyersclub.com/member/email-registration` after approval. Admin: `/admin/members/access`. Dedicated server switch `KSW_EMAIL_INTAKE_ENABLED` must equal `true`; fresh private window defaults closed. GET checks the host and gate before the anonymous active roster projection (ID and display name from nickname/type). Indistinguishable display names are omitted; contact Admin. No lookup by address. Other member routes keep their guards.
- Only the exact API path accepts POST. Exact origin and Host, custom header, same-origin Fetch Metadata when available, URL-encoded body bounded to 1 KiB, three fields once each, normalized ASCII address up to 254 bytes. No intake analytics, address in URL or application payload logs. Private/no-store/noindex. Anonymous and authenticated API roles denied. Two private RLS tables; five service-only RPCs with pinned search paths and a private conflict helper. No table access for API roles. No changes to existing triggers, grants or RPCs.
- One database row lock serializes close/reopen, limits and intake writes. A window revision change invalidates stale submissions. Distinct pair deduplication spans review decisions. No previous claim is overwritten. At most 180 well-shaped attempts per five-minute counter window and three new claims per member or address per rolling 15 minutes. Retries do not extend targeted limits. 160 new records per rolling day, 500 total. No per-person lifetime block. Anonymous abuse can consume capacity: close intake and reconcile privately; the hard stop requires separately authorized review/purge, not automatic clearing. Receipt confirms transmission only, not storage, matching, eligibility or enrollment; duplicates, missing/inactive IDs and throttled submissions receive the same response.
- Reject or mark reviewed without access changes. Competing claims require reconciliation. Existing enrollment, provider/history conflict or inactive member: no intake approval. Use the [normal workflow](../../knowledge/MEMBER_ACCESS.md) or [canceled recovery](../../knowledge/MEMBER_ACCESS_RECOVERY.md) only with independent authorization. No changes to contact email. The prefilled registration dialog locks name, address and member-only level. Independently verify both person and mailbox outside the form. The explicit attestation triggers a compare-and-set of that request ID/revision and exact member/address. Only the database-returned pair is passed to the existing guarded save. No viewer, Finance, correction or recovery inputs. A request never establishes mailbox control.
- A taken request moves to reviewed **before** provider work. Completion requires a successful existing save plus matching live eligible member-only binding. If interrupted or ambiguous, inspect the registry and reviewed queue; do not replay the claim or assume success. No combined provider/DB transaction. Real grants require separate permission and would affect the live Hub audience.

## Evidence

- 52/52 focused tests: form parser, gate, attestation, stale and uncertain outcomes, Member Access, recovery, replacement dialog, Hub, roster inventory and localization. Scoped ESLint, production-mode build and whitespace checks.
- Intake fixture 1/1: real disposable PostgreSQL, PostgREST, GoTrue, built Next app, isolated Chrome. Fresh verifier true; direct API roles denied. Guest HTML, Flight and prefetch checked. Bad origin, oversize, inactive target, stale submit after close/reopen, eight same-pair submissions, competing claims, targeted/global quotas, rejection retry, cancellation history and existing-account protection. Admin membership-only binding and two competing saves with simulated provider HTTP 503 leave one disabled reservation, no provider user for the failed claim, no false completion. Intake Mailpit count zero.
- Existing Hub fixture 1/1: isolated local challenges in Mailpit only, session and return paths, loss of eligibility, expired/revoked access, account, Finance, Tactical and protected navigation. No hosted account or mailbox. Both fixtures self-remove their Compose resources.

Reproduce in a clean disposable checkout with no hosted environment files, local test tools and cached fixture images. Set `KSW_TEST_DOM_MODULE` and `KSW_PLAYWRIGHT_MODULE` when external. Use an empty `KSW_QA_OUTPUT` directory for intake captures only. For intake, first build the [required safeupdate library](INCIDENT.md#reproduction) and set `KSW_TEST_SAFEUPDATE_SO` to its absolute path. The original release notes below are historical; never replay that migration for a repair.

```sh
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49517 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-only npm run build
node --experimental-strip-types --test scripts/member-access/{email-intake,hub,otp-flow,boundaries,orchestration,recovery-contract,replacement-editor}.test.mjs scripts/sql/member_foundation.test.mjs scripts/localization.test.mjs
node_modules/.bin/eslint src/app/member/email-registration/*.tsx src/lib/email-intake*.ts src/proxy.ts src/app/admin/members/access/{access-editor.tsx,page.tsx,intake-actions.ts,intake-inbox.tsx} src/app/api/member/email-registration/route.ts scripts/member-access/{integration.test,email-intake*,replacement-editor.test}.mjs scripts/sql/member_foundation.test.mjs
KSW_EMAIL_INTAKE_ONLY=1 NODE_ENV=production node --experimental-strip-types --test --test-force-exit scripts/member-access/integration.test.mjs
KSW_MEMBER_HUB_ONLY=1 NODE_ENV=production node --experimental-strip-types --test --test-force-exit scripts/member-access/integration.test.mjs
```

## Release and recovery (not authorized)

1. Require independent exact-head review and Owner Production GO. Verify KSW project, baseline, reviewed SHA, no object collision, prerequisites including the existing access schema and subject reader, routine owners and ACLs. Confirm a current encrypted private recovery point and isolated restore integrity before any hosted SQL. Stop on drift. No earlier backup is assumed current.
2. Only after approval apply the [additive migration](../../../supabase/migrations/20261227000300_member_email_intake.sql) once (SHA-256 `63a66191b15fc914965c39e6e2172f95737ed48f030c3e1718b31235fe117aeb`). Compare ledger, definitions and ACLs, [read-only verifier](../../../scripts/sql/verify_member_email_intake.sql) true, empty closed intake and unchanged access data. Release only the reviewed tree with collection OFF. Check both domains, stale POST refusal, no roster on closed form and existing protected boundaries. No real submissions, OTP or grants.
3. Separate Owner activation GO: enable only the Production intake switch with reviewed source and DB gate still shut. Authorized Admin opens the intake window, copies the canonical link for Owner distribution, and closes it after collection. No messages or bulk changes by the app. Confirm only safe guest projection and stale refusal without using real member details.
4. Stop intake immediately via Admin close, verify stale page refusal. For rollback keep the deployment switch off and restore the preceding compatible app (`7819aa9`, Hub still ON). Retain the private tables and current access state. Never restore old access rights or undo the database ledger. If the close path is unavailable, block intake via the server switch and keep it off pending controlled reconciliation.
5. Proposed retention: reconcile within seven days of closure. Privately scope rejected/completed claims for removal within seven days of decision, remaining reconciled intake records within 30 days of closure. Obtain separate Owner approval for exact purge scope and backup handling. No automatic deletion, public export or change to grants, recovery, identity or session history.

## File manifest

Includes the two pending #154 documentation commits. Branch-specific Vercel deployment exclusion only.

- [docs/evidence/issue-156/README.md](README.md)
- [docs/evidence/issue-156/editor-390.png](editor-390.png)
- [docs/evidence/issue-156/form-1440.png](form-1440.png)
- [docs/evidence/issue-156/form-320.png](form-320.png)
- [docs/evidence/issue-156/form-390.png](form-390.png)
- [docs/evidence/issue-156/inbox-1440.png](inbox-1440.png)
- [docs/evidence/issue-156/inbox-320.png](inbox-320.png)
- [docs/evidence/issue-156/inbox-390.png](inbox-390.png)
- [docs/evidence/issue-156/receipt-390.png](receipt-390.png)
- [docs/evidence/issue-156/search-390.png](search-390.png)
- [docs/knowledge/DECISION_LOG.md](../../../docs/knowledge/DECISION_LOG.md)
- [docs/knowledge/HANDOFF_CURRENT.md](../../../docs/knowledge/HANDOFF_CURRENT.md)
- [docs/knowledge/MEMBER_HUB.md](../../../docs/knowledge/MEMBER_HUB.md)
- [docs/knowledge/SYSTEM_INDEX.md](../../../docs/knowledge/SYSTEM_INDEX.md)
- [scripts/member-access/email-intake-browser.mjs](../../../scripts/member-access/email-intake-browser.mjs)
- [scripts/member-access/email-intake-fixture.mjs](../../../scripts/member-access/email-intake-fixture.mjs)
- [scripts/member-access/email-intake.test.mjs](../../../scripts/member-access/email-intake.test.mjs)
- [scripts/member-access/integration.test.mjs](../../../scripts/member-access/integration.test.mjs)
- [scripts/member-access/replacement-editor.test.mjs](../../../scripts/member-access/replacement-editor.test.mjs)
- [scripts/sql/member_foundation.test.mjs](../../../scripts/sql/member_foundation.test.mjs)
- [scripts/sql/verify_member_email_intake.sql](../../../scripts/sql/verify_member_email_intake.sql)
- [src/app/admin/members/access/access-editor.tsx](../../../src/app/admin/members/access/access-editor.tsx)
- [src/app/admin/members/access/intake-actions.ts](../../../src/app/admin/members/access/intake-actions.ts)
- [src/app/admin/members/access/intake-inbox.tsx](../../../src/app/admin/members/access/intake-inbox.tsx)
- [src/app/admin/members/access/page.tsx](../../../src/app/admin/members/access/page.tsx)
- [src/app/api/member/email-registration/route.ts](../../../src/app/api/member/email-registration/route.ts)
- [src/app/member/email-registration/page.tsx](../../../src/app/member/email-registration/page.tsx)
- [src/app/member/email-registration/registration-form.tsx](../../../src/app/member/email-registration/registration-form.tsx)
- [src/i18n/admin-context.json](../../../src/i18n/admin-context.json)
- [src/lib/email-intake-server.ts](../../../src/lib/email-intake-server.ts)
- [src/lib/email-intake.ts](../../../src/lib/email-intake.ts)
- [src/proxy.ts](../../../src/proxy.ts)
- [supabase/migrations/20261227000300_member_email_intake.sql](../../../supabase/migrations/20261227000300_member_email_intake.sql)
- [vercel.json](../../../vercel.json)
