# Current handoff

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

**Current review: [Club Finance V1.3, #16](https://github.com/kswlawclub/ksw-web/issues/16).** The Admin-only preview separates today's Bangkok ledger balance from the selected period's closing balance. Both use one authorized history read. The [synthetic dashboard captures](../evidence/issue-16/) cover a historical month, an uninitialized book and large amounts. The linked draft PR records the candidate SHA and checks. Next gate: independent review, then separate release authority before merge, deployment or read-only Production smoke. These local checks do not constitute Owner UAT.
