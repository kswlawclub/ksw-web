# KSW tactical slot mapping

[Issue #138](https://github.com/kswlawclub/ksw-web/issues/138) · V1.1.1 review · [Implementation](../../../src/app/lineup-builder/tactical-plan.ts) · [Tests](../../../scripts/tactical-plan.test.mjs)

This is KSW's convention, not a universal FIFA rule. Each cell reads from our goal upfield. A slash separates the original rows. Within each row read left to right: **tactical number, original role, lane** (L / C / R by default pitch position). The lane distinguishes repeated labels, not a replacement role. Shirt numbers use a separate # prefix.

- Back four: 1 in goal, 3 left, 5 and 4 in the centre, 2 right. In 4-3-3 the middle CM wears tactical 6 but still has the CM guide. In 4-2-3-1, 6 and 8 sit behind 10. In 4-1-4-1, 6 anchors the midfield.
- Three centre backs: 5 / 6 / 4. Wide players keep their actual roles, including LB/RB in five-back shapes. On a front pair 9 is on the right and 10 or 11 on the left. A false 9 uses the CF guide, not the ST guide. The goalkeeper colour follows GK, never the person's shirt.

| Formation | Tactical slots in pitch order |
| --- | --- |
| 4-4-2 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 11 LM-L, 6 CM-L, 8 CM-R, 7 RM-R / 10 ST-L, 9 ST-R |
| 4-4-1-1 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 11 LM-L, 6 CM-L, 8 CM-R, 7 RM-R / 10 SS-C / 9 ST-C |
| 4-3-3 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 10 CM-L, 6 CM-C, 8 CM-R / 11 LW-L, 9 ST-C, 7 RW-R |
| 4-2-3-1 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 DM-L, 8 DM-R / 11 LW-L, 10 AM-C, 7 RW-R / 9 ST-C |
| 4-1-4-1 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 DM-C / 11 LM-L, 10 CM-L, 8 CM-R, 7 RM-R / 9 ST-C |
| 4-5-1 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 11 LM-L, 10 CM-L, 6 CM-C, 8 CM-R, 7 RM-R / 9 ST-C |
| 4-3-1-2 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 8 CM-L, 6 CM-C, 7 CM-R / 10 AM-C / 11 ST-L, 9 ST-R |
| 4-3-2-1 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 11 CM-L, 6 CM-C, 8 CM-R / 10 AM-L, 7 AM-R / 9 ST-C |
| 4-2-2-2 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 DM-L, 8 DM-R / 10 AM-L, 7 AM-R / 11 ST-L, 9 ST-R |
| 4-1-2-1-2 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 DM-C / 8 CM-L, 7 CM-R / 10 AM-C / 11 ST-L, 9 ST-R |
| 4-2-4 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 CM-L, 8 CM-R / 11 LW-L, 10 ST-L, 9 ST-R, 7 RW-R |
| 3-5-2 | 1 GK-C / 5 CB-L, 6 CB-C, 4 CB-R / 3 LWB-L, 10 CM-L, 8 CM-C, 7 CM-R, 2 RWB-R / 11 ST-L, 9 ST-R |
| 3-4-3 | 1 GK-C / 5 CB-L, 6 CB-C, 4 CB-R / 3 LM-L, 10 CM-L, 8 CM-R, 2 RM-R / 11 LW-L, 9 ST-C, 7 RW-R |
| 3-4-2-1 | 1 GK-C / 5 CB-L, 6 CB-C, 4 CB-R / 3 LWB-L, 11 CM-L, 8 CM-R, 2 RWB-R / 10 AM-L, 7 AM-R / 9 ST-C |
| 3-4-1-2 | 1 GK-C / 5 CB-L, 6 CB-C, 4 CB-R / 3 LWB-L, 8 CM-L, 7 CM-R, 2 RWB-R / 10 AM-C / 11 ST-L, 9 ST-R |
| 3-3-3-1 | 1 GK-C / 5 CB-L, 6 CB-C, 4 CB-R / 3 DM-L, 8 CM-C, 2 DM-R / 11 LW-L, 10 AM-C, 7 RW-R / 9 ST-C |
| 3-2-4-1 | 1 GK-C / 5 CB-L, 6 CB-C, 4 CB-R / 3 DM-L, 2 DM-R / 11 LW-L, 10 AM-L, 8 AM-R, 7 RW-R / 9 ST-C |
| 5-3-2 | 1 GK-C / 3 LB-L, 5 CB-L, 6 CB-C, 4 CB-R, 2 RB-R / 10 CM-L, 8 CM-C, 7 CM-R / 11 ST-L, 9 ST-R |
| 5-4-1 | 1 GK-C / 3 LB-L, 5 CB-L, 6 CB-C, 4 CB-R, 2 RB-R / 11 LM-L, 10 CM-L, 8 CM-R, 7 RM-R / 9 ST-C |
| 5-2-3 | 1 GK-C / 3 LB-L, 5 CB-L, 6 CB-C, 4 CB-R, 2 RB-R / 10 CM-L, 8 CM-R / 11 LW-L, 9 ST-C, 7 RW-R |
| 5-2-1-2 | 1 GK-C / 3 LB-L, 5 CB-L, 6 CB-C, 4 CB-R, 2 RB-R / 8 CM-L, 7 CM-R / 10 AM-C / 11 ST-L, 9 ST-R |
| 5-1-3-1 | 1 GK-C / 3 LB-L, 5 CB-L, 6 CB-C, 4 CB-R, 2 RB-R / 8 DM-C / 11 LW-L, 10 AM-C, 7 RW-R / 9 ST-C |
| 4-1-3-2 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 DM-C / 11 LM-L, 8 CM-C, 7 RM-R / 10 ST-L, 9 ST-R |
| 4-2-1-3 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 DM-L, 8 DM-R / 10 AM-C / 11 LW-L, 9 ST-C, 7 RW-R |
| 4-3-3 False 9 | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 10 CM-L, 6 CM-C, 8 CM-R / 11 LW-L, 9 CF-C, 7 RW-R |
| 4-3-3 Holding | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 DM-L, 10 CM-C, 8 CM-R / 11 LW-L, 9 ST-C, 7 RW-R |
| 4-3-3 Attack | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 CM-L, 8 CM-C, 10 AM-R / 11 LW-L, 9 ST-C, 7 RW-R |
| 4-4-2 Diamond | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 DM-C / 8 CM-L, 7 CM-R / 10 AM-C / 11 ST-L, 9 ST-R |
| 4-4-2 Flat | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 11 LM-L, 6 CM-L, 8 CM-R, 7 RM-R / 10 ST-L, 9 ST-R |
| 4-2-3-1 Wide | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 DM-L, 8 DM-R / 11 LW-L, 10 AM-C, 7 RW-R / 9 ST-C |
| 4-2-3-1 Narrow | 1 GK-C / 3 LB-L, 5 CB-L, 4 CB-R, 2 RB-R / 6 DM-L, 8 DM-R / 11 AM-L, 10 AM-C, 7 AM-R / 9 ST-C |
| 3-5-1-1 | 1 GK-C / 5 CB-L, 6 CB-C, 4 CB-R / 3 LWB-L, 11 CM-L, 8 CM-C, 7 CM-R, 2 RWB-R / 10 SS-C / 9 ST-C |
| 3-6-1 | 1 GK-C / 5 CB-L, 6 CB-C, 4 CB-R / 3 LWB-L, 8 DM-L, 11 CM-L, 10 AM-R, 7 CM-R, 2 RWB-R / 9 ST-C |

## Changing shape

1. Keep GK at 1 or leave it empty. Only assigned outfield IDs compete for outfield slots. Use the source and target **default** coordinates, not custom drags.
2. Maximize team fit across all free slots. Favor the same role, compatible number and side, then the same family (central defence, central midfield, forwards, or the same flank). Penalize crossing sides, changing lines and squared distance. A jump of three or more lines costs more than one exact role match to avoid pulling an attacker into defence just to retain a midfielder. A number alone never matches incompatible roles. Ratings, shirts, names and age are not inputs.
3. Resolve equal totals in fixed source and destination pitch order. Each target can be used once; leave the others blank. Coordinates start at the new defaults.
4. One in-memory snapshot restores the exact formation, assignments and custom coordinates. Changing shape again replaces it. Edits to players or positions, clear and reset retire it. Opponent, zones, movement mode and picker UI are independent. No persistence or redo.
