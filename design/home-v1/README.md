# Private Home design review / #47

From the repository root, run `node design/home-v1/build.mjs`. Open `design/home-v1/private-preview/A.html` and `B.html` locally. No server, Internet, login, live link, analytics or install is needed. Each generated file is self-contained. The announcement is explicitly fictional: dismiss it, open its sample detail or append `?announcement=none` for an empty placement. Closing the menu/detail restores focus; native dialog supports Escape. No dismissal is persisted beyond the page. The footer shows the signed-out, feature-enabled design state only.

On macOS with Swift/WebKit, run `swift design/home-v1/render.swift`, then `node design/home-v1/compare.mjs`. The nonpersistent offline renderer produces per-concept PNGs and verifies 360/375/390/430/1440 geometry, images, responsive menu and notice interactions. The contact sheets compare actual rendered 375px, 390px and desktop layouts; 390px also has separate dismissed captures. These are simulated viewports, not physical-device or in-app-browser UAT.

**Assets:** the club crest and legacy action, huddle, sideline and social photographs are from the existing public Home asset set (`src/app/page.tsx`). Those bundled sources are used solely to build this private review without production or managed-storage reads. No usage approval for a new public placement is inferred. No portraits, member records, receipts, copied reference-site assets or third-party clip. Output stays in the ignored private-preview directory; never attach captures to the public issue. Repository sources are outside public and app routes. No remote prototype hosting.

Decision requested: A, B, or A's cover with B's three shortcuts. See [the Blueprint](../../docs/knowledge/WEBSITE_BLUEPRINT_V1.md).

Icons are rendered from the installed lucide-react 1.28.0 (ISC, with MIT notices for Feather-derived icons). The builder includes the complete package license in each standalone HTML. No Launch UI, shadcn/ui or third-party site implementation is copied.
