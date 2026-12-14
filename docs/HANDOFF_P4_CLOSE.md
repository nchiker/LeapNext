# Handoff: closing P4 (written 2026-12-14)

Read order: `CLAUDE.md`, this file, `docs/STATUS.md` (newest entries first). `docs/RUNBOOK.md` still rules.
This replaces `docs/HANDOFF_P4.md` for what is left.

## 1. State
- LeapNext `main` = `4804c43` plus the handoff commit, pushed to the private `nchiker/LeapNext`. Build `50a5866b9646`.
- Built, reviewed by Opus, committed: P4.7c, P4.7d, P4.8, P4.9. No branch is stuck.
- Hardware-IDE: branch `dma`, commit `e0861fe` holds this build; its `tests/leapnext.mjs` passed 15 of 15. **Not pushed.**
- Last full run (P4.9): 2136 pass, 0 fail, 13 skip (unchanged inputs). Speed +0 against P4.8. Last reference: `ref-p49`.
- **Nothing after P3.7 has run on a Pi 400, and none of the new editor work has been looked at by eye.**

## 2. What is new for the user
| Feature | How |
|---|---|
| Status row stays put; the view scrolls by copying on screen | moving past the top or bottom |
| Column number | `COL n` on the status row |
| Colours in the editor and `LIST` | keywords, strings, `REM` text |
| Undo a line delete | Shift+`EDIT` |
| Go to a `PROC` or label | Shift+`F1` on the name |
| Run-time errors | the cursor goes to the failing line |
| `LINE`, `FRAME`, `BLOCK`, `INVERT` faster in modes 1-2 | - |

**Try this first:** after a run-time error the cursor is on the failing line, so anything typed goes into that line.
Press Shift+Down before an immediate statement. If that is annoying in use, say so.

## 3. Decisions for the owner
1. **Auto-indent (K) is not built.** It changes two recorded Leap cases (`t2:p32-ex-kw.list.1`, `t2:p32-edit-bold`),
   which needs your approval. Design and review findings: `docs/parts/P4.7d.md` 7, `P4.7d_plan_review.md` (H1, H2,
   M4, M5 apply to it: typed `"  RUN"` would run; which line an inserted line copies).
2. Insert line and delete line do not end the `RUN` session, so an immediate statement still runs the old code. Insert
   line also writes over the start of the symbol table. Older than these parts; fix about 3 B each.
3. `docs/PLAN.md` 1.4 should say the undo copy lives in `F5_TCH`, which moves at P5.1.
4. Speed shares for P4.7d, P4.8 and P4.9 were never set; `speed.mjs` reports them as information. P4.8: run speed +0
   except `float-arith` +0.007 points (cause not traced); compiling about 2% slower.
5. `docs/PROJECT_PLAN.md` has an edit in the working copy that no session made: the text of the old handoff message is
   pasted at the top and the Markdown reformatted. It is not committed. Keep it or `git checkout docs/PROJECT_PLAN.md`
   (the committed file has the current part rows).
6. `examples/SPIN.BAS` is still not committed.

## 4. Left to do
**A. Pi 400 run** (needs the dev card in this computer and the owner at the Pi).
1. The build is already in Hardware-IDE (`dma`, `e0861fe`).
2. Check which branch `ts2068-build-image` builds from; not verified that it takes `dma`.
3. `docs/RUNBOOK.md` 11.3: `--check` the card (disk id `9e028aaf`), build the image, write it. Never write another
   disk. The image holds the owner's Wi-Fi password: never upload it.
4. Typed test (RUNBOOK 11.2) plus: Shift combinations and `F1`-`F5` on the real keyboard, Shift+`EDIT`, Shift+`F1`, typing
   fast right after Enter, scrolling, colours and 64-column readability, a run-time error, speed by feel.
5. Record the build id and what was tried in `docs/STATUS.md`.

**B. Close P4:** the owner's typed test (T6) at the phase end; update `STATUS.md` and `PROJECT_PLAN.md`; push.
**C. Before P5.2:** propose a speed share for each P5 part and get the owner's decision.

## 5. Standing rulings
- Commit a part when its tests pass and push `main`. No force push, no visibility change.
- Hardware-IDE is never pushed; each change to it needs a yes (the one used for `e0861fe` is spent).
- Models: Sonnet builds, Haiku routine; Opus for plan and code reviews is approved. Name the model in every call. No fork.
- One full run per change, `--all --jobs 4`, never 8; read only `out/tests/summary.txt` (20 to 27 minutes).

## 6. Things that cost time, for next time
- A change to bank 3, 4 or 5 often puts an instruction on a fetch-watched address (`t1:p33-banks-watched`); retune the
  `DS` pads. `DS 0` is rejected by the build; two-byte-prefix instructions count at both bytes.
- Do not run `sjasmplus` by hand in `src/`: it overwrites the tracked `src/bank.bin`.
- Tests that type after a run-time error must press Shift+Down first.
