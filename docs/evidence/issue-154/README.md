# Member Hub Foundation: Tier C candidate evidence

[#154](https://github.com/kswlawclub/ksw-web/issues/154) · [Architecture and later contracts](../../knowledge/MEMBER_HUB.md) · 27 Dec 2026. Local production-mode build only. No hosted environment, real credentials, external mail, LINE integration, live grants or Production changes.

## Synthetic screens

[320 phone](hub-320.webp) · [390 phone](hub-390.webp) · [768 tablet](hub-768.webp) · [1440 desktop](hub-1440.webp). The synthetic user can read Finance. The name is a test label. Screens include the site header and Hub, excluding the contact footer. Empty states are not buttons. Only a real membership binding can enter.

## Results

| Check | Observed locally |
| --- | --- |
| Baseline, then focused regressions | First repaired the exact caller inventory and Tactical handler fixture (33/33). Final 69/69, including those tests, Admin overview, member privacy, session boundaries, typed destinations, OTP, recovery contract and locale scope. No changes to Tactical UI. |
| Built Next integration | 1/1. Existing isolated PostgreSQL, PostgREST, GoTrue and Mailpit. Default-off before and after migration; verifier true. Existing access definitions, ACL snapshot and Finance shape unchanged. Service role resolved the expected synthetic roster UUID. |
| Boundaries | Guest, Admin-only, viewer including Finance, viewer plus Admin, stale and invalid sessions denied. Member with/without Finance and dual sessions admitted. HTML and Flight private/no-store/noindex; denied requests and speculative loads made zero name queries; authorized renders made exactly one. No ID, email or digest in authorized output. Unimplemented member/API children 404; POST to Hub 405. |
| Revocation | Grant revision, provider and application deadlines, inactive or changed roster, unavailable RPC and actual used-address retirement denied. Existing issuer deadline matched provider creation + 4,320 hours in the fixture and did not slide. Existing Finance and Tactical paths, login defaults and logout verified. |
| Continuation | Typed input rejects URL, path, malformed UUID and extra fields. Future campaign examples only via isolated positive check. Missing/expired/tampered flow, resend rotation, attempted target substitution, second tab, disabled and denied fallback covered. Ordinary OTP still routes Finance readers to Finance and others to account. |
| Browser | Isolated Chromium, touch and keyboard. Direct link, one email entry, wrong OTP, resend, stale tab change rejected, confirm to Hub instead of default Finance. One navigation on return in same browser. Focus after revocation returned to login. Viewer kept Finance with a neutral notice. Links at least 44px, no horizontal overflow at captured widths. Dual public navigation also fit at 1280 in TH/EN/ZH. Not physical device, LINE or delivery evidence. |
| Build and hygiene | Production-mode build, targeted ESLint and whitespace checks. No new package. |

## Reproduce in isolation

Use a clean checkout without environment files, dependencies from the existing lockfile, existing local Compose images and an isolated Playwright installation. Use the [loopback setup](../../knowledge/MEMBER_ACCESS.md) with the public client URL on port 49517, fixture-only keys and no hosted secrets. Do not point tests at a remote Docker host. No production credentials, browser profile or provider configuration needed.

```sh
node --experimental-strip-types --test --test-reporter=spec scripts/admin-club-overview.test.mjs scripts/member-management.test.mjs scripts/sql/member_foundation.test.mjs scripts/member-access/{hub,otp-flow,boundaries,orchestration,recovery-contract}.test.mjs scripts/localization.test.mjs
npm run build
KSW_MEMBER_HUB_ONLY=1 NODE_ENV=production node --experimental-strip-types --test --test-force-exit scripts/member-access/integration.test.mjs
```

Set `KSW_PLAYWRIGHT_MODULE` to the available Playwright module when external. Only supply `KSW_QA_OUTPUT` for deliberate capture. The fixture runs an ephemeral app, blocks external fetches, sends local challenges only to Mailpit and tears down its own Compose project and volumes. No synthetic setup commands belong in a hosted SQL editor.

## Tier C release and recovery (not authorized)

1. Independent review of exact PR head, then separate explicit Owner Production GO. Reconfirm KSW identity, release SHA, baseline, protected aliases, private restore point and isolated restore evidence. Check existing session/binding functions, digest and user uniqueness, function owner privileges, private ACLs and no RPC collision. Stop on drift. No real member, provider or rights changes.
2. Leave Hub disabled. Apply only [20261227000200_member_hub_subject.sql](../../../supabase/migrations/20261227000200_member_hub_subject.sql) once, SHA-256 `10a0ac321db25def3953896a04a2c84a116efa968b1275cee89b927fcb3ae87d`. Single additive stable UUID reader. Read back the exact definition and unchanged access objects; [read-only verifier](../../../scripts/sql/verify_member_hub_subject.sql) must return one true row. Verify service-only execution and unknown digest denial through the intended service boundary. No old migrations or data updates.
3. Only then release the reviewed app with Hub still off. Verify READY SHA, private guest denial, no new menu, account, Finance and Studio smoke. The branch exclusion in `vercel.json` applies only to this review branch. Independent app rollback: disable Hub, return to the compatible baseline `95b9a38` and check those boundaries. Old app ignores the additive RPC; retain it. In-flight Hub OTP may return to normal account/Finance on rollback. Do not restore stale permissions, revive sessions or drop functions. Escalate any access leak immediately; restrict the new reader only under incident authority.
4. Separate Owner pilot/activation GO and separate individual enrollment authority. The flag enables the whole qualifying audience; confirm consent and scope before any activation. Recheck real LINE and external browser behavior, mail capacity and fallback separately. No Activity or Voting implementation in this candidate.
