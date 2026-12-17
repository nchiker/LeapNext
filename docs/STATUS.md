# LeapNext status (2026-12-17)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 1, P6.2b WIDE ids** (4,032/4,095 names, ce1/ce39, class W): stage 0 `3708aab`, stage A `0e7103e`, P2.1 pins removed `c3bc58a` (free run below the shim 2,295 B), test split `6c41c4d`, stage B `2403443`, review fixes `77c57ac`; reference `ref-p62b`; build `660db9370e6e` |
| In progress | Nothing. Step 2 (P6.5 `ELSEIF`, `LOAD` release, number display, `LIST` fix, compiler size review) is next |
| Last full run | 2,260 pass, 0 fail, 0 skip. Speed 13/13 inside PLAN 6.1; boot 82.26 frames. Bank 0 grew 1,547 B of a 1,600 B cap |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 has been tried on a Pi 400 |

## Next
1. **Step 2** (PLAN 5.3, RUNBOOK 12.5): P6.5 `ELSEIF` (at least 212 `IF` levels, 500-arm chain), `LOAD` release at `FP_RESET`, number display and `LIST` fix (each its own commit), compiler size review, then the compile-bank budget.
2. At step 2's close: the HOME budget (2,295 B free now) and the two temporary slot-0 pads (116 B unused) are renewed or ended.

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## For the owner to know
- **OD21** (owner, 2026-12-16): results of existing programs may change. Step 2 prints `65535` and `3.5`; step 7 adds one-line `IF`,
  a better `INPUT`, `^` and the other items listed in PLAN 0.2.
- **Compiler size review** in step 2, before new words are added (RUNBOOK 12.5). Bank 3 has 1,620 B free; banks 1, 2 and 6
  have 5.0K to 6.7K each.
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

Fable was authorised by the owner (2026-12-17) for P6.2b stage B if Opus could not resolve an issue; not used.
