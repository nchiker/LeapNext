# P6 owner-to-see items: Fable review (2026-12-16)

Asked by the owner: review five owner-to-see items from the P6 overnight run and recommend.
Read only; nothing built, `tests/run.mjs` not run, no simulator run. Only this file was written.
Read: `STATUS.md` (top blocks), `P6.3_code_review.md`, `P6.3_makeref_ruling.md`, `P6.2_fable_ruling.md` (F-5), `P6.4.md`,
`P6.4_plan_review.md`, `IMPROVEMENTS.md`, `PLAN.md` (0.2, 3.3, 5.1, 6.1, 7.2, 10, 11), `RUNBOOK_P6.md` (3, P6.5, P6.6).
Source: `exrom_v2_compiler.asm` (`COMPILE_IF_BLOCK`, `COMPILE_STACK_CHECK`, `CODE_RELEASE`), `exrom_v2_symtab.asm`
(`SYM_RESET_RELEASE`, `CSTK_*`), `exrom_files.asm`, `exrom_v2_shell.asm` (`V2_CLEAR_ARRAYS`, `V2_INIT_BIND`),
`banks/ln_files.inc` (`FP_LOAD_BAS`, `FP_RESET`), `tests/lib/classes.mjs`, `tests/t5/core.mjs`, `out/speed/ln.json`, `leap.json`.
Marks: [R] read in source, [D] from a document, [M] computed here from recorded files, [C] worked out here, [G] judgement.
**Not tried on a Pi 400.**

## Summary

| # | Item | Verdict | Action | Part | Owner decision? |
|---|---|---|---|---|---|
| 1 | Block IF nesting 212 -> 159 | Accept as interim; **change at P6.5** | Make "at least 212" a P6.5 requirement, not a lever | P6.5 | Yes (small): ratify the interim, and the P6.5 requirement |
| 2 | `LOAD` refused early | **Change**; the gap is wider than recorded | Release at the load's commit point (`FP_RESET`), not before the open | P6.6 | Yes: pick it from `IMPROVEMENTS.md` |
| 3 | Compile overrun, no profile | Accept the result; **change the method** | Write `tools/prof-compile.mjs` before P6.2b; one retro profile of P6.3 | tool, before P6.2b | No (tool only), unless the owner wants to pick it formally |
| 4 | Boot +21% | Accept; **set a budget** | Budget before P6.6; boot profile at P6.7; levers after | P6.6 / P6.7 | Yes: the budget figure |
| 5 | Spill: ve6 runs, 10 s runaway | **Accept** | Two small test/doc additions | P6.4 close | No |

## 1. Block IF nesting 212 -> 159

**Facts.**
- One block-IF level costs 8 B of Z80 stack: `push hl`, `push af`, the call of `COMPILE_STATEMENT_LIST`, and the
  statement dispatch call. Before P6.3 it was 6 B [R `exrom_v2_compiler.asm:3769-3774`; review M-1].
- Error 60 is the SP floor `$FA00`, compared by high byte [R `:4838-4846`].
- `ELSE IF ... ENDIF ENDIF` is a nested IF, one level an arm [R the comment at `:3745-3752`, and `.have_else`].
- PLAN 3.3 (owner-approved) said the IF limit is kept; OD11 lifts limits, it does not lower them [D].
- Opus accepted it under night rule 1 (owner decisions go to Opus). Night rule 2 (improvements) does not cover it [D RUNBOOK_P6 3].

**Is a lower limit than Leap right?**
- As an interim, yes [G]. Nothing ships between P6.3 and P6.5, and restoring it in P6.3 would have meant changing a
  closed part's ROM.
- As a final state, no [G]. The realistic exposure is not 160 literally nested IFs. It is a Leap program with an
  `ELSE IF` ladder of 160 to 211 arms (a key or verb dispatch). That compiles on Leap and gives error 60 here.
  It is rare, but it is a Leap program that stops working, and the plan says the limit is kept.

**How to restore (for P6.5's note; Opus plan review chooses).** P6.5 rewrites this code.

| Option | Z80 stack a level | Levels | Cost | Remark |
|---|---|---|---|---|
| A. Push 3 bytes (`push af / inc sp`, `dec sp / pop af`) | 7 B | 181 [C] | about +6 B bank 3, a few T an IF [C] | still below Leap; not enough alone |
| B. IF slot on the compile stack (the review's lever) | 4 B | about 318 [C] | new frame kind: `CSTK_TOP` users (`NEXT`, `EXIT FOR`) must skip IF frames; shares the 910 frames with `FOR` [R `CSTK_FRAME_LEN` 9]; not sized | real design work, not a small lever |
| **C. Thread the open slots through the placeholders (recommended to evaluate first)** | 4 B | about 318 [C] | one head cell (address, bank); the 3-byte placeholder holds the previous head until it is patched; one read before the `PATCH24` write, which already maps the slot's bank; not sized, likely near 0 B and near 0 ticks [G] | the same threading `LABEL_REF` and the `EXIT FOR` chain already use [D review section 2]; final bytecode is unchanged |
| D. Lower the floor by 424 B | 8 B | 212 | 0 B | rejected by Opus; I agree (it spends the NOT-chain and ISR margin) |

- With B or C the limit becomes about 318, above Leap. The `ce60` line then differs in the lifted direction, which OD11 covers.
- **Separately, P6.5 should compile `ELSEIF` arms in a loop, with no nesting level an arm** [G]. Then new ladders have no limit. Suggested acceptance: a 500-arm `ELSEIF` chain compiles and runs.
- Cost in ticks: P6.5's compile share is 0.40. Option C adds no per-line cost; an IF pays one mapped 3-byte read [C, not measured].

**Is class N honest?** Yes, with two corrections [R `classes.mjs:95-98`, `p31-excused-count.mjs:35-38`].
- It is one case, the `line` field only, entries exact (212 -> 159), count pinned at 2, a unit refuses it on another case, and the reason text is now the true cause. The error code stays 60, so PLAN 7.2's "must keep its error" holds.
- Correction 1: `ends: 'permanent'` is wrong if P6.5 restores the limit. Mark it as ending at P6.5; P6.5 regenerates the entry by the generator.
- Correction 2: PLAN 3.3's nesting row still says "1,170 frames of 7 B". Since P6.3 a frame is 9 B, so 910 frames [R; D review "911 nested FORs reach error 62"]. Text fix in the next doc sweep.
- Suggested at P6.5: one T2 unit that pins all three nesting maxima (brackets, IF, FOR), so a drift in the other two cannot pass unseen [G; I did not find such a unit by name].

## 2. `LOAD` into nearly full memory

**Facts.**
- `FP_LOAD_BAS` drops the old source at the first successful read (`FP_RESET`: `SRC_E_FREE`, `FS_TOUCH` = 1). A failure before that leaves the old program and session alone [R `ln_files.inc:422-436, 466-481`].
- The shell calls `V2_FILE_REFRESH` only after the load returns. Its `V2_CLEAR_ARRAYS` does `ARR_RESET` and `B3_E_SYM_RESET` [R `exrom_files.asm:28-39, 81-82`; `exrom_v2_shell.asm:885-899`].
- `B3_E_SYM_RESET` releases the code chain **and the compile banks** (`MGR_H_CSP`) [R `exrom_v2_symtab.asm:87-95`].
- Run arrays are released only by `ARR_RESET`, which runs at session start and in `V2_CLEAR_ARRAYS`, not at the end of a run [R `exrom_v2_shell.asm:774, 889`]. So they are still held at the prompt.

**The gap is wider than L-7 recorded** [C from the above; not run].
- Held during the load: the code chain (up to about 10 banks), the compile banks (up to about 6 [D `t2:p62-labels-3000`]), **and the old run's data banks**.
- The data banks are the case a user will meet: run a program that `DIM`s a few hundred K, then `LOAD` another large program. It can be refused though it fits.
- The code-chain case alone hardly matters: a source that needs the last 10 banks could not be compiled afterwards anyway [G].

**Recommendation: change, in P6.6.**
- Do the release at the commit point, inside `FP_RESET`, in the order `V2_CLEAR_ARRAYS` uses. `FS_TOUCH` = 1 is set there, so the refresh still runs afterwards and a second reset finds nothing held (`CODE_NB` = 0, `MGR_CSP_N` = 0) [R].
- **Do not** call it before the load as the improvement entry says: a mistyped file name would then end the session. That is a behaviour change the entry did not intend [C].
- Cost [C, not built]: two far calls from bank 6 (bank 0 `E_ARR_RESET`, bank 3 `B3_E_SYM_RESET`), about 12 B of bank 6 (over 4K free [D]). **HOME 0 B, slot 0 0 B.** No speed row is touched.
- Risks for the builder's note:
  - the resets must not touch `LN_CHUNK_BUF` (256 read bytes are waiting in it) or the open file handle;
  - the slot 2-4 windows must be what `SRC_E_PUT` expects on return;
  - whether HOME's `ARR_RESET` does more than the bank-0 entry (the later refresh covers a HOME-side remainder).
- Tests: one T2 unit. Memory filled by arrays and a multi-bank program so the load fits only after the release; a failed open keeps the program and session; a failure mid-load leaves the empty program with every bank back (`owners()`).
- Why P6.6: it already reworks what `LOAD`/`SAVE` hold and release (session image), at level F. P6.4 is mid-build and P6.2b is compile-only. Not urgent enough to reopen P6.4.
- Owner decision: yes. `IMPROVEMENTS.md` entries are built only when the owner picks them.

## 3. P6.3 compile overrun explained by count, not by profile

**Is the explanation adequate?** Enough to go on; not what F-5 (2) asked for.
- F-5 (2) says "the per-PC profile explanation (the A3 method)" [D `P6.2_fable_ruling.md:117-119`]. P6.3 gave a count. Opus ruled the step met and recorded the gap openly [D makeref ruling section 3]. I accept that ruling.
- The makeref ruling's "the model fits the measurement" is weaker than it reads [C].
  - The 0.27 "rest" was obtained as a remainder (0.573 - 0.30). After the lever, 0.15 + 0.27 = 0.42 is the same subtraction again, not a second confirmation.
  - The one independent check is the lever: predicted about -0.22 points, measured -0.151. That is right in direction and about 30% off.
  - So about 0.27 of the 0.42 points (the 3-byte operands, `PATCH24`/`CHAIN_PATCH`, the FOR frame) is attributed, not counted.
- This does not put the gate at risk. It matters because P6.5 works in exactly that code with a compile share of 0.40.

**Profile tool: write it.** [G]
- `tools/census-profile.mjs` already wraps `stepInstruction`, counts per routine, and proves itself tick-neutral against a reference [R its header]. A per-PC, compile-phase, two-build diff is a small extension. Tool only, level L (Sonnet builds, a fresh Sonnet checks).
- When: before P6.2b, the next part with a compile share (0.5 provisional). P6.4's compile share is 0 and its compile ticks are already equal to `ref-p63` on all 23 records [D `P6.4.md:295`].
- Then one retro profile of P6.3 against P6.2 on `compile-long` (the P6.2 build made in scratch from its commit, as A3 did), to replace the 0.27 remainder with counted lines in `P6.3.md`.
- After that F-5 (2) should be read literally again: no share re-base without the per-PC table.

**Does the cumulative compile budget hold through P6.7?** Yes, by a wide margin.
- Against `ref-p37` the rows are -5.385 and -6.786 points; the cap is +5.0 [D, M].
- Shares still to come: P6.4 0, P6.2b 0.5, P6.5 0.40, P6.6 0, P6.7 0, so 0.90. Worst case at P6.7 is about -4.49 / -5.89 [C; agrees with the makeref ruling].
- Even if every remaining part also used F-5's 0.5 allowance, F-5's own -3.0 line would stop it first, still 8 points inside the cap [C].
- Against Leap itself, LeapNext's compile is **about 62% faster** (`compile-sum` -61.9%, `compile-long` -62.4%) [M from `out/speed/ln.json` and `leap.json`, build `ee0fc3e57312`]. PLAN 6.1 allows +25%. The P6 compile shares guard against regressions; the budget itself is not under pressure.
- No owner decision needed.

## 4. Boot +21% against Leap

**Facts.**
- Leap 67.85 frames, LeapNext 82.26 frames: **+14.4 frames, about 0.24 s at 60 Hz**, +21.23% [M `out/speed/*.json`]. "A frame more" is only the P6.1 step (81.25 -> 82.26) [D `P6.1.md:364`].
- History: +13.2% at P4.6 (76.81), +19.1% later in P4.6, +19.7% at P5.6, +21.2% since P6.1 [D].
- The owner already ruled on this (2026-12-11): information only, with a WATCH line at 10% growth [D PLAN 10 item 13]. "No budget" is that ruling, not an omission.

**Acceptable?** Yes [G]. A quarter of a second on a 1.4 s start is not felt. No run or compile figure depends on it.

**Set a budget?** Yes, a simple one, and before P6.6 [G].
- P6.6 adds work at Reset (the source-chain signature and the offer of the program) [D RUNBOOK_P6]. It is the first part whose purpose adds boot work, so a figure should exist first.
- Suggested: boot at most **90 frames (1.5 s)** in the tool, stop-and-ask above it; and P6.6's note states its own boot cost with nothing to offer back (aim: 2 frames or less). The figures are for the owner to set.

**Cheap levers** (none measured here; a boot profile must rank them first).
- Unroll the shim's copy: PLAN 10 item 7 says the 49 ms copy (about 3 frames) can be halved [D, G there].
- The two window clears and the hidden-stock fill, about 9 frames at P4.6 [D `IMPROVEMENTS.md` 2026-12-13]: fewer bytes or a faster fill. Costs slot-0 bytes, which are the scarce resource.
- The cold clear and `MGR_INIT` (about 0.3 frame at P6.1 [D]): small.
- The chime wait is frame-quantised [D `P6.1.md:364`]: small saves elsewhere can gain or lose a whole frame, so judge by the profile, not by one frame of difference.
- Recommended order: the profiler of item 3 gives a boot table (reset to the first key wait, ticks by routine) at P6.7; levers are offered at the P6 phase end, not built before.
- Not tried on a Pi 400.

## 5. Spill: `ve6` runs to the end, runaway takes about 10 s

**`manual:app.verr.ve6` running to the end: right, and already planned.**
- PLAN 5.1's P6.4 row and PLAN 7.2 (owner-approved rev 1) both say this case stops giving error 6 at P6.4 [D]. It is OD11 doing what it says.
- Class V is fair [D `P6.4.md` section 7; class not yet in `classes.mjs`, P6.4 is mid-build]: one case by id, only when Leap's record is error 6, exact field list, written by the generator, permanent.
- `corpus:proc.runaway` stays unexcused and compared in full, which is the control that error 6 still exists.

**The cap of 16 banks and about 10 s: accept.** [G]
- A smaller cap buys little: 8 banks is still about 5 s, and it would not carry a two-parameter recursion to 5,000 (13 blocks needed) [D plan review Q3].
- Depth falls with the size of the run tables (capacity about 9H), and P6.2b makes tables larger [D review M6]. The margin of 16 is what keeps "5,000 deep" true there. P6.2b's plan review re-rules it; that is the right place.
- Error 6 is the right error: PLAN 7.2 requires it for the runaway, and the screen equals Leap's [D].
- 10 s without output is no worse than an endless `GOTO`, which never stops; `BREAK` ends both. The 128 KB is held only during the run and returned at the exit [D].
- The 9-11 s figure is an estimate, not a measurement [D, E in the review].

**Two small additions at P6.4's close (no ROM change).**
- `t2:p64-exhaust` should record the runaway's measured ticks and pin a bound near it (for example twice the measured figure), so a later part cannot make it 60 s unseen. Today the only bound is the harness's 60 M instructions, about 12 times the estimate [D].
- The manual's error-6 example no longer shows error 6. Note it for the manual part: a new example (a true runaway) and the new depth figure ("about 10,000 levels for a small program; at least 5,000") [G].
- No owner decision: the plan already decided the behaviour, and PLAN 11 item 7 is closed by Opus's D3 under the night rules. The owner may of course overrule the number.

## Priorities

1. **Item 2, `LOAD` release at the commit point (P6.6).** The only item that can refuse a user's legitimate action; cheap, 0 HOME bytes. Owner picks it.
2. **Item 1, IF nesting back to at least 212 in P6.5** as a requirement; evaluate slot threading (option C) first; `ELSEIF` arms cost no level. Owner ratifies the interim 159.
3. **Item 3, `tools/prof-compile.mjs` before P6.2b**, plus the retro profile of P6.3. It also serves item 4.
4. **Item 4, a boot budget before P6.6** (suggested 90 frames); boot profile at P6.7; levers at the phase end.
5. **Item 5, accept**; add the runaway time pin and the manual note at P6.4's close.

Corrections to the record found on the way: "boot, a frame more" is +14.4 frames against Leap in total; L-7's "about 10 banks" omits the compile banks and the data banks; PLAN 3.3 still gives the compile stack as 1,170 frames of 7 B (910 of 9 B since P6.3); class N's `ends` should not be `permanent` if P6.5 restores the limit.
