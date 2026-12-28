# Member Access V1.2 | Tier B candidate

[Issue #172](https://github.com/kswlawclub/ksw-web/issues/172) on `f6621be`, including the pending [#170 release checkpoint](../issue-170/README.md). No merge or deployment authorized. This evidence uses fictional data only. No real member records, Auth accounts, OTP, mail, SQL or hosted services were used.

## Checks

- 52/52 Node tests: sign-in projection, replacement editor, orchestration, boundaries, recovery contract, email intake, OTP flow, Hub and the offline member foundation inventory. No SQL executed.
- Scoped ESLint on all eight TS/TSX/MJS changes, isolated Next production build and diff check passed.
- [Browser fixture](../../../scripts/member-access/sign-in-browser.mjs): launch from a clean build with the same loopback URL as the localization harness, no hosted environment files. Use external Playwright via `KSW_PLAYWRIGHT_MODULE` and optionally `KSW_QA_OUTPUT`. The fixture uses an in-memory HTTP service, temporary Admin login and separate headless Chrome. External destinations and unrecognized writes are blocked. No new dependencies.
- TH and EN passed at 320 and 390 (touch) and 1440 (desktop). No horizontal overflow; register controls at least 44px high. Registration still opens at no access. Cancellation opens without submission, and is unavailable for the legacy fixture. Guest redirects before any provider request. Private/no-store on redirect and protected page. Separate tests cover member-only denial, noindex and the feature gate.

## Reconciliation

52 visible grants, 48 eligible current members, four excluded (viewer, disabled, inactive, unbound) and one pending inbox request outside the register. All filters retained the inbox. Recorded 23 + no record 24 + unverifiable 1 = 48. Resolving the mock identity mismatch and refreshing produced 24 + 24 = 48; the unknown filter disappeared, the full register returned and stale copy fallback cleared.

The real SDK made 50 lookups per snapshot: 48 members and two additional pre-existing cancellation checks, not duplicate reporting calls. Projection tests cover legacy grants, duplicate input, missing or stale metadata, transport failure, identity disagreement, invalid timestamps, calendar rollover, four-read bound and unchanged enrollment proof. The Auth user ID and extra metadata were absent from the rendered payload. No directory enumeration or cross-request cache.

From the unknown filter, copying still included all 48 eligible names by group. Pending preceded acknowledgement, confirmed feedback reset after 2.5 seconds, and clipboard rejection produced matching selectable text. Only the summary time is shared. No individual login times, addresses, permissions, grant data or automatic messages. The timestamp refers to a successful sign-in on the current bound account only.

## Synthetic views

[320 Thai register](320-th-all.png) · [390 manual fallback](390-th-fallback.png) · [390 English after refresh](390-en-refreshed.png) · [1440 Thai register](1440-th-all.png)

Production, native LINE and Owner UAT are not claimed. Existing device and activation checks remain separate.
