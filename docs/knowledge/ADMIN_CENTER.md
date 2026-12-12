# Admin Management Center V1.0

Review candidate for [#88](https://github.com/kswlawclub/ksw-web/issues/88), not a hosted release.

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

Carry forward [#86 performance closeout](PERFORMANCE.md#final-region-experiment-retain-iad1) without a standalone docs deployment. Leave production in iad1. Future module-by-module register conversions and sponsor work require separate scope. No merge, preview, migration or Production release is authorized by this task.
