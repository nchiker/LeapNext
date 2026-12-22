# Handoff: LeapNext step 8 (P12.3 `WHEN ERROR`, level F)

Written 2026-12-19 after step 7 closed. Repo `/home/charlie.day/Projects/LeapNext`, branch `main`, HEAD `46900e9` (pushed to private `nchiker/LeapNext`; no force, no visibility change). Marks: [R] read in source, [M] measured, [D] from a document, [E] estimate, [U] not verified.

## 0. Read first
1. `CLAUDE.md`, then this file.
2. `docs/STATUS.md` (repaired in step 7; check `grep -c '^# LeapNext status' docs/STATUS.md` is 1 after every edit; edit with `edit()`, never `String.replace` with a string replacement).
3. `docs/PLAN.md` 5.1 row P12.3 ("interplay with R6 / unwind"), 5.3 step 8 ("F, all of it": plan review covers the whole step), section 1 R6 (the error path order, line 207) and 1.7.
4. `docs/RUNBOOK.md` 12.1-12.6 and appendices A-C; `docs/parts/P12.1.md` ("As built", for how loop frames, the PROC barrier and `CSTK_RESTORE` work) and `docs/parts/P12.1_code_review.md`.
5. `docs/parts/P10.1.md` section on the VM-exit hook and error/BREAK/NEW paths (step 6 was F on the same paths).

## 1. State
| Item | Value |
|---|---|
| Closed | Step 7: P12.1 `4c4f421`, P12.2 `a796ffe`, OD21/class G `489db29`..`3a9a973`, fixes `15239ed`, review fix pass `645be75`, close `46900e9`. Build `09691959ed7c`, reference `ref-p122` |
| Tests | First full run 2,340 pass, 8 fail (fixed); impacted run after the fix pass 2,202 pass, 0 fail, 146 skip [D summary.txt] |
| T5 | `--part P12.2 --column Final` 13/13; boot 82.26 frames; compile rows +1.32/+1.36 pts of Leap vs P10.3 |
| Bank 3 | code ends at `$3C70`, **143 B below `$3D00`**; free about 915 B [E; the longest `$FF` run was 1,801 at step 7 start, 1,035 after part B, about 120 B more for the fix pass: **re-measure first**] |
| Other free | bank 2 5,561; bank 4 about 900; bank 5 1,708; bank 6 about 1,698; HOME below the shim 976; bank 0 2,753; bank 1 31 B under its 1.4 KB cap [D P12.1.md As built] |
| Pi 400 | Nothing from P6 on has been tried on a Pi 400 or in HW's own ROM |
| T6 | Owed for steps 2-7 (owner away). Never run or fake it; remind at the end of step 8. Checklist: HANDOFF_STEP7 3(a) plus step 7: `REPEAT`/`EXIT name`, `SELECT ON`, one-line `IF`, `2^3`, `INT(-2.5)`, `_` in names, `INPUT a(1)`, DELETE in `INPUT` |

## 1a. Do first: two FPGA board fixes (owner, 2026-12-22)
Small, separate from step 8, each its own commit before the step 8 note. Full facts: `docs/IMPROVEMENTS.md`, "FPGA board checks" (Opus-reviewed). Nothing built or tested yet; byte counts are estimates [E].

1. **Sprite shapes cleared at cold start (SC17).** After the first mode switch (`B4_SETMODE`'s cold path), run command 11 (`GRAB`) for shapes 0-255 at x = y = -16: outside pixels are written as 0, which is see-through [R review: `scld2.js:591`, FPGA `scld2_mc.uc`]. Poll `$52` bit 7 as `.grab` does (`banks/ln_motion.inc`). Cold start only (the lab keeps video memory across `NEW`). Bank space and the added boot time are not measured: check boot stays under 90 frames. Test: shapes read empty after cold start on video memory planted non-zero.
2. **`CBEEP` leaves `$08` alone when it reads 0 (SC18).** Skip **both** the write of 0 and the write-back and leave `CB_SAVED` at `$FF`; the write-back becomes a call to the restore tail of `B5_HW_EXIT` (`banks/ln_hw.inc`, new label), then `or a` (the tail returns carry, which `OP_CBEEP` reads as error 15). Code sketch in IMPROVEMENTS. Skipping only the first write would set top speed. Test: `$08` forced to read 0 gets no write; `SPEED 1` then `CBEEP` still ends at 1x.

Add to `docs/MANUAL_NOTES.md`: `REG 65,n` does not clear video memory, nor is memory outside the current mode's pictures cleared (`MEMCOPY` can read it); on the FPGA board `SPEED()` is 1 in a picture mode while `MAXSPEED()` gives the ceiling; `MEMCOPY` with banks 256-319 gives error 15 there until the FPGA's DMA to video memory is built.

Both change the build, so run impacted tests after them. Speed reference and expected diffs: same rules as section 4.

## 2. Step 8 scope
- `WHEN ERROR` only (P12.3, level F: **Opus plan review of the note, then Opus code review**). Budget in PLAN: 0.2-0.5K, interplay with R6/unwind. Syntax is not fixed in PLAN: the note must choose it from existing words only. `WHEN` is token 98, `ny: true`, part P12.3 [R tools/names.json:1058]; SELECT arms start with `=` so `WHEN` was left free [D P12.1.md]. The sub-word `ERROR` is matched as text after the head word (P2.3 rule f); **no new reserved head word** (stop and ask).
- Not in step 8: eight float temporaries and several PROC parameters (step 9), PLAY (step 10).

## 3. Design points the note must settle (plan review looks at these)
1. **Where a handler lives and what it sees**: run-time error codes vs BREAK (BREAK halts via `VM_HALTED` between instructions and must stay unhandled or be an explicit decision), errors in immediate commands, errors inside a handler (no recursion), compile errors (not handled).
2. **R6 order** (PLAN line 207): SP, `CTX_BANK`, window shadows, engine wait, DMA STOP, AY 2 silent, `$08`, DISCARD handles opened by the failing statement, statement-lifetime bank claims released at `VM_ERR_COMMON`. A handled error must still run the whole R6 sequence before the handler runs, and must not leak: control stack (FOR/REPEAT/PROC frames, Spill pages), string temporaries, user file handles, claims.
3. **Unwind**: what happens to loop frames and PROC frames between the error and the handler (frames are compile-time on the compile stack; run-time FOR/PROC state on the control stack; `FOR_POP` per crossed FOR; PROC barrier from step 7). Decide: resume point, RESUME/EXIT forms (existing words only), nested WHEN ERROR, a handler inside a PROC.
4. **Inspection of the error**: how a program reads the code and line (existing function names only; a new function row costs a `fn_index` and a names.json row; `opcode_pool_first` stays 109 unless the note renews it; `t2:p23-registry` checks every opcode below it has a row).
5. **Error numbers**: P2.3's free-code list is stale (21 and 40 are in use; step 7 took 58, 59, 68, 69 [D P12.1.md]). Grep before choosing. 67 is a run-time overflow code.
6. **Run-time cost**: T5 rows must stay within PLAN 6.1; run rows were +0 at step 7. Keep the handler check off the hot path.
7. **BREAK, NEW, cold start, LOAD**: clear any handler state (as P10.1 reset `$08` and AY 2); no new RAM cell without saying where (RAM_CMP has 3 B free; the shell cells are listed in P12.1.md section 7).
8. **Temporary rules** the note ends or renews (RUNBOOK 12.1): WHEN NOT YET (ends here), and any pin it renews.

## 4. Hazards found in step 7 (carry these)
- **Bank 3 is near `$3D00`.** Step 8 must re-check `$3D00 $3D03 $3D06` (RUNBOOK 12.3's `$1A45` rule: no instruction may start on a watched address). T0 does not report bank 3 (it checks only HOME's `$1A45` and the shim): run `t1:p33-banks-watched`, which also refuses a CB/ED/DD/FD prefix one byte below. Fix with a pad (PADV_3 is now 4, bank 6 has one `DS 1,$FF` before FA_SAVE), never by moving code to suit a test. If bank 3 would cross, say so in the note: a bank-7 compile bank is the **owner's** call.
- **Layout-sensitive units**: `t2:p64-exhaust` (NOMEM/STACK at every plant offset when bank 3 changes; PADV_3 0,2,3 failed, 4 passed), `t1:p33-banks-watched`, `t1:p25-bank6-watched`, `t1:p62b-id-sites` (frozen label keys: renaming a label such as `COMPILE_IF.oneline` breaks it; renew from `P62B_DUMP=1`), `tools/p44-closure.mjs` RST `$08`/`$20` counts (now 104/136 or as built: renew by the part).
- **p71-flip-rate**: no start phase catches the `fastAt40` mutant now; the unit falls back to pass-length bases 21-60 (real-ROM control kept). If it fails again, it is a hard stop (twice) and goes to Opus.
- **Expected diffs**: only through `tools/gen-expected-diffs.mjs`; class J (55 entries, OD21 step 7) is in; free classes: A C M Q T U. If a case outside the note's list changes, stop and report (step 7 hit two: one added to J, one avoided by restoring error 44).
- The harness hash covers `tests/lib`: finish all lib edits before the one full run. Run each new or edited unit alone first. A unit failing twice: RUNBOOK section 7 (changed 2026-12-22).
- A `--make-ref` after the push; part name: `P12.3` (check with `node tests/speed.mjs --part P12.3 --column Final`; the tool accepted `P12.2` for step 7).
- The note check by a fresh Sonnet caught real issues at step 7 (class G count, hidden SELECT name, `OPC_POOL_FIRST`); at level F the Opus plan review replaces it, but keep the builder's table: each review item built or changed, and why.

## 5. Order of work (RUNBOOK 12.2)
1. Measure CPU load before any run (RUNBOOK section 5). `git status` must show only `?? examples/`.
2. Write `docs/parts/P12.3.md` (appendix A, at most about 2,000 words, tables) with a Sonnet writer; give it a brief file with sections 2-4 of this file.
3. **Opus plan review** (appendix B, type PLAN) to `docs/parts/P12.3_plan_review.md`; answer every finding in the note; stop and ask the owner on a new reserved head word, a layout change beyond the note, a bank-7 compile bank, or anything touching the two other projects.
4. Sonnet builds: one commit per part with a T0 build after each (`node tools/build.mjs`), new units run alone.
5. **Opus code review** first (appendix B, CODE) of `git diff 46900e9..HEAD -- src tools tests docs/parts/P12.3.md` to `docs/parts/P12.3_code_review.md`, after T0, the new and edited units alone and `--tier t3c --tier t3r`; focus: error path / unwind / R6, handler state at BREAK, NEW, cold start, LOAD.
6. One fix pass, then one full run `node tests/run.mjs --all --jobs N` (N: RUNBOOK section 5, measure first), foreground with `.timeout(3600000)`; read only `out/tests/summary.txt`.
7. T5: `node tests/speed.mjs --part P12.3 --column Final`; stops only on a row over its PLAN 6.1 limit against Leap or boot over 90 frames.
8. Push `main`.
9. `node tests/speed.mjs --make-ref P12.3 --column Final` after the push; a refusal goes to the owner.
10. Close: STATUS (replace, one page), `STATUS_HISTORY.md` line (appendix C), PROJECT_PLAN row (P12.3), `docs/MANUAL_NOTES.md` (add the WHEN ERROR rules), commit, push. Remind the owner of T6.

## 6. Rules (unchanged)
- Models (`CLAUDE.md`, 2026-12-22): the main session orchestrates; Sonnet builds and writes; Haiku routine/tests; **Opus reviews all design work and anything the orchestrator cannot resolve, plus the step's code review (pre-approved)**; Fable only via RUNBOOK 3's exception or the owner's word. Name the model in every subagent call (`model: "sonnet"` / `"opus"`); no fork. In auto mode an Agent/SendMessage call must come from a script of tool calls with every value literal; put long briefs in files and name the path (scratchpad is fine).
- Commit specific paths only (never `examples/`, never `git add -A`), trailer as the session's attribution reminder gives it; push `main` after each part.
- Never touch `~/2068-Leap`, `~/Projects/2068-Hardware-IDE`, `vendor/hw-core`, `tools/pin.mjs`, `PINS.json`; never `--rebuild-baseline`.
- Hard stops: a unit failing twice that Opus cannot resolve (RUNBOOK section 7); a baseline mismatch; a disk write outside the project; more than 8 command banks; the Pi 400; T6; a new reserved head word; a bank-7 compile bank, `--rebuild-baseline` or `--make-ref` refusal (owner); T5 over a limit or boot over 90 frames; an ASSERT or T0 failure that is not a pin the part renews; `$3D00 $3D03 $3D06` reached without the re-check.

## 7. Pending for the owner
T6 for steps 2-7; optional picks: HW-ROM cross-check (HANDOFF_STEP7 3(g)), `FILES` with a string expression (P8 L6), the rest of `docs/IMPROVEMENTS.md`. P8 L1 is deferred to step 11. Step 13 asks for the Pi 400 run (HANDOFF_STEP7 3(g) list).
