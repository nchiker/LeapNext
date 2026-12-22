# LeapNext status (2026-12-19)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 7 (P12.1 `REPEAT`/named `EXIT`, P12.2 `SELECT ON`, OD21 a-g, class G option B, class J)**: P12.1 `4c4f421`, P12.2 `a796ffe`, OD21/class G `489db29`..`3a9a973`, fixes `15239ed`, review fix pass `645be75`, build `09691959ed7c`, ref `ref-p122`. Step 6 closed `4357459`/`ref-p103` |
| In progress | Nothing. Next is step 8 (P12.3 `WHEN ERROR`, level F) |
| Last full run | First full run 2,340 pass, 8 fail (pads, pins, p71-flip-rate; fixed in `15239ed`); after the review fix pass the impacted run: 2,202 pass, 0 fail, 146 skip. T5 `--part P12.2 --column Final`: 13/13, run rows +0 ticks vs P10.3 (proc-call, float-arith +5,048), compile rows +1.32/+1.36 pts of Leap, boot 82.26 frames. Free: bank 3 about 915 B [E; code ends `$3C70`, 143 B below `$3D00`], bank 2 5,561, bank 4 about 900, bank 5 1,708, bank 6 about 1,698, HOME below the shim about 976 [D P12.1.md As built] |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 or later has been tried on a Pi 400 |

## Start here (next session)
Read `docs/HANDOFF_STEP8.md` in full, then this file, PLAN 5.3 (step 8) and RUNBOOK 12; `docs/parts/P12.1.md` (As built) and `docs/parts/P12.1_code_review.md` for step 7. Step 8 is level F (Opus plan and code review). Bank 3 is near `$3D00`: step 8 must re-check `$3D00 $3D03 $3D06` and the `$1A45` rule when it grows past it; bank 3 pads (PADV_3 = 4) and `p64-exhaust` are layout-sensitive. Step 9 takes the eight float temporaries (OD21-h) with an Opus plan review. Rules: impacted tests only, foreground, `--jobs 4`; one commit per part with the trailer, push `main`; never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Hard stops: a unit failing twice, baseline mismatch, disk writes, more than 8 command banks, the Pi 400, T6. Name the model on every subagent call.

## Next
1. First the two FPGA board fixes (HANDOFF_STEP8 1a: clear sprite shapes at cold start, `CBEEP` and `$08`). Then step 8 (P12.3 `WHEN ERROR`; `WHEN` is still free as a head word, SELECT arms start with `=`).
2. Owner's typed test (T6) owed for steps 2-7 (checklist: HANDOFF_STEP7 3(a), plus step 7: `REPEAT`/`EXIT name`, `SELECT ON`, one-line `IF`, `2^3`, `INT(-2.5)`, `_` in names, `INPUT a(1)`, DELETE in INPUT). Does not block step 8.
3. Review items: P8 L1 deferred to step 11; P9 L3 closed (accepted; step 11 re-checks handle 3). Manual sentences are collected in `docs/MANUAL_NOTES.md` for step 13.
4. Owner may pick: the HW-ROM cross-check, `FILES` with a string expression (L6), the rest of `docs/IMPROVEMENTS.md`.

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## For the owner to know
- **Step 7**: `REPEAT name ... END REPEAT` with `EXIT name`, `SELECT ON x` with arms `= ...` and `END SELECT`, one-line `IF`, `_` in names, `^`, `INT` rounds down, `INPUT a(i)`, DELETE in `INPUT`, `DIM` with a whole-number float size are built (class J, 55 entries, OD21). A `DIM` that uses a function's name is error 68 (class G, your option B as decided by Opus). Deeper bracket nesting dropped (needs a compile-stack move; the guard is error 60); eight float temporaries moved to step 9. Opus review: `docs/parts/P12.1_code_review.md` (APPROVE WITH CHANGES, fixed). Not tried on a Pi 400.
- **Step 6**: `SOUND chip,r,v`, `SPEED n`, `SPEED()`, `MAXSPEED()`, `CBEEP ms,semitones,border` (built in, `$08` = 0 around the beep), `KEY(n)`, `REG r,v` (PLAN 1.7 guards) and `MEMCOPY sb,sa,tb,ta,n` (banks 255 own RAM `$4000-$9FFF`, 256-319 video, 254 fill) are built. Every VM exit stops the DMA and silences AY 2; NEW also resets `$08` to the ceiling. **Your call (class G):** a Leap array or scalar named `key`, `speed` or `maxspeed` now reads the built-in first; say if the lookup order should change. Manual still owes: registers outside the REG list (`$45`, `$24`, storage, network) can break the machine; a low `CBEEP` holds interrupts off up to about 33 s; `MEMCOPY` does not update cell records. Not tried on a Pi 400. Opus review: `docs/parts/P10.1_code_review.md`.
- **Step 5**: `w:` (read only: `LOAD`, `COPY`, `OPEN`, `FLINE$`, `FEOF`) and `n:k` link files (`SAVE`/`LOAD`, `OPEN`, `FPRINT`, `NETID` statement) are built; run-time errors 41-51 are network errors; names up to 255 characters for `w:`/`n:`. HW's network host files are copied unchanged into `tests/lib/hw-net/` (no pin change). `t2:p71-flip-rate` now scans 36 start phases (its single phase was luck, Opus ruling `docs/parts/P9.1_stop_ruling.md`); `t4:p24-sel-isr` floor is N-30. Open: L3 (NETID handle-3 check, unreachable today); `t2:p71-with-flip`, `t2:p72-latch` may be phase-sensitive too. Not tried on a Pi 400 or in HW's own ROM. Bank 3 free 1,840 B; step 5 used 2 B of it.
- **Step 4**: `FILES DELETE COPY a$ TO b$ RAMDISK`, `SAVE`/`LOAD ... PICTURE` (HW's picture file; `save` and `load` are no longer free variable names) and `OPEN() CLOSE FPRINT FLINE$ FEOF` (user handles 0-2, a fourth is error 27) are built. User handles close at NEW, RUN, LOAD and program end, not after an error or BREAK. A typed `:FPRINT` after a typed `:h = OPEN(...)` can be stored as a program line: after any immediate statement the next key dismisses the output screen and is swallowed (same as `:PRINT 7`), a known key-handling matter, not a defect of the words. On a hung host NEW with three open handles takes about 10 s (was 30 s). HW's own `*save`/`*load` were not run on LeapNext's file; a separate writer in `t2:p82-hw-file` checks the layout. Nothing of step 4 has been tried on a Pi 400. Opus review: `docs/parts/P8.1_code_review.md` (APPROVE WITH CHANGES, fixed).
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
