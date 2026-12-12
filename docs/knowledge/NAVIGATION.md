# KSW Navigation V1.0: Production release for #81

Released under the separate [Owner authorization](https://github.com/kswlawclub/ksw-web/pull/82#issuecomment-7643001698). [Issue #81](https://github.com/kswlawclub/ksw-web/issues/81) accepted: [Owner UAT PASS 5/5](https://github.com/kswlawclub/ksw-web/issues/81#issuecomment-7643610778). Previous Production baseline: `971be85dc4fe3289f31f72d0a77e6b281fc8c37e`; do not revert to its public Tactical Studio route.

## Hosted result

- [Production evidence](https://github.com/kswlawclub/ksw-web/pull/82#issuecomment-7643178643): reviewed `391e9de` and main merge `f9c53f7895c30be5e4d8a95c2448616d2b7efd79` have the same Git tree. The canonical Production deployment reached READY on the merge SHA.
- Preflight verified the recovery archive checksums, validator, binding, table privileges and migration digest. Of 58 aliases, 53 pointed to earlier builds; all 53 required Vercel sign-in on the anonymous Studio request. Sampled immutable URLs also required sign-in. The three configured production domains mapped to the released build afterward. This does not retract previously served content.
- Applied only the additive tactical RPC (hosted ledger `20261212030934`). Its effective execution grant is owner/service-only; an unknown digest returned false as service role. The Finance RPC definition/ACL and eligibility view/binding were unchanged. Do not reapply.
- On the canonical site, guest Studio document, Flight and prefetch redirected to the member entry with private/no-store and noindex. Guest Finance/Admin remained protected and the five public destinations loaded. An existing KSW Admin browser session opened Studio. A member-only session was not independently exercised during Codex's Production smoke; subsequent Owner UAT confirmed eligible non-Admin member access. No grant changes.

| Access | Tactical Studio | Club Finance | Admin |
| --- | --- | --- | --- |
| Guest, expired or revoked session | No | No | No |
| Eligible current roster member | Yes | Only with the existing grant | No |
| External viewer | No | Only with the existing grant | No |
| Authenticated Admin | Yes | Yes | Yes |

The footer retains the existing member entry, account and logout path. The five public links precede internal tools; Thai shortcuts use the new wording without changing EN/ZH labels. No changes to formations, roster selection, ratings or public Team/Gallery/Chronicle data.

**Authority.** A new scalar RPC accepts only the server-derived digest and returns only a boolean. In one stable snapshot it requires a row from the unchanged `club_access_current(text)` and a matching session/grant revision linked to an active roster member. The original validator still handles Auth session existence, expiry, current binding, denial/revocation and member update time. Only the owner and service role may execute; the private tables gain no grants. The access indicator is for navigation only. Proxy and page each check trusted credentials before serving the Studio. Errors deny; admin access does not depend on the member RPC. Protected links do not prefetch. Responses are private/no-store and noindex.

**Evidence.** The focused `KSW_NAVIGATION_ONLY=1` mode of the existing isolated member integration suite uses disposable PostgreSQL, GoTrue, PostgREST, Mailpit and a loopback build. It covers both menu and direct document/Flight/prefetch access, eligibility independent of finance, immediate denial, old RPC shape, unchanged finance/account/logout, and zero tactical payload queries on denial. A separate page-level test denies before client creation. UI: all three public-language settings, [390px](../evidence/issue-81/nav-390.webp) and [1440px](../evidence/issue-81/nav-1440.webp) captures with synthetic Admin; layout checked at 320/390/1280/1440. No real identities, SQL mutations on hosted projects or OTP delivery to external mailboxes.

**Navigation typography.** The Header, mobile menu, Footer and language picker share the same locally hosted Signature faces on direct entry to any route. Navigation is semibold (600); supporting text is regular (400). Chinese uses a system CJK face; synthesis is disabled. The page body is not restyled.

The isolated `--navigation-type` browser check measures actual painted glyphs through Chromium's `CSS.getPlatformFontsForNode` as well as computed weight. See the [font results](../evidence/issue-81/typography-fonts.json), [desktop](../evidence/issue-81/typography-nav-1440.webp), [mobile menu](../evidence/issue-81/typography-nav-390.webp), [narrow footer](../evidence/issue-81/typography-footer-320.webp) and the open selector on [desktop](../evidence/issue-81/typography-language-1440.webp) and [mobile](../evidence/issue-81/typography-language-390.webp). This is presentation evidence only; the access and SQL evidence above still applies.

## Original release and rollback gates

1. Obtain independent Tier C review and separate Owner authorization for the exact SHA, migration, deployment and smoke. Verify KSW main, restore readiness, current RPC, grant/session/binding prerequisites and their owners/ACLs. Hosted migration **history** was inspected, not private rows or a hosted schema replay.
2. Apply only `supabase/migrations/20261212000100_tactical_studio_access.sql`, SHA-256 `de0173e54dd1c908f5c12f364d45314c5b7523e82ba9b027c5be2759b622496a`. This is additive; the existing app ignores the RPC. Verify the function signature, fixed search path, old RPC/ACLs and service-only execution; unknown digest must return false. No backfill or member grant changes. If preflight/ACL checks fail, stop before app release.
3. Inventory current Production aliases and historical deployment/preview URLs that can still serve the old page. An unauthenticated HEAD to the baseline immutable deployment redirected to Vercel SSO; this is evidence for that URL only. Updating a canonical alias does not retrofit authorization into old builds. Verify existing free protection/alias retirement for any reachable old copy; stop if its exposure cannot be bounded under the approved scope. Never delete deployments, change protection/DNS or purchase a plan without authorization.
4. Release the reviewed app only after the database and alias gates pass. Verify canonical READY SHA, guest denial/no-store/noindex and unchanged public pages. Use only authorized identities for member/Admin smoke. Do not assign permissions to obtain a smoke result. The branch-only Git deployment exclusion keeps this review local; it does not disable deployment of main.
5. Prefer rolling forward or temporarily denying Studio to all. Rolling back the app alone **reopens** the formerly public route: first obtain approval for a bounded deny on the affected paths/aliases or stop. The additive RPC can stay; remove it only after no deployed caller needs it and separately approved. This does not retract payloads already delivered or privatize data already available on public Team/ratings/photos.
