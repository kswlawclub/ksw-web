# Filter panels and shirt order · #147

Local production build, isolated Chromium, loopback-only fixtures. No live roster or team data in these images.

| View | Members | Team register |
| --- | --- | --- |
| 320 touch | [English label](members-320-english.webp) | Interaction checks |
| 390 touch | [Selected](members-390-open.webp) · [Dismissed](members-390-sorted.webp) | [Selected](teams-390-open.webp) |
| 768 touch | [Selected](members-768-open.webp) | [Selected](teams-768-open.webp) |
| 1280 pointer | Interaction checks | Interaction checks |
| 1440 pointer | [Selected](members-1440-open.webp) · [Dismissed](members-1440-sorted.webp) | [Selected](teams-1440-open.webp) |

## Surface inventory

- Matched and fixed: `/admin/members` (.mr-filters) and `/admin/teams` (.tc-filters). Both float over the list and contain native selects inside the same details element. Neither portals content. There were no other matching floating filter panels.
- Already separate dismissal: language picker and table form preview already have outside/Escape logic. The opponent picker is a dialog; dialogs, rating popovers, navigation and guides retain their own lifecycles.
- In-flow, not popovers: Admin competition register (.cc-filters) and public competition fixtures (#match-filters) expand grid rows on narrow screens and stay inline on wide screens. Match, cup and league workspaces use inline selects, search and result disclosures. Do not collapse them on an outside click.
- Permanent controls: Admin/member Finance, Gallery search and category controls, registration/export and public team/competition lookups. No changes to search, CSV, queries, saved competition view state or finance behavior. Native form groups, history, brackets and legends are not transient filters.

## Verification

- [Production-build browser fixture](../../../scripts/filter-panels.browser.mjs): run `scripts/localization.browser.mjs --filter-panels` with Node type stripping and the existing isolated fixture setup. All ten route/viewport cases passed. Tap/click, trigger toggle, Enter, Escape and focus, internal labels/selects, actual touch scrolling or mouse wheel, outside search focus, reset, menu handoff, second synthetic filter with checkbox, cleanup and navigation. Ordinary editor sections remain independent. No extra register reads during interactions.
- 24 active and 24 inactive synthetic records: 2, 10, 29 twice (name tie-break), two pages, zero and null last, both tabs, search, combined filters, counts and reset. Six choices; youngest remains default. Both languages checked at 320 and 1440.
- Member register and team-center tests 10/10; six focused Admin assertions in the management suite 6/6. Broader run of the three files: 29/30. The unrelated Tactical role-guide fixture fails with `setSearch is not defined` on both `253e30b` and this change. Its test and source have not been changed. Scoped ESLint, production build and whitespace checks passed.
- Application-only rollback: `253e30b`. No schema, permission, API, data or deployment configuration change. Do not replay or reverse #145.
