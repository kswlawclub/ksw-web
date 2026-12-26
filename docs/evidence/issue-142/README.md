# Tactical Studio · opponent picker · #142

Review candidate only. Synthetic fixtures in a local production build, isolated headless Chromium, loopback-only data and blocked external browser requests. These are not live teams, member details or authenticated Production UAT.

## Screenshots

| Viewport | Locale | Evidence |
| --- | --- | --- |
| 320 × 700 | TH | [List with long names](opponent-320-list.webp) · [No matches](opponent-320-empty.webp) |
| 390 × 844 | TH | [Search by name](opponent-390-search.webp) · [Selection and fixture](opponent-390-selected.webp) · [Unavailable](opponent-390-unavailable.webp) |
| 768 × 1024 | zh-Hans | [Tablet list](opponent-768-list.webp) |
| 1280 × 800 | EN | [Search by short name](opponent-1280-short.webp) · [Selection and fixture](opponent-1280-selected.webp) |
| 1440 × 900 | TH | [Desktop list](opponent-1440-list.webp) |

## Tier C boundary

- The existing Studio gate precedes both reads. No change to Auth, public team visibility, grants, classifications, competition queries or the Admin register. The original public projection and name order remain. Exclude KSW by the original flag, exact short code or Thai club-name fragment.
- [Server-only filter](../../../src/app/lineup-builder/opponents.server.ts): read only team ID and classification from the #113 authority for those public candidates, in batches of at most 100. Never look up a team using privileged credentials. Require an exact response count for each batch, not one tag per ID. A missing row is a valid unclassified team. A missing client, read failure, absent or mismatched count, unknown ID, duplicate or invalid tag disables only this control with reload guidance. No partial or unfiltered response.
- Deny a test tag regardless of name. Per [Owner clarification](https://github.com/kswlawclub/ksw-web/issues/142#issuecomment-8098086416), also deny a full name beginning with `ทีมทดสอบ` after NFKC and leading whitespace removal, with or without a number and even for a real tag. This supersedes the earlier numbered-only exception. No substring, short-code or English keyword heuristic. Ordinary unclassified teams remain eligible. Return only ID, full name, short name and logo of allowed opponents.
- [#143 completed separately](https://github.com/kswlawclub/ksw-web/issues/143#issuecomment-8098386728). This is prevention, not another cleanup. No runtime write path or data work in this candidate.

## Focused checks

- PASS: 21 tests across `scripts/lineup-football-rating.test.mjs`, `scripts/localization.test.mjs` and `scripts/member-access/boundaries.test.mjs`. Includes unclassified, explicit test with ordinary name, real with reserved prefix, suffixes, names containing the phrase later, short-name-only matches and malformed/partial responses.
- PASS: scoped ESLint, production build with local fixture settings and whitespace check. The isolated navigation fixture now models its legacy opponent as unclassified. No live SQL, browser sign-in or full formation matrix required for #142.
- PASS: [browser harness](../../../scripts/lineup-football-rating.browser.mjs) with `--opponents-only` and [opponent scenarios](../../../scripts/lib/tactical-opponents.browser.mjs). HTML and React Flight: guest and denied sessions read no roster, team or metadata; linked member and Admin received identical ordered choices. No excluded IDs, private fields, tags or error details in the payload. Simulated second-batch failure hid every choice while player selection worked; reloading after recovery restored the picker.
- PASS: all five sizes above plus 1100 × 510 EN. 133 simulated teams, 125 eligible. Thai and mixed-case English substring search by name or abbreviation, missing short name/logo, clear, explicit No Opponent, no arbitrary entry, arrow keys, Enter, Escape, touch, outside/close, focus restoration and internal scroll to the final team on reopen. Simulated a reduced visual viewport for a mobile keyboard. No extra team reads, horizontal overflow or pitch movement. Formation, player, custom coordinates, zone and movement settings survived selection; Undo restored the moved plan without changing opponent.
- Separate pre-existing check: 12/13 in `scripts/sql/member_foundation.test.mjs`. The inventory assertion at line 79 expects four files, while both `b74a10f` and this candidate have the same six. It omits prior Admin member-detail and overview readers. No change to that check or to member reads.

## Release gate

Review this candidate against `b74a10f`. Explicit Owner Release GO required before merge or deployment. If released, application-only recovery is the prior accepted `b74a10f` build. Do not restore deleted test records as part of application rollback.
