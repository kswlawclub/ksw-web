# Admin Management Center V1.0

Released for [#88](https://github.com/kswlawclub/ksw-web/issues/88) via [PR #89](https://github.com/kswlawclub/ksw-web/pull/89#issuecomment-7650200179). Owner UAT is open.

## Production checkpoint

Reviewed commit `f0ee0db` and released main `70ebc98` have identical trees (`da3c464`). The canonical [Admin entry](https://ksw-web-rho.vercel.app/admin) points to the READY main deployment in iad1. The previous guarded release `29b73c1` is the rollback point; no database or data rollback is involved.

- Hosted guest smoke: Home and dedicated Admin login return 200; login has no protected sidebar or public footer. The dashboard, competition register and Admin finance redirect guests to Admin login. Tactical Studio and member finance redirect guests to the member entry.
- The hosted Admin stylesheet includes the module and status treatments. All three referenced Thai font files (400/600/700) returned WOFF2. Delivery is not proof of rendered glyphs.
- Authenticated Production smoke **pending**: the approved browser profile was not available to browser control at this checkpoint. Resume in its session: check actual rendered Thai on headings and form controls, module accents, expanded/collapsed rail, mobile drawer, status/visibility labels, list filters, open/cancel the editor and verify logout. Do not save a real record. Local screenshots below are not hosted evidence.

## Design and boundaries

- The public frame still owns public navigation, footer and member navigation provider. The nested Admin layout owns the management shell. Both consume the existing document-level locale; neither authorizes access. Login has language and public-site access only. Logout, proxy, server session validation and database actions are unchanged.
- A single module registry supplies dashboard destinations, sidebar, current context, subnavigation and accent. Prioritize competitions; blue teams, teal members, green finance, purple sponsors, orange gallery, indigo analytics, neutral overview. State is labeled, not encoded by module color. Registration and access sit under Members. The internal test workspace remains unlisted. The retired matches route still redirects, so it is not a second register link.
- Persistent rail on desktop; below 960px a modal navigation drawer (native focus containment, Escape, focus restoration). Workspace-specific schedule/bracket controls stay in the event workspace. Local IBM Plex Sans Thai/Latin applies inside Admin, including overlays. Native OS select popups, file pickers, password manager and confirmation dialogs can use platform typography.
- Competitions: list first; search, type, season status and publication are intersected locally without refetching. Row details retain dates, venue, order, slug and creation time. Add/edit opens the same form in a native modal. Cancel/Escape confirms dirty changes; pending saves cannot be cancelled. Completed restrictions, Buddhist Era dates, cover, Maps URL, publication and destructive confirmations remain with their original validators/actions.
- Scope of other modules: shell, outer page titles and type only. Their registers, finance writes, Member Access, data model and competition engines are not redesigned here.

## Review evidence

[Synthetic screenshots](../evidence/issue-88): desktop Dashboard, register, open editor and Gallery; mobile register and navigation drawer. No real members or events.

Fixture command: build with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49517` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-only` in a clean checkout without hosted environment files. Run `node scripts/localization.browser.mjs --admin-center`, using the existing local Playwright module via `KSW_PLAYWRIGHT_MODULE` if necessary. Set `KSW_QA_OUTPUT` only to capture synthetic screenshots. The loopback harness exercises actual Next routes/actions, a temporary session and an in-memory league store; it does not contact a hosted service. Selector and navigation typography checks remain separate.

## Handoff

[#87 readiness matrix](https://github.com/kswlawclub/ksw-web/issues/87#issuecomment-7649513859): two independent ordinary cups support both fixed winner paths; no loser-of-semifinal dependency for the two bronze fixtures. Do not certify the full event or use an unlinked match workaround. Confirm organizer-specific rules separately. Consider a separately reviewed competition-runtime change; no such change or event creation in this candidate.

[#86 performance closeout](PERFORMANCE.md#final-region-experiment-retain-iad1) was incorporated into #89. Redundant PR #86 was closed without another deployment, not accepted as performance UAT. Future register conversions, bronze routing and sponsor work require separate scope.
