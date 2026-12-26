# Tactical Studio V1.1.1: UAT refinement

[Issue #138](https://github.com/kswlawclub/ksw-web/issues/138) · Tier B · [All 33 mappings and matching rules](MAPPING.md) · Review only, not released.

Before: V1.1 app at `59617a4`. After: this candidate. Same Thai view, synthetic opponent and test players in isolated Chromium. These are local viewport captures, not Production or physical device smoke.

## Mobile

| V1.1 | V1.1.1 |
| --- | --- |
| ![Before: empty](before-390-empty.webp) | ![After: empty](after-390-empty.webp) |
| ![Before: populated](before-390-populated.webp) | ![After: populated](after-390-populated.webp) |
| ![Before: picker](before-390-picker.webp) | ![After: picker](after-390-picker.webp) |

| Swap 5 CB and 4 CB | Change shape and undo |
| --- | --- |
| ![Swap](after-390-swap.webp) | ![Remap](after-390-remap.webp) |

[Search](after-390-search.webp) · [Move](after-390-move.webp) · [Tools](after-390-tools.webp) · [Guide](after-390-guide.webp) · [Confirm clear](after-390-clear.webp)

## Desktop

| V1.1 | V1.1.1 |
| --- | --- |
| ![Before: empty](before-1280-empty.webp) | ![After: empty](after-1280-empty.webp) |
| ![Before: populated](before-1280-populated.webp) | ![After: populated](after-1280-populated.webp) |
| ![Before: picker](before-1280-picker.webp) | ![After: picker](after-1280-picker.webp) |

[Swap from list](after-1440-swap.webp) · [Remap and undo](after-1280-remap.webp) · [Search](after-1280-search.webp) · [Move](after-1280-move.webp) · [Guide](after-1280-guide.webp) · [Confirm clear](after-1280-clear.webp)

## Coverage

Viewport | 4-3-3 | Pitch, CSS px (rounded, same before and after)
--- | --- | ---
320 x 740 | [Before](before-320-populated.webp) / [After](after-320-populated.webp) | 283 x 378
390 x 844 | [Before](before-390-populated.webp) / [After](after-390-populated.webp) | 353 x 471
768 x 1024 | [Before](before-768-populated.webp) / [After](after-768-populated.webp) | 520 x 693
1280 x 720 | [Before](before-1280-populated.webp) / [After](after-1280-populated.webp) | 455 x 607
1440 x 900 | [Before](before-1440-populated.webp) / [After](after-1440-populated.webp) | 590 x 786

- [320: six across](after-320-dense.webp) · [320: diamond](after-320-diamond.webp) · [768: swap](after-768-swap.webp). At 320 and 1280 all 33 shapes exercised empty and full. Full: 11 tactical badges, 44 px minimum marker targets, no badge clipped by the pitch or covered by another nameplate. Dense rows shorten the caption, not the hit area. The 1100 x 530 window scrolls vertically; picker search and final result also reachable at 320 x 450.
- [Pure tests](../../../scripts/tactical-plan.test.mjs): 33 x 33 x 6 = 6,534 transitions (including no-op), using empty, GK only, two partial samples, outfield only and full. Same IDs, count and GK, deterministic replays, exact custom-coordinate undo and no direct left-to-right or right-to-left crossing for full XIs. Repeated changes, swap into a gap or occupied slot, invalid source, duplicates, undo invalidation, clear and reset covered. Original roles and coordinates compared with V1.1 for all 363 slots.
- [Browser suite](../../../scripts/lineup-football-rating.browser.mjs): TH, EN, zh-Hans. Both switches, bounded mouse/touch/keyboard movement, long names, matching shirt and slot numbers, fixture photo, repeated CB/CM, search, swap, focus return, mobile sheet, guide and rating interactions. Formation undo restores the XI and moved positions while keeping the current opponent, zones and move switch. Confirm clear still required. Mock rating failure intentionally exercised.
- Guest and denied sessions redirect before roster reads; authorized member and Admin get the protected view. Mock RPC, no-store, loopback only. No real member data or live writes.
- 25/25 focused tests passed, scoped ESLint, production build and diff check passed. Use only fixture values with the local browser script. Omit `KSW_QA_OUTPUT` to verify without writing images.

```sh
node --experimental-strip-types --test scripts/lineup-football-rating.test.mjs scripts/localization.test.mjs scripts/member-access/boundaries.test.mjs scripts/tactical-plan.test.mjs
node_modules/.bin/eslint src/app/lineup-builder/lineup-builder-client.tsx scripts/lineup-football-rating.browser.mjs src/app/lineup-builder/tactical-plan.ts scripts/tactical-plan.test.mjs
```
