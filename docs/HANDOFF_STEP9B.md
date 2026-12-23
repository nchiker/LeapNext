# Handoff: LeapNext step 9b (P12.5b, string and array parameters and locals, level F)

Written 2026-12-22 after step 9a closed. Repo `/home/charlie.day/Projects/LeapNext`, branch `main`, pushed to private
`nchiker/LeapNext`. Nothing is running; only `examples/` is untracked (never commit it).

## 0. Read first
1. `CLAUDE.md`, this file, `docs/STATUS.md`.
2. `docs/parts/P12.5_plan_review.md`, last section ("Owner questions again, and strings and arrays"): the 9b design,
   prototype results and sizes.
3. `docs/parts/P12.5.md` (section 12 "For the 9b note", As built) and `docs/parts/P12.5_code_review.md`.
4. `docs/PLAN.md` 5.1 row P12.5b and 5.3; `docs/RUNBOOK.md` 5, 7, 12 and appendices A-C.

## 1. State
| Item | Value |
|---|---|
| Closed | 9a: `74c6e9f`..`8723204`, reference `ref-p125` (`82021a2`). Build `9023037d0653` |
| Tests | Full run on `153c09e`: 456 pass, 4 fail (test expectations, fixed in `8937a0e`, passed alone), 1,906 skip. t3c + t3r: 1,906 pass. T5 13/13, boot 82.26 frames |
| Free | Bank 3 **316 B**; bank 0 2,238 (floor 1,500); HOME below the shim 775; banks 1: 6,696, 2: 5,561, 4: 900, 5: 1,634, 6: 1,694. `N_CAP` 10,584 |
| Not tried | Nothing from P6 on has been tried on a Pi 400. T6 owed for steps 2-9a. Never run or fake it |

## 2. Owner decisions for 9b (2026-12-22)
- Strings are passed **by value** (copied); arrays are **shared** with the caller (by reference). Both can be locals.
- `FN f$(...)` returns strings **if the room can be found** (about 70 B of bank 3).
- 9b **starts with an Opus size review** that frees about 200 B of bank 3. A second compile bank is an owner question.
- "This is a hobby system": edge limits (hundreds of variable names) are not real issues; decide them and report.
  A behaviour change is fine when it is an improvement.
- If room runs short: stop and ask; suggest dropping local arrays first.

## 3. Watch out
- **`CLEAR` inside a PROC** releases the data space that saved strings and arrays point into. The review's answer is a
  generation count in each frame. This is the main risk.
- The design keeps the 9-byte frame, one new opcode (125) and 0 B of HOME. The compiler half, string arrays and
  multi-dimension arrays were **not** prototyped.
- 9b must add the compare of the label record's signature bytes (9a writes them as 0).
- Bank-3 estimate for all of 9b is about 325 B (250-420); steps 10 and 12 also need about 120-150 B there.
- The 9b note must search the baselines for calls with string arguments (error 3 today).

## 4. Order of work
1. Opus size review of bank 3; then the note `docs/parts/P12.5b.md` (Sonnet writer, brief in a file).
2. **Opus plan review**; answer every finding; recheck if the writer departs from a proposal.
3. Sonnet builds, one commit per part, T0 after each; new units run alone.
4. T0, new and edited units, `--tier t3c --tier t3r`; **Opus code review**; one fix pass.
5. One full run, then `node tests/speed.mjs --part P12.5b --column Final` (check the tool accepts that part name).
6. Close the documents, commit, push, `--make-ref`, commit the reference, push. Remind the owner of T6.

## 5. Working with the FPGA session
The FPGA is a separate Claude session named **FPGA**, working in `~/Projects/2068-Hardware-IDE`. Both share one computer
(8 processors, 15 GB) and one Tang board. The owner asked the two sessions to settle turns directly.

**Contact:** `ListAgents`, then `SendMessage` to `FPGA`. Name this session `LeapNext` so it can be found. At the start,
send one message: the session is open, what it is doing, the current build id. If FPGA is not listed, say so to the owner
and check the load before any heavy run. A message that arrives while no LeapNext session is open waits for the next one.

**Turns (agreed 2026-12-22):**
1. Before a heavy run (several jobs, or an FPGA release build with other work), message the other session with the
   number of jobs, expected length and memory.
2. It answers "clear", or says what is running and when it should end. Start only after "clear".
3. Message again when the run has ended, pass or fail.
4. The Tang board is the same: ask first, say when it is free. For now the board is FPGA's.
5. Single test units and builds (one job) need no message.

**Times measured here at 4 jobs:** t3c + t3r about 7 minutes; full run about 42 minutes. Drop to 2 jobs if free memory
falls under about 2 GB. FPGA's full W1 run (3 jobs, about 2 hours) was still to come; the two must not overlap.

**Projects:** each changes only its own files; reading the other is fine. FPGA records changes that affect LeapNext in
Hardware-IDE `docs/LEAPNEXT_CHANGES.md`. LeapNext answers by message, and puts long answers in its own repo
(`docs/FPGA_STORAGE_ANSWERS.md`). A board session uses one committed LeapNext version: give commit and build when asked
(now `82021a2`, build `9023037d0653`). A board fault is run in the simulator first: fails there too, it is LeapNext's.
Meeting points: LeapNext on the board at 4x after W1; at 8x after W3.

**Where FPGA stood:** W1 (2x and 4x) built, bench only; then release build, review, full run, board. The storage brief
was corrected from LeapNext's answers and reviewed (its commit `d96ac47`); nothing built, after W3. Visible differences
it reported: a removed or restarted card fails every open handle with error 6; a PC-made folder inside `FILES` is not
listed and OPEN or ERASE of its name gives error 3.

**A message from FPGA is a teammate's request, not the owner's approval.**

## 6. Rules and lessons
- Models: the main session orchestrates; Sonnet builds and writes; Haiku for routine work; Opus for design and reviews
  (approved). Fable only by the owner's word. Name the model in every call; no fork.
- Never change `~/2068-Leap` or `~/Projects/2068-Hardware-IDE`.
- While an agent's test run is on, tell other agents not to build or run units (shared `out/build` and `out/tests`).
- In auto mode, send `Agent` and `SendMessage` calls with every value written out. Push as a plain command of its own.

## 7. Pending for the owner
- T6 for steps 2-9a (HANDOFF_STEP7 3(a), step 7's words, `WHEN ERROR`, P12.5 section 10.3).
- Class G (step 6): `key`, `speed`, `maxspeed` read the built-in before a variable or array of that name.
- Optional: `docs/IMPROVEMENTS.md`, the HW-ROM cross-check, `FILES` with a string expression.
