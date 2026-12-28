# Admin Analytics V1.1

## Production verification · 28 Dec 2026

[Tier A review PASS](https://github.com/kswlawclub/ksw-web/pull/182#issuecomment-8156887790) · [Production evidence](https://github.com/kswlawclub/ksw-web/pull/182#issuecomment-8156945917)

GitHub merged `fbe5e0abf1d41be70c9541d58d749402edf66ad3` into `main` at `e131c057b6c139c45c284dc65ddcc33657b342ac` on base `9d826b2`. Both parents and identical Git trees were verified. A single Git Production deployment reached READY at 16:29:56 UTC on kswlawyersclub.com and ksw-web-rho.vercel.app.

Guest checks passed 8/8 per host. Analytics GET with no range and ranges 1, 7 and 30, HEAD, RSC prefetch and Admin GET redirected to the same-origin login (307). The redirects required revalidation. Login returned 200 with its password field and private, no-store headers. No cookies, submissions or real statistics were used. The designated profile could not be verified for signed-in inspection. Owner visual UAT remains pending.

## Synthetic comparison

[Issue #180](https://github.com/kswlawclub/ksw-web/issues/180) · Tier A · [Metric definitions and limits](../../knowledge/ADMIN_CENTER.md#analytics-v11)

All screenshots show invented events and a local Admin session. Both builds received the same seven-day fixture. The baseline application is `9d826b2`. The intermediate `3c5148a` adds only the [#178 release record](https://github.com/kswlawclub/ksw-web/issues/178#issuecomment-8155876508).

| Viewport | Before | After |
| --- | --- | --- |
| Thai, desktop | [1440 px](before-th-1440.webp) | [1440 px](after-th-1440.webp) |
| Thai, phone | [390 px](before-th-390.webp) | [390 px](after-th-390.webp) |
| Thai, narrow | [320 px](before-th-320.webp) | [320 px](after-th-320.webp) |
| English, desktop | [1440 px](before-en-1440.webp) | [1440 px](after-en-1440.webp) |

[One day, high counts and a long path](after-day-th-390.webp) · [Thirty days on a narrow screen](after-month-en-320.webp) · [Daily table](after-table-th-320.webp)

## Local results

- Both builds matched the existing calculation for all five measures and comparisons for 1, 7 and 30 days. In the seven-day example, both displayed 68 browser IDs, 373 page views, 274 sessions, 126 competition views and 46 sponsor clicks. Keyboard selection of all three rankings preserved labels, order and counts.
- In Thai and English at 320, 390 and 1440 px, the candidate retained same-route range controls, displayed the UTC dates and comparison period, and labeled Bangkok update time. Every table row matched the daily output. The chart has a descriptive accessible name and distinct line and point styles. The table opens and closes by keyboard.
- No horizontal overflow or overlapping axis labels in the checked layouts. Source and device counts, percentages and actual bar widths matched the fixture. The largest source in the seven-day example occupies 43% of the track.
- Empty input, a simulated read error, a zero previous period, coincident series, a long uninterrupted path and grouped numbers were checked. The injected read failure is expected in the local server output.
- Eight existing Analytics tests and seven localization checks passed. Scoped ESLint, Next production build and whitespace checks passed. The candidate branch alone skips a preview build. No live analytics, account changes or new dependencies were used.

## Reproduce

Use a disposable, environment-file-free checkout with the lockfile dependencies and external Playwright available. Set `KSW_PLAYWRIGHT_MODULE` to its module location and optionally `KSW_QA_OUTPUT` to a new directory outside the checkout. The [fixture](../../../scripts/admin-analytics.browser.mjs) starts Next on loopback and answers the existing event requests in memory. Run the same fixture with `--before` on a baseline build for comparisons.

```sh
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:49517
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-only
export SUPABASE_SERVICE_ROLE_KEY=fixture-only
export NEXT_TELEMETRY_DISABLED=1
node --experimental-strip-types --test src/lib/analytics/*.test.ts scripts/localization.test.mjs
node_modules/.bin/eslint --max-warnings 0 src/components/admin-analytics-dashboard.tsx scripts/admin-analytics.browser.mjs
npm run build
NODE_ENV=production node --experimental-strip-types scripts/admin-analytics.browser.mjs
```

Synthetic checks establish presentation parity for the supplied rows. The existing unpaged event query can miss rows if a response cap is reached. No live count discrepancy is asserted. Keep Owner acceptance separate.
