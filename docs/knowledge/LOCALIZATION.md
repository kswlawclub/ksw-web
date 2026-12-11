# KSW Localization V1.0

[Issue #3](https://github.com/kswlawclub/ksw-web/issues/3) is a presentation change for review, not a production release.

| Surface | Supported languages | Local review |
| --- | --- | --- |
| Home, Team, Gallery, Partners | TH / EN / Simplified Chinese | Direct entry, header selector, navigation, gallery title retained; actual Chinese glyphs on Team |
| Tactical Studio | TH / EN / Simplified Chinese | Formation Guide, formation and positional instruction catalog |
| Chronicle and competitions | TH / EN / Simplified Chinese | League, cup, friendly, tournament, Council, Standard and completed fixture routes; legacy season redirect |
| Admin login, dashboard, teams, members, access, registration, gallery, sponsors, analytics | TH / EN | Signed-out redirect, login failure/success, access editor, gallery form, page layout |
| Admin competitions, competition detail, matches redirect, internal competition tools, finance | TH / EN | Authenticated visits; finance editor, stored category value and read-only numeric display |
| Protected member entry and Club Finance viewer | Existing UI only | No selector or Chinese inheritance |

**Contract.** Public and Admin language preferences are independent, non-sensitive cookies; invalid and unsupported preferences use Thai. The initial HTML language follows the route. Catalogs live in `src/i18n/`. Use a keyed message with named slots for authored copy; supply a team's actual name as a slot, not a translation key. Do not translate stored values, URLs, database keys or form payloads. Formatting must not change Bangkok dates, THB amounts, or scores. No schema, translation API, font service or new dependency.

**Content intentionally retained.** The club name, crest, official English motto and proper brand names retain their identity. Member, team, sponsor and venue names, tournament titles, editorial descriptions, photo titles/captions and ledger descriptions are not machine translated. Football position codes, formation numbers, conventional stat abbreviations and URLs keep their meaning. No member or financial records are included in the evidence.

**Testing.** `scripts/localization.test.mjs` checks scope, lookup coverage, interpolation and tactical guides. `scripts/localization.browser.mjs` requires a production build pointed at the loopback fixture, local Playwright and Chromium; it does not use a live Supabase account. The browser checks initial HTML, both preferences, a narrow viewport, mobile, desktop, and the unchanged protected routes. [Synthetic screenshots](../evidence/issue-3/) are review evidence, not Production UAT. No deployment is part of this candidate.
