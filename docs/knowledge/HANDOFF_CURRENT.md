# Current handoff

**Current: [Member Access V1.1 controlled pilot, Production flag ON](https://github.com/kswlawclub/ksw-web/issues/13#issuecomment-7439332824).** Canonical Production is READY on the reviewed source at `6f51b817cd06a30975b716e6e6edb10e542bb883`. Anonymous checks: the member login form is available, Finance HTML/prefetch redirects to member login, and the access registry requires Admin login. Before the switch there were zero Auth identities, grants and member sessions. The flag alone grants no one access.

Only the privately designated Owner pilot is authorized. Use the normal Admin grant flow and an independent signed-out member context in the designated Chrome profile. The Owner enters the OTP directly. See [#13](https://github.com/kswlawclub/ksw-web/issues/13) for the current enrollment and UAT checkpoint; do not infer successful receipt, session verification, revocation or Owner acceptance from deployment. No bulk enrollment, automatic resend or financial write. The flag-OFF records below are historical.

**Member Access V1.1: [Production release PASS; feature OFF](https://github.com/kswlawclub/ksw-web/pull/29#issuecomment-7438924183).** Reviewed head `481ace83a589497589a62629b34f29787e113052` merged at `8b1d09f304c17266de020e6ef87c7d61f58cfddd`. Canonical Production was READY at the merge, with the same Git tree as the candidate. The new issuer was applied once; see the [migration ledger and rollback instructions](MEMBER_ACCESS.md#v11-persistent-login). No change to Auth settings or existing Admin sessions.

Signed-out smoke: public Home available; member sign-in unavailable; Finance HTML and RSC prefetch denied before login; legacy Admin login reachable. After smoke: zero Auth users, provider sessions, individual grants and member sessions. Keep [#13](https://github.com/kswlawclub/ksw-web/issues/13) open for separate Owner approval of controlled activation. No real OTP or authenticated UAT was performed.

**Member Access V1: [Production release PASS, feature OFF](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7438361139).** PR #26 merged at `615b8c8c8b989114eec4b3ebcbbd32a83a0acb4e`; the reviewed candidate and merge have identical trees. Canonical Production was READY at the merge SHA. The [scoped recovery proof](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7437833282) and [migration/URL/signup verification](https://github.com/kswlawclub/ksw-web/pull/26#issuecomment-7438182166) stand. Do not replay the migration. Hostinger SMTP, Thai numeric template and provider limits were saved and read back; no Production OTP was sent.

**Next:** Owner read-only UAT: [member access](https://ksw-web-rho.vercel.app/member) remains unavailable, [Finance](https://ksw-web-rho.vercel.app/club-finance) redirects signed-out visitors to Admin login, and existing Admin access is retained. Zero Auth identities, grants and member sessions at release. Keep [#13](https://github.com/kswlawclub/ksw-web/issues/13) open until separately approved controlled activation and acceptance. Recheck outbound mailbox allowance, subscription state and named pilot scope before activation. No bulk grants or roadmap work.

**5 Dec 2026: Finance accepted and closed.** The Owner accepted the released scope in one combined UAT review. All four issues are closed: [#14, cashbook categories](https://github.com/kswlawclub/ksw-web/issues/14#issuecomment-7434846844), [#16, financial dashboard](https://github.com/kswlawclub/ksw-web/issues/16#issuecomment-7434847953), [#19, period selection and labels](https://github.com/kswlawclub/ksw-web/issues/19#issuecomment-7434848967), and [#22, ledger ordering](https://github.com/kswlawclub/ksw-web/issues/22#issuecomment-7434850111).

[Documentation PR #24](https://github.com/kswlawclub/ksw-web/pull/24#issuecomment-7434796121) merged at `2a711aa49740641ba2e67b041048cd86f49af274`; canonical Production was verified READY on that exact main SHA. Acceptance does not imply a Production write test, bank reconciliation or activation of member access. No further Finance work is requested. This handoff stops before #13.

## Release history

The UAT instructions and pending statuses below describe each release at the time, before the combined acceptance above.

[Club Finance V1.1 (#7)](https://github.com/kswlawclub/ksw-web/issues/7) is deployed and closed. The preview is Admin-only. Combined read-only Owner feedback for V1.1/V1.2 is recorded below.

| Stage | Evidence |
| --- | --- |
| Authority | Independent Tier C PASS and separate Owner release authorization on [PR #8](https://github.com/kswlawclub/ksw-web/pull/8) for candidate `5ff9c9d74ea603ef6dc23f95899bf00f83d71b32` against base `cb90cba11e7df4f802345ddb63c4ec36b3d734da`. |
| Deployment | Canonical Production alias verified READY at main merge `8a379ec72e944fda3c8c16bf86d42220b0362cd3`. Candidate and merge shared Git tree `d3537a4e45a1c9057940a475fbf3e20dc6e02ea1`. No SQL, grants or ledger writes. |
| Access smoke | Anonymous preview GET and RSC prefetch both redirected to Admin login (307), private/no-store and noindex, without a statement. Anonymous Admin cashbook GET also redirected to login. |
| Browser smoke | The designated KSW profile loaded both finance URLs without redirection; the preview title matched. Chrome did not permit DOM inspection, so rendered balances, transaction rows and controls are for Owner verification, not claimed as a production test result. |
| Owner UAT | See the combined read-only review below; it does not cover posting or operational activation. |

V1.0 was accepted and closed on [issue #4](https://github.com/kswlawclub/ksw-web/issues/4). Member access, operational activation and [issue #3](https://github.com/kswlawclub/ksw-web/issues/3) remain outside scope. If app rollback is needed, preserve the append-only table and evidence.

**Club Finance V1.2: released; empty-state presentation accepted.**

| Stage | Evidence |
| --- | --- |
| Release | [Independent PASS](https://github.com/kswlawclub/ksw-web/pull/11#issuecomment-7408851915) and [separate Owner authorization](https://github.com/kswlawclub/ksw-web/pull/11#issuecomment-7408879864) for candidate `55b9c2b3e0abc78ea64cfc0e0c63368851fc98f9` against `8a379ec72e944fda3c8c16bf86d42220b0362cd3`. Canonical Production READY at main merge `35b7fb12c9d404bcfe85458e14e9a7fd5609485d`; its Git tree and the candidate's are both `32019401864bdf9d1850ef3047bdd6d2b1145f17`. |
| Handoff | [#9](https://github.com/kswlawclub/ksw-web/pull/9) is closed: its approved commit and both documents reached main via #11, with no separate merge. |
| Production smoke | Anonymous preview GET and RSC prefetch redirected to Admin login (307, private/no-store, noindex); anonymous Admin GET also redirected to login (307). In the designated profile, the preview rendered the Admin-only notice, period and closing summary without ledger management or History controls. Admin rendered its period selector, ledger, management control and History. No forms opened or entries posted. This smoke did not compare balances or constitute Owner acceptance. |
| Owner UAT | [Owner feedback on #12](https://github.com/kswlawclub/ksw-web/pull/12#issuecomment-7409122600) confirms matching summaries for the same period, the uninitialized state, no visible private/edit controls in the preview, and collapsed History clear of the empty table. Owner authorized proceeding. Income/expense stay disabled until an opening exists. Expanded History and financial writes were not tested by those screenshots. |

**Previous release: [#14, Admin cashbook categories](https://github.com/kswlawclub/ksw-web/issues/14).** Only the editor changes: new income/expense entries require a preset, while corrections retain legacy categories and the ledger filter still uses saved values. The public description and internal note retain their existing storage and visibility. See #14 for the exact released SHA and Production smoke outcome. Owner UAT: inspect and close the editor in the [Admin cashbook](https://ksw-web-rho.vercel.app/admin/finance) without submitting; no live write UAT or activation is implied. [Member Access #13](https://github.com/kswlawclub/ksw-web/issues/13) and localization #3 remain on hold.

**Current handoff: [Club Finance V1.3, #16](https://github.com/kswlawclub/ksw-web/issues/16) is deployed; Owner UAT pending.**

| Stage | Evidence |
| --- | --- |
| Release | [Independent PASS](https://github.com/kswlawclub/ksw-web/pull/17#issuecomment-7433660955) and [Owner release authority](https://github.com/kswlawclub/ksw-web/pull/17#issuecomment-7433675401) covered candidate `e558f401b9cee8920a32f5b30f3facf2af5f0ccd` on base `875b7d04a54707895948e2bc56362d7f7aae9e1b`. Canonical Production READY at main merge `bfe5b89b516b307abdb8e2618cb09d0cbe49d8f4`; candidate and merge tree: `80e81208217c946fbe011df36ba957060efe958d`. |
| Read-only Production smoke, 5 Dec 2026 (Bangkok) | Anonymous HTML and RSC prefetch returned 307 to Admin login, private/no-store, noindex and no ledger. In the designated profile the current balance stayed fixed across December, November and all-time. December opening, income, expense and closing matched the Admin cashbook. December and all-time closing matched current for the data observed; November preceded inception and showed dashes, not zero. No writes or live screenshots. This checks ledger display, not bank reconciliation. |
| Owner UAT | Open the [dashboard](https://ksw-web-rho.vercel.app/club-finance), switch periods, and compare the same month's four figures in the [Admin cashbook](https://ksw-web-rho.vercel.app/admin/finance) without submitting entries. Record acceptance on #16 without publishing live amounts. The [candidate screenshots](../evidence/issue-16/) contain synthetic data only. |

**Current release: [Club Finance V1.3.1, #19](https://github.com/kswlawclub/ksw-web/issues/19) is deployed; Owner UAT pending.**

| Stage | Evidence |
| --- | --- |
| Release | [Independent PASS](https://github.com/kswlawclub/ksw-web/pull/20#issuecomment-7433971608) and [Owner authorization](https://github.com/kswlawclub/ksw-web/pull/20#issuecomment-7434025173) covered `807ba3e76d9978959489ba2b27299bbdff07adeb` against `aec1b9309d4404e90291ced723ad4265c2c76384` (the [#18 docs merge](https://github.com/kswlawclub/ksw-web/pull/18)). Canonical Production READY at main merge `f0120a7a63b266bf6ded1fa8f4749a4d899de1ef`, tree `96f0916a8264d0060cfc0f1f295e0a7846991d9d`, identical to the reviewed candidate. |
| Read-only Production smoke | In the designated KSW profile, changing from the displayed month to all-time and then year updated the URL, selected value and settled caption without a submit button. The current fund amount stayed fixed; the new Thai heading, all-time closing label and unsigned zero figures were present. Anonymous HTML and RSC prefetch both redirected to Admin login (307, private/no-store, noindex), without ledger content. No financial writes or live screenshots. |
| Owner UAT | In the [dashboard](https://ksw-web-rho.vercel.app/club-finance), select a different period and check the caption, current fund card and zero formatting. Record acceptance on #19 without publishing amounts. #14 and #16 remain pending; a combined read-only review needs Owner confirmation and is not write UAT. #13 and #3 remain on hold. |

**Current release: [Club Finance V1.3.2, #22](https://github.com/kswlawclub/ksw-web/issues/22) is deployed; Owner UAT pending.**

| Stage | Evidence |
| --- | --- |
| Release | [Independent PASS](https://github.com/kswlawclub/ksw-web/pull/23#issuecomment-7434630876) and [Owner authorization](https://github.com/kswlawclub/ksw-web/pull/23#issuecomment-7434639634) covered `d7a6853b422d486dc8fe3f73742d879decfdc42b` on `8cf8f9aa4c8fa9e8c541276e6418364c7075bb45` ([#21 docs merge](https://github.com/kswlawclub/ksw-web/pull/21)). Canonical Production READY at main merge `2cf01aef622615c8496018ec3b7947d5dcfa36eb`; merge and candidate share tree `0f6ef541e30c96a96d975f037e9750861052c47a`. |
| Read-only Production smoke | The same all-time movements were present before and after, in a changed order. All four summary amounts and the current fund balance were unchanged. Admin and the Admin-only member preview agreed on every movement and its order. Starting from opening, each signed movement reproduced its Admin running balance and final closing exactly. The expense filter retained the same rows and full-ledger balances. The preview does not display per-row balances; they were reconstructed from its displayed movements, not read from a hidden field. Anonymous HTML and RSC requests on both routes redirected to Admin login without ledger content. |
| Ordering evidence and limit | Where initial posts were uniquely identifiable from visible audit descriptions (11 of 13 movements), same-day order matched the original post sequence, including mixed receipts and expenses. The other two could not be independently matched to original posts from the visible descriptions; their cross-view positions and balances were verified. No data edits or live screenshots. |
| Owner UAT | In the [Admin cashbook](https://ksw-web-rho.vercel.app/admin/finance) and [member preview](https://ksw-web-rho.vercel.app/club-finance?period=all), select all-time and compare existing same-day entries without submitting changes. Record acceptance on #22 without posting real amounts. #14/#16/#19 remain pending; #13/#3 remain on hold. |
