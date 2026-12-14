# Handoff: P5 (written 2026-12-14)

Read order: `CLAUDE.md`, this file, `docs/STATUS.md` (newest entries first), `docs/PLAN.md` 5.1 (P5 rows) and 6.1.
`docs/RUNBOOK.md` still rules. This replaces `docs/HANDOFF_P4_CLOSE.md`.

## 1. State
- P4 is closed (P4.1-P4.12). `main` is pushed to the private `nchiker/LeapNext`.
- Build `49bba4a186ac`; last speed reference `tests/t5/ref-p412.json`. HOME has 1,546 B free below the shim.
- P5.1 (memory manager) is built. **Next: P5.2, arrays.**
- Hardware-IDE (`dma` `492fe1c`, not pushed) and the Pi dev card hold P4.10 (`1c3e2d45a0d9`). P4.11 and P4.12 have not
  been tried on a Pi 400.
- `examples/SPIN.BAS` is still not committed.

## 2. Ask the owner first: P5 speed shares (not yet approved)
Points of Leap, row by row against the previous part's reference. Proposed to the owner 2026-12-14; no answer yet.

| Part | Rows it may slow | All other run rows | Compile rows |
|---|---|---|---|
| P5.2 arrays | arrays 5 | 0.1 | 5 |
| P5.3 elements, Array Store | arrays 3 | 0.1 | 5 |
| P5.4 strings, `INSTR` | strings 6 | 0.1 | 5 |
| P5.5 numbers | float 0.5 | 0.1 | 5 |
| P5.6 speed check | 0 | 0 | 0 |

PLAN 6.1 P5-P6 limits against Leap: loops +8%, float +5%, strings +10%, arrays +10%, print 0%, compile +25%.

**The P5.2 array share is doubtful. Say so when asking.** `P5.1_code_review.md` I1 measured a map and restore per
access at 560 T against about 3,900 T an access: about 14%. Arrays are now -3.2% (`arr-num`) and -4.9% (`arr-str`)
against Leap, so done that way the rows rise by about 14 points (more than 5, and past the +10% limit for `arr-num`)
[calc from the measured figures]. The P5.2 design needs a cheaper access (lazy restore or a fast path; `P5.1.md` 44
and 78) before a share means anything. Propose the share again from the P5.2 note's own figures.

## 3. P5.2, what it must do
PLAN 5.1 row: descriptor block, 8-entry cache, 1-4 dimensions, run-time `DIM` size, 1.2K in bank 0 (level F: Opus plan
review and Opus code review). Carried from P5.1:
- `FREE()` reads the manager (`MGR_FREE`); `DIM` cannot take the reserve floor (4 banks).
- Wire the release hooks (`MGR_E_RELEASE` `$208B`, A = holder) for edit, `LOAD`, `NEW` and a new `RUN`.
- The `MAP_DATA` borrow convention is provisional (`P5.1.md` 44): settle it here.
- Units: `mem.oob_*`, `dim.big.*`, `DIM` out of memory with the program kept (the PLAN row lists them).

## 4. Standing rulings
- Commit a part when its tests pass and push `main`. No force push, no visibility change.
- After the commit: `node tests/speed.mjs --make-ref <part>`, then commit the reference.
- Sonnet builds, Haiku does routine work. Opus plan and code reviews are approved. Name the model in every call. No fork.
- One full run per change, `node tests/run.mjs --all --jobs 4`, never 8; read only `out/tests/summary.txt`.
- A changed recorded Leap screen needs the owner's yes before it is committed.
- Hardware-IDE: each change needs a yes; never pushed.
- **The Pi 400 is visited only when the owner asks or a phase ends** (owner 2026-12-14). Typed tests do not block.

## 5. Open items, not blocking
- Insert line and delete line do not end the `RUN` session (an immediate statement still runs the old code); insert
  line also writes over the start of the symbol table. About 3 B each.
- `docs/PLAN.md` 1.4 should say the undo copy lives in `F5_TCH`.
- P4.10 code review note 2: the test harness accepts ink 7 in columns 51-52 of any message bar.

## 6. Things that cost time
- A change to bank 3, 4 or 5 can put an instruction on a fetch-watched address (`t1:p33-banks-watched`): retune the `DS`
  pads. `DS 0` is rejected.
- Do not run `sjasmplus` by hand in `src/` (it overwrites the tracked `src/bank.bin`).
- A new symbol must be added to the allowed list in `tests/t2/p21-layout.mjs`.
- Tests may not import `node:fs`: read files with `ctx.file`.
- Lines typed after an indented line now start indented: tests that type programs must allow for it (DELETE, code 8).
- `pkill -f` with a pattern that is in the same command line kills its own shell.
