# Proposed edits to PLAN.md and TEST_PLAN.md: the memory manager (OD19), 2026-12-11

Purpose: the PLAN and TEST_PLAN edits that follow from the owner's decisions of 2026-12-11 on `docs/MEMORY_MANAGER_STUDY.md`
and its Opus review `docs/MEMORY_MANAGER_STUDY_review.md` (APPROVE WITH CHANGES: 3 high, 5 medium, 7 low). **Nothing in
this file has been applied.** PLAN.md, TEST_PLAN.md, STATUS.md and every other file are unchanged. Drafted by a Sonnet doc
drafter; read-only on the project, `~/2068-Leap` and `~/Projects/2068-Hardware-IDE`; no build, no test run.

**The owner's decisions (asked and answered, 2026-12-11):**
1. **OD19.** Design A of the study is the definition of P5.1: one owner of the non-fixed bank pool; an owner and a lifetime
   per claim; a reserve floor; statement-time claims. FILL's four fixed banks `$18`-2..-5 become a claim, released on error
   or BREAK. This replaces the fixed-bank wording of O1 and O5 (`docs/parts/P3.5.md:7-11`).
2. The run-time region in P4.2 stays **Leap's one 15K carve** (review H1). Design C (a new run-time arena) is not adopted.
   Design B (the sub-bank string heap) is **deferred**; its go/no-go spike comes before P5.4.
3. D1 donor: the 768 B attribute copy at `$E800` is paid for by capping string temporaries at **5** (Leap uses a fixed 4).
   PLAN's 8 becomes 5. FILL's 384 B touched-cell table (`F5_TCH`) may leave fixed RAM.
4. Refusal: below 512K RAM, LeapNext **refuses to boot with a message**.

Already applied in PLAN (not repeated here): 512K minimum (O5), FILL in all modes (O1), far-call ceiling at SPEED 1 only.

**Status words:**
- **owner decision 2026-12-11 (OD19)**: the principle is decided; the exact wording is the drafter's.
- **needs owner decision**: a point the decisions above do not settle (marked in the entry).

**Marks:** [R file:line] read by me in the file named. [D doc] taken from a document, not re-checked. [G] design choice.
[E] the review's estimate, not assembled. `could not verify` = I did not find it.

**Line numbers:** PLAN.md and TEST_PLAN.md as they are now. **A conflict was found:** the brief says PLAN 1.4, 1.6 and the
P4.x, P5.x rows already carry applied edits; the text I read in PLAN.md today is still the pre-applied text (11K/4K split,
"up to 8" temporaries, P4.3 "fixed banks", P5.1 "reserves ... or makes the reservation a statement-time allocation"). The
"Current" quotes below are what PLAN.md says now. If a later edit has landed, re-quote before applying (How to apply, step 1).

Entries run in PLAN order, then TEST_PLAN, then items for the owner. 23 entries.

---

## Part A. PLAN.md

### Section 0

**1. PLAN 0.1, line 34 (names table)**
- Current: `| OD1-OD18 | owner decisions | 0.2 |`
- Proposed: `| OD1-OD19 | owner decisions | 0.2 |`
- Reason: OD19 is new (entry 2).
- Evidence: PLAN.md:34.
- Status: owner decision 2026-12-11 (OD19).
- **Tick: applied 2026-12-11.**

**2. PLAN 0.2, after line 60 (OD18): add OD19; also the heading "(all 2026-12-10)" (line 40)**
- Current (heading): `## 0.2 Owner decisions (all 2026-12-10)`
- Proposed (heading): `## 0.2 Owner decisions (OD1-OD18 on 2026-12-10, OD19 on 2026-12-11)`
- Proposed (new row):
  `| OD19 | **Memory manager** (`docs/MEMORY_MANAGER_STUDY.md`, design A; owner, 2026-12-11): P5.1 is **one owner of the non-fixed bank pool**, with an owner and a lifetime for every claim, a reserve floor, and statement-time claims. FILL's four scratch banks become a claim, released on error and `BREAK`; this replaces the fixed banks `$18`-2..-5 of O1 and O5. P4.2 keeps **Leap's one 15K carve** for the run tables and the control stack (no run-time arena). The sub-bank string heap is **deferred**; its spike comes before P5.4. P4 caps string temporaries at **5** (Leap's fixed count is 4) so the 768 B attribute copy fits at `$E800`; FILL's touched-cell table may leave fixed RAM. **Below 512K LeapNext refuses to boot, with a message** |`
- Reason: records the four answers in PLAN's decision list, as OD1-OD18 are.
- Evidence: the owner's answers of 2026-12-11 (this session); study section 8-9; review section 2-3.
- Status: owner decision 2026-12-11 (OD19). If the owner prefers one row per answer, split into OD19 (manager, carve, B deferred), OD20 (D1 donor) and OD21 (refusal); then entry 1 reads OD1-OD21.
- **Tick: applied 2026-12-11.**

### Section 1.4 Memory-slot map

**3. PLAN 1.4, table rows for slots 5-6 (lines 221-222): one 15K run-time region (Leap's carve)**
- Current:
  `| 5-6 | `$A000-$CBFF` | **control stack, 11K** (`FOR`/`PROC` frames; the compile stack while compiling) | stock | never |`
  `| 6 | `$CC00-$DBFF` | run-time tables, 4K: numbers 5 B each; string and array locators 3 B each | stock | never |`
- Proposed (one row in place of both):
  `| 5-6 | `$A000-$DBFF` | **run-time region, 15K, carved as Leap carves it**: at `RUN` the run tables (numbers 5 B each; string and array locators 3 B each) are cut at their exact size from the top, and the control stack (`FOR`/`PROC` frames; the compile stack while compiling) grows down to one limit cell | stock | never |`
- Reason: owner decision 2: Leap already carves exact-size run tables from the top of the pool and checks one limit cell in `VM_CS_ALLOC` [D review H1; the review read `src/rom/exrom_v2_vm_core.asm:756-866, 1173-1207` and `src/include/v2_layout.inc:91-96`; I did not re-read them]. PLAN's fixed 11K/4K split would remove a mechanism Leap has today.
- Evidence: review H1 (depth with an empty program about 15,360 / 14 = 1,097 frames, at least 739 [E]).
- Status: owner decision 2026-12-11 (OD19), decision 2. Whether the row is one or two lines in PLAN's table is the owner's taste.
- **Tick: applied 2026-12-11.**

**4. PLAN 1.4, "Recursion depth" and "Names" paragraphs (lines 236-248)**
- Current: `- The 11K control stack holds about **804** frames of 14 B (Leap's 12 B frame plus 3-byte code addresses from P6).` and `**Names (run tables, 4K):**` / `- WIDE ids raise the id limit to 4,095 per kind. The total is bounded by the 4K table: about 800 numbers, or 1,365` / `  strings or arrays.`
- Proposed: `- The control stack shares the 15K run-time region with the run tables. With an empty program it holds about 1,097 frames of 14 B [E review H1]; every added name takes table room from it. The 739 rule above still holds, and P4.2 measures it.` and `**Names (run-time region, 15K shared with the control stack):**` / `- ... The total is bounded by the region: with the stack at its 739-frame minimum (about 10.4K) about 4.9K is left for tables, which is about 980 numbers or 1,640 strings or arrays [G, my arithmetic: 15,360 - 739 x 14 = 5,014 B; /5 and /3].`
- Reason: the 804 and 4K figures belong to the 11K/4K split (entry 3). The arithmetic is mine; P4.2 replaces it with a measurement.
- Evidence: PLAN.md:236-248; review H1.
- Status: owner decision 2026-12-11 (OD19) for the carve; the figures are [G] and could not be verified before P4.2.
- **Tick: applied 2026-12-11 (figures: 1,097 frames; tables about 5.0K = about 1,000 numbers or 1,670 strings/arrays: the entry's 980/1,640 did not match its own arithmetic 15,360 - 739 x 14 = 5,014).**

**5. PLAN 1.4, slot-7 rows (lines 226-231): string temporaries at 5, the attribute copy, the manager's cells**
- Current:
  `| 7 | `$E000-$E3FF` | system variables, ISR state, bank and window shadows, allocator bitmap (28 B), data-space map (256 B), array descriptor cache (8 x 16 B) | stock | never |`
  `| 7 | `$E400-$EBFF` | string temporaries: up to 8 x 256 B, the count fixed per program as Leap sizes its temps [R LP v2_layout.inc:98] | stock | never |`
- Proposed:
  `| 7 | `$E000-$E3FF` | system variables, ISR state, bank and window shadows, allocator bitmap (28 B), **one 256-entry logical map** (data space counts up from 0, compile space down from 255; there are at most 224 physical banks), the manager's claim cells and floor (about 16-32 B [E]), array descriptor cache (8 x 16 B) | stock | never |`
  `| 7 | `$E400-$E7FF` | string temporaries 1-4 (4 x 256 B) | stock | never |`
  `| 7 | `$E800-$EAFF` | the text driver's **768 B attribute copy** (`ATTR_ADDR`, 1K-aligned: the code ANDs the address with 3; `hardware.inc` ASSERTs it) | stock | never |`
  `| 7 | `$EB00-$EBFF` | string temporary 5 | stock | never |`
- Reason: owner decision 3. PLAN attributes "count fixed per program" to Leap; the review read `STRTAB_TEMP_COUNT equ 4` in Leap's `vm_core:394` (a constant, not sized per program) [D review H2]. With 5 temporaries LeapNext still has more than Leap's 4. The one-map-from-both-ends rule and the 16-32 B figure are the review's cheaper form of A (review M1, section 2 item 1) [E, not assembled]; no 224-byte owner table is needed because each client's own map records its banks.
- Evidence: `src/include/hardware.inc:70-71` [R: `ATTR_ADDR EQU $E800` and the ASSERT]; `docs/parts/P3.6.md:12, 94, 96` (D1, b2); review H2 and M1.
- Status: owner decision 2026-12-11 (OD19), decisions 1 and 3. The table-row split is the drafter's wording.
- **Tick: applied 2026-12-11 (4 temporaries, not 5, and no string temporary 5 row: `$EB00-$EBFF` listed as spare [G]; owner choice).**

**6. PLAN 1.4, spare row and the slot-7 note: `F5_TCH` and the oversubscribed spare**
- Current: `| 7 | `$F500-$F7FF` | spare 768 B | stock | never |`
- Proposed: `| 7 | `$F500-$F7FF` | P3's cells (text driver, keys, pixels, FILL; `F5_TCH` 384 B at `$F5C0-$F73F`), then spare. P4.1's census lists what is left | stock | never |` and add after the table's first note: `FILL's touched-cell table (`F5_TCH`, 384 B) is in fixed RAM only because the write-back wrote the attribute copy under slot 2 (P3.5); with the copy at `$E800` it may move into FILL's stack bank and leave fixed RAM. Which part moves it is not assigned.`
- Reason: the review (L5) found the 768 B spare is already taken by P3's cells, so P4's map is oversubscribed before the manager's cells are added. `F5_TCH` leaving is owner decision 3.
- Evidence: `docs/parts/P3.5.md:21` [R]; review H2 and L5. PLAN 1.4's own note already says P3.3 and P3.5 added cells whose addresses are not listed.
- Status: owner decision 2026-12-11 (OD19) for "may leave"; **needs owner decision** for which part moves it (see entry 13, and "Items for the owner" item 3).
- **Tick: applied 2026-12-11 ("may leave" only; which part moves it stays unassigned).**

### Section 1.5 and 1.6

**7. PLAN 1.5, after the "Scalar strings" row (line 262): lifetimes**
- Current: (no text on lifetimes; PLAN 5.1 P5.3 says only "the store survives `RUN`")
- Proposed (new paragraph):
  `**Lifetimes and claims (OD19).** Every claim has an owner and a lifetime, as Leap has them [R LP v2_layout.inc:113-127, via review M3]:`
  `- **statement**: FILL scratch, `LOAD` buffers; released on the statement's end, on an error and on `BREAK` (R6);`
  `- **program**: data-space arrays and session variables, until any edit, `LOAD` or `NEW`; the compile space (symbols, fix-ups) lives with the program text;`
  `- **until `NEW`**: the Array Store (it survives `RUN` and edits), source blocks, code banks.`
  `The Array Store sits in its own logical range of the data space so it can grow without moving the run arrays. A code-bank index is a physical bank number (banks never move).`
- Reason: the review (M3) found Leap has already answered the study's decision 6; the store's lifetime differs from the arrays'. The statement lifetime is the new one.
- Evidence: review M3 [D; the review read `v2_layout.inc:113-117, 124-127`]. "Own logical range" is the review's example, [G].
- Status: owner decision 2026-12-11 (OD19) for lifetimes-as-Leap. The paragraph is the drafter's wording. I did not re-read `v2_layout.inc`.
- **Tick: applied 2026-12-11.**

**8. PLAN 1.6, "Mappers (all in slot 0)" list (lines 288-296): the manager's entry points**
- Current: `- **Mappers (all in slot 0):**` ... `  - `MAP_CSPACE L`: the compile-space pair;` ... `  - Each mapper skips the `OUT` when its shadow already matches.`
- Proposed: change `MAP_CSPACE L` to `MAP_CSPACE L`: the compile-space pair (logical bank counted down from the top of the one 256-entry map)` and add after the list:
  `- **The manager's entry points** (claim a bank for an owner and lifetime; release one; release a whole lifetime; free count above the floor) are in bank 0 behind the gate, because claims happen at statement time or when a client grows by a bank. A slot-0 fast path is built only if P5.1's T1 measurement of a claim shows a need (the review's estimate is 0-120 B of slot 0 [E]). Names and registers are set by P5.1's note.`
- Reason: PLAN 1.6 names the mappers but not who hands out banks. A claim costs one far call (419 T [M, PLAN 1.6]); the 100-far-call ceiling is not at risk [D review L1, study section 4A].
- Evidence: study section 4A; review L1, M5.
- Status: owner decision 2026-12-11 (OD19). The names are not invented: they are left to P5.1's note.
- **Tick: applied 2026-12-11.**

**9. PLAN 1.8, rule R6 (line 321): release statement claims**
- Current: `... DMA STOP; AY 2 silent; `$08` back to the user's speed; handles opened by the failing statement DISCARDed [R STORAGE.md:49]. ...`
- Proposed: insert after `handles opened by the failing statement DISCARDed`: `; statement-lifetime bank claims released (FILL's scratch; added to `GATE_ERR` by P5.1, as each later step is added by the part that creates what it undoes)`.
- Reason: FILL's banks become a claim (OD19); a claim not released on an error or `BREAK` would leak banks. R6 already says each later step is added by the part that creates what it undoes.
- Evidence: study section 3 "Error path" and section 9 item 5.
- Status: owner decision 2026-12-11 (OD19). The release must come after the chip steps that depend on slots 2-3 being stock again [G]: order is for P5.1's note to fix.
- **Tick: applied 2026-12-11.**

### Section 1.9 Refusal rule

**10. PLAN 1.9, cold start step 2 and step 3, and the warm-start line (lines 336-343); also the refusal screen (lines 355-357)**
- Current: `   - `$18` >= 16 banks;` / `3. Fixed RAM is zeroed; the allocator and maps are built.` / `**Fallback:** none (OD14). The **refusal screen** ... It lists what is missing, then the machine` / `halts.`
- Proposed: `   - `$18` >= 64 banks (512K, 8K a bank; OD19). Below that the refusal screen says how much RAM was found and that 512K is needed, then the machine halts;` and `3. Fixed RAM is zeroed; the allocator, the logical map and the manager's cells are built; the source chain (warm start) and the shim's copy bank are marked owned **before the first claim**.`
- Reason: owner decision 4. 512K = 64 banks of 8,192 bytes [R vendor/hw-core/core/config.js:33 `'plus-512k': 512`; BANK_SIZE 8,192 per PLAN 1.4]. The ordering rule is the review's L3: the bitmap is in fixed RAM and is zeroed at cold start, so the chain must be marked owned first.
- Evidence: review L3; `docs/parts/P3.5.md:19` (FILL refuses below 8 banks with error 64: this guard is then unreachable on a machine that booted, and may stay as a defence).
- Status: owner decision 2026-12-11 (OD19). **Conflict, not resolved here:** PLAN 1.9 is scoped "Cold start (from P4)", so until P4 the shim does not refuse a 128K machine (PLAN_EDITS_PROPOSED entry 2: P2-P3 checks only `$35`). Whether the 512K check is also added to the P2-P3 shim: could not verify, **needs owner decision** (one comparison of `$18`; I did not look at the shim's spare bytes). Supersedes PLAN_EDITS_PROPOSED entry 17(a).
- **Tick: applied 2026-12-11 (cold-start check only; the P2-P3 shim question stays open).**

**11. PLAN 8, H1 row "needs" rule (line 745): an HW rule, not changed here**
- Current: `a "needs" rule like `withCommandNeeds` (SCLD 2, at least 128K) [R main.js:484-492]`
- Proposed: no edit. Add to H1's note when H1 starts: the HW lab's own "needs" rule may stay at 128K; LeapNext's boot check (entry 10) refuses a smaller machine itself.
- Reason: this is HW's rule and H1 is the only approved HW change; PLAN_EDITS_PROPOSED entry 17(c) left it to H1's note.
- Evidence: PLAN.md:745; PLAN_EDITS_PROPOSED entry 17(c).
- Status: needs owner decision (is a 128K lab choice shown at all). Recorded here so it is not lost.
- **Tick: skipped: the entry proposes no PLAN edit (HW's rule; H1's note).**

### Section 3

**12. PLAN 3.1, FILL row (line 405)**
- Current: `... `FILL` works in all modes (O1), scratch in four fixed high banks [D P3.5.md:124, 60] |`
- Proposed: `... `FILL` works in all modes (O1). Its scratch is four banks `$18`-2..-5 (32K), fixed through P4 and a **statement-time claim from P5.1** (OD19): claimed when the statement starts, released at its end, on an error and on `BREAK`, and kept above the manager's floor so `FILL` never gives a new error [D P3.5.md:124, 60] |`
- Reason: owner decision 1 replaces the fixed-bank wording of O1/O5.
- Evidence: `docs/parts/P3.5.md:7, 19` [R].
- Status: owner decision 2026-12-11 (OD19).
- **Tick: applied 2026-12-11.**

**13. PLAN 3.3 intro and rows (lines 438-452)**
- Current: `Limit tests name their machine: 128K for boot, refusal and out-of-memory; 512K by default; 1,792K for maximums` / `(Rev1-L8). LeapNext assumes at least 512K (owner decision O5 of the P3.5 note, 2026-12-11).` and the row `| Names | 251 / 251 / 255 | ids up to 4,095 per kind; the total is limited by the 4K table (Leap's maximums all fit) |`
- Proposed: `Limit tests name their machine: 512K by default; 1,792K for maximums. A machine below 512K does not boot (OD19), so a 128K machine is used only to test the refusal screen. Memory-exhaustion is tested in P5.1's T1 units with a reduced free-bank count (7.1).` / `LeapNext assumes at least 512K (O5; OD19).` Names row: `... the total is limited by the 15K run-time region it shares with the control stack (Leap's maximums all fit)`. Add a row: `| Out of memory | error 64 for `DIM`, string growth, `LOAD`, source insert and `FILL`; error 6 `STACK` for runaway recursion; compile codes 5, 6, 55, 62 | kept as Leap's (OD19): the manager raises them where memory truly runs out; the floor keeps the editor able to delete a line |`
- Reason: on 512K none of the 11 baseline error-64 cases (largest `DIM a(32767)`, about 164K [E review H3]) runs out, so out-of-memory is no longer reached by a corpus case and needs its own test (entries 21-22). The compile codes have no case today [D review H3].
- Evidence: review H3, M4; study row 45.
- Status: owner decision 2026-12-11 (OD19) for the 512K and boot rules; the new row is the drafter's wording. The review's reclassing of rows (255-character strings and lines, 4 dimensions, 4,095 ids and the handle count are design choices, not Leap compatibility) is a study-table edit, not a PLAN edit: not proposed.
- **Tick: applied 2026-12-11.**

### Section 5.1 rows

**14. PLAN 5.1, row P3.5 (line 520)**
- Current: `| ... | `FILL` memory, visited bitmap in a bank / BREAK paths |` (Focus cell)
- Proposed: append to Focus: `; FILL's four banks are fixed to P4 and a claim from P5.1 (OD19); `F5_TCH` may later move into the stack bank`.
- Reason: keeps the finished row's pointer to what P5.1 changes. No other P3.5 cell changes: the part is built and accepted (O4).
- Evidence: PLAN.md:520; `docs/parts/P3.5.md:7-21`.
- Status: owner decision 2026-12-11 (OD19). Optional: a row of a finished part may be left alone; entry 12 and entry 17 carry the real change.
- **Tick: applied 2026-12-11.**

**15. PLAN 5.1, rows P4.1, P4.2 and P4.3 (lines 529-531)**
- Current (P4.1 Goal): `census of every absolute RAM cell and every cross-bank call (a listing tool)`. Current (P4.2 Goal and tests): `system variables, VM cells, buffers and stacks to slots 5-7 (1.4); 1K operand stack; user characters stay at `$F180`` / `T3c, T3r; recursion depth 739 passes and the measured maximum is recorded; canary over unused fixed RAM (Leap's method [R v2_layout.inc:8-9]); T2 units for the 4 corpus `crash.*` `post` checks`. Current (P4.3 Goal): `the pool into the window pair (fixed banks); bytecode into slot 4 (one bank); still Leap's formats`.
- Proposed (P4.1): append `; the census lists the manager's cells, `ATTR_ADDR` (768 B, 1K-aligned) and every P3 cell in `$F500-$F7FF`, and shows what spare remains (1.4)`.
- Proposed (P4.2 Goal): `system variables, VM cells, buffers and the run-time region (Leap's 15K carve, 1.4) to slots 5-7 ...; string temporaries capped at 5 and the attribute copy at `$E800` placed; the manager's cells (at most about 32 B [E])`. Tests: add `a unit that runs Leap's Appendix D maxima (about 170 strings and 251 numbers [D review H1; LP 07_appendices.md:310-313, not re-read]) in the carve, and records the stack depth with an empty program`.
- Proposed (P4.3 Goal): append `; these fixed banks are adopted as owned when P5.1 starts (OD19), so P4's order does not change`.
- Reason: owner decisions 1-3; review H1 (the string-table risk: until P5.4 the string records are Leap's 32 B, and Leap's 251 strings need 8,160 B of `STRTAB`, a case no corpus case stresses [E]; so the maxima unit is needed in P4.2).
- Evidence: review H1, H2, L5, section 2 item 2; study section 5 (P4.3).
- Status: owner decision 2026-12-11 (OD19) for P4.1 and P4.2. P4.3 "adopted as owned" is the study's and the review's recommendation but no owner answer covers it: **needs owner decision**.
- **Tick: applied 2026-12-11 for P4.1 and P4.2 (temporaries capped at 4); P4.3 "adopted as owned": skipped, needs owner decision.** [APPLIED 2026-12-11] (P4.3 adopted as owned, owner "accept all"; Part C defaults: F5_TCH mover decided by P4.1's census, noted in the P4.1 row)

**16. PLAN 5.1, row P5.1 (line 537): the manager is the definition**
- Current: `| **P5.1** Allocator | F | bank allocator, data-space map, `MAP_DATA`; reserves the four scratch banks `$18`-2 .. -5 (32K) for FILL, or makes the reservation a statement-time allocation | 0.5K slot 0 + bank 0 | allocate and free until full, then recover; 512K machine; P5.1 must not hand out banks `$18`-2 .. -5 (O1) | fragmentation / shadows |`
- Proposed: `| **P5.1** Memory manager | F | **one owner of the non-fixed bank pool** (OD19): bank allocator and bitmap, the one 256-entry logical map used from both ends, `MAP_DATA`; an owner and a lifetime on every claim (statement, program, until `NEW`; 1.5); a **reserve floor** (4 banks for FILL and the editor's share, so `DIM` cannot take them [G study]); **statement-time claims**: claim everything, then commit; release in `GATE_ERR` (R6); FILL's four banks become a claim, replacing the fixed `$18`-2 .. -5; `FREE()` reads it | bank 0 about +0.15-0.3K on the old 0.5K [G study]; slot 7 at most 32 B [E review]; slot 0 0-120 B only if T1 shows a fast path is needed [G] (to be measured) | T1 (below); the tests of the old row: allocate and free until full, then recover; 512K machine; claim and release of a statement lifetime on an error and on `BREAK` leaves the bitmap as before; `DIM` cannot take the floor; FILL on a machine with free banks only at the floor; rebuilding the bitmap from the clients' maps gives the live bitmap; the shim's copy bank and the P4.3 banks are owned from the start | fragmentation, lifetimes, error and `BREAK` release / shadows |`
  Add a **T1 measurement** to the acceptance tests: `cost in T-states of a `MAP_DATA` hit and miss and of a claim and a release, and remaps a frame (replaces the study's P5.0 spike; the review's estimates are about 45 T a hit, about 160 T a miss on the window pair, about 100-150 T a string allocation [E])`.
- Reason: owner decision 1. The review (M5) found a P5.0 spike would measure a mock because `MAP_DATA` does not exist before P5.1, and neither A nor the carve changes a hot path; so the measurement moves into P5.1's own T1 tests. The study's new part P5.0 is **not added**.
- Evidence: study sections 4A, 8, 9 item 9; review M1, M2, M5, section 2. The old row's O1 clause is replaced.
- Status: owner decision 2026-12-11 (OD19). **Needs owner decision:** whether P5.1 is split into P5.1a (pool, lifetimes) and P5.1b (FILL claim and statement scope), as the study's risk table suggests (P5.1 is a level-F part under every part after it). I have left it one row. The floor's exact numbers are for P5.1's note [G].
- **Tick: applied 2026-12-11 (one row; the 5.1a/5.1b split stays open; the study's P5.0 not added).** [APPLIED 2026-12-11] (split decided at P5.1's plan review, noted in the P5.1 row)

**17. PLAN 5.1, rows P5.2, P5.4 (lines 538, 540), and the deferred string heap**
- Current (P5.2 tests): `32,767 per dim; 4 dims; an element crossing a bank edge; cache thrash case; T2 units for the corpus `post` checks `mem.oob_*` (4) and `dim.big.*` (5)`. Current (P5.4 Goal): `255-character records; temps counted per program, up to 8; string arrays up to width 255; `INSTR``.
- Proposed (P5.2 tests): append `; a unit for `DIM` out of memory (error 64, with the program kept; for example `DIM a(32767,32767)`) and the corpus `dim.big.*`, `arr.dim_huge` and `manual:app.verr.ve64` cases as lifted limits (7.2)`.
- Proposed (P5.4 Goal): `255-character records; temps counted per program, **at most 5** (OD19); ...`. Add to the row: `**before P5.4's plan review, a go/no-go spike for a sub-bank string heap (design B, deferred; owner 2026-12-11): the cost of an allocation against `str-concat`, and the string-record waste in the corpus**`. Tests: append `corpus:lit.str.32 and manual:app.cerr.ce70 stop giving their compile error here (7.2); a string-growth out-of-memory unit (error 64)`.
- Reason: owner decisions 2 and 3; review H3, M5. The review's B estimate is about +1% on `str-concat` (about 14,900 T an iteration) [E], not measured.
- Evidence: review H3, M5; study section 8 stage 5.
- Status: owner decision 2026-12-11 (OD19). The spike's level (L, read in P5.4's plan review) is the review's [G].
- **Tick: applied 2026-12-11 (P5.4 temps at most 4).**

**18. PLAN 5.1, rows P6.1, P6.2, P6.4 (lines 544, 545, 547)**
- Current (P6.2 tests): `3,000 names; T3c`. Current (P6.4 tests): `5,000-deep recursion; error unwind across a spill`. Current (P6.1 Goal): `banked source, DMA editing, 255-character lines`.
- Proposed (P6.1 and P6.4 Goal): append `; its banks are claims on the manager (OD19)`. P6.2 Goal: append `; the compile space is the top end of the one logical map (1.4)`. P6.2 tests: append `; manual:app.cerr.ce1 (252 number names) and manual:app.cerr.ce39 (256 arrays) stop giving their errors (WIDE ids; 7.2); a compile-space exhaustion unit (a compile out of memory, codes 5, 6, 55, 62; the floor keeps the editor usable)`. P6.4 tests: append `; manual:app.verr.ve6 (`CALL r(5000)`) stops giving error 6 here; `corpus:proc.runaway` must still end in error 6 in bounded time (a runaway recursion drains the pool toward the floor, so a cap on the control stack's share is P6.4's decision [D review L6])`.
- Reason: review H3: P6.4's own test is 5,000-deep recursion, so `ve6` stops giving error 6; `ce1` and `ce39` fail at the 255-id limit that WIDE ids lift.
- Evidence: review H3 [M, from `out/baseline/*.json`; I did not re-read the baseline]; PLAN.md:547 (5,000-deep).
- Status: owner decision 2026-12-11 (OD19) for the claims; the five case flips are the review's findings.
- **Tick: applied 2026-12-11.**

### Section 7.2 and the `expected_diffs.json` list

**19. PLAN 7.2, `expected_diffs.json` paragraph (line 700ff): cases that stop giving their error**
- Current: `... (B1-B3, a removed word, a reserved name, a lifted limit). ...`
- Proposed: add a sentence: `Cases that give an error in Leap and stop at a named part (lifted limits, OD11): manual:app.verr.ve6 at P6.4; corpus:lit.str.32 and manual:app.cerr.ce70 at P5.4; manual:app.cerr.ce1 and manual:app.cerr.ce39 at P6.2; the 11 error-64 run cases (arr.dim_huge, dim.big.*, dim.bigstr.*, manual:app.verr.ve64) at P5.2 and P5.4 [G: which part each leaves at is my reading of the names; P5.2/P5.4 confirm]. Cases that must keep their error: corpus:proc.runaway (error 6, in bounded time), manual:app.cerr.ce61, corpus:lex.ident.32, manual:app.cerr.ce60.`
- Reason: review H3. All 11 error-64 baseline cases fit in 512K (`DIM a(32767)` is about 164K [E]); `ve64` (`DIM a(5000)`) may already fit in P4.3's 16K pool [E], which would make it a P4.3 diff (**could not verify**). After P5.2 and P5.4 **no T3r case tests out-of-memory at all** (entries 21-22 add the tests).
- Evidence: review H3 [M `t3r.json`, `t3c.json`, `cases.json`]. The review corrects the study's "first nine" and "9 dimension cases" to 10 corpus cases and 1 manual case.
- Status: owner decision 2026-12-11 (OD19). The exact diff lines are generated by `tools/gen-expected-diffs.mjs` by class; a class for "lifted by the manager" is a generator change for the part that first needs it, not made here.
- **Tick: applied 2026-12-11.**

### Section 10 and 11

**20. PLAN 10 (things not verified) and PLAN 11 (still needs the owner): append**
- Current: PLAN 10 ends at item 9 (line 794); PLAN 11 ends at item 4 (line 800 or later).
- Proposed (10, new items): `10. The cost of a claim, a release and a `MAP_DATA` hit and miss (P5.1's T1 measures; the review's figures are estimates). 11. Whether one 256-entry map used from both ends serves the data and compile spaces (review M1 [G]); P5.1 and P6.2 confirm. 12. The Pi 400 cost of a claim (not tried on a Pi 400).` PLAN 11, new items: `5. The string-heap go/no-go (design B) before P5.4. 6. Strings over 255 characters (B). 7. A cap on runaway recursion's share of the pool (P6.4).`
- Reason: the study's section 10 and review section 5 list these as open; 7.2 asks that unverified items be stated.
- Evidence: study section 10; review sections 3 ("Can wait until later") and 5.
- Status: needs owner decision (whether to list them in PLAN 10/11 or only in STATUS). Numbering follows PLAN's current last items; re-number on apply.
- **Tick: open: needs owner decision (list in PLAN 10/11 or only STATUS).** [APPLIED 2026-12-11] (PLAN 10 items 10-12, PLAN 11 items 5-7; numbers differ from the entry)

---

## Part B. TEST_PLAN.md and RUNBOOK.md

**21. TEST_PLAN line 65 (Rules) and RUNBOOK line 214 (part note template)**
- Current (TEST_PLAN 65): `- Limit tests name their machine: 128K for boot, refusal and out-of-memory; 512K by default; 1,792K for maximums` / `  (PLAN 3.3).` Current (RUNBOOK 214): `(tier, name, machine: 128K / 512K / 1,792K, expected result)`.
- Proposed (TEST_PLAN): `- Limit tests name their machine: 512K by default; 1,792K for maximums (PLAN 3.3). A machine below 512K does not boot (OD19): a 128K or a stock 48K machine is used only to test the refusal screen. **Out-of-memory is not testable on a 512K machine by a corpus case** (the 11 error-64 baseline cases all fit): it is tested by (a) P5.1's T1 units with a reduced free-bank count, and (b) T2 units that ask for more than any machine holds, such as `DIM a(32767,32767)` giving error 64 with the program kept (PLAN 7.2).` RUNBOOK: `(tier, name, machine: 512K / 1,792K, or 128K for a refusal test; expected result)`.
- Reason: owner decision 4 and review H3.
- Evidence: PLAN_EDITS_PROPOSED entry 46 and 17(b) (open DECIDE); review H3.
- Status: owner decision 2026-12-11 (OD19). Closes PLAN_EDITS_PROPOSED entries 17(a)-(b) and 46. `plus-128k` and `stock-48k` machines exist in the pinned core [R vendor/hw-core/core/config.js:28, 33] and `fullMachine({ memory })` takes the name [R tools/machine.mjs:38].
- **Tick: applied 2026-12-11.**

**22. TEST_PLAN section 2 (T1 row) and section 8 (phase map): how P5.1 tests exhaustion**
- Current (section 2, T1 row): `routine tests: one routine called with registers and memory set | `node tests/run.mjs --tier t1` | runner P0.3; the first T1 test comes with P2.2`. Current (section 8, P5 row): `T0, T1, T2, T3c, T3r | P5.6, column P5-P6 | T2 units for the other 16 `post` checks (P5.2, P5.3, P5.4); T6`.
- Proposed (section 8, P4 row, Notes): append `; a T2 unit boots a 128K machine (`plus-128k`) and a stock 48K machine and checks the refusal screen text and the halt (from the part that builds the 1.9 check)`. (Section 8, P5 row, Notes): append `; P5.1's T1 units test exhaustion without a small machine: the pinned core offers only 0, 128K, 512K and 1,792K of added RAM [R config.js:33] and cannot change (PLAN 0), so a T1 unit builds the manager on a 512K machine, then claims banks (or writes the bitmap) until only N free banks remain above the floor, for N = 0, 1, 2, 4, 5; it then checks that a claim fails with error 64, that the floor is kept, that FILL and the editor still claim, that a statement-lifetime claim is released on an error and on `BREAK`, and that rebuilding the bitmap from the clients' maps gives the live bitmap. The same unit records the T-state cost of a claim, a release and a `MAP_DATA` hit and miss (PLAN 5.1 P5.1).` Also (T2 units at P5.2 / P5.4 / P6.2): the out-of-memory units of entries 17-18.
- Reason: owner decision 1 and 4; review H3 and M5. How the T1 unit makes "N free banks" (pre-claim by calls, or a test write to the bitmap) is [G]: the manager's bitmap is in fixed RAM and a T1 test sets memory.
- Evidence: `tools/machine.mjs:33-34, 38` [R]; config.js:33 [R]. Whether P5.1's builder takes the bank count from `$18` or from a cell a test can set: **could not verify**, it is P5.1's design.
- Status: owner decision 2026-12-11 (OD19).
- **Tick: applied 2026-12-11.**

**23. TEST_PLAN section 3 rules and `expected_diffs.json` row: the diff list**
- Current: the `expected_diffs.json` row names `(B1-B3, removed words, reserved names, lifted limits)`.
- Proposed: no change to the row; add under Rules: `- Cases that stop giving a Leap error because a limit is lifted are listed with their part (PLAN 7.2): ve6 at P6.4; lit.str.32 and ce70 at P5.4; ce1 and ce39 at P6.2; the error-64 cases at P5.2/P5.4. `corpus:proc.runaway` must still end in error 6 in bounded time.`
- Reason: entry 19; the TEST_PLAN row already names "lifted limits", so only the list of cases is new.
- Evidence: review H3.
- Status: owner decision 2026-12-11 (OD19).
- **Tick: applied 2026-12-11.**

---

## Part C. Items for the owner (RUNBOOK section 7 style)

These need an answer before the part named; none blocks P3.6 or P3.7.

| # | Question | Needed before | My default [G] |
|---|---|---|---|
| 1 | Add the 512K check to the P2-P3 shim as well, or only from P4 (entry 10)? | P4 (1.9 check) | from P4 only, as PLAN 1.9 is scoped |
| 2 | Split P5.1 into P5.1a (pool, lifetimes) and P5.1b (FILL claim, statement scope)? (entry 16) | P5.1's plan | keep one level-F part, as the review's section 2 does |
| 3 | Which part moves `F5_TCH` into FILL's stack bank, and when (entry 6)? | P4.2 (it frees 384 B of slot 7) | P4.2's note, as a small P3.5 follow-up; or leave it until P5.1 when the stack bank is a claim |
| 4 | P4.3's fixed banks: P5.1 adopts them as owned (entry 15)? | P4.3 | yes: no change to P4's order |
| 5 | The HW lab "needs" rule at 128K (entry 11): does H1 show a 128K LeapNext choice? | H1 | H1's note decides |
| 6 | List the open items in PLAN 10/11 or only in STATUS (entry 20)? | any | PLAN 10/11 |

---

## How to apply

1. Re-read PLAN.md and TEST_PLAN.md first. This file's "Current" quotes are PLAN as of 2026-12-11; if the batch of earlier edits (PLAN_EDITS_PROPOSED.md) landed differently, re-quote.
2. Apply entries 1-2 and 12-13 first (the decision and the wording that everything else cites), then 3-11 (section 1), then 14-18 (5.1 rows), then 19-20, then the TEST_PLAN and RUNBOOK entries 21-23.
3. Answer Part C's items 1-5 first if the owner wants them in the same pass; the others read the same either way.
4. After PLAN.md is edited: mark each entry applied in this file; mark PLAN_EDITS_PROPOSED entries 17(a), 17(b) and 46 as closed by entries 10 and 21; record OD19 in `docs/STATUS.md` (the owner-decision list and the part table row for P5.1).
5. No code, test or note outside P5.1's own note changes. `docs/parts/P3.5.md` O1/O5 keep the history; its "Owner items" gain one line "replaced by OD19 for P5.1" when PLAN is edited.
6. Not tried on a Pi 400; every cost figure above is an estimate [E] until P5.1's T1 tests measure it.
