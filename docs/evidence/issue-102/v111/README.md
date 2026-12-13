# Member Admin V1.1.1: local review evidence

[Owner scope](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7673200751) · [Jersey name](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7673267621) · [Uppercase correction](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7673295776).

All images show invented records in a loopback production build. No real member details, credentials or hosted writes.

| Locale / width | Register | Profile | Editor |
| --- | --- | --- | --- |
| TH 390 | [List](th-390-list.webp) | [Profile](th-390-profile.webp) | [Editor](th-390-editor.webp) |
| TH 1440 | [List](th-1440-list.webp) | [Profile](th-1440-profile.webp) | [Editor](th-1440-editor.webp) |
| EN 390 | [List](en-390-list.webp) | [Profile](en-390-profile.webp) | [Editor](en-390-editor.webp) |
| EN 1440 | [List](en-1440-list.webp) | [Profile](en-1440-profile.webp) | [Editor](en-1440-editor.webp) |

**Verification.** Browser checked TH/EN at 320, 390, 1280 and 1440 CSS px, no horizontal overflow, chip contrast at least 4.5:1. It exercises real typing, clipboard paste, edit, save, reload, clear and live age preview. Guest and synthetic ordinary-member HTML/RSC for Team, Tactical Studio and protected register routes, the session API, and an all-columns Admin CSV do not contain the private canaries. Expected redirect vs successful response and authenticated fixture membership are asserted, not inferred from a blank page.

**Focused runners.** Use the existing localization loopback build procedure with `--member-admin-uat` instead of `--member-admin`. Node suites: `scripts/member-register.test.mjs`, `scripts/member-private-details.test.mjs`, `scripts/sql/member-private-details-db.test.mjs` (local PostgreSQL binaries via `PG_BINDIR`), and the member list/lifecycle/payload/CSV/privacy cases in `scripts/member-management.test.mjs`. No hosted connection needed. Isolated PostgreSQL checked ACL denial, legacy nulls, unchanged row location/version, duplicate contact and jersey values, service-role writes, verifier PASS, and atomic abort on excess inherited public privilege.

**Boundary.** Existing KSW catalog metadata only: neither field existed; both public roles have only the member column allowlist. The new DDL and verifier have only been executed on the isolated synthetic cluster. These are candidate results, not Production verification or Owner acceptance.
