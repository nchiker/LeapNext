# LeapNext status (2026-12-17)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 3 (P7.1, P7.2)**: P7.1 `198c5e3`, P7.2 `adcba09`, review fixes `8f81468`, faster FLIP wait `1b3bfcc`, reference `ref-p72`; HOME build `d8e4d1f4c1a0` |
| In progress | Nothing. Next is step 4 (P8.1 file words, P8.2 picture files, P8.3 handles) |
| Last full run | 2,281 units: 2,280 pass, 1 fail (`t2:p21-layout`, one new name), then the impacted rerun 8 pass, 0 fail, 2,273 skip. T5 13/13 inside PLAN 6.1; boot 82.26 frames (limit 90). Free: bank 0 2,753 B, bank 2 5,586 B, bank 3 1,981 B, bank 4 900 B, bank 5 2,463 B, bank 6 5,024 B, HOME below the shim 2,231 B |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 has been tried on a Pi 400 |

## Start here (next session)
Read this file, then PLAN 5.3 (step 4) with PLAN 4, rows P8.1-P8.3 in 5.1, and RUNBOOK 12. Step 3 is closed. Level F: one note (`docs/parts/P8.1.md`), Opus plan review on the file format and handle ownership, one Opus code review. Rules: Sonnet builds; Opus only for reviews and night-rule decisions; Fable only by the P6.2b escalation or the owner's word; impacted tests only, foreground, one run at a time, no `pgrep` wait loops; check CPU load before a parallel run (normally `--jobs 4`); one commit per part with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, push `main`; never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Hard stops: a unit failing twice, baseline mismatch, disk writes, more than 8 command banks, the Pi 400, T6. A bank-7 compile bank, `--rebuild-baseline` and a `--make-ref` refusal go to the owner. Name the model on every subagent call.

## Next
1. Step 4. Carried in: P2.4 code review M1 (a background failure of another handle during `FS_OPEN`, `FS_CLOSE` or FLUSH; a user `OPEN` or `CLOSE` ended by `BREAK` stays queued). The ROM keeps handle 3; users have 0-2, error 27 on a fourth (owner, 2026-12-11). `SAVE`/`LOAD ... PICTURE` uses HW's picture file format; there are now two pictures (step 3).
2. Compile-bank budget (note P6.5 "As built (f)"): bank 3 has 1,981 B; steps 4-12 need about 1,430 B at the middle estimate (the P6.5 table without step 3) [E]. Step 7 is the swing item. Re-check the watched `$3D00 $3D03 $3D06` when bank 3 grows past `$3D00`.
3. The owner's typed test (T6) is due for step 3 (and no record of one for step 2). It does not block step 4.

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## For the owner to know
- **Step 3**: `SPRITE MOVE SHOW HIDE GRAB` are no longer free names (class G, 189 entries; a `PROC show` no longer compiles). Old cell-sprite forms stop at a compile error or run with the new meaning. In modes 1-2 a program that uses the second picture prints about 1.85 times slower. Nothing of step 3 has been tried on a Pi 400.
- PLAN session, step 3: 5.1 budgets gain bank 4 and HOME; 3.2 top left coordinates; 3.3 the 16-line band (note P7.1 section 8).
- **OD21** (owner, 2026-12-16): results of existing programs may change. Step 2 now prints `65535` and `3.5` (class Z, 282 entries in 119 screens); step 7 adds one-line `IF`, a better `INPUT`, `^` and the other items in PLAN 0.2.
- Block `IF` nesting is 317 (Leap 212); `manual:app.cerr.ce60` now compiles (class Y); class N retired. `ELSEIF` works.
- `LOAD` releases the old program's banks at the first good read, so a big load is no longer refused too early.
- **Speed tool** (owner agreed 2026-12-17): `--make-ref` no longer enforces shares and caps for P6.2b, P6.5 and P6.6 (OD20, PLAN 6.1); they are still printed, marked "(reported, OD20)". `float-arith.run` is +656 ticks (+0.001 points of Leap) from the number-display trim. The T5 baseline was rebuilt (owner agreed): four programs' expected text changed; Leap's side keeps the untrimmed text (`expect_leap`).
- Opus review of the step: no important bug. Known nit left: class Z also excuses pixel/attribute fields of its 119 cases (each entry pins its exact output). One 1-B pad in `exrom_v2_vm_core.asm` (reason stale) was left.
- Edits for the PLAN session still pending: PLAN 7.2 lists `ce60` as "must keep its error" (now lifted, class Y); PLAN 3.3 and the PLAN 5.1 P6.5 row still say class N; IMPROVEMENTS has a wrong "error 66 at 64 levels" claim and a `LIST` row that needs no work (probe passes). Messages to that session timed out earlier; recorded in `docs/parts/P6.5.md`.
- `ext_printer_module.asm` prints through the same formatter, so it gets the trimmed text; not tested.
- A runaway recursion takes about 13 seconds to reach error 6. `BREAK` stops it at once.
- `examples/` is untracked and is never committed.

## Fable use log
Use is allowed only under RUNBOOK 3. Full entries are in `docs/STATUS_HISTORY.md`.

| Date | Part | Outcome |
|---|---|---|
| 2026-12-16 | P6.2 | speed ruling asked for by the owner, followed (`docs/parts/P6.2_fable_ruling.md`) |
| 2026-12-16 | P6 | review of five owner items, followed (`docs/parts/P6_owner_items_fable_review.md`) |

Fable was authorised by the owner (2026-12-17) for P6.2b stage B if Opus could not resolve an issue; not used.
