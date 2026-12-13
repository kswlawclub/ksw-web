# Member Profile V1.1.4: compact profile review

[Approved design and review boundaries](https://github.com/kswlawclub/ksw-web/issues/102#issuecomment-7675008162). Before and after use the same synthetic record, 18 shirt number, saved photo URL, long names/emails, date and register position. Only the authorized Admin profile is under review. No Production screenshots, private member data or uploads. The club crest is the local fixture's saved image, not a fallback assigned by the application.

| Language | Mobile 390 x 844 | Desktop 1440 x 900 |
| --- | --- | --- |
| Thai | [Before](before-th-390.webp) / [After](after-th-390.webp) | [Before](before-th-1440.webp) / [After](after-th-1440.webp) |
| English | [Before](before-en-390.webp) / [After](after-en-390.webp) | [Before](before-en-1440.webp) / [After](after-en-1440.webp) |

## Geometry and interaction

Chromium, CSS pixels rounded. Before: V1.1.3 app with the carried-forward #110 documentation. Scroll range is the distance between the first and last visible content positions, not the page height.

| Viewport | Before: card; inner scroll TH / EN | After: card; inner scroll TH / EN |
| --- | --- | --- |
| 390 x 844 | 390 x 844; 278 / 278 | 377 x 567; 0 / 0 |
| 1440 x 900 | 544 x 900; 132 / 156 | 432 x 547; 0 / 0 |
| 320 x 390 | Not measured | 307 x 377; 253 / 255 reached via touch input |
| 1280 x 425 | Not measured | 432 x 393; 155 / 155 reached via wheel input |

- Tested two locales at four viewports against a loopback fixture using the built application. The profile retains its close/header/footer, control targets of at least 44px and two-column field pairs. Long values wrap without horizontal overflow. Short viewports scroll inside the card without moving the register behind it.
- Verified the three adjacent age columns, labels above values, colors and exact birthday precision; labels/tooltips use the existing Bangkok year. Verified all eight fields, separate active/lineup states, no repeated names, and blank, unlinked, loading and unavailable detail states.
- Verified Escape, return focus/position, Rating return, Edit cancel/save and refreshed details. Saved image replacement, confirmed photo removal and broken/missing photo fallbacks are exercised locally. There were no external writes. Touch uses Chromium input emulation, not a physical phone.
- Checks: focused browser scenario (`--member-profile-card`), existing private profile read contract, scoped ESLint, production-mode build against disposable local configuration, and whitespace check. This is candidate evidence only, not a Production smoke test.
