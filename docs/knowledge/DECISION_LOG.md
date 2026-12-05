# Decision log

5 Dec 2026: [Member Access V1.1 released with access OFF](https://github.com/kswlawclub/ksw-web/pull/29#issuecomment-7438924183) following [Tier C review](https://github.com/kswlawclub/ksw-web/pull/29#issuecomment-7438730818), [Owner release authorization](https://github.com/kswlawclub/ksw-web/pull/29#issuecomment-7438755951) and [provider settings readback](https://github.com/kswlawclub/ksw-web/pull/29#issuecomment-7438872703). The 180-day limit is per OTP sign-in, not an entitlement lifetime. Do not rerun the migration or activate on the strength of release acceptance.

5 Dec 2026: [#13 Owner decision](https://github.com/kswlawclub/ksw-web/issues/13): after the docs-only [#28 merge](https://github.com/kswlawclub/ksw-web/pull/28), propose a fixed 180-day maximum for each OTP sign-in, never rolling and never an expiry on the grant. Keep provider session and live authorization checks on each read; no provider refresh token storage or change to global JWT lifetime. V1.1 requires independent Tier C review and separate release authorization; activation remains off.

5 Dec 2026: [Member Access V1 flag-off release PASS](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7438361139). The canonical READY deployment matches the authorized merge. Thai OTP preview, saved settings and read-only access checks are release evidence, not end-to-end Production email delivery or Owner acceptance. Activation and individual grants remain separately gated.

5 Dec 2026: [Release checkpoint](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7438182166): the approved migration, signup closure and canonical Auth Site URL correction were performed and verified. Ledger version differs from the source timestamp; do not replay. Profile identity failed before mail configuration; stop that step rather than use an unverified window. The feature remains off.

5 Dec 2026: [Auth baseline](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7438038088) verified in the designated KSW browser. The project-wide default redirect still points at localhost. Pause before migration for the canonical Site URL correction; no DNS change or additional redirect is proposed. The earlier restore PASS stands.

5 Dec 2026: [Scoped recovery gate passed](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7437833282) with a private logical archive and an isolated PostgreSQL restore. This covers the Member Access migration dependencies, not Storage bytes, provider settings or full-project PITR. Release paused before migration because the browser control surface could not verify the designated profile. No Production change or activation.

5 Dec 2026: the [flag-off release authorization](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7437023426) does not waive the database recovery gate. [Preflight stopped](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7437096877) before any Production write: the existing READY application deployment is not a database recovery point. Verify a restorable pre-change backup before proceeding; activation remains separately gated.

[PR #26](https://github.com/kswlawclub/ksw-web/pull/26): Hostinger SMTP supersedes Resend for Member Access V1. The [authorized external pilot](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7436246076) passed with one OTP; no Production grant was created. The [disposable-browser exception](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7435555646) remains loopback/synthetic only. See [evidence and release gates](MEMBER_ACCESS.md#delivery-evidence). Pilot PASS does not authorize Production changes or activation.

| Record | Decision | Status and scope |
| --- | --- | --- |
| [Issue #1](https://github.com/kswlawclub/ksw-web/issues/1) | Use an owner-authorized GitHub issue for the task order, a linked PR for candidate evidence and these documents for continuity. | Authorized scope for the documentation foundation. Candidate review and acceptance are tracked on GitHub. |
| [PR #2](https://github.com/kswlawclub/ksw-web/pull/2) | Record Tier C development, production release and applicable activation approvals separately. | The owner authorized documentation closure after ChatGPT records PASS on the revised head. Refer to the PR for final review and merge evidence and to issue #1 for closure. |
| [PR #5](https://github.com/kswlawclub/ksw-web/pull/5) / [Issue #4](https://github.com/kswlawclub/ksw-web/issues/4) | Exact-candidate PASS authorized one additive cashbook migration and app release after live permission checks; isolated Chromium was authorized only for local synthetic UI evidence. | Released. Production browser access retained the KSW profile requirement. Owner UAT, operational activation and live financial writes are not implied by release. |

For [V1.1 (#7)](https://github.com/kswlawclub/ksw-web/issues/7), the member-view layout is an Admin-only preview, not a member entitlement. The existing session gate precedes a server-only statement projection. After independent PASS, the Owner separately authorized only the exact application release on [PR #8](https://github.com/kswlawclub/ksw-web/pull/8). No database changes, financial writes or member activation. Owner UAT remains distinct from deployment.

[V1.2 (#10)](https://github.com/kswlawclub/ksw-web/issues/10) shares presentation only. After independent PASS the [Owner authorized the exact #11 candidate for Production](https://github.com/kswlawclub/ksw-web/pull/11#issuecomment-7408879864). One combined read-only Owner UAT may cover #7 and #10; deployment and smoke are not acceptance. Member access remains disabled. No SQL, financial writes or activation were authorized.

[Issue #14](https://github.com/kswlawclub/ksw-web/issues/14) authorizes editor-only presets, not a database taxonomy. General support and sponsorship are separate; preserve legacy text on correction and filter by saved values. The Owner authorized release after targeted Tier B checks. The prior read-only presentation acceptance is not authorization to initialize the cashbook or test writes in Production.

[V1.3 (#16)](https://github.com/kswlawclub/ksw-web/issues/16) defines current funds as the ledger closing balance through today's Bangkok business date, not the selected period's closing balance or a bank reconciliation. Resolve revisions and cancellations before applying the cutoff; show uninitialized when no opening is effective. This read-only definition does not change Admin statements, posting or access.

[PR #17 release authority](https://github.com/kswlawclub/ksw-web/pull/17#issuecomment-7433675401) authorized the exact V1.3 candidate after independent PASS. The application release and read-only Production smoke are complete; Owner UAT on #16 remains separate. No member entitlement, ledger writes or change to #14 acceptance was authorized.

[Issue #19](https://github.com/kswlawclub/ksw-web/issues/19) changes only preview period navigation and labels. The selected URL still determines the server-rendered report; zero formatting changes presentation only. No change to ledger, permissions or operational acceptance.

The [V1.3.1 release authorization](https://github.com/kswlawclub/ksw-web/pull/20#issuecomment-7434025173) followed independent PASS and covered only the exact #19 candidate. Deployment and focused read-only smoke are complete, not Owner acceptance; no finance operations or member activation were authorized.

[Issue #22](https://github.com/kswlawclub/ksw-web/issues/22): order effective movements by business date, then the original post instant (including microseconds), not the correction time. Identical instants cannot establish relative posting order; use entry ID for stability. If history unexpectedly lacks a usable original instant, put those entries after known instants on their day, ordered by ID. Admin filters retain the full statement's running balances.

The [#23 release authority](https://github.com/kswlawclub/ksw-web/pull/23#issuecomment-7434639634) covered only the reviewed V1.3.2 ordering change. Deployment and read-only comparison are complete, not Owner acceptance or bank reconciliation. No writes, access changes or member activation were authorized.

**5 Dec 2026: Finance UAT closed.** The Owner's combined acceptance recorded on [#14](https://github.com/kswlawclub/ksw-web/issues/14#issuecomment-7434846844), [#16](https://github.com/kswlawclub/ksw-web/issues/16#issuecomment-7434847953), [#19](https://github.com/kswlawclub/ksw-web/issues/19#issuecomment-7434848967) and [#22](https://github.com/kswlawclub/ksw-web/issues/22#issuecomment-7434850111) supersedes the pending UAT status for those four releases. All are closed. The [approved documentation handoff](https://github.com/kswlawclub/ksw-web/pull/24#issuecomment-7434796121) reached main and canonical Production READY. This closes the released scope only; no financial writes, bank reconciliation or access activation are claimed. Work on #13 is not part of this closeout.

**[Member Access V1 (#13)](https://github.com/kswlawclub/ksw-web/issues/13): development resumed, not release authority.** Use explicit per-person login and Finance-read grants, verified provider OTP, and a short server-side session independent of Admin. A viewer has no invented member identity. Keep the Finance projection and writes unchanged. [Controls and activation sequence](MEMBER_ACCESS.md); no enrollment, SMTP changes or Production deployment authorized by this decision.

[PR #26 lifecycle review](https://github.com/kswlawclub/ksw-web/pull/26): the durable identity is the private reservation, not the deletable Auth account. Preserve the member/email reservation after deletion, clear entitlements and require separate recovery and authorization. This supersedes the original candidate's cascading grant deletion.

At task completion add the decision, its authority, scope and review link. If
the task introduced no policy decision, record that outcome with the task link.
Supersede an earlier decision explicitly so readers can trace its replacement.
