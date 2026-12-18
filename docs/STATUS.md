# LeapNext status (2026-12-18)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 6 (P10.1 sound, P10.2 speed words, P10.3 keys/REG/MEMCOPY)**: `eb8b532`, `5080d0f`, `60c47ce`, review fixes `0786a6b`, build `a5fbc7d0a67a`, ref `ref-p103`. Step 5 closed `0018cb8`/`ref-p92` |
| In progress | Nothing. Next is step 7 (P12.1 `REPEAT`/named `EXIT`, P12.2 `SELECT ON`, OD21 items; level C) after the owner's T6 for steps 2-6 is asked for |
| Last full run | Step 6 fix pass: about 2,333 pass, 0 fail. T5 `--part P10.3 --column Final`: 13/13, every run row about +5,350 ticks vs P9.2 (the exit hook's far call), boot 82.26 frames. Free: bank 2 5,561 B, bank 3 1,801 B, bank 4 904 B, bank 5 1,708 B, bank 6 1,699 B, HOME below the shim about 1,373 B |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 has been tried on a Pi 400 |

## Start here (next session)
Read `docs/HANDOFF_STEP7.md` in full, then PLAN 5.3 (step 7) with the P12.1 and P12.2 rows in 5.1, RUNBOOK 12 and PLAN 0.2 (OD21). Step 6 is closed (`ref-p103`). Step 7 is level C: Sonnet builds, a fresh Sonnet checks the note, one Opus code review, one fix pass. Owner decisions are made (Opus's recommendations, 2026-12-18): class G option B (a `DIM` that uses a function's name is a compile error), eight float temporaries moved to step 9, deeper bracket nesting dropped if it needs a compile-stack move. The owner's T6 for steps 2-6 is owed (owner away); ask, do not fake it. Rules as before: impacted tests only, foreground, one run at a time, `--jobs 4`; one commit per part with the Co-Authored-By trailer, push `main`; never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Hard stops: a unit failing twice, baseline mismatch, disk writes, more than 8 command banks, the Pi 400, T6. Name the model on every subagent call.

## Next
1. Step 7 order (HANDOFF_STEP7 section 4): test hardening (`t2:p71-with-flip`, `t2:p72-latch`, L3, P8 L3), note `docs/parts/P12.1.md` and its check, build P12.1, P12.2, OD21 a-g, one full run, T5, Opus code review, one fix pass, `--make-ref`.
2. Compile-bank budget: bank 3 has 1,801 B; step 7 about 560 B [E]; steps 8-12 about 505 B [E].
3. Owner's typed test (T6) owed for steps 2-6. It does not block step 7.
4. Review items: P9 L3 closed (accepted); P8 L1 deferred to step 11; P8 L3 fixed with the test hardening; P8 L5 closed (no function word is reserved now); P8 L6 accepted for step 7 (manual sentence, offered in IMPROVEMENTS).

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## For the owner to know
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
