# Current handoff

[Club Finance V1.1 (#7)](https://github.com/kswlawclub/ksw-web/issues/7) is deployed. **Owner read-only UAT is pending.** The preview is available to Admin only; this release does not grant access to members.

| Stage | Evidence |
| --- | --- |
| Authority | Independent Tier C PASS and separate Owner release authorization on [PR #8](https://github.com/kswlawclub/ksw-web/pull/8) for candidate `5ff9c9d74ea603ef6dc23f95899bf00f83d71b32` against base `cb90cba11e7df4f802345ddb63c4ec36b3d734da`. |
| Deployment | Canonical Production alias verified READY at main merge `8a379ec72e944fda3c8c16bf86d42220b0362cd3`. Candidate and merge shared Git tree `d3537a4e45a1c9057940a475fbf3e20dc6e02ea1`. No SQL, grants or ledger writes. |
| Access smoke | Anonymous preview GET and RSC prefetch both redirected to Admin login (307), private/no-store and noindex, without a statement. Anonymous Admin cashbook GET also redirected to login. |
| Browser smoke | The designated KSW profile loaded both finance URLs without redirection; the preview title matched. Chrome did not permit DOM inspection, so rendered balances, transaction rows and controls are for Owner verification, not claimed as a production test result. |
| Owner UAT | Open the [read-only preview](https://ksw-web-rho.vercel.app/club-finance) and [Admin cashbook](https://ksw-web-rho.vercel.app/admin/finance) in the KSW profile. Compare the same period, check the Admin-only notice and absence of private notes/evidence/edit controls in the preview. Do not initialize or post test entries. Record acceptance or a discrepancy on #7 without sharing financial or member data. |

V1.0 was accepted and closed on [issue #4](https://github.com/kswlawclub/ksw-web/issues/4). Member access, operational activation and [issue #3](https://github.com/kswlawclub/ksw-web/issues/3) remain outside scope. If app rollback is needed, preserve the append-only table and evidence.

**Next review:** [Draft PR #11](https://github.com/kswlawclub/ksw-web/pull/11) incorporates the approved [V1.1 handoff (#9)](https://github.com/kswlawclub/ksw-web/pull/9). Its [V1.2 presentation review (#10)](https://github.com/kswlawclub/ksw-web/issues/10) is separate from #7 Owner UAT. The local ledger/History geometry checks and refreshed synthetic captures are on #11. Await independent review and release authorization; no member activation.
