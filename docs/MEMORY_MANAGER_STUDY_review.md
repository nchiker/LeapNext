# Review: `docs/MEMORY_MANAGER_STUDY.md` (PLAN-level design study)

**Verdict: APPROVE WITH CHANGES.** 0 critical, 3 high, 5 medium, 7 low.
The direction is right: design A (P5.1's allocator owns the bank pool), with B (string heap) deferred behind a measurement, and nothing built before P5. But four things need fixing before the owner reads the study:
- Design C is described wrongly. Leap V2.1.2 already has the run-time arena, so most of C costs nothing.
- The D1 analysis is out of date.
- The list of what must still give an error is wrong for one case and leaves out the compile cases.
- A's cost and its gains are both overstated.

Reviewer: Opus. Read-only on `~/2068-Leap` and `~/Projects/2068-Hardware-IDE`. Nothing was built, run or simulated. The live tree was read, not changed. Nothing was committed.

**Marks.**
- **[R file:line]**: read in source or a document in this review.
- **[D doc]**: taken from a document and not re-checked.
- **[M]**: counted in this review from recorded data (`out/baseline/*.json`, `docs/SPEED.md`).
- **[E]**: my estimate from Z80 timing tables and the source I read. Not assembled.
- **[G]**: a design choice.

---

## 1. Findings

### High

**H1. Design C is described wrongly: Leap V2.1.2 already runs it.**
- *Evidence.*
  - Leap carves exact-size run tables from the top of the pool at `RUN`, and keeps their bases in RAM [R `src/rom/exrom_v2_vm_core.asm:756-866` `VM_CARVE_TABLES`; `src/include/v2_layout.inc:91-96` `RT_*_PTR`].
  - It has one tagged control stack. The stack grows down from the tables and checks one limit cell, `ld hl,(ARRAYS_END)` in `VM_CS_ALLOC` [R vm_core:1173-1207]. On exhaustion it gives error 6.
  - `VM_SYM_ADDR` already loads its base with `ld de,(RT_SYMTAB_PTR)` and has no tier compare [R vm_core:1078-1087]. So R10_7's "-4 T" is **already in Leap's baseline**: LeapNext gains 0 T from it.
- *What the study gets wrong.*
  - Study section 4C says "hot-path change: all variable accesses". That is false.
  - It says C needs B ("B plus"). It does not.
  - It says C is "the one design that changes P4.2". In fact it is PLAN 1.4's fixed 11K/4K split that would change Leap's code: it removes a mechanism Leap has today.
- *A risk the study missed.* Until P5.4, the string records are Leap's 32 B. Leap's maximum of 251 strings needs 32 x 255 = 8,160 B of `STRTAB` alone, which is more than PLAN's 4K table box [E, R vm_core:394,764].
  - No corpus case stresses run-table capacity. The largest cases are `ce1`, `ce39` and `ce60`, which stop at compile time [M]. So T3r would not catch this.
- *Fix.*
  - Make decision 1's default "keep Leap's carve over one 15K region `$A000-$DBFF`". Tables are carved from the top. The stack grows down to a floor cell; this is a change to one operand in `VM_CS_ALLOC` [G].
  - Depth with an empty program is about 15,360 / 14 = 1,097 frames, which is at least 739 [E].
  - Separate C from B, and delete the "-4 T" claim.
  - Add a P4.2 unit that runs Leap's Appendix D maxima: about 170 strings and 251 numbers [R LP `07_appendices.md:310-313`].
  - A fixed box could save about 10 T an access (`ld de,nn` instead of `ld de,(nn)`) [E], but only by rewriting accessors that work today. That is not worth it.

**H2. D1 is out of date, and "a manager study cannot answer it" is wrong.**
- *Already found.* `P3.6_plan_review.md` finding H1 already showed that `$E800-$EAFF` lies in PLAN 1.4's string temporaries (`$E400-$EBFF`). Every 1K-aligned 768-byte home in P4's map collides with something. The live tree now asserts that `ATTR_ADDR & $3FF` is 0 [R `git diff src/include/hardware.inc`].
- *New fact.* Leap's string-temporary count is the constant 4 [R vm_core:394 `STRTAB_TEMP_COUNT equ 4`]. It is not "sized per program, up to 8", which is what PLAN 1.4 (line 221) attributes to Leap. With temporaries capped at 5 (`$E400-$E7FF` plus `$EB00`), the copy stays at `$E800`, and LeapNext still has more temporaries than Leap.
- *Second gain.* `F5_TCH` (384 B) is in fixed RAM only because FILL's write-back wrote the copy under slot 2 [R `P3.5.md:21`]. Under option B, those touched-cell bits can move into FILL's stack bank [G]. That frees 384 B of slot 7.
- *The manager does not change D1.*
- *Fix.* Replace section 5's D1 text with these facts. Offer the owner (b2) "string temporaries at most 5" as the default, and (b1) "machine stack 2K to 1.25K" as the fallback (`P3.6_plan_review.md:114`).

**H3. The list of what must still give an error is wrong and incomplete.**
- *Run errors (T3r).* The baseline has 11 cases ending in error 64 and 2 ending in error 6 [M `t3r.json`]. Those counts are right. But:
  - `manual:app.verr.ve6` is `CALL r(5000)` [M `cases.json`]. P6.4's own acceptance test is "5,000-deep recursion" (PLAN 547), so this case **stops giving error 6 at P6.4**. Only `corpus:proc.runaway` must keep error 6, and in bounded time.
  - All 11 error-64 cases fit in 512K. The largest is `DIM a(32767)`, about 164K [E]. `manual:ve64` (`DIM a(5000)`) may already fit in P4.3's 16K pool [E].
  - So after P5.2 and P5.4, **no T3r case tests out-of-memory at all**.
- *Compile errors (T3c), which the study missed.*
  - `corpus:lit.str.32` and `manual:app.cerr.ce70` (a 32-character string constant) stop giving their error at P5.4.
  - `manual:app.cerr.ce1` (252 number names) and `manual:app.cerr.ce39` (256 arrays) stop giving theirs at P6.2 (WIDE ids).
  - `manual:app.cerr.ce61`, `corpus:lex.ident.32` (names over 31 characters) and `manual:app.cerr.ce60` (300 nested `IF`s) must keep giving theirs [M `t3c.json`].
  - Codes 5, 6, 55 and 62 (out of compile memory) have no case today.
- *Fix.*
  - Give a table of each flipping case and the part where it flips.
  - Add T2 units for out-of-memory, for example `DIM a(32767,32767)` giving error 64 with the program kept. That keeps the intent of OD17's `post` checks, which become success checks once the error goes.
  - Add a compile-space exhaustion unit (P6.2).
  - Correct "first nine" and "9 dimension cases": there are 10 corpus cases and 1 manual case.

### Medium

**M1. A's slot-7 cost (16-470 B) is overstated, and decision 2 need not be the owner's.**
- *No owner table is needed.* Each client's own map or chain already records which banks it holds: the data map, the compile map, the source and code links, FILL's claim cells. "Free lifetime X" is then a walk of that client's map [G]. No 224-byte owner table is needed.
- *A second map is needed* (finding 1 is right). The compile space and the data space are live at the same time:
  - session compiles run against the program's symbols after `RUN` [R v2_layout.inc:124-127 `SESS_VALID`];
  - `SAVE`/`LOAD ARRAY` read the array names after `RUN` [R LP R10_7:643].
- *But one 256-entry map can serve both*, used from both ends: data logical banks count up from 0, and the compile space counts down from 255. This works because there are at most 224 physical banks [G]. Code banks and source blocks can use physical numbers, because banks never move.
- *Result.* Slot 7 costs about 16-32 B [E].
- *Fix.* Section 4A and decision 2 become a P4.2/P5.1 design rule, not an owner question.

**M2. A's gains are overstated.**
- *FILL's 32K stays held.* Under O1 (FILL in all modes, "no new error"), the reserve floor must keep 4 banks for FILL. So `DIM` still cannot use those 32K.
- *The "reservations" A is said to recover are not recovered by A.* The study's V2-reasons table lists FILL's 32K, the 256-byte string records, the temporaries and the 11K stack. A recovers none of them. Their fates are: kept, B, B, and H1's carve.
- *A's real gains are:*
  - one owner of "out of memory";
  - statement-time sharing of the floor (FILL, `LOAD` buffers, the editor);
  - no fixed bank numbers;
  - one place for P6's clients to get banks.
- *An owner decision is involved.* Making FILL's banks a claim replaces O1's recorded "fixed high bank" (P3.5.md:7).
- *Fix.* Say all of this, and put O1's replacement in the owner list.

**M3. The lifetimes do not match Leap.**
- In Leap, arrays and session variables end at any edit, `LOAD` or `NEW` [R v2_layout.inc:126]. The Array Store lives until `NEW` [R v2_layout.inc:113-117].
- The study files the Array Store under "program", together with arrays, and calls decision 6 open. It is not open: Leap has answered it.
- The data space therefore holds two lifetimes. P5.3 must place the store so that it can grow without moving the run arrays, for example in its own logical range [G].
- *Fix.* Drop decision 6 from the owner list. Add a PLAN 1.5 edit "as Leap".

**M4. Some limits are in the wrong class, and some are missing.**
- *Classed as Leap compatibility, but really LeapNext design or format choices:*
  - row 22, strings of 255 (a one-byte length; Leap's limit is 31);
  - row 29, lines of 255;
  - row 15, 4,095 ids;
  - row 30, 65,535 lines.

  These are exactly the "hard limits" the owner asked about, so this class hides them from the owner.
- *Missing:*
  - 4 array dimensions (descriptor format, PLAN 258);
  - user file handles: 3, not 4 (P2.5 reserves handle 3; `PLAN_EDITS_PROPOSED` entry 32, DECIDE);
  - an `INPUT` of a number: 20 characters [R `07_appendices.md:308`];
  - error 2 when operand nesting runs out (row 45);
  - chip sprites (64) and shapes (256) [R HW `SCLD2_REGISTERS.md:229,304`];
  - text screen 64x48;
  - file names 8.3;
  - the machine stack is shared with compile nesting (rows 19 and 33).
- *Wrong after D1 option B:* row 37 says `F5_TCH` "stays (needed in slot 7)". That is no longer true (H2).
- *Fix.* Reclass these rows, add the missing ones and redo the counts.

**M5. The P5.0 spike is the wrong shape.**
- Neither A nor H1's carve changes a hot path.
- `MAP_DATA` does not exist before P5.1, so a P5.0 spike would measure a mock.
- *Context (estimates):*
  - `arr-num` costs about 3,900 T per array access [E: 37,770,216 ticks / 8 / 1,206 accesses, SPEED.md:30].
  - A `MAP_DATA` hit costs about 45 T including the `CALL` (about +1.2%). A miss on the window pair costs about 160 T (about +4%). The budget for P5-P6 is +10% [E; `LN_SCRMAP` body 36 T, R `ln_scr.asm`].
  - B's allocation costs about 100-150 T a time, about +1% on `str-concat` (about 14,900 T an iteration) [E].
- *Fix.*
  - Measure the cost of a `MAP_DATA` hit and miss, and of a claim, in P5.1's own T1 tests.
  - Put B's go/no-go spike before P5.4 (level L, read in P5.4's plan review).

### Low

- **L1.** The gate costs 419 T on top of a plain call; a whole far call is 456 T [D P2.2.md:116]. A claim plus a release adds about 0.9K T to a FILL that already costs at least 2.4M T [E].
- **L2.** Slot-0 room 2 has 468 B free after P3.5, not 483 B. It is also the room proposed for P3.4's 190-byte fast paths. P3.6's +57 B are in padded holes [D P3.6.md:62].
- **L3.** Warm start: the bitmap is in fixed RAM, which is zeroed at cold start (PLAN 1.9 step 3). The source chain must be marked as owned before the first claim is made.
- **L4.** B's compaction would also have to walk PROC frames once P12.5 adds string locals.
- **L5.** "192 B free" describes P3's map. In P4's map, the 768-byte spare (PLAN 224) is already taken by P3's cells, so that map is oversubscribed before any manager is added. P4.1's census must show this.
- **L6.** Minor slips:
  - section 2 quotes PLAN 537 only in part (it already allows "a statement-time allocation");
  - a cap on runaway recursion is a decision for P6.4, not for before P4.1.
- **L7.** "Where the extra logical maps are budgeted" is **not answered in PLAN**. PLAN 1.4 (line 220) budgets one 256-byte map. PLAN 1.5 (lines 256 and 262) needs a compile-space map and a code-bank index. M1 closes this gap.

**Checked and right** [R]:
- rows 5, 11, 14, 16-23, 27, 28, 32, 33, 35-37, 40, 43 against PLAN, `P3.5.md` and LP Appendix D;
- R10_7:14-22, 53-68, 258-275, 608-630, the 15.4 table, and R10_8:11 and section 7 are quoted correctly;
- the reason "ROM bytes and the 64K address space no longer apply" holds;
- "no relocation, and hot paths through the mapper only" is a real rule (R4, G9).

**FPGA and Pi 400.** A is neutral: it uses the same registers and software tables. Not tried on a Pi 400.

## 2. Corrected recommendation

1. **A becomes the definition of P5.1, in a cheaper form:**
   - no owner table;
   - one 256-entry map used from both ends;
   - statement-time claims;
   - a floor of 4 banks (O1);
   - claim everything, then commit;
   - an R6 release step;
   - a T1 check that rebuilding the bitmap from the clients' maps gives the live bitmap.
2. **P4.2 keeps Leap's carve over one 15K region (H1)**, and reserves at most 32 B of slot 7 for the manager.
3. **D1:** keep `$E800` in P3, as built (reversible). In P4, cap string temporaries at 5, and move `F5_TCH` into FILL's stack bank.
4. **B:** deferred. Its spike comes before P5.4.
5. **Leap compatibility:** the per-part table of flipping cases, and the out-of-memory units (H3).
6. **P3.7** is unaffected. The study changes no code. P3.7 already expects the contention change at `$E800`.

| Option | Pros | Cons |
|---|---|---|
| 0: PLAN as written | Smallest P5.1 | No owner of "out of memory"; `DIM` can starve the editor; the fixed 11K/4K split removes Leap's carve (H1) |
| A (as corrected) | No hot-path change; one exhaustion policy; P6's clients ask in one place; about 16-32 B of slot 7 [E] | FILL's 32K stays held under O1; P5.1 grows (a level-F part under everything after it) |
| B: string heap | Strings take their length, not 256 B; temporaries can leave fixed RAM | Fragmentation and compaction; slot-0 bytes (150-250 B [G]); P5.4 gets riskier |
| C (carve only, Leap's code) | Zero hot-path cost; existing tested code; the tables and the stack share 15K | A Leap-format capacity test is needed in P4.2; the floor cell replaces `ARRAYS_END` |

## 3. Owner decisions before P4.1 (RUNBOOK 7)

| # | Decision | Recommended | Pros | Cons |
|---|---|---|---|---|
| a | Run-time region: one 15K carve, or fixed 11K + 4K | one carve | Leap's code; no Leap regression in P4 | The test burden moves to P4.2 |
| b | D1's home in P4 | temporaries at most 5 | No Leap regression (Leap has 4) | P5.4 has fewer temporaries than PLAN's 8. Fallback (b1): a 1.25K machine stack, to be measured |
| c | Minimum RAM / refusal threshold (entry 17a/b) | refuse below 64 banks (512K) | Matches O5; one fewer test machine | 128K machines stop booting |
| d | Adopt the manager (OD19): A as P5.1, B deferred; FILL as a claim, replacing O1's fixed bank; FILL keeps "never errors" (floor of 4) | yes | Meets the owner's direction | FILL's 32K still held |

Can wait until later: strings over 255 (B, before P5.4), and a cap on runaway recursion (P6.4).

## 4. PLAN edits that follow (list only)

- **0.2:** OD19.
- **1.4:**
  - the 15K carve;
  - the 768-byte copy at `$E800`;
  - string temporaries at most 5;
  - the manager's cells;
  - one map used from both ends;
  - `F5_TCH` moved out of fixed RAM.
- **1.5:**
  - the lifetimes, as Leap has them;
  - the code-bank index is a physical bank number.
- **1.6:** the manager's entry points.
- **1.8 R6:** release statement-time claims.
- **1.9:** the refusal threshold, and the order of rebuilding on a warm start.
- **3.1:** the FILL row.
- **3.3:** class the 255 limits, 4 dimensions, 4,095 ids and the handles as design choices; add the rows for errors 2, 6 and 64.
- **5.1:**
  - P4.2: the carve, plus the unit for Leap's maxima;
  - P4.3: P5.1 adopts the fixed banks;
  - P5.1: rewrite the row;
  - P5.2 and P5.4: the out-of-memory units;
  - P5.4: the spike for B before it;
  - P6.2: diffs for `ce1` and `ce39`;
  - P6.4: a diff for `ve6`, plus a test that runaway recursion stops.
- **7.2:** the `expected_diffs.json` classes.
- **10 and 11:** the open items.

## 5. Could not verify

- Leap's system-variable size inside `$E000-$E3FF`. P4.1's census will give it.
- The real cost of `MAP_DATA`. It is not built.
- Whether PLAN means the run tables to stay in the pool during P4.3. PLAN is ambiguous.
- The machine-stack depth needed for (b1).
- User programs outside the corpus that rely on Leap's error 64.
- The Pi 400: not tried.
