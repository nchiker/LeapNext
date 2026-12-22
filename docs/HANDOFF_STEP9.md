# Handoff: LeapNext step 9 (P12.5, several parameters and locals, level F)

Written 2026-12-22 after step 8 closed. Repo `/home/charlie.day/Projects/LeapNext`, branch `main`, pushed to private `nchiker/LeapNext` (no force, no visibility change). Nothing is running and nothing is uncommitted except `examples/`.

## 0. Read first
1. `CLAUDE.md` (changed 2026-12-22), then this file, then `docs/STATUS.md`.
2. `docs/PLAN.md` 5.1 row P12.5 and 5.3 step 9; `docs/RUNBOOK.md` 5, 7, 12 and appendices A-C.
3. `docs/parts/P12.3.md` (As built; step 8 changed the frame walkers and the PARAM frame) and `docs/parts/P12.3_code_review.md`; `docs/parts/P12.1.md` for how loop and PROC frames work.

## 1. State
| Item | Value |
|---|---|
| Closed | Step 8 `10af6cc`, build `eb94b43ee5e3`, reference `ref-p123`. FPGA board fixes SC17 `6450d3f`, SC18 `ce3f3be` |
| Tests | Full run 442 pass, 1 fail (frozen list renewed, passed alone), 1,916 skipped. T5 13/13, boot 82.26 frames |
| Free [D P12.3.md] | HOME below the shim 775 B; bank 0 2,238; bank 3 604; bank 5 1,634. Banks 2, 4, 6 were about 5,561, 900, 1,698 at step 7 [D P12.1.md]: **re-measure before the note** |
| Pi 400 | Nothing from P6 on tried on a Pi 400 or in HW's own ROM |
| T6 | Owed for steps 2-8 (checklist: HANDOFF_STEP7 3(a), plus step 7's words and `WHEN ERROR`). Never run or fake it |

## 2. Step 9 scope
- P12.5: `PROC`/`DEF FN` with several parameters and locals. PLAN budget 0.2-0.5K. Opus plan review is on the frame layout; Opus code review.
- Eight float temporaries instead of 4 (OD21-h; `docs/IMPROVEMENTS.md`: about 20 B of run region, changes the pinned recursion maximum).
- Duties (PLAN 5.1, RUNBOOK 12.5): re-pin the Spill depth (10,602; `t2:p64-depth`, `t2:p42-depth`) and re-check the 16-bank cap. Recursion depth never below 739.
- No new reserved head word (only `PLAY` is left reserved, for step 10).

## 3. Settle in the design note, not mid-build
1. **Bank-0 cap** (`t1:p33-banks-watched`): 2,200 B with 108 B left. Step 8 used 505 B of bank 0 against a 290 B estimate, so step 9 will very likely exceed it. Put the new figure to the owner with the note (Opus suggested a free-space floor instead of a growth cap).
2. **HOME floor** (`t2:p21-layout` check 4): 775 B with 0 slack. Any HOME byte trips it. Ask the owner with the note.
3. **Estimates:** step 8 came in at 1.0K against 0.2-0.5K, because the unwind was not sized. Size unwind, spill, the frame walkers, `WHEN ERROR` parameter restore and `GOTO` re-entry explicitly.
4. The session file (step 11) depends on the frame layout chosen here (PLAN 5.3).

## 4. Order of work (RUNBOOK 12.2, changed 2026-12-22)
1. Note `docs/parts/P12.5.md` (Sonnet writer, brief in a file), then **Opus plan review**; answer every finding; recheck if the writer departs from a proposal.
2. Sonnet builds, one commit per part, T0 after each; new units run alone.
3. T0, new and edited units alone, `--tier t3c --tier t3r`; then **Opus code review**; one fix pass.
4. **One full run** (measure load first, RUNBOOK 5), then T5 `--part P12.5 --column Final`.
5. Push, `node tests/speed.mjs --make-ref P12.5 --column Final`, close (STATUS, STATUS_HISTORY, PROJECT_PLAN, MANUAL_NOTES), commit, push. Remind the owner of T6.

## 5. Rules and lessons
- Failing units (RUNBOOK 7): an existing unit failing twice goes to Opus; a new unit may be corrected until its first pass, never by copying the failing output; the owner is asked only if Opus cannot resolve it, a check would be weakened, or approved behaviour would change.
- Jobs: measure before every full run, including other sessions' tests and FPGA benches. Idle: 6; else free cores, 2 to 4.
- Test-writing traps from step 8: `DIM a(n)` has elements 0 to n-1; a string factor takes no brackets; concatenation is cut silently at 255; error 64 prints `OUT OF MEMORY`; BREAK tests need a long enough key hold and a control.
- A test that watches an address must check which page is mapped.
- A single-unit run overwrites `out/tests/summary.txt`.
- Frozen lists to expect to renew after frame changes: `p62b-id-sites`, `p64-pointer-list`, `tools/p44-closure.mjs` RST counts. `p64-exhaust` and `p71-flip-rate` are layout-sensitive.
- Models: the main session orchestrates; Sonnet builds and writes; Haiku for routine work; Opus for design, code review and issues the orchestrator cannot resolve (pre-approved). Fable only by the owner's word. Name the model in every call; no fork.
- Never change `~/2068-Leap` or `~/Projects/2068-Hardware-IDE`.

## 6. FPGA session (separate, named "FPGA")
- Meeting points: LeapNext on the board at 4x after FPGA step W1; a storage design brief to check before it is built; at 8x after W3. Full text: Hardware-IDE `docs/HANDOFF_FPGA_RUN.md`; hardware changes: `docs/LEAPNEXT_CHANGES.md` there (read only).
- Each board session uses one committed LeapNext version: give commit and build when asked. A board fault is run in the simulator first. Avoid long test runs in both sessions at once.

## 7. Pending for the owner
- T6 for steps 2-8.
- Class G (step 6): `key`, `speed`, `maxspeed` read the built-in before a variable or array of that name.
- Optional: process review change F (a test-kit edit reruns only its own units; `docs/PROCESS_REVIEW.md`), the rest of `docs/IMPROVEMENTS.md`, the HW-ROM cross-check, `FILES` with a string expression.
