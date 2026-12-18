# LeapNext status (2026-12-18)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 5 (P9.1 web, P9.2 link)**: P9.1 `7c6ada4`, P9.2 `f83e720`, review fixes `971bf3d`, build `51dd19c597fa`, ref `ref-p92`. Step 4 closed `8641f57`/`ref-p83` |
| In progress | Nothing. Next is step 6 (P10.1 sound, P10.2 speed words, P10.3 keys, `REG`, `MEMCOPY`; level F) after the owner's T6 for steps 2-5 is asked for |
| Last full run | Step 5 fix pass 2: 2,325 pass, 0 fail. T5 `--part P9.2 --column Final`: 13/13, ticks equal to ref-p83, boot 82.26 frames. Free: bank 2 5,561 B, bank 3 1,840 B, bank 4 904 B, bank 5 2,463 B, bank 6 1,699 B, HOME below the shim 1,553 B |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 has been tried on a Pi 400 |

## Start here (next session)
Read this file, then PLAN 5.3 (step 6) with the P10.1-P10.3 rows in 5.1 and RUNBOOK 12. Step 5 is closed (`ref-p92`). Step 6 is level F: its Opus plan review covers the error, `BREAK` and `NEW` paths. The owner's T6 typed test for steps 2-5 is pending (owner away, 2026-12-18); it does not block step 6, but ask for it at the end of step 6 and remind the owner it is still owed. Rules: Sonnet builds; Opus only for reviews and night-rule decisions; Fable only by the P6.2b escalation or the owner's word; impacted tests only, foreground, one run at a time, no `pgrep` wait loops; check CPU load before a parallel run (normally `--jobs 4`); one commit per part with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, push `main`; never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Hard stops: a unit failing twice, baseline mismatch, disk writes, more than 8 command banks, the Pi 400, T6. A bank-7 compile bank, `--rebuild-baseline` and a `--make-ref` refusal go to the owner. Name the model on every subagent call.

## Next
1. Step 6 (P10.1 sound onward, PLAN 5.3). The step-5 reference `ref-p92` is made (build `51dd19c597fa`). Ask the owner for T6 (steps 2-5).
2. Compile-bank budget (note P6.5 "As built (f)"): bank 3 has 1,842 B; steps 5-12 need about 1,430 B at the middle estimate [E]. Step 7 is the swing item. Re-check the watched `$3D00 $3D03 $3D06` when bank 3 grows past `$3D00`.
3. The owner's typed test (T6) is due for steps 3 and 4 (no record of one for step 2). It does not block step 5.
4. Left open from the step-4 code review (docs/parts/P8.1.md 15): L1 (OPEN barrier timeout skips ABORT), L3 (stale address in a comment), L5 (a not-yet-function case in `t2:p23-notyet`), L6 (FILES and COPY first argument: literal or variable only).

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## For the owner to know
- **Step 5**: `w:` (read only: `LOAD`, `COPY`, `OPEN`, `FLINE# LeapNext status (2026-12-18)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 5 (P9.1 web, P9.2 link)**: P9.1 `7c6ada4`, P9.2 `f83e720`, review fixes `971bf3d`, build `51dd19c597fa`, ref `ref-p92`. Step 4 closed `8641f57`/`ref-p83` |
| In progress | Nothing. Next is step 6 (P10.1 sound, P10.2 speed words, P10.3 keys, `REG`, `MEMCOPY`; level F) after the owner's T6 for steps 2-5 is asked for |
| Last full run | Step 5 fix pass 2: 2,325 pass, 0 fail. T5 `--part P9.2 --column Final`: 13/13, ticks equal to ref-p83, boot 82.26 frames. Free: bank 2 5,561 B, bank 3 1,840 B, bank 4 904 B, bank 5 2,463 B, bank 6 1,699 B, HOME below the shim 1,553 B |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 has been tried on a Pi 400 |

## Start here (next session)
Read this file, then PLAN 5.3 (step 5) with the P9.1 row in 5.1 and RUNBOOK 12. Step 4 is closed. Rules: Sonnet builds; Opus only for reviews and night-rule decisions; Fable only by the P6.2b escalation or the owner's word; impacted tests only, foreground, one run at a time, no `pgrep` wait loops; check CPU load before a parallel run (normally `--jobs 4`); one commit per part with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, push `main`; never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Hard stops: a unit failing twice, baseline mismatch, disk writes, more than 8 command banks, the Pi 400, T6. A bank-7 compile bank, `--rebuild-baseline` and a `--make-ref` refusal go to the owner. Name the model on every subagent call.

## Next
1. Step 6 (P10.1 sound onward, PLAN 5.3). The step-5 reference `ref-p92` is made (build `51dd19c597fa`). Ask the owner for T6 (steps 2-5).
2. Compile-bank budget (note P6.5 "As built (f)"): bank 3 has 1,842 B; steps 5-12 need about 1,430 B at the middle estimate [E]. Step 7 is the swing item. Re-check the watched `$3D00 $3D03 $3D06` when bank 3 grows past `$3D00`.
3. The owner's typed test (T6) is due for steps 3 and 4 (no record of one for step 2). It does not block step 5.
4. Left open from the step-4 code review (docs/parts/P8.1.md 15): L1 (OPEN barrier timeout skips ABORT), L3 (stale address in a comment), L5 (a not-yet-function case in `t2:p23-notyet`), L6 (FILES and COPY first argument: literal or variable only).

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

, `FEOF`) and `n:k` link files (`SAVE`/`LOAD`, `OPEN`, `FPRINT`, `NETID` statement) are built; run-time errors 41-51 are network errors; names up to 255 characters for `w:`/`n:`. HW's network host files are copied unchanged into `tests/lib/hw-net/` (no pin change). `t2:p71-flip-rate` now scans 36 start phases (its single phase was luck, Opus ruling `docs/parts/P9.1_stop_ruling.md`); `t4:p24-sel-isr` floor is N-30. Open: L3 (NETID handle-3 check, unreachable today); `t2:p71-with-flip`, `t2:p72-latch` may be phase-sensitive too. Not tried on a Pi 400 or in HW's own ROM. Bank 3 free 1,840 B; step 5 used 2 B of it.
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
