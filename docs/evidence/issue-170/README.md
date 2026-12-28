# Activity Center V1.1.3 | Tier A release

[Issue #170](https://github.com/kswlawclub/ksw-web/issues/170). Candidate tested on `bbf8690`, carrying the pending [#168 release record](../issue-168/README.md). Candidate tests used no live writes, credentials, messages, deploy or switch changes. The candidate branch excludes Git deployments like the preceding Activity branches.

## Synthetic browser evidence

Isolated headless Chrome on loopback, real ActivityPanel and ActivityCenter components and styles, synthetic inputs and intercepted responses. Touch at 320 and 390 CSS pixels, keyboard at 1440. All three widths passed. Component checks only, not a database, live account or native LINE test. No screenshots, member data, location or event links published.

| Check | Observed |
| --- | --- |
| Member selection | Unanswered: both white outlines. Saved join: green check. Saved decline: brick cross. Join → decline → join and reloaded decline show one saved label and matching aria-pressed state. |
| Pending / failure | Held the response: only the tapped action showed a spinner and aria-busy, input disabled, prior selection retained. Confirmed choice, revision, version and stamp in mock requests. Repeat selection produced no request. HTTP 409 showed retry/refresh, no false success. Closed/canceled had no answer buttons. |
| Date and time | Thai and English start, optional end and custom cutoff fields fit. 07.30, 0730 and 07:30 produce HH:mm; 24.00 and 07.60 blocked. Published cutoff read-only. No horizontal overflow; action targets at least 44px tall. |
| Clipboard | Invitation, summary and direct link waited for resolution; only the requested button turned green. Stable dimensions, timed reset, manual selectable fallback on denial. No send action. |

## Checks and UAT

Scoped Node tests 9/9, lint on seven source/test files, isolated production build and diff check. [Formatter and parsing tests](../../../scripts/member-access/activities.test.mjs) cover empty, sparse, complete and review lists, privacy, 180 entries, numbering, canonical links, ordinary flat output, unchanged warnings and strict time parsing. [Browser regression](../../../scripts/member-access/activity-browser.mjs) includes delayed selection, confirmed readback and revised labels. The response-control assertions ran with mock replies; the database integration suite was not repeated.

Formal LINE summaries always print 25–29, 30–34, 35–39, 40–44, 45–49 and 50+ in order. Red, yellow, white and blue markers apply to the first four. The 45–49 diamond is neutral pending Owner confirmation; 50+ stays plain. These are display cues, not confirmed organizer bib colors. Empty groups use zero and “ยังไม่มี”; populated review names follow without restarting numbering. No change to eligibility, age assignment or the ordinary list.

[Owner UAT PASS · #168](https://github.com/kswlawclub/ksw-web/issues/168#issuecomment-8139967734). Owner accepted the signed-in date editor and LINE copy on `bbf8690`; #168 is closed. [Subsequent LINE check](https://github.com/kswlawclub/ksw-web/issues/166#issuecomment-8140431130): Thai Activity card and KSW art confirmed for one new formal link, alongside a Maps card and a 40–44 entry. Not proof of recovery on the earlier URL. Android, OTP/return and remaining retry/rejoin checks stay separate under #164/#166.

No deadline amendment, preview fix, map validation, age formula, quota, permissions or feature activation is included.

## Production release | 28 Dec 2026

[Review PASS](https://github.com/kswlawclub/ksw-web/pull/171#issuecomment-8140768267) · [Owner GO](https://github.com/kswlawclub/ksw-web/pull/171#issuecomment-8141005266) · [Production evidence](https://github.com/kswlawclub/ksw-web/pull/171#issuecomment-8141179357) · [Owner UAT pending](https://github.com/kswlawclub/ksw-web/issues/170#issuecomment-8141183471)

- Reviewed `e1d7d4a` merged onto `bbf8690` as `f6621be`; both parents verified, file trees identical. One normal Git Production deployment from the merge, READY at 06:11:11 UTC on both KSW domains. No second deployment.
- 28/28 anonymous GET checks passed (14 per domain). Synthetic activity entry, sign-in return, invalid destination handling, generic metadata, private headers, Admin and Hub guards, method restrictions, email intake paths, sign-in pages and home matched expectations. Canonical intake open; alternate host gated.
- No SQL, migration, settings, access changes, writes, OTP, invitations or database re-audit. No signed-in inspection because the designated browser profile could not be verified. HTTP smoke does not establish an authenticated interaction or native LINE behavior.
- Owner UAT remains open for saved choices, activity dates vs. cutoff, dotted time and six-band formal LINE copy. Keep the provisional neutral 45–49 marker and plain 50+. Separate device checks remain under #164/#166.
