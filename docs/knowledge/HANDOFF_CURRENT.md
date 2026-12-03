# Current handoff

[Club Finance V1.0 (#4)](https://github.com/kswlawclub/ksw-web/issues/4) is deployed. **Owner UAT is pending; keep the issue open.**

| Stage | Evidence |
| --- | --- |
| Review | [PR #5](https://github.com/kswlawclub/ksw-web/pull/5) passed independent Tier C review at `ec95bd4f70ed3658e4534cd0f1cf44843e3352bb`. The approval covers only the reviewed app and the single migration in the [release record](CASHBOOK_RELEASE.md). |
| Database | Applied only `202612030001_club_cashbook.sql`, SHA-256 `edd0f1e3ac8a374a25981b8e382d8553b2610ab8da92bb88c9aa59635987fefc`. Verified constraints, opening index, revision trigger, RLS and grants. Read-only history calls succeeded for the service role and failed with insufficient privilege for anonymous and ordinary authenticated roles. |
| App | The canonical production alias was READY on main merge `decb2d25dcdfcc69d1e0a6feb6b14c9cb670b27f`; its source tree matched the approved candidate. |
| Smoke | Anonymous GET redirected to Admin login (307). The designated KSW browser tab finished loading the finance URL without redirecting. The rendered statement was not independently inspected in Production. No financial entries were created. |
| Next action | Owner: [open the production cashbook](https://ksw-web-rho.vercel.app/admin/finance), sign in if prompted, and confirm the workspace, balances, table and history render. Record acceptance or a discrepancy on #4. Do not save test transactions. |

Operational activation and real financial entries are separate from release. Member Access, Member Finance and [issue #3](https://github.com/kswlawclub/ksw-web/issues/3) remain outside scope. If app rollback is needed, preserve the append-only table and evidence.
