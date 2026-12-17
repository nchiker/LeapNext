# LeapNext status (2026-12-16)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed part | P6.4 Spill: code `3d07205`, speed reference `ref-p64` (`5590fe6`) |
| In progress | **Step 1, P6.2b WIDE ids.** Stage 0 committed (`3708aab`, build `408694378ed8`). Stage A (compiler side) is being built by another session and is uncommitted |
| Last full run | stage 0: 198 pass, 0 fail, 2,038 unchanged; speed 13/13, +0 ticks against `ref-p64` |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 has been tried on a Pi 400 |

## Next
1. Commit stage A, then pause.
2. **Remove the P2.1 address pins** (RUNBOOK 12.3), before any VM stage of P6.2b.
3. The remaining stages in `docs/parts/P6.2b.md`, then step 2. The steps are in PLAN 5.3; how they run is in RUNBOOK 12.

## Blockers
- None for stage A.
- The pin removal waits for the owner's word in the session that builds it.

## Owner decisions open
1. **Limits that are not technical** (review asked for by the owner, 2026-12-16), waiting for the owner's pick: one-line
   `IF ... THEN statement`; `INPUT` with DELETE and into array elements; `DIM` with a whole-number float size; eight float
   temporaries; `_` in names; `^`; decimals without trailing zeros (`3.5`, best done with the whole-number display).
2. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## For the owner to know
- **Whole-number display is approved** (owner, 2026-12-16): `PRINT 65535` will show `65535`. Built in step 2 (RUNBOOK 12.5).
- **Boot limit: 90 frames** (owner, 2026-12-16). Boot is 82.26 now; Leap takes 67.85.
- Block `IF` nesting is 159, below Leap's 211, until step 2 restores at least 212.
- `LOAD` can be refused too early when memory is nearly full. Step 2 fixes it.
- A runaway recursion takes about 13 seconds to reach error 6. `BREAK` stops it at once.
- `examples/` is untracked and is never committed.

## Fable use log
Use is allowed only under RUNBOOK 3. Full entries are in `docs/STATUS_HISTORY.md`.

| Date | Part | Outcome |
|---|---|---|
| 2026-12-16 | P6.2 | speed ruling asked for by the owner, followed (`docs/parts/P6.2_fable_ruling.md`) |
| 2026-12-16 | P6 | review of five owner items, followed (`docs/parts/P6_owner_items_fable_review.md`) |
