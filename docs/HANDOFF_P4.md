# Handoff and runbook: the remaining P4 work (written 2026-12-13)

For a new session. Read order: `CLAUDE.md`, this file, `docs/STATUS.md` (newest entries first), the current part's note.
`docs/RUNBOOK.md` still rules; this file only says what is left and in what order.

## 1. State when written
- `main` = `18dcd4c`, pushed to the private repository `nchiker/LeapNext` (remote `origin`).
- Done: P4.1 to P4.6, P4.7a (64-column editor), P4.7b (new keys, key ring; `033bd1e`, build `a5c588ca7b70`,
  speed reference `ref-p47b`), P5.1.
- The message follow-up to P4.7b (step A, point 1) is committed: build `5530fb21fca2`.
- Hardware-IDE (`~/Projects/2068-Hardware-IDE`, branch `dma`, local commit `81ffdfe`) holds build
  `5530fb21fca2` (P4.7b with the message follow-up). Not pushed.
- The dev card holds the P3.7 ROM. Nothing after P3.7 has run on a Pi 400.
- `examples/SPIN.BAS` is not committed.

## 2. Order (owner, 2026-12-13)
A. P4.7b message follow-up and Hardware-IDE copy
B. P4.7c
C. P4.8, then P4.9
D. Pi 400 run (moved from Monday to after P4.9)
E. Close P4, then P5.2

## 3. Standing owner rulings
- Commit LeapNext parts when their tests pass, and push `main` to `origin`. No force push, no visibility change.
  Hardware-IDE is never pushed; each change to it needs a yes (step A has one).
- Work on `main`. Branch only when a part has to stay out of it (test failing twice, over speed budget).
- Models: Sonnet builds, Haiku routine, Opus plan and code reviews only. Name the model in every subagent call. No fork.
- Offer improvements (`docs/IMPROVEMENTS.md`); build only what the owner picks.

## 4. Per-part loop
Design note (`docs/parts/Pn.m.md`) → plan check (level F: Opus; level C: a fresh Sonnet) → Sonnet build →
`node tests/run.mjs --all --jobs 4` once (never 8; read only `out/tests/summary.txt`) →
`node tests/speed.mjs --part Pn.m` (P4.7 parts add `--column P2-P4`) → Opus code review → fix pass → commit →
`node tests/speed.mjs --make-ref Pn.m` → commit `tests/t5` → push → `docs/STATUS.md` and `docs/PROJECT_PLAN.md`.
A full run has taken 15 to 22 minutes.

## 5. Step A: message follow-up and Hardware-IDE copy (DONE 2026-12-13; point 2 is the recipe for later copies)
Owner: "make the messages wait, copy the build into the hardware IDE, run its LeapNext test and if it passes commit".
1. Every message that waits for a key waits for a new one. New unit `tests/t2/p47b-message.mjs`; source change in
   `src/rom/exrom_v2_shell.asm`. Full run, speed check against `ref-p47b`, commit, push. Record it in
   `docs/parts/P4.7b.md`. Also record the Pi run's new place (section 2) in `docs/STATUS.md`.
2. Check that `out/build/build.json` is that build. Copy `leapnext-0.rom`, `leapnext-1.rom`, `leapnext-banks.bin` into
   Hardware-IDE `roms/`. Update `roms/README.md`: build id, commit, the three SHA-256 values, known limits (the new
   keys work; `F1` to `F5` and `[ ] \` are no longer "type nothing"; lost keys after Enter fixed).
3. In Hardware-IDE: `node tests/leapnext.mjs` (15 checks). If it passes, commit `roms/` there on `dma`. If it fails,
   do not commit; report. Changing that test again needs a new yes.

## 6. Step B: P4.7c, editor display (level F)
Scope: the P4.7 row of `docs/PLAN.md` 5.1 and `docs/parts/P4.7_editor_review.md`.

| Item | What |
|---|---|
| G | cursor goes to the failing line after a compile error (run-time errors are P4.8) |
| H | cursor line and column in the status row |
| J | colour keywords, strings and `REM` |
| K | a new line keeps the indent of the line above |
| S3 | undo of the last whole-line delete (needs 128 B of RAM and its own rules; P4.7b note, Q1) |
| Go to definition | of the `PROC` or label under the cursor |
| Scrolling | the video chip moves the rows on screen at the bottom and top; only changed lines are drawn |
| Status row | never cleared by any redraw: a full redraw clears rows 0-22 and overwrites row 23 in place |

- Acceptance: typed editing, wrap and `LIST` at 64 columns; program screens unchanged; speed share 0; time per
  keystroke and far calls per frame while typing and in `LIST`.
- Watch: the key-poll gap limit of 6 frames (`t2:p47b-typeahead`) holds with the new redraw; HOME chunk 1 is tight
  (942 B at P4.7b against a minimum of 893; check again after step A); H changes the status row, which
  Hardware-IDE's `tests/leapnext.mjs` reads (`LINE 1/0`).
- If the note finds the scope too large for one part, propose a split and ask.

## 7. Step C: P4.8 (level F), then P4.9
### P4.8, run-time error cursor
- Scope: the P4.8 row of `docs/PLAN.md` 5.1. After a run-time error the cursor goes to the failing line.
- Compiled code has no line map today. The note must compare ways to find the line and give the cost in code size,
  RAM and run speed. If it costs run speed, the owner decides before the build.

### P4.9, faster drawing in modes 1-2 (level C)
- Scope: the P4.9 row of `docs/PLAN.md` 5.1. No behaviour change.
- Start from `docs/parts/P4.9_prototype_line.diff` and `P4.9_prototype_box.diff` (applied cleanly at `bea6e5c`;
  re-check, P4.7b and P4.7c change bank 4).
- Acceptance: same pixels, cell records and shadow attributes as before (eight line octants, `OVER`, modes 1, 2, 4,
  box edge sizes); share 0.
- Watch: the fetch-watched pads (`t1:p33-banks-watched`); the line walk adds 405 B to bank 4, the box change 103 B
  to bank 5.

## 8. Step D: Pi 400 run
Needs the dev card in this computer's reader, and the owner at the Pi.
1. Put the latest build into Hardware-IDE as in step A (needs the owner's yes), and commit it there.
2. Check which branch `ts2068-build-image` builds from. The commits are on `dma`; this is not verified.
3. Follow `docs/RUNBOOK.md` 11.3: `--check` the card (disk id `9e028aaf`), build the image, write it. Never write
   another disk. The image holds the owner's Wi-Fi password: never upload it.
4. Owner on the Pi: the typed test of RUNBOOK 11.2, plus: the new keys (Shift combinations and `F1` to `F5` on the
   real keyboard), typing fast right after Enter, scrolling, 64-column text readability, speed by feel.
5. Record the build id and what was tried in `docs/STATUS.md`.

## 9. Step E: close P4
- Owner's typed test (T6) at the phase end, `STATUS.md` and `PROJECT_PLAN.md` updated, pushed.
- Before P5.2: propose a speed share for each P5 part and get the owner's decision.

## 10. Stop and ask
An owner decision; a test failing twice; a baseline mismatch; any change to `~/2068-Leap` or Hardware-IDE without a
yes; scope beyond the PLAN rows.
