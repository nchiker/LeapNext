# Process review: full runs, speed checks and stops (Opus, 2026-12-22)

No test run, no build, **no rule changed; the owner picks.** [M] measured from saved unit states and ROM images, [D] document, [E] estimate, [I] inferred.

## Answer
Keep the tests. Time goes on **full runs at the wrong moment, twice a step**, and on **stopping for the owner over test mistakes**. Adjust the rules (A to D). Speed checks are not the problem.

## 1. Where the time goes
- **Growth** [D]: a full run took 166 s in P0, 970 s in P4.1, 2,123 s in P9.1. Today's two took 3,147 s and 2,725 s.
- **Few units dominate** [M]: 7,817 s of unit time; the top 10 units are 37%, the top 40 are 69%. Longest: `t4:p35-sel-isr` 523 s, `t1:p62-isr` 421, `t4:p31-sel-isr` 361.
- **The 1,906 T3 cases** took about 8.5 min of the second run. About half is process start and bookkeeping, not testing [M].
- **Load**: FPGA benches were using four of the eight cores when I looked [M].
- **Skipping rarely helps** [M]. Nearly every unit boots the ROM, so a moved boot byte reruns everything. Between today's runs 572 bytes of bank 5 differed, and 2,314 of 2,317 ROM units were hit; without the 162 bytes nearly all units read, 10. The cause: `B5_SHCLR` (runs at boot) was moved out of the `B5_HW` block, apparently to satisfy a count in `t1:p101-regs` [I].
- **Today's 98 minutes are already superseded**: step 8's ROM hits 2,316 of the 2,317 [M].
- **Any `tests/lib` edit reruns everything**; P9.1 paid 2,123 s for one [D].
- **T5**: 37 units, about 100 s of unit time, once a step [M].

## 2. Which rules stall, which pay
| Rule | Record found | Verdict |
|---|---|---|
| Unit fails twice: owner | `p62-straddle`, `p71-flip-rate`, `p123-continue` (twice): test faults. `p35-sel-isr`: killed, passed alone. **No ROM fault in the failing unit** | Change who decides |
| Opus rules on a stop | The `p71` ruling also found a `LOAD` fix that did not work | Keep |
| Opus code review | BREAK/CLOSE handle leak, hung-host close, `LOAD` handle 3 | Keep |
| Full run | Step 5: `COPY` overwrote its source name. Step 7: watched-address hazards | Keep, once, last |
| Expected-diff gate | Step 7: unplanned change to error 44 | Keep |
| Speed limits | P6.2 compile cost; shares already relaxed (OD20) | Keep |

On 2026-12-16 the owner already sent twice-failing tests to Opus first (STATUS_HISTORY, lines 25 and 48), for the P6 runbook only. It never reached RUNBOOK 7.

## 3. Proposed changes, best first
**A. Failing units** (RUNBOOK 7; same change in `CLAUDE.md` and HANDOFF_STEP8 4 and 6). Saves the owner waits; low risk.
> An existing unit that fails twice goes to Opus, whose ruling is followed and logged. A new unit counts as existing after its first PASS. Until then the orchestrator may correct mistakes in the test; each corrected value must come from the note, the source or another unit, never just from the failing output. After three failed runs, or if the ROM may be wrong, it goes to Opus. The owner is asked only if Opus cannot resolve it, or if a check would be removed or weakened, or approved behaviour changed.

**B. One full run, last** (RUNBOOK 12.1 "Tests", 12.2 steps 3-4; HANDOFF_STEP8 5). Saves about 35-45 min a step [E].
> Before the code review: T0, new and edited units alone, then `--tier t3c --tier t3r`. After the fix pass: one `--all`, then T5. The step closes only on 0 fail. A later ROM change reruns what the runner selects; Opus checks its diff.

Risk: interrupt and long T2 faults show later, but still before close.

**C. Small fixes ride along** (RUNBOOK 12.1). Would have saved most of today's 98 min.
> A small fix between steps gets T0, its own units and T3, and is marked "full run pending" in STATUS until the next step's full run. No card or ROM refresh is made while one is pending.

Risk: faults are harder to trace; separate commits help.

**D. Do not move ROM code to satisfy a test count** (RUNBOOK 12.1). Would probably have avoided most of the second run [I].
> If a count or address list is out of date, renew it with a reason. Move code only for a ROM reason.

**E. Jobs** (HANDOFF_STEP8 5; RUNBOOK 5). Up to a third shorter on an idle machine [E]; watch memory.
> Use 6 jobs when the machine is idle, otherwise the free cores. Do not overlap a full run with FPGA benches.

**F. Runner work** (separate small part, Opus design review, `--selftest` both ways):
1. Track `tests/lib/pNN.mjs` kits as inputs of the units that import them, not as harness. `allow.mjs` needs a name pattern, or each new kit still reruns everything.
2. Partial runs write their own summary; today's single-unit runs replaced the full-run one.
3. Later: several T3 cases per process, up to about 4 min a run [E]; prove equal results first.

**Not advised:** ignoring boot bytes in the skip rule, or dropping T4 or T5.

## 4. The current stop
The test is wrong, not the ROM: the shell prints `OUT OF MEMORY` for error 64, and `t2:p55-free` already expects that text. The other checks in that case passed.

1. In `tests/t2/p123-continue.mjs` line 33, change `RUNTIME ERROR 64 LINE 7` to `OUT OF MEMORY LINE 7`; run that unit alone. The present rule still needs the owner's yes.
2. Write the `r6`, `break` and `stale` units under A.
3. Finish step 8 in B's order.
