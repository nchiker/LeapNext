# LeapNext runbook: phase 6 (P6.0 to P6.7)

> **Changed on 2026-12-16 (OD20).** From P6.2b on, the order is PLAN 5.3 and the working rules are RUNBOOK 12; where this
> file differs, those apply. What that means here:
> - order: P6.2b (with the pin removal), then P6.5 with the `LOAD` fix. P6.6 is now step 11. P6.7 is no longer a separate part;
> - the speed shares of section 4 and the caps against `ref-p37` are reported, not enforced;
> - the phase end (section 6) comes after step 2. Its typed test leaves out `SAVE ... ALL` and the program offered back after
>   Reset, which move to step 13's test;
> - the models, the nighttime rules, the other hard stops and the requirements listed for P6.5 and P6.6 stay.

Written 2026-12-15, after P5.6 and the Pi 400 checks. `docs/RUNBOOK.md` still rules (sections 1-8, appendices A and B);
this file adds the P6 order, carried items, budgets, nighttime rules and stops. Where the two differ on P6, this file
applies. It follows the shape of `docs/RUNBOOK_P5.md` (which stays as history) and is the start point for P6.

## 1. Where things stand
| Item | Value |
|---|---|
| Done | P5.1-P5.6, committed and pushed to `main` (P5.6 is the speed check, PASS 13/13) |
| Build | `f49b69681e3f` (P5.5 and P5.6; `leapnext-1.rom` `324cd55f1821`); speed reference `ref-p56` (`tests/t5/ref-p56.json`); the 2.0 cap rows stay against `ref-p37` |
| Tests | last full run 2,192 pass, 0 fail, 0 skip |
| HOME free run below the shim | **1,450 B**; minimum 893 B (557 B above it) [P5.5.md 17] |
| Bank free figures | See the table below. Bank 1 is at its P5.5 limit (31 B under 1,400 B). Bank 4 is not a simple tail: see the note under the table |
| Pi 400 | all 7 P5 checks passed on `f49b69681e3f` (card from Hardware-IDE `173e3f6`; Hardware-IDE branch `dma` pushed at `4ddfccb`); speed and screens match the simulator; not tried on a Pi 400: drawing, `FILL` and the other P4 items, 8x, the step-down (STATUS) |
| Owner's typed test (T6) | **done** for phase 5 (2026-12-15, "my type test was fine", build `f49b69681e3f`) |
| Not done | the Pi is visited again only when the owner asks or at the phase end; `examples/` is untracked and is never committed |

**Bank free figures.** [M = read from the built image `out/build/leapnext-banks.bin` of `f49b69681e3f`, counting bytes
after the last non-`$FF` byte; no build or test was run to get them.] The notes' own as-built figures: bank 0 ended at
`$2CE9` after P5.5 (+72 B in P5.5, P5.5.md 17); bank 1 ends at `$25D8` (1,369 B of code, P5.5.md 17); banks 2-6 unchanged
by P5.5; bank 3 `$354A` and bank 4 `$3FFE` (P5.5.md 5); bank 6 5,082 B free before P5.4 (P5.4.md 2) and P5.4 added
20-30 B at most.
| Bank | Free (tail) [M] | Notes |
|---|---|---|
| 0 | 4,887 B | array store, heap, `INSTR`, formatter, chime |
| 1 | 6,696 B | numbers (limit 1,400 B asserted, 31 B left under it) |
| 2 | 7,088 B | names; P6.2's WIDE ids and P6.5's `ELSEIF` land here |
| 3 | 2,741 B | compiler; P6.2 budget 1.5K in banks 2-3 |
| 4 | 1,144 B: the gap `$3B51-$3FC8` below the entry table at `$3FC9` (the tail past the table has 1 B); watched `$3D00/$3D03/$3D06` lie inside it [M, Opus Q2] | text and graphics. P6.1: 1K cap (1,024 B); the P6.1 note measures the gap first (`docs/parts/P6_first_question.md` Q2) |
| 5 | 3,262 B | modes and graphics |
| 6 | 5,086 B | storage (`LOAD`/`SAVE`, `.ARR`) |
Slot-0 span holes: 124 B (14, 6, 15, 18, 49, 19, 3) on `f49b69681e3f`; rooms 2 and 3 have 13 B and 34 B above their guards [M, Opus Q3]. P6.3's row
needs 0.1K in slot 0 (see section 5, conflicts).

Order: **P6.0 -> P6.1 -> P6.2 -> P6.3 -> P6.4 -> P6.5 -> P6.6 -> P6.7 -> phase end.** One builder at a time.

## 2. Start of a session
1. `CLAUDE.md`, this file, `docs/STATUS.md` (newest first), `docs/PROJECT_PLAN.md`, the part's row in PLAN 5.1, its note
   `docs/parts/P6.n.md` if it exists.
2. `git status` shows only `examples/`, unless STATUS says a part is in progress.
3. Find the first part in section 5 not marked done in `docs/PROJECT_PLAN.md`.
4. Pins (RUNBOOK 2): `vendor/hw-core` and `vendor/leap` hashes match STATUS. Hardware-IDE and Leap `git status` and HEAD are
   unchanged (read-only look only).
5. Check STATUS for a first-question answer on the P6 shares (section 4). If none is recorded, section 9 step 1 applies.

## 3. Standing rules
- **Models.** Sonnet builds; Haiku does routine work (surveys, running the test command and reading `summary.txt`).
  **Opus plan and code reviews are approved** for level F (P6.1-P6.6), **and Opus size reviews** when ROM size is a
  problem (method of `~/z80-skills/skills/shrink-z80`, read-only; `shrink-agent` is paid and is **not** used). P6.0 and
  P6.7 are level L: a fresh Sonnet agent, not the builder. Any other Opus use needs asking, except under the nighttime
  rules below. No fork. **Name the model in every subagent call.** Nothing above Opus except the RUNBOOK 3 exception
  (a written "cannot reasonably fix", logged in STATUS).
- **Tests.** One full run per change: `node tests/run.mjs --all --jobs 4`; read only `out/tests/summary.txt`. **Never two
  runs at once** (overlapping runs give false failures). **Run it in the foreground**, so the agent does not end its turn
  while a run is going. `--force` needs a recorded reason. No test removed, weakened or skipped; no rerun of unchanged code.
- **Agents.** Stale background agents are stopped once their work is committed (only ones this session started, by id).
- **Git.** Commit a part when its tests pass and its review findings are fixed; push `main` after each part. No force
  push, no visibility change. After the commit: `node tests/speed.mjs --make-ref <part>` (after the same build's
  `--part <part>` run), then commit the reference and push. Never commit `.claude/`, `out/`, `vendor/`, `examples/`.
- **Write only inside `~/Projects/LeapNext`.** `~/2068-Leap` is never changed. Hardware-IDE: read-only, except a ROM
  refresh the owner has approved.
- **Owner's yes first (daytime):** a change to an existing expectation or recorded Leap screen not already approved; a new
  class of expected diff; any edit to Hardware-IDE; lowering the HOME minimum; any H part. At night these go through the
  rules below.
- **Marks.** Every claim in a note is marked read, taken from a document, measured, estimated or a design choice (PLAN's
  marks). "Not tried on a Pi 400" until the owner has run it.

### Nighttime rules (owner, 2026-12-15: "run with the same nighttime rules")
These replace the "owner's yes first" and "stop and ask" lines for decisions only. The hard stops below stay.
1. **Owner decisions go to Opus** (a plan review, or a direct question in a review request). **Opus's recommendations are
   used**, and recorded in STATUS with the file that holds them (as P5.4's OD-1 to OD-4 were).
2. **Behaviour changes that clearly improve the interface or performance are pre-approved**, with the expectation and
   recorded-screen updates they cause (named in the note; new classes of expected diff covered by the same words). No
   test weakened.
3. **ROM size problems get an Opus size review first** (P5.3b's method); its recommendations are used.
4. **Hard stops (never overridden):** a test failing twice; a baseline mismatch; a review verdict REWORK, or "cannot
   reasonably fix"; a speed share or cap still over after one free-lever attempt; a HOME budget exceeded or the minimum
   893 B breached; any need to change `~/2068-Leap`; any edit to Hardware-IDE beyond a ROM refresh the owner has approved;
   any disk write; any H part; more than 8 command banks.
5. **The Pi:** only a card write the owner has approved for that session. Say who does what: the owner writes the card
   (or approves the wrapper commands for that session) and presses F9 and types; an agent may read over ssh only when the
   owner asks. No agent writes a disk on its own.

## 4. The loop for each F part
| Step | Who | Output | Gate |
|---|---|---|---|
| 1 Note | Sonnet | `docs/parts/P6.n.md`: appendix A, a **byte budget per place** (HOME, each bank, slot 0, slot 7), speed estimate per row, list of existing tests and recorded screens that will change; re-checked against the previous part's "As built" | - |
| 2 Plan review | Opus | `P6.n_plan_review.md` | - |
| 3 Decisions | Opus (night) / owner (day) | every decision and expectation change in **one** list, recorded in STATUS with the file | day: wait; night: use Opus's recommendations unless a hard stop |
| 4 Note fix and build | Sonnet | code, units, "As built" | stop on any failure outside the approved list |
| 5 Test | Haiku or Sonnet | one `node tests/run.mjs --all --jobs 4`, foreground, read `out/tests/summary.txt` | a test failing twice: stop |
| 6 Speed | Sonnet | `node tests/speed.mjs --part P6.n --column P5-P6`, judged row by row against the previous reference | over a share: one free-lever attempt, then stop |
| 7 Code review | Opus | `P6.n_code_review.md` | REWORK or "cannot reasonably fix": stop |
| 8 Fix | Sonnet | findings fixed; rerun only what the runner says is impacted (one run) | - |
| 9 Close | Sonnet | note "As built", STATUS, PROJECT_PLAN row, commit, push, `--make-ref P6.n`, commit, push | - |

Level L parts (P6.0, P6.7): a fresh Sonnet checks the note, then checks the output against the pass criteria and writes
`Pn.m.review.md`. P6.0 has no ROM change; P6.7 has no code change.

**Free levers for a speed overrun** (RUNBOOK 10; one attempt only): direct calls into the shown run bank; mapper shadows
that skip the `OUT`; the float core in the run bank; moving a hot pair together; inlining a shadow check (this fixed
`str-slice` in P5.4). Levers that cost slot-0 bytes need an Opus decision at night (and stay inside the hard stops).

### Speed shares (SETTLED by Opus 2026-12-15: see `docs/parts/P6_first_question.md` Q1 and PLAN 6.1 "P6 shares"; the table below is the superseded proposal)
**PLAN 6.1 sets no P6 shares.** It sets the P5-P6 column limits for P6.7 (loops +8%, float +5%, strings +10%, arrays
+10%, print 0%, compile +25%) and the 2.0 cap per row against `ref-p37`, and nothing per part for P6.0-P6.6. **Not yet
set, so the first question (section 9 step 1) is to settle them.** Proposal for Opus to confirm or change (a design
choice, not approved):
| Part | Rows it may slow | Other run rows | Compile rows | Why |
|---|---|---|---|---|
| P6.0 | 0 | 0 | 0 | no ROM change |
| P6.1 | 0 | 0.1 | 8 (banked source: two remaps a source line, PLAN 1.5) | source is read by the compiler only |
| P6.2 | 0 | 0.1 | 12 (symbols, fix-ups in banks; the PLAN column allows +25%) | compile-time cost |
| P6.3 | loops 4 (`int-for`, `int-goto`, `proc-call`, `proc-fib`: 3-byte jumps) | 0.1 | 3 | PLAN's "+8% (3-byte jumps)" |
| P6.4 | `proc-call`, `proc-fib` 2 (spill check on frame push) | 0.1 | 0 | recursion rows |
| P6.5 | 0 | 0 | 2 | compile only |
| P6.6 | 0 | 0 | 0 | file work |
| P6.7 | 0 | 0 | 0 | check only |
Present rows: every P5 reference shows all run rows faster than P3.7 (-0.09 to -5.65 points), compile rows +1.1 and +1.3
points against P3.7 (`docs/parts/P5.6.md`), so the budget left to P6 is large; the shares above are caps to stop one part
spending it all. `tests/t5/core.mjs` holds the P5 shares in code (P5.5 added its own): the P6 note says whether to add
the P6 shares there (P5.3's note did for P5).

## 5. The parts (PLAN 5.1; PLAN 5.0 levels)

**Hardware-IDE:** no P6 part is an H part (read in PLAN 5.1 and 8). P6.1 uses the DMA copier as it is
(`DMA.md:28,44`, read), and P6.6's warm start relies on banks surviving Reset (`mapper.js:14,41`, read). H2, H3 and H4 are
**not** approved. The ray-engine and hardware `FILL` ideas (`docs/HW_STUDY_RAY_AND_FILL.md`) are a **captured idea, not
approved, not designed**: nothing in P6 depends on them, and they are not started. More than 8 command banks would need
H3: stop.

### P6.0 Window spike (L; PLAN: no ROM budget)
- **Build:** a measurement only. Remaps per compile over the corpus (with the source in banks, two remaps a source line,
  PLAN 1.5), a table, and a go/no-go for P6.2. No ROM change.
- **Accept:** a table and a written go or no-go. **Review:** level L (fresh Sonnet checks note and output); its go/no-go is
  then read by Opus in P6.2's plan review (PLAN 5.0).
- **Speed share:** 0 (none set; section 4). **Needs:** nothing from Hardware-IDE.
- **Carried:** PLAN 11 item 11 (whether one 256-entry map serves both ends of the data and compile spaces; P6.2 confirms).

### P6.1 Source blocks (F; PLAN budget 1K bank 4)
- **Build:** banked source chained in blocks of whole lines; DMA moves the tail inside a block on insert and delete; a full
  block splits; **lines up to 255 characters** (the limit is 127 now); its banks are claims on the memory manager (OD19);
  the first editor claim raises the manager's floor (4, for `FILL`) by the editor's share, and the editor still claims with
  free banks only at the floor.
- **Accept:** 200K of source on a 512K machine; editor cases; the floor with the editor's share; split and merge rules.
- **Review focus:** plan: split and merge rules; code: DMA use.
- **Carried from P5:**
  - **L7 string-literal length check.** The compiler's string literal length is bounded only by the line (127 today) and
    the 8-bit `TOK_LEN` (`exrom_v2_compiler.asm:2696`, read in `P5.4.md` 12b). Once lines can exceed 255, a literal over 255
    needs the check again. The P6.1 note must cover it, with a test (`corpus:lit.str.32` and `manual:app.cerr.ce70` now
    compile; a 256-character literal must still give a compile error).
  - **Insert line and delete line do not end the `RUN` session** (open since P5.2, not blocking): fix it here or record
    why not; **PLAN 1.4 should say the undo copy lives in `F5_TCH`.**
  - `LOAD` accepts a text file with up to 127 characters a line until now (PLAN 4 `NAME.BAS` row: 255 from P6); update the
    expectation and the file-format row.
- **Watch:** bank 4's free space (section 1). If the 1K does not fit, an Opus size review first (night) before any
  other change.

### P6.2 Compile space (F; PLAN budget 1.5K banks 2-3)
- **Build:** symbols, fix-ups and session tables in banks, and the compile stack with them; WIDE ids (4,095 per kind); the
  compile space is the top end of the one logical map (PLAN 1.4).
- **Accept:** 3,000 names; T3c; `manual:app.cerr.ce1` (252 number names) and `manual:app.cerr.ce39` (256 arrays) stop
  giving their errors; a compile-space exhaustion unit (codes 5, 6, 55, 62; the floor keeps the editor usable).
- **Review focus:** plan: reference discipline (and P6.0's go); code: hash.
- **Needs P6.0's go.** If P6.0 says no-go, stop: the design changes (hard stop).
- **Carried:** the compiler's nesting guard (error 66 at 64 bracket levels; `docs/IMPROVEMENTS.md`, 2026-12-13, offered) could
  be raised here; **an owner/Opus decision**, not part of the row. Frames move to 14 B at P6.3-P6.4 (PLAN 1.4).

### P6.3 Code banks (F; PLAN budget 0.5K + slot 0 0.1K)
- **Build:** 3-byte jump and call targets, far jumps, bank-end padding.
- **Accept:** a 64K-bytecode program runs; T3r; **T3c's bytecode compare ends here** (the corpus records Leap's bytecode;
  the compare is retired as a class and only the compile error and line stay).
- **Review focus:** plan: jump encoding; code: bank crossing.
- **Share:** loops only, per PLAN 6.1 "+8% (3-byte jumps)"; see section 4.
- **Watch:** the slot-0 holes are 80 B (section 1) against 0.1K asked: either the 0.1K needs the hole space plus a
  chunk-1 jump, or an Opus size review frees it. The bytecode limit moves from 8,192 B (compile error 55) to memory.

### P6.4 Spill (F; PLAN budget 0.4K)
- **Build:** the control stack spills to banks; a list of every pointer into a frame; its banks are claims on the manager.
- **Accept:** 5,000-deep recursion; error unwind across a spill; `manual:app.verr.ve6` (`CALL r(5000)`) stops giving error 6
  here; `corpus:proc.runaway` still ends in error 6 in bounded time.
- **Decision for the plan review (PLAN 11 item 7):** a cap on the runaway recursion's share of the pool. Under the
  nighttime rules it goes to Opus and its recommendation is used and recorded.
- **Review focus:** plan: the pointer list; code: unwind.
- **Carried:** the recursion maximum 1,276 (P5.4.md 13) is replaced by memory-limited depth; `t2:p42-depth` and
  `t2:p44b-*` pins change by name in the note.

### P6.5 `ELSEIF` (F; PLAN budget 0.2K bank 2)
- **Build:** `ELSEIF` (OD6); compile and run cases.
- **Accept:** compile and run cases, including chains of `ELSEIF`/`ELSE`/`ENDIF`.
- **Review focus:** plan: grammar; code: fix-up chains of `ELSEIF`/`ELSE`/`ENDIF`.
- **Carried:** `t2:p23-registry` and `tools/p23-reserved-cases.json` (the word leaves the reserved list).
- **Requirements (Fable review `P6_owner_items_fable_review.md`, followed by the owner 2026-12-16):** at least 212 block-`IF` levels (evaluate threading the open IF slots through the 3-byte placeholders with one head cell first; about 318 levels); `ELSEIF` arms compiled in a loop (a 500-arm chain compiles and runs); class N ends here; one T2 unit pinning the brackets, IF and FOR maxima. P6.4 review M-3 is the first step if bank 0 changes.

### P6.6 Session file and warm start (F; PLAN budget 1K)
- **Build:** `SAVE ... ALL` (`NAME.LNS`: program text plus a session image (run tables, data-space contents, Array Store)
  with a layout id; PLAN 4); the program offered back after Reset (a source-chain signature, PLAN 1.9 step 4).
- **Accept:** round trip; recovery after Reset.
- **Review focus:** plan: format; code: validation.
- **Needs:** every memory format final (P6.1-P6.4 done). A disk write by the ROM on `c:` is the product's feature; a test
  that writes uses the simulator's card only (hard stop: no host disk write).
- **Requirements (Fable review, followed):** boot stays within 90 frames (owner, 2026-12-16; the note states P6.6's own boot cost, aim 2 frames or less); `LOAD` releases the code chain, compile banks and run data banks at `FP_RESET` in bank 6 (about 12 B; one T2 unit); P6.4 review M-3 at the latest here.
- **Carried:** the string heap pages and `.ARR` format are inside the image; the layout id must cover them
  (`docs/parts/P5.4.md`, `P5.3.md`). The `:delete "c:..."` gap noted in STATUS (Pi test files were removed by `rm`) is a
  separate item, not P6.

### P6.7 Speed check (L)
- `node tests/speed.mjs --part P6.7 --column P5-P6` against PLAN 6.1: loops +8%, float +5%, strings +10%, arrays +10%,
  print 0%, compile +25%; cap rows against `ref-p37`. No code change. A fresh Sonnet checks the note and the output.
  `--make-ref P6.7`.

### Carried items for the whole phase
| Item | From | Where it lands |
|---|---|---|
| L7: literal length check once lines may exceed 255 | `P5.4.md` 12b | P6.1 note |
| Insert line and delete line do not end the `RUN` session; PLAN 1.4 should say the undo copy is in `F5_TCH` | P5.2 | P6.1 (or record why not) |
| PLAN edits still pending (collect, do not apply without the owner or Opus): PLAN 11 items 4 (whole-number display: closed, added in step 2, owner 2026-12-16) and 5 (string heap: done, design B) to close; PLAN 1.4 frame size text (12 B today, 14 B from P6); the 5.1 P5.x budgets against the measured sizes (P5.3 about 2.1K, P5.5 bank 1 1.4K) | P5 notes | the P6.0 doc sweep, or the phase end |
| P5.3 size-reduction offer (about 150-250 B, one shared copier for the `.ARR` code and the array-symbol lookups; `docs/IMPROVEMENTS.md`, 2026-12-14); `LOAD "x" ARRAY print` accepted (keyword name; same file) | P5.3 | if a P6 part needs bank 0 or 6 room, or the P6.7 look; owner/Opus decides |
| `DIM a(FREE()/16)` is run-time error 11 (`FREE()` above 32,767 is a float; `DIM` takes an INT size); write `DIM a(INT(FREE()/16))`; the idea is to let `DIM` accept a whole-number float (`docs/IMPROVEMENTS.md`, 2026-12-15, offered) | P5.5 L3 | P6.x if a part touches `ARR_B_DIM`, or on the owner's pick |
| Offered items in `docs/IMPROVEMENTS.md` (nesting guard, eight float temporaries, `LIST` page-end drop, unused hook cells, boot time) | various | list at the phase end; build only what the owner (or at night Opus) picks |
| The ray engine and hardware `FILL` study (`docs/HW_STUDY_RAY_AND_FILL.md`) | owner, 2026-12-15 | captured idea, not approved, not started |

### Conflicts and gaps found in PLAN (for the owner or Opus; none changes a part by itself)
1. PLAN 6.1 has no P6 shares (section 4).
2. P6.1's "1K bank 4" against a bank 4 whose tail is full (section 1).
3. P6.3's "0.1K slot 0" against 80 B of slot-0 holes (P5.4.md 2).
4. PLAN 1.4's "about 1,097 frames of 14 B" is a P6 estimate; today the pin is 1,276 (12 B frames, P5.4.md 13). PLAN 11 item
   7 (the recursion cap) is for P6.4.
5. PLAN 11 items 4 and 5 are still listed as open; both are settled.
6. PLAN 4 gives 127 characters a line for `LOAD` "until P6 (255 from P6)": P6.1 owns the change.

## 6. Phase end (after P6.7)
1. All `post` memory-safety units for P6.1-P6.4 present and passing (TEST_PLAN, P6 row).
2. Tell the owner the build id and what to type: a program of 200 or more lines with long (over 127 character) lines;
   `LIST`, edit, `RUN`; thousands of names (`DIM` many arrays); a 64K-bytecode program; 5,000-deep recursion; `ELSEIF`
   chains; `SAVE ... ALL`, Reset, and the program offered back; `BREAK` during recursion and in a long compile; `FILL`
   still works.
3. With the owner's yes: copy the three ROM files to Hardware-IDE, run its `tests/leapnext.mjs`, commit there (not
   pushed). Then the card image and the Pi 400 run (RUNBOOK 11.3; the card disk id changes with every write, so run
   `ts2068-write-card --check` first). **Who:** the owner approves the card write for that session; the owner presses F9
   and types; an agent drives the debug tunnel or ssh only when asked.
4. Record what was tried, with the build id; T6 (the owner's typed test) is asked for at the phase end (RUNBOOK 4); it does
   not block P7 (RUNBOOK 11.5). Do not start P7 before P6.7 passes.

## 7. Stop and ask
RUNBOOK section 7, plus: a speed share or cap exceeded after one attempt; a part's byte budget exceeded; the run below the
shim under 893 B; a review verdict of REWORK; a design that no longer matches its approved note; P6.0 giving no-go; a disk
write; any H part. By day these wait for the owner. By night the decision kinds in "Nighttime rules" go to Opus, and the
hard stops there stop the run.

## 8. Lessons from P5
- **Overlapping test runs give false failures.** One run at a time, in the foreground. An agent that ends its turn while a
  run is going leaves a second run to be started by mistake. Stop stale agents once their work is committed.
- **The cap against `ref-p37` binds every P5 and P6 row**, not only the part's share. Read both columns.
- **A free lever can fix a speed overrun** (inlining the slot-shadow check fixed `str-slice`: +3.54 to -1.73 points, at 40 B
  of HOME); try it before asking.
- **Opus finds accuracy margins the builder's sampling missed** (`ASN` 1.039e-9 against 1e-9; the proof became an exhaustive
  run of the hot binades). Ask for a dense or exhaustive proof, not a sample, where a bound is thin.
- **Reviews catch missed notes** (pins, wording, PLAN text). Answer every finding by number in the note.
- **The test lint rejects some method names** (`.peek(`, `.added.memory`), even inside longer expressions.
- **Do not run `sjasmplus` by hand in `src/`.** New symbols go in the allowed list in `tests/t2/p21-layout.mjs`.
- **A change to banks 3-5 can move an instruction onto a fetch-watched address**; retune pads. A T1 unit can count a bank
  fetch as a memory access.
- **Hardware-IDE's `ui-behaviour` test was stale** (it failed before the ROM refresh for a reason that was not the ROM);
  check a Hardware-IDE test failure against its own HEAD before blaming the ROM.
- **The card disk id changes with every write.** Run `ts2068-write-card --check` for the current id; do not trust an id in
  a document.
- **Expectation changes by name:** each note lists the units and screens that change; none removed, weakened or skipped.
- **Class definitions** (S, K, B) are written by the generator (`tools/gen-expected-diffs.mjs`), never by hand.

## 9. Overnight run (owner's order, 2026-12-15: "run with the same nighttime rules")
Sections 1-8 and RUNBOOK 7 apply, with the nighttime rules of section 3. The owner may be away: **never guess a decision
that is not covered there**; record it, take Opus's recommendation, or park it.

**Order**
1. **First question, to Opus** (a direct question or the P6.1 plan review): the **P6 speed shares** (section 4: none set in
   PLAN 6.1), the bank-4 budget for P6.1, and the slot-0 room for P6.3. Record the answers in STATUS with the file, and
   in PLAN 6.1 (a fact edit, not a loosening of a P5-P6 limit).
2. **P6.0** (level L): the spike note, a fresh Sonnet's check, the measurement, the table and the go/no-go; no ROM change.
   Commit, push the document. A no-go stops the run.
3. **P6.1**: note -> Opus plan review -> decisions (Opus) -> build -> one full run -> speed -> Opus code review -> fixes ->
   commit and push -> `--make-ref P6.1`, commit and push.
4. The same for **P6.2** (after reading P6.0's go and P6.1's "As built"), then **P6.3, P6.4, P6.5, P6.6**, in order, until a
   stop. A note for the next part may be written (and its Opus plan review run) while the current part builds, citing names
   and interfaces and re-checked against the current part's "As built" (RUNBOOK 4 speed-up 3); it never runs the build or
   the tests.
5. **P6.7** (level L) when P6.6 is committed. Then stop at the phase end (section 6). **Do not** write the card, visit
   the Pi, start P7, or change Hardware-IDE.

**Stop the run and wait:** the hard stops of section 3 (a test failing twice; a baseline mismatch; REWORK or "cannot
reasonably fix"; a share or cap over after one free-lever attempt; a HOME or other byte budget exceeded or 893 B
breached; `~/2068-Leap`; Hardware-IDE; a disk write). A part stopped half-built stays uncommitted on `main`, with STATUS
saying exactly what fails; nothing else is built on it. Parts that do not depend on it may still have notes written.

**Hard limits**
- Push only committed, passing parts and documents to `main`. No force push. Nothing in Hardware-IDE, no Pi, no card.
- Models as section 3; finished agents are stopped once their report is in (by id, only ones this session started).
- One full `--all --jobs 4` per change, one at a time, in the foreground, no reruns of unchanged code. A run killed for low
  memory: restart once, fewer jobs.
- No test removed, weakened or skipped; no speed share, cap or HOME minimum changed except by the first question's recorded
  answer; `.claude/`, `out/`, `vendor/` and `examples/` are never committed.

**At every stop, and at the end of the night:** STATUS "START HERE" with what was done, the build id, the commits, the Opus
decisions taken (with files), and the owner's questions first, each with a recommendation; update `docs/PROJECT_PLAN.md`.
