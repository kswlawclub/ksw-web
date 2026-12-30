# General Lawyers Cup 28 · read-only review

**Historical ranking audit · NOT PASS at `2d0524b`.** [PR #190 released the #189 correction](../issue-189/README.md#production-verification) for this edition. [Owner UAT PASS](https://github.com/kswlawclub/ksw-web/issues/189#issuecomment-8204832498) closed #189. The observations below describe the pre-correction engine at `2d0524b`. [Issue #184](https://github.com/kswlawclub/ksw-web/issues/184) records the Owner-supplied review of the LCFC announcement of 15 Dec 2569, clauses 2.7, 2.8, 3.6 and 4.1–4.3. This comparison uses that rule summary. The original circular was not independently obtained. No rankings, policy, official choices, schedules, snapshots, tournament settings or results were changed.

## Published edition

A read-only aggregate check of the [General edition](https://kswlawyersclub.com/competitions/lawyers-cup-28-general) on 29 Dec 2026 confirmed 36 active teams and two qualifying places in every group. Groups A–D have five teams each and E–H four each. There were 64 scheduled group matches and 16 knockout slots, with no results or approved snapshot entries. All eight round-of-16 pairings match the recorded rules.

| Group pair | First pairing | Other pairing |
| --- | --- | --- |
| A / B | A1–B2 | B1–A2 |
| C / D | C1–D2 | D1–C2 |
| E / F | E1–F2 | F1–E2 |
| G / H | G1–H2 | H1–G2 |

## Ranking risk at the cutoff

The [standings engine](https://github.com/kswlawclub/ksw-web/blob/2d0524b408a00a578a29c76cfb5caa40db97f547/src/lib/cup-group-standings.ts#L162-L214) gives 3/1/0 points and prioritizes the direct meeting of two tied teams. The recorded order is head-to-head, then overall goal difference, then drawing lots. The [fallback](https://github.com/kswlawclub/ksw-web/blob/2d0524b408a00a578a29c76cfb5caa40db97f547/src/lib/cup-group-standings.ts#L72-L93) also uses goals scored and wins to separate teams. This can suppress the unresolved-tie flag and skip a required decision.

Reproduced locally with four fictional teams in a completed group, two qualifiers and these scores.

| A–B | C–A | C–B | C–D | A–D | B–D |
| --- | --- | --- | --- | --- | --- |
| 0–0 | 2–0 | 2–0 | 1–0 | 3–1 | 2–0 |

C gets nine points. A and B have four each, drew with each other and have zero goal difference. A finishes second automatically with three goals scored against B's two. Both rows have `tie_unresolved=false`. Changing only A–D to 2–0 leaves both rows unresolved. In the original case the supplied rule already reaches drawing lots.

For three or more tied teams, the current mini-table applies head-to-head points, goal difference and goals scored, then recomputes for tied subsets. The supplied rule does not settle this method. Obtain organizer clarification before specifying a correction. Any correction needs separate approval scoped to this edition.

## Affected paths

- [Public competition table](https://github.com/kswlawclub/ksw-web/blob/2d0524b408a00a578a29c76cfb5caa40db97f547/src/components/competition-detail-page.tsx#L1290) and [Admin group view](https://github.com/kswlawclub/ksw-web/blob/2d0524b408a00a578a29c76cfb5caa40db97f547/src/components/admin-competition-groups-manager.tsx#L202) use the shared engine.
- [Qualification](https://github.com/kswlawclub/ksw-web/blob/2d0524b408a00a578a29c76cfb5caa40db97f547/src/lib/cup-qualification.ts#L46) feeds [Standard Cup decisions](https://github.com/kswlawclub/ksw-web/blob/2d0524b408a00a578a29c76cfb5caa40db97f547/src/lib/standard-cup-operations.ts#L39-L73). Only unresolved qualifying rows present a choice. An incorrect automatic separation can therefore reach the [approval and correction path](https://github.com/kswlawclub/ksw-web/blob/2d0524b408a00a578a29c76cfb5caa40db97f547/src/lib/standard-cup-operations.ts#L140-L178), the saved seeds, [official standings](https://github.com/kswlawclub/ksw-web/blob/2d0524b408a00a578a29c76cfb5caa40db97f547/src/lib/standard-cup-operations.ts#L310-L322) and knockout bindings. This is a prospective risk. No affected result was observed.

## Other rule boundaries

The group stage uses 25-minute halves and a five-minute break. From the final four through the final, halves are 30 minutes with a five-minute break. Round-of-16 and quarterfinal durations remain unspecified. Slot lengths do not establish playing time.

The official youngest competition category includes players aged 29 and younger. Activity registration still groups 25–29 and sends younger players to review. Actual calendar age, registration bands and organizer assignments serve distinct purposes. No quota, assignment or eligibility change.
