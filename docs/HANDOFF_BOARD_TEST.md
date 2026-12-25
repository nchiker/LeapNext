# Handoff: after the board test (written 2026-12-25)

**Done 2026-12-25:** the owner tested on the board; `drawing` and `font` are merged to `main`; work on `main`. The table and steps below are as they were before the merge. The smaller items near the end still stand.

Read `docs/STATUS.md` first, then this. Branch to start on: `drawing` (the main tree is checked out on it).

## Where things are
| Branch | Commit | State |
|---|---|---|
| `main` | `13c0f51`, pushed | 3.0.0, `FILES` at once, `CAT`, storage wait fix. Its ROM is in Hardware-IDE (`b2bbe0f`) |
| `drawing` | pushed, not merged | drawing by the chip's commands; reviewed; full run and T5 pass. Its two newest code-free commits are STATUS and this file. It lacks `main`'s storage fix and `CAT` |
| `font` | `a4f3707`, pushed, not merged | `drawing` (up to `5f30f0f`) + `main` + `FONT`; Opus design and code review; full run 2,425 pass, 0 fail, 13 skipped; T5 13/13. Build `925600560c4b`, banks SHA-256 `3fc228cb...` |

## Waiting on
The board test of the **`font` build**, run by the owner with the FPGA session (session name `FPGA`, found with ListAgents).
Its check list is Hardware-IDE `docs/BOARD_CHECK_MORNING.md` (read only). It has its own copy of the ROM files in
`out/board-session/leapnext-font/` there, and a card folder laid out in `out/board-session/card-today/`. The board takes the
stock ROM from the card now (`ROMS/CLASSIC`).

Nothing of drawing or `FONT` has been tried on the board or a Pi 400. `FILL` is slower on the board than in the simulator
(FPGA's bench: blank screen in mode 6 87 ms against 33 ms, a zigzag 1.47 s against 0.25 s); LeapNext needs no change for that.

## When the test passes
The owner's standing approval (2026-12-24): "once store wait, font, or drawing pass their test and is ready to be tested -
merge into main - you can copy the new rom into hardware-ide." Told to the owner: drawing counts as ready once the board
has the drawing commands. If the test fails, fix first; do not merge.

1. In a worktree on `font`: `git merge drawing`. Only `docs/STATUS.md` conflicts (checked 2026-12-25); resolve it. The ROM does not
   change, so no new full run is needed (confirm the hashes after `node tools/build.mjs`).
2. `main` is an ancestor of `font`: fast-forward `main` to it and push. This brings drawing and `FONT` together.
3. Hardware-IDE: tell the FPGA session first; if `git status` there shows a merge in progress, wait and ask it. Copy
   `leapnext-0.rom`, `leapnext-1.rom`, `leapnext-banks.bin` (all three change this time) into `roms/`, update the hashes and
   the LeapNext commit note in the LeapNext section of `roms/README.md`, and try `node tests/leapnext.mjs` on a scratch copy
   (`git archive HEAD | tar -x`) before committing only those four paths (never `commit -a`), then push. Read its `CLAUDE.md`.
4. Update `docs/STATUS.md`, `docs/PROJECT_PLAN.md` (P13.D row) and the manual's "Not tried on real hardware" section.

## After that
Step 13 (final speed check, Pi 400 run, release), PLAN 5.3.

## Smaller items (not started, none approved)
- A program cannot use `LOAD ... CODE` (typed command only), so it cannot load its own font that way; `POKE` or `MEMCOPY` work.
- `FILES` cannot be the first typed line of an empty program if Up was pressed (it does not run at once there).
- Simulator core pin: `drawing` and `font` use `3a7dc82`; Hardware-IDE has one later core change (a `$64` read, `99bea9b`).
  Re-pin at the next convenient point. `CLAUDE.md` still names `main`'s old pin `51796b6`.
- Known faults: `docs/STATUS.md`.

## Working notes
- Rules: the project `CLAUDE.md` and `docs/RUNBOOK.md`. Never touch `~/2068-Leap`; Hardware-IDE only as above. `examples/` stays
  untracked. Name the model on every subagent call.
- Worktrees were in this session's temporary folder and may be gone: `git worktree prune`, then `git worktree add <dir> <branch>`.
  `vendor/` and `out/` are not in git: copy them from the main tree, or run `node tools/pin.mjs` on the branch.
- The `windows` worktree belongs to an earlier session; left alone.
- The build id covers HOME only: compare the bank file's hash to tell two ROMs apart.
