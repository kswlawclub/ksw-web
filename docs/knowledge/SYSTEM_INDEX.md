# System index

These are repository entry points inspected for issue #1. Use the handoff for
the inspected baseline and the current issue for runtime validation requirements.

| Area | Start here |
| --- | --- |
| Public home and competitions | [Public Competition Center V1.0](PUBLIC_COMPETITION_CENTER.md), [Home](../../src/app/page.tsx), [competition archive](../../src/app/competitions/page.tsx), [competition detail](../../src/app/competitions/%5Bslug%5D/page.tsx) |
| Competition administration | [Cup Workspace V1.2 Production and recovery](COMPETITION_ADMIN.md#cup-workspace-release-and-recovery), [Admin Center V1.1 Production and recovery](COMPETITION_ADMIN.md#production-release-and-recovery), [Admin competitions](../../src/app/admin/competitions/page.tsx), [competition workspace](../../src/app/admin/competitions/%5Bid%5D/page.tsx) |
| Standard Cup V1.1 (Production, organizer mode inactive) | [Operation, evidence and recovery](STANDARD_CUP.md) |
| Members and team | [Admin Members](../../src/app/admin/members/page.tsx), [public team](../../src/app/team/page.tsx), [member tests](../../scripts/member-management.test.mjs) |
| Lineup Builder | [Page](../../src/app/lineup-builder/page.tsx), [rating integration tests](../../scripts/lineup-football-rating.test.mjs) |
| Admin access | [Route proxy](../../src/proxy.ts), [server session guard](../../src/lib/admin-server-auth.ts) |
| Database contracts | [Migrations](../../supabase/migrations/), [SQL verification scripts](../../scripts/sql/) |

The presence of a route, migration or verifier establishes a source location.
Record deployment, applied schema and production behavior separately when an
authorized task verifies them.
