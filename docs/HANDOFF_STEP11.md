# Handoff: LeapNext step 11a (warm start)

Written 2026-12-23. Repo `/home/charlie.day/Projects/LeapNext`, branch `main`, pushed to private `nchiker/LeapNext`.
Nothing is running; only `examples/` is untracked (never commit it).

## 0. Read first
1. `CLAUDE.md`, this file, `docs/STATUS.md`.
2. `docs/parts/P6.6.md` (the note, split into 11a warm start and 11b session file) and `docs/parts/P6.6_plan_review.md`.
3. `docs/RUNBOOK.md` 5, 7, 12.

## 1. What to do
The owner said **yes, build warm start (11a)** on 2026-12-23. 11a is approved with changes and the changes are in the note.
Order: Sonnet builds (one commit per part, T0 after each) -> Opus code review, one fix pass -> one full run -> T5
(`--part <name> --column Final`) -> close documents, commit, push, `--make-ref`, commit, push.

11b (session file) is later: its section 3 was rewritten (variables by name and value) and **needs a short Opus check before
it is built**. Owner decision: variables also load after a ROM update.

## 2. State
| Item | Value |
|---|---|
| Closed | 9b (strings and arrays in PROC/FN), 10 (`PLAY`, background music), P12.9 (coloured functions, `SOUND` stops like `PLAY`) |
| ROM | commit `7cbe108`, build `529648463a2b`, speed reference `ref-p129` |
| Tests | Last full run 2,313 pass, 0 fail, 73 skip (about 50 min at 4 jobs) |
| Free | Bank 0 1,590 (floor 1,500: **90 B**), bank 3 250, HOME below the shim 704 (floor 704: **0 B**), bank 4 723, bank 5 1,467. Confirm from the build |
| Not tried | Nothing from P6 on has been tried on a Pi 400 |

## 3. Lessons from this session
- A change to where the ROM waits or ends a run can break the test harness's end detection (`tests/lib/t3.mjs`
  `atEndWait`). Run a few t3r units after touching it; the builder's sound units did not catch 968 failures.
- `t1:p62-isr` hit the runner's 20-minute limit under load (13 to 29 minutes as one unit). Since 11b it is four units, `t1:p62-isr-1` to `-4`, about 5 minutes each (`docs/parts/P6.6b_code_review.md`, ruling).
- Compiler and bank-3 size estimates have run well under; measure.
- In auto mode, `Agent` and `SendMessage` need every value written out in a script with nothing but tool calls.

## 4. The FPGA session
Named **FPGA**, in `~/Projects/2068-Hardware-IDE`. Turn rules: `docs/HANDOFF_STEP9B.md` section 5 (ask before multi-job runs
or board use; say when a run ends). Name this session `LeapNext` and tell FPGA it is open.
- It has no builder running now. 8x is pushed (its `10fb0eb`), not on the board. The 8x board session uses our
  `529648463a2b` when the owner has time.
- New drawing commands are in its lab (`$40` reads 3; 2 on the board). LeapNext switches over once, when lab, Pi 400 and
  FPGA all have them. Records: `docs/FPGA_SCLD_HELPS_ANSWERS.md`, `docs/FPGA_DRAWING_BRIEF_CHECK.md`.
- `PLAY` is silent on the board until it has the second sound chip.

## 5. Waiting on the owner
- Typed test (T6), steps 2 to 10 and P12.9: `docs/T6_CHECKLIST.md` (7 sessions of about 10 minutes). Never run or fake it.
- Optional: `docs/IMPROVEMENTS.md`; reading `docs/MANUAL.md` (first draft, points marked `[CHECK]`).
- Later: whether LeapNext's `FILL` in modes 3-6 changes before the chip command arrives (recommended: with it).
