# LeapNext: memory manager study (2026-12-11)

A design study for the owner. It changes no other file. PLAN.md is the owner's; every PLAN edit here is a **list only** (section 9).
Written by a Sonnet analyst, read-only on `~/2068-Leap` and `~/Projects/2068-Hardware-IDE`, no build, no test run.

**Marks:**
- [R file:line] read in source or a document in this run. `PLAN` = `docs/PLAN.md` (line numbers are of the file as it stands now). `LP` = `~/2068-Leap`, `HW` = `~/Projects/2068-Hardware-IDE`.
- [D doc] taken from a document, not re-checked in source.
- [M] measured in this run (only section 2's corpus counts and the P3.x figures quoted from part notes).
- [G] a design choice or an estimate of mine. Every T-state figure in section 4 is [G]: standard Z80 instruction timings, **not assembled and not measured**.
- "could not verify" says what I did not find.

## 0. The owner's direction, and the short answer

Owner, 2026-12-11: "Leap V2 was close to a memory-manager decision but it came down to the limited resources available to implement it; we now have more resources and we shouldn't be setting hard limits for variables, arrays, window sizes, fills etc if we have the memory to do it... we just need something to manage that memory." Every target machine has at least 512K (O5) [D docs/parts/P3.5.md:7-11].

**Short answer.**
1. PLAN already lifts most per-client limits by moving each client into banks (P5, P6). What it lacks is **one owner of the bank pool**. Today the pool has a 28-byte bitmap and a 256-byte data-space map (PLAN 220), FILL holds 4 banks by a fixed formula (P3.5), and P5.1 is told to "reserve" them (PLAN 537). That is a manager in all but name, without the rules (who owns a bank, how long, what happens when it runs out).
2. A **bank-granular manager with lifetimes** (design A below) is cheap, fits the plan's order, and removes FILL's fixed banks and the P4.3-to-P6 interim limits as policy rather than as separate code in each part. I recommend it, as the definition of P5.1.
3. A **sub-bank heap with handles** (B) and an **arena for the fixed 15K** (C) lift more limits but touch hot paths and the P4.2 map. They need a measurement first. One question about C must be answered **before P4.2 is cut** (section 6).
4. A manager cannot make fixed RAM bigger. Slots 0 and 5-7 stay fixed (R2, PLAN 320); the 768-byte D1 shadow still needs a donor in slot 7 (section 5).

## 1. Inventory of every hard limit in PLAN today

Class key:
- **H** forced by the hardware (slot or bank size, register width, a hardware part's own limit).
- **C** forced by Leap compatibility (Leap's own limit and error behaviour that programs may rely on, or a Leap format the T3c/T3r oracle checks).
- **D** a design choice that exists because of memory or slot-0 scarcity (a manager can lift it).
- **D-int** a D limit that PLAN already lifts at a named later part (interim limit).
- **N** a ceiling that does not bind (above what the hardware can hold).

"Mgr A/B/C" says whether the design in section 3 lifts it (Y = lifts, p = partly, - = no effect).

| # | Limit | Number | Source | Class | PLAN's fate | A | B | C |
|---|---|---|---|---|---|---|---|---|
| 1 | Slot (window) size | 8K per slot, 16K for a window pair | [R HW core/mapper.js:21 `BANK_SIZE`; PLAN 210-216] | H | stays | - | - | - |
| 2 | Banks fitted | at most 224 (1,792K) in the machine choices; the mapper can hold more with two-byte bank numbers | [R HW docs/HARDWARE_CONTROL.md:59,119-121; core/mapper.js:23] | H (N for LeapNext: PLAN uses one-byte numbers, PLAN 114) | stays | - | - | - |
| 3 | Fixed address space after boot | slot 0 (8K) and slots 5-7 (24K) never change | [R PLAN 320 (R2), 210-226] | H (address space) + D (R2 is a rule) | stays | - | - | - |
| 4 | Command ROM banks | N <= 8 (64K) | [R PLAN 135, 747 (H3 not approved); HW FPGA_ARCHITECTURE.md:125 as quoted at PLAN 121] | H (FPGA budget) | stays | - | - | - |
| 5 | Storage handles | 4, each with two 256-byte buffers; "an error on a fifth" | [R HW docs/STORAGE.md:8,66; PLAN 556] | H | stays | - | - | - |
| 6 | DMA per go | 4,096 bytes; places 0 (stock RAM), 1 (added, bank n at n x 8192), 2 (video), 4 (fill) | [R HW docs/DMA.md:8,25-31,38] | H | stays | - | - | - |
| 7 | Chip text windows | windows 2-7 (6 user windows) | [R HW docs/SCLD2_REGISTERS.md:21] | H | stays; P12.7 is an option (PLAN 573) | - | - | - |
| 8 | `m:` RAM disk | up to 1 MB, held in the storage part, not in LeapNext's banks | [R HW docs/STORAGE.md:48,196] | H | stays | - | - | - |
| 9 | Web file | 1 MB | [R HW docs/NETWORK.md:108; PLAN 558] | H (host) | stays | - | - | - |
| 10 | Video memory and pictures | the chip's own 64 banks, not the added RAM pool | [R HW core/mapper.js:21-23 `VIDEO_BANK`; docs/SCLD2_REGISTERS.md:229] | H | stays | - | - | - |
| 11 | Recursion depth | at least 739; 11K stack holds about 804 frames of 14 B until P6.4 | [R PLAN 239-244, 449; LP manual 07_appendices.md:325 (PLAN cites 323)] | C (floor) + D-int (the 11K) | memory-limited from P6.4 | p | p | Y |
| 12 | Integers and array indexes | 16-bit; 32,767 per array dimension | [R PLAN 446, 455] | C (language) | stays | - | - | - |
| 13 | Float | 5 bytes | [R PLAN 455] | C | stays | - | - | - |
| 14 | Name length | 31 characters | [R LP manual 07_appendices.md:306 (Appendix D)] | C | stays | - | - | - |
| 15 | Ids per kind | 255 in Leap (one-byte operand); 4,095 with WIDE ids | [R PLAN 246-249, 448; LP R10_7_WORKSPACE_MANAGER_FEASIBILITY.md section 15.7] | C (bytecode format) | 4,095 from P6.2 | - | - | - |
| 16 | Run-time table | 4K at `$CC00-$DBFF`: about 800 numbers or 1,365 strings or arrays | [R PLAN 218, 246-249] | D | stays (total) | - | p | Y |
| 17 | Control stack, fixed part | 11K at `$A000-$CBFF` | [R PLAN 217, 242-243] | D | spills to banks at P6.4 | p | p | Y |
| 18 | Operand and calculator stack | 1K; nesting about 300 [G] (Leap: 124 B, about 40) | [R PLAN 219, 450, 376] | D | stays | - | - | p |
| 19 | Machine stack | 2K at `$F800-$FFFF` | [R PLAN 225] | D | stays; far-call depth tested to 8 | - | - | - |
| 20 | String temporaries | up to 8 x 256 B at `$E400-$EBFF`, count fixed per program | [R PLAN 221, 540, 772] | D | stays | - | p | p |
| 21 | Scalar string record | 256 B (length + 255), aligned | [R PLAN 259] | D | stays | - | Y | - |
| 22 | String length | 255 (Leap 31; "a longer join is cut") | [R PLAN 447; LP 07_appendices.md:307 (Appendix D)] | C (one-byte length) | stays | - | - | - |
| 23 | Array descriptor | 16 B each; cache of 8 entries x 16 B | [R PLAN 220, 258] | D (cache size is a speed choice) | stays | - | - | - |
| 24 | Allocator bitmap and data-space map | 28 B (224 banks) and 256 B (256 logical banks = 2 MB) | [R PLAN 220, 257] | N (above the 1,792K ceiling) | stays | - | - | - |
| 25 | Code address | 1-byte code-bank index + 2-byte offset (256 banks) | [R PLAN 256] | N | stays | - | - | - |
| 26 | Element address | 24-bit base, 24-bit count | [R PLAN 257-258] | N | stays | - | - | - |
| 27 | Pool for source, names, arrays until P5 | 16K (window pair) | [R PLAN 533 (P4.3 row)] | D-int | lifted by P5.2/P6.1 | Y | Y | Y |
| 28 | Bytecode until P6.3 | 8K (one code bank in slot 4); Leap 4,011 B | [R PLAN 216, 256, 533, 546; LP v2_layout.inc:12] | D-int | lifted at P6.3 | Y | Y | Y |
| 29 | Line length | 127 until P6, 255 from P6 | [R PLAN 462, 444] | C (Leap editor) + D-int | 255 at P6.1 | - | - | - |
| 30 | Lines per program | 65,535 | [R PLAN 444] | C (16-bit line count) | stays | - | - | - |
| 31 | Source until P6.1 | in the pool; then banks of whole lines, test target 200K | [R PLAN 254, 544] | D-int | lifted at P6.1 | Y | Y | Y |
| 32 | Compile-space tables | labels 440, forward `GOTO`s 274, session names about 10 (Leap's fixed tables) | [R PLAN 451; LP 07_appendices.md:318-319,330] | D-int | memory-limited at P6.2 | Y | Y | Y |
| 33 | Compile nesting | brackets 105, `IF` 211, `FOR` 141 | [R PLAN 452] | C (Leap's errors) | kept | - | - | - |
| 34 | `CHUNK_BUF` and edit/list buffers | 520 B; 2 x 256 B | [R PLAN 222, 255] | D | stays | - | - | - |
| 35 | FILL scratch | four fixed banks `$18`-2..-5 (32K); refuses below 8 banks fitted (error 64) | [R docs/parts/P3.5.md:19; PLAN 214-215, 405, 537] | D | P5.1 reserves them | Y | Y | Y |
| 36 | FILL seed stack | 2,048 seeds x 4 B in one bank; resumable overflow, no error | [R P3.5.md:21,26] | D | stays | p | p | p |
| 37 | FILL touched-cell bits | 3,072 cells = 384 B in fixed RAM `F5_TCH $F5C0-$F73F` | [R P3.5.md:21] | D | stays (needed in slot 7) | - | - | - |
| 38 | Attribute shadow | 768 B in fixed RAM (D1) | [R docs/parts/P3.6.md:14,100] | D | owner decision D1 | - | - | p |
| 39 | Copy bank held by the shim | 1 bank (`$18` - 1), 8K | [R PLAN 180] | D | stays | - | - | - |
| 40 | Free fixed RAM | `$F500-$F7FF` spare of 768 B is used; `$F740-$F7FF` (192 B) left | [R P3.6.md:92] | D | P4.2 places cells | - | - | p |
| 41 | Slot-0 room | rooms 21 / 51 / 483 / 29 B after P3.4; room 2 468 B after P3.5; P4 layout plans 2.3K spare [G] | [R PLAN 157, 167] | D (a constraint on any manager) | measured at P4.4 | - | - | - |
| 42 | Minimum RAM | PLAN still says `$18` >= 16 banks (128K) for refusal; O5 says 512K | [R PLAN 338, 438-439; P3.5.md:11] | D | edit pending (PLAN_EDITS_PROPOSED entry 17(a), DECIDE) | - | - | - |
| 43 | Far-call and remap budget | 100 far calls and 200 remaps a frame at SPEED 1 | [R PLAN 626-630] | D (a budget) | stays | - | - | - |
| 44 | User address view | `$4000-$9FFF` hidden stock RAM for the user; user characters at 61824; machine-code area at 30720 | [R PLAN 226, 298-302] | C (B1-B3 accepted) | stays | - | - | - |
| 45 | Run-time error behaviour on exhaustion | `OUT OF MEMORY` (64) for arrays and `MODE 1`; error 6 `STACK` for runaway recursion; compile codes 5, 6, 55, 62 "out of compile memory" | [R LP 07_appendices.md:157,185; RAM_EFFICIENCY_RESULTS.md:173-175] | C | kept (P3.5 already raises 64) | - | - | - |

**Counts.** 45 rows. Each row has the one class that binds today (a limit that PLAN already lifts at a later part is D-int):
- H: rows 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 = **10**.
- C: rows 12, 13, 14, 15, 22, 30, 33, 44, 45 = **9**.
- N: rows 24, 25, 26 = **3**.
- D-int (limits PLAN already lifts at a named part): rows 11 (the 11K, the 739 floor is C), 27, 28, 29, 31, 32 = **6**.
- D (a design choice that stays unless something changes it): rows 16, 17, 18, 19, 20, 21, 23, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43 = **17**.
- Total 10 + 9 + 3 + 6 + 17 = **45**.

**Design choices a manager would lift or loosen:** of the 23 D and D-int rows:
- lifted outright by a manager (Y in at least one design, and not lifted by PLAN as written): rows 16 (C), 21 (B), 35 (A, B, C) = **3**;
- already lifted by PLAN at a named part, where the manager only supplies and polices the banks (the "interim" limits): rows 11, 17, 27, 28, 29 (the 255-character part), 31, 32 = **7**, plus row 35's reservation, counted above;
- loosened in part: rows 18, 20, 36, 38, 40 = **5**;
- not touched by any manager (they live in fixed RAM, a cache, a constant, or a rule): rows 19, 23, 34, 37, 39, 41, 42, 43 = **8**.

So: **23 design choices (17 D + 6 D-int), 10 of them lifted or already scheduled to be lifted with the manager as the policy owner (3 + 7), 5 loosened, 8 untouched.** The hardware rows (10) and the Leap-compatibility rows (9) do not move.

### 1.1 Findings from the inventory

1. **Row 24 and the missing maps.** PLAN 1.4 budgets one 256-byte data-space map and a 28-byte bitmap (PLAN 220). PLAN 1.5 describes at least two more logical spaces that need their own logical-to-physical table: the compile space ("a second logical space, like the data space", PLAN 262) and the code banks (1-byte code-bank index, PLAN 256), plus chained source blocks (PLAN 254). I did not find where the second and third tables are budgeted. It is a gap in PLAN, not a limit. **Could not verify** whether P5.1 or P6.2 meant to put them in a bank. A manager makes the answer explicit (section 3).
2. **Row 35 is the only fixed reservation of banks.** Everything else is "memory-limited" in PLAN (PLAN 443-451). FILL's four banks are 32K of 470K (about 7%) [G, PLAN 443].
3. **Hard limits that hardware forces are few.** Of the 45, 10 are hardware and 3 more do not bind. The owner's "window sizes" is ambiguous: I read it as (a) the 8K slot windows (hardware, row 1: cannot lift), (b) the chip's text windows (row 7: the chip's), and (c) P12.7's user windows (an option, PLAN 573). A manager helps none of (a)-(c) directly. It helps the *data* a program keeps (arrays, strings, source, code, compile tables, fill scratch).
4. **"Pool 16K" and "bytecode 8K" (rows 27, 28) are P4.3 interim limits, by design.** They exist so P4.3 can move the pool into the windows before P5/P6 change formats [R PLAN 533, 581].

## 2. What Leap V2 rejected, and what still holds on banked 512K

What Leap measured and decided:
- `LP docs/RAM_EFFICIENCY_RESULTS.md` section 6, "Does V2 need a more capable memory manager? **No.**" (lines 168-190) [R].
- `R10_7_WORKSPACE_MANAGER_FEASIBILITY.md` (883 lines): a spike `tools/spikes/ws_manager_spike.asm` measured the four-operation manager core at **37 B ROM and 4 B RAM**; with a high-end claim 64 B (37 + 27); an ownership-checked release +15 B [R lines 14-22, 53-68, 295; grades MEASURED]. Section 4.5: a manager that **owns the compile and run tables** is about +100 to +110 B ROM and +30 B RAM, "not ROM-positive" [R lines 258-275]. Alternative F, "General heap/handle-based variables", +300-500 B ROM, slow on every access, fragmentation, relocation hazards, high risk [R line "F" in the 15.4 table]. Revision 2 (section 15) did **not** accept "raise the fixed limits"; it recommended compile-sized run tables, a tagged symbol table and one memory-limited control stack "with no general memory manager", using bump pointers only [R lines 8-15, 608-630].
- `R10_8_PRE_R11_PLAN.md:11,165`: "A general-purpose heap/workspace manager (no demonstrated need; R10.7 already delivered bounded arenas)" is listed as not recommended [R].
- The measured conditions: HOME 25 bytes free, 64K address space, no added memory [R RAM_EFFICIENCY_RESULTS.md:180-181], "written for Leap's 64K map with no banks above 128K" [D P3.5.md:14].

| V2 reason | Source | Still holds on banked 512K? |
|---|---|---|
| "The pool is already a two-ended arena with exact-size carving; every collision is checked" | RAM_EFFICIENCY_RESULTS.md:172-175 | **Partly.** The data space is not an arena: it is a logical-to-physical map, with several clients growing at once and a persistent Array Store. Leap's own spike says a manager is for "a second runtime-sized persistent client" [R R10_7 line 60-62]. LeapNext has at least five (source, data, compile space, code, FILL scratch). |
| "All remaining waste is static layout; an allocator would not recover a byte" | RAM_EFFICIENCY_RESULTS.md:176-177 | **No longer.** Here the waste is a *reservation*: FILL's 32K, the 256-byte string records, the 8 x 256 B temps, the 11K stack. An allocator does recover those. |
| "Lifetimes are disjoint by construction: compile vs run, one package at a time, FILL inside a package call" | RAM_EFFICIENCY_RESULTS.md:178-179 | **Half.** Compile vs run is still disjoint in time, but the data space and Array Store persist across compile and run (PLAN 539), and source, code and symbols coexist. Packages are gone (OD7). FILL is still inside one statement. Disjoint lifetimes are exactly what a lifetime-scoped manager encodes; they are not a reason to have none. |
| "HOME has 25 free bytes; smallest manager 37-64 B; hot-path cost" | RAM_EFFICIENCY_RESULTS.md:180-181; R10_7 line 68 | **ROM size no longer holds** (command banks: N <= 8 = 64K budget, PLAN 135, with bank 0 and bank H planned for it). **Hot-path cost still holds** and slot 0 is the scarce place (PLAN 157). Any manager call on a per-element path must be a mapper hit (section 3). |
| "A heap and handles are slow on every access, fragment, and relocate pointers" | R10_7 section 15.4, row F | **Still holds for scalar numbers, floats and loop state.** PLAN already forbids raw pointers across a map call (R4, PLAN 322); a *relocating* heap would make that rule harder. A heap that never moves (or moves only under a statement-scope lock) is possible (design B). |
| "Stack: measured high-water 280 B against a 1,280 B reserve" | RAM_EFFICIENCY_RESULTS.md:182-185 | **Not applicable.** LeapNext's 2K machine stack and 11K control stack are a different map; there is no measurement yet (PLAN 242-243 "estimate [G]"). |
| "A manager would only pay if V2 gained several optional clients that need the same RAM at different times" | RAM_EFFICIENCY_RESULTS.md:186-187 | **This is the condition LeapNext now meets.** Clients: source blocks, data space (arrays, strings), Array Store, compile space, code banks, control-stack spill, FILL scratch, `LOAD` buffers, session image. They need RAM at different times (statement, run, program, session). |
| "The hazard: editing source corrupts arrays; fix = clear arrays on edit" | R10_7 section 8 (line 390), R10_7 line 45 | **Still a rule to decide.** With a manager the lifetime is stated once ("array data lives until the program text changes, or `NEW`"); PLAN 539 says only that the store survives `RUN`. |

**Verdict.** V2's rejection was about **ROM bytes and 64K address space**. On banked RAM those two drop out; the hot-path cost and the no-relocation rule remain. That is why the recommended design is bank-granular first.

## 3. Constraints that apply to every design

- **Fixed RAM cannot grow.** Slot 0 and slots 5-7 never change after boot (R2, PLAN 320), and the ISR uses slots 5-7 (R1, PLAN 319). Any manager state read in a hot path lives there. After P3.6, free fixed RAM is about 192 B (`$F740-$F7FF`) plus whatever P4.2 frees [R P3.6.md:92].
- **Slot-0 room is small now** (rooms 21 / 51 / 483 / 29 B after P3.4; room 2 468 B after P3.5) [R PLAN 157]. PLAN's P4 layout plans "spare 2.3K" in slot 0 [G, PLAN 167]. Manager code that is not on a per-element path goes in bank 0 and is reached by the gate (419 T far, 189 T near [M, PLAN 282]).
- **Access goes through the existing mappers** (`MAP_DATA`, `MAP_CSPACE`, `MAP_SRC`, `MAP_CODE`; PLAN 285-292), each skipping the `OUT` when its shadow matches. Cost model [G, not measured]: a slot-register write is a select and a data `OUT` through `$27` and `$2F` (about 36 T: `LD A,n` 7 + `OUT` 11, twice) plus the shadow store (13 T). A mapper hit is about 30-40 T; a miss on one slot is about 80 T; on a pair about 160 T; plus the host cost of a full `bus.remap()` per write [R PLAN 625]. These need a spike (section 8, stage 2).
- **The DMA can move bytes between banks** without mapping them (place 1, 4,096 bytes a go) and cannot read ROM [R DMA.md:25-31,38]. This makes a mover for compaction or a bank copy possible, but the DMA timing in the simulator is "invented" and "no program may count on it" [R DMA.md "Time"], so no design below depends on its speed.
- **Error path.** R6 adds each undo step to `GATE_ERR` in the part that creates what it undoes (PLAN 324). Anything the manager hands out for one statement (FILL) must be released on an error or `BREAK`. That is one new step in R6 (section 9).
- **FPGA and Pi 400.** The manager uses only the registers LeapNext already uses (`$10-$17`, `$18`, `$19`, `$32`) and software tables. It adds no hardware (FPGA-neutral, PLAN 1.3 and the project rule). Pi 400 effect is only the remap count (PLAN 6.2); **not tried on a Pi 400**.

## 4. Three designs

Common vocabulary [G]: a **lifetime** is how long a claim lives: *statement* (FILL scratch, a `LOAD` buffer), *run* (run-time scratch), *program* (arrays, strings, Array Store until the program text changes or `NEW`), *source* (source blocks, until `NEW`), *session* (the session image, `NEW`/`SAVE ... ALL`). Freeing all claims of a lifetime is one operation.

### Design A: one bank-pool owner, per-client growable chains (extend P5.1)

**What it is.** P5.1's allocator (28-byte bitmap, `MAP_DATA`) becomes the single owner of every added-RAM bank except the copy bank (row 39) and the banks a client already holds. Each claim has an **owner id** and a **lifetime**. A client grows by asking for one more bank; it gets a physical bank number, writes it into its own logical map (data space: the 256-byte map, PLAN 257; compile space: a second map; code banks and source blocks: a link held inside the bank, e.g. the code bank's last far jump, PLAN 256). A **reserve floor** (a count) keeps some banks for the editor and for FILL, so that `DIM` cannot take the last 4 banks. FILL asks for 2, 3 or 4 banks at the start of the statement (narrow modes use one bitmap band; modes 3-4 use 2, modes 5-6 use 3 [R P3.5.md:20] plus the stack bank) and the error path releases them.

**Clients served.** Data space (arrays, strings, Array Store), compile space, source blocks, code banks, control-stack spill (P6.4), FILL scratch, `LOAD` and `FILES` buffers where PLAN wants one; the shim's copy bank is marked owned at boot.

**What stays in fixed RAM.** The ISR, shadows, system variables, the operand stack, run tables, descriptor cache, text driver cells, FILL's 384-byte touched map, CHUNK_BUF, and the manager's own state below.

**Fixed-RAM and slot-0 bytes [G, not assembled].**
- Slot 7: the bitmap grows to an owner byte per physical bank, 224 B in place of 28 B, so that "free all of lifetime X" is a scan (+196 B), or the owner byte lives in bank 0 and slot 7 keeps only the 28-byte bitmap (0 B more; the scan costs a far call, which is fine at statement time); a second 256-byte logical map if the compile space and the data space are live together (+256 B; **see finding 1**); lifetime marks and the floor about 16 B. Range: **about 16 B to about 470 B** depending on those two choices. Free fixed RAM today is 192 B (row 40). The choice needs P4.2's census.
- Slot 0: no change on hot paths; the claim and release calls are in bank 0 behind the gate. If a per-claim fast path is wanted in slot 0, about 60-120 B [G; scaled from Leap's measured 37 B core, R10_7 line 68]. Rooms 51 and 483 B hold it.
- Bank 0: P5.1's 0.5K row (PLAN 537) grows by about 0.15-0.3K [G].

**Cost per access, per frame.** Data access is unchanged from PLAN 1.5 (`MAP_DATA` hit about 30-40 T, miss about 160 T with two slot writes [G]). Claim and release happen at statement time, one far call each (419 T [M]). The 100-far-call ceiling (PLAN 626) is not at risk: a claim costs far calls only when a client grows by a bank (every 8K) or FILL starts. FILL's start adds one claim and one release to a statement that costs 1.3-56 M T [R P3.5.md:168].

**Exhaustion.** Error 64 `OUT OF MEMORY` for `DIM`, string growth, source insert, `LOAD`, FILL (already so: P3.5 raises 64 when fewer than 8 banks are fitted [R P3.5.md:19]). Compile: Leap's own compile-memory codes (5, 6, 55, 62 per its appendix [R LP 07_appendices.md:157]). Control stack: error 6 (`STACK`), which `corpus:proc.runaway` expects [M, below]. The floor keeps the editor able to delete a line when memory is full.

**FPGA and Pi 400.** Neutral. Same registers, software tables. Remaps are unchanged except FILL's own, which exist today. **Not tried on a Pi 400.**

**Effect on parts.** See section 5 (column A).

| Pros | Cons |
|---|---|
| Removes FILL's fixed 32K; reserves become a count | New owner byte table and a possible second logical map in slot 7 (up to about 470 B of 192 B free [G]) |
| Gives P6.1-P6.4 and P5 one place to ask for banks; one release call on error, `NEW`, `RUN`, `CLEAR` | P5.1's size and review burden grow; it is the part under every later part |
| No hot-path change; no new relocation hazard | Does not lift the 256-byte string record, the 8 temps, or the 4K run table |
| Matches the owner's "just something to manage that memory" at bank grain | Fragmentation between clients is invisible but real: a chain of banks is fine, but a freed hole is an 8K unit (and has one size: no waste inside a bank except tail) |
| Cheap to build before P5, nothing built in P3.x changes | The statement-time FILL claim can fail where the fixed reservation could not (the floor policy covers this) |

### Design B: A plus a sub-bank heap with handles for variable-size objects

**What it is.** A, and inside the data space a size-class heap for objects smaller than a bank: strings as exact length (plus header) rather than 256-byte records; string temporaries beyond a small hot set; small arrays; session and `INPUT` buffers. Access is by the 3-byte locator PLAN already has in slot 6 for each string and array (PLAN 258-259). Under B the locator is a **handle**: (logical bank, offset). Free lists per size class (for example 16, 32, 64, 128, 256 [G, a design choice]). **No compaction during a statement; compaction between statements** by the DMA (bank to bank, place 1) with the locators updated, or none at all and rely on size classes.

**Clients served.** A's, plus string variables and temporaries, `INSTR`/`LEFT$`-class results held across statements, large `INPUT` and `LOAD` line buffers.

**Fixed RAM and slot 0 [G].** Slot 7: free-list heads (5 classes x 2 B), a compaction flag: about 16 B. Slot 0: a hot alloc path for string assignment (pop a free-list head, map, copy): about 150-250 B. Bank 0: heap routines, compaction, about 0.5-0.8K. This must fit the 2.3K spare PLAN plans [G, PLAN 167], and is built after P4.4, so it does.

**Cost.** A string assignment becomes an allocation (about 100-150 T [G] on a mapper hit) plus a copy of the real length, instead of a 256-byte record copy. Short strings win. A *join* that must fit in a temp is unchanged. Deref per access: three-byte locator read (about 40 T) plus a mapper hit: about 70-80 T [G]. Compaction is a far call and some DMA gos at a statement boundary: it adds BREAK latency (R7: BREAK is checked between pieces, PLAN 325). The strings budget is <= +10% (PLAN 611) and must be measured.

**Exhaustion.** As A, plus: a string assignment that cannot allocate raises 64. Leap cuts a join at the limit rather than erroring (Appendix D [R LP 07_appendices.md:307]); P5.4's 255-length edge cases decide whether LeapNext's join cuts at 255 or raises 64.

**FPGA and Pi 400.** Neutral. DMA use is optional and already part of PLAN (source blocks, PLAN 254).

**Effect on parts.** Column B in section 5.

| Pros | Cons |
|---|---|
| Strings take their length, not 256 B: 4,095 string ids stop costing up to 1 MB | The one design that reintroduces a heap and fragmentation; Leap rejected it (R10_7 alt F) for hot-path cost and relocation risk |
| String temporaries stop being "8 x 256 B in fixed RAM" (frees slot-7 room; a D1 donor, but see section 6) | P5.4 (strings) becomes a larger part, in the part with the most oracle risk (255 edge cases, join overflow, `INSTR`) |
| Makes "no hard limit for strings" literally true | Needs a spike for the string budget (<= +10%) before P5.4's plan |
| Handles are the locators PLAN already has, so the format change is small | Compaction adds a relocation rule on top of R4 and BREAK latency |
| | More tests: T3c/T3r equal Leap only up to its 31 characters; the 255 behaviour is new ground either way |

### Design C: B plus a run-time arena for the fixed 15K (`$A000-$DBFF`)

**What it is.** Replace the fixed 11K control stack and 4K run-time table (PLAN 217-218) with one two-ended arena sized at `RUN`: the run tables carved at their exact size from the compile counts (numbers 5 B, locators 3 B, PLAN 218), and the control stack growing from the other end until it meets the tables, then spilling to banks (P6.4). This is **Leap's own recommended design (R10_7 section 15, "alternative B")**, carried to banked RAM [R R10_7 lines 608-630; 15.4 table]. The variable table gets a base pointer in RAM (`SYMTAB_PTR`-style); Leap estimated variable access 4 T faster and FOR/CALL +20-40 T per event [D R10_7 15.4 row B, not re-checked].

**Clients served.** B's, plus the run tables and the control stack.

**Fixed RAM and slot 0 [G].** Slot 7 or system area: about 16 B of bases (Leap counted about 16 B [R R10_7 section 15.6 RAM table]). Slot 0: about 30-60 B for the base-pointer variable accessors [G]; Leap's own change in HOME was net negative (about -320 B) because it removed fixed-table code [D R10_7 15.6, estimate]. Whether the same gain exists in LeapNext is **not verified**.

**Cost.** Variable access gets one load of a base pointer (Leap: about -4 T net because the tier compare goes away [D]). `FOR`/`PROC` events: +20-40 T [D]. Both are inside PLAN's +3% budget for P2-P4 only if measured: **could not verify**. It is the one design that changes P4.2's fixed-RAM map (PLAN 217-219).

**Exhaustion.** Tables and stack meet: error 6 `STACK` or 64, as Leap [R RAM_EFFICIENCY_RESULTS.md:173-175]. The arena can no longer be "too small to run": the 800-number ceiling (row 16) becomes the arena size.

**Effect on parts.** Column C in section 5. P4.2's size and acceptance (739 depth) change.

| Pros | Cons |
|---|---|
| Lifts rows 16 and 17 as a total: 800 numbers is no longer a ceiling; a program that uses few variables gets more stack | Changes P4.2 (the map and the 739 test) and the P4.2-P4.4 order of risk, before the oracle has run P4 |
| It is Leap's own measured design, not a new invention | The variable accessors are the hottest code in the VM; any mistake is global |
| D1: gives back the slack between worst-case and actual sizes | Does not create fixed RAM: the arena is the same 15K; the gain is at run time only and is **not quantified** here |
| Control-stack spill (P6.4) and the arena become one mechanism | WIDE ids (P6.2) and run-table layout are tied to it; expected_diffs and T3c bytecode compare (until P6.3) must be checked |

### Option 0: PLAN as written (for comparison)

| | What | Pros | Cons |
|---|---|---|---|
| 0 | P5.1 "bank allocator" with a bitmap and a map, FILL's four banks reserved by formula, each later part carving its own | No new design; the smallest P5.1 | Each part owns its policy; no owner of "out of memory"; `DIM` can starve FILL and the editor; row 35 stays a fixed 32K; the owner's "something to manage that memory" is not met |

### Options side by side

| | 0 PLAN as is | A bank pool owner | B + heap | C + arena |
|---|---|---|---|---|
| Hard limits lifted (rows) | 0 beyond PLAN's | 35 and policy for 11, 17, 27, 28, 29, 31, 32 | A + 21, partly 20 | B + 16, 17 |
| Slot-7 bytes [G] | 0 | 16-470 | +16 | +16 |
| Slot-0 bytes [G] | 0 | 0-120 | +150-250 | +30-60 |
| Bank 0/other [G] | 0.5K (PLAN) | +0.15-0.3K | +0.5-0.8K | +0.1-0.2K |
| Hot-path change | none | none | string assign and deref | all variable accesses, `FOR`/`CALL` |
| Far calls a frame | PLAN's | PLAN's (claims are statement-time) | PLAN's if the alloc path is in slot 0 | PLAN's |
| Relocation hazard | none | none | yes (compaction) | none |
| Oracle risk (T3c/T3r) | PLAN's | low (reserve and error codes) | medium (strings) | medium (P4.2 bytecode-equal phase) |
| Needs a spike | no | yes, mapper hit/miss cost | yes, string budget | yes, accessor cost |
| FPGA / Pi 400 | neutral / not tried | neutral / not tried | neutral / not tried | neutral / not tried |

## 5. Effect on each part (P4.1 to P12.7)

"Size" is the change to the part's row in PLAN 5.1 (lines 531-574). All figures are [G] unless a source is given.

| Part | Design A | Design B (adds to A) | Design C (adds to B) |
|---|---|---|---|
| P4.1 census | add the manager's cells (owner table, floor, marks) to the census; no size change | + free-list heads | + arena bases; the census must include the map change |
| P4.2 fixed RAM | place the manager cells (up to about 470 B, see section 4); place the D1 shadow (768 B) | string temporaries could shrink (a donor, not yet measured) | **changes**: run table and control stack become one arena; 739 test and the `crash.*` `post` checks (4) still apply [R PLAN 532, 691-692] |
| P4.3 windows | the pool and code window take banks from **fixed banks**; the allocator does not exist until P5.1, so P5.1 must adopt them as owned (decision, section 6) | none | none |
| P4.4 code into banks | none | none | none |
| P4.5 address view | none | none | none |
| P5.1 allocator | **row becomes the manager**: owner and lifetime, floor, statement-time claim and release, FILL's banks as a claim, `FREE()` from it. Budget grows (0.15-0.3K bank 0, 16-120 B slot 0). Replaces "reserves `$18`-2..-5" (PLAN 537) | + size-class heap (0.5-0.8K) | none more |
| P5.2 arrays | `DIM` claims banks from the pool; error 64 on failure; the `mem.oob_*` and `dim.big.*` checks stay | small arrays could live in the heap | none |
| P5.3 Array Store | lifetime "program"; the store's survival over `RUN` and the clear-on-edit rule (R10_7 section 8) are stated in one place | none | none |
| P5.4 strings | none (records stay 256 B, 8 temps) | **larger**: exact-size strings, handles, compaction; the 255 edge-case tests and `mem.strarr_*` / `dim.bigstr.*` checks (6) apply [R PLAN 540, 695] | none |
| P5.5 numbers | `FREE()` and `BANKS()` read the manager (`FREE()` counts banks, PLAN 431) | `FREE()` gains sub-bank slack | none |
| P6.0 spike | add the remap count of manager calls | add string-heap cost | add accessor cost |
| P6.1 source | blocks come from the pool; the floor keeps an editor insert possible when memory is full | none | none |
| P6.2 compile space | second logical map (finding 1); WIDE ids | none | arena bases tied to WIDE ids |
| P6.3 code banks | claim banks; the link is the bank's last far jump (PLAN 256) | none | none |
| P6.4 spill | the control stack claims banks; exhaustion is error 6; **a runaway recursion must still stop** (`corpus:proc.runaway`, section 7) | none | spill is the arena's second end |
| P6.6 session file | the image holds data-space contents; the manager's directory is rebuilt from chain heads, not saved | handle format needs a layout id | arena sizes need a layout id |
| P7.1-P7.2 pictures, sprites | none: video RAM and sprite shapes are the chip's (row 10) | none | none |
| P8.1-P8.3 files, handles | none: handles and their buffers are the storage part's (row 5); `LOAD` buffers could be claims | none | none |
| P9.1-P9.2 web, link | none found | none | none |
| P10.3 `MEMCOPY` | none: PLAN 1.7 restricts it to place 0 within `$4000-$9FFF`, place 2, and fill, so a user cannot write manager banks [R PLAN 314] | none | none |
| P11.x, P12.1-P12.6 | none (P12.5's frames keep "at least 739") | none | P12.5 frame layout is arena-sized |
| P12.7 user windows | none | none | none |

**D1 (the 768-byte shadow).** The shadow must be readable by the text driver without a far call, so it needs always-mapped RAM: slot 7. A manager cannot supply that. Candidates named in the P3.6 note and the owner's question:
- **Machine stack** (2K, row 19): not shrinkable until a measurement exists; PLAN tests far-call depth to 8 only.
- **String temporaries** (8 x 256 B = 2K, row 20): the largest slot-7 block that scales with a program. Under B it could be 2-4 temps in fixed RAM and the rest in the heap, giving back up to about 1K [G, estimate]. That is a design B result and **not available before P5.4**.
- **Control stack** (11K, row 17): shrinks only with C, at P4.2.
- **Run-time tables** (4K, row 16): same as the control stack.
- **Today's answer, independent of any manager:** P3.6's option B at `$E800-$EAFF` (changing one EQU, prototype passed T3r/T3c 953/953) [R P3.6.md:100,106]. Whether `$E800-$EAFF` is free of P4's plans is "Not checked [U]" in that note [R P3.6.md:100]. A manager study cannot answer it; P4.2's map does.

## 6. What must be decided before P4.1 starts

The owner can leave design B and C open. These must be settled first, because P4.1 (census) and P4.2 (map) cut the layout:

1. **Is any of the 15K (`$A000-$DBFF`) to be run-time sized (design C)?** If yes, P4.2 changes; if the answer is "not yet", record it as a door left open: P4.2 keeps the run-table base and the control-stack top as variables, not constants, for 0 extra cost [G]. This is the only decision that gets more expensive after P4.2.
2. **Where do the owner byte table and the second logical map live** (slot 7 vs a bank)? This sets how much slot-7 room P4.2 reserves (16-470 B, row 40). PLAN has a gap here (finding 1).
3. **Does P5.1's allocator move earlier**, so that P4.3's "fixed banks" are claims? The alternative is P5.1 adopting P4.3's banks as owned. I recommend the alternative (no change to P4's order), but it is a decision.
4. **The minimum RAM and the refusal threshold**: PLAN 338 still says `$18` >= 16 banks (128K) and "128K for boot, refusal and out-of-memory" tests (PLAN 438, RUNBOOK.md:214, TEST_PLAN.md:65); PLAN_EDITS_PROPOSED entry 17(a)-(c) is DECIDE [R]. With a floor policy the refusal threshold and the floor are related: the floor needs a minimum number of banks to be sensible [G].
5. **The exhaustion error**: `OUT OF MEMORY` (64) everywhere except the control stack (6), as Leap does (row 45). I recommend this; confirm.
6. **The lifetime of arrays across an edit** (R10_7 section 8's hazard): is "edit clears arrays" kept, or does the Array Store survive edits? PLAN 539 says only "survives `RUN`".
7. **D1** (section 5): a separate decision, owed to P3.6.

## 7. Risks

| Risk | Detail | Mitigation [G] |
|---|---|---|
| **Fragmentation** | A has none inside a bank (clients use whole banks; a chain is not contiguous). B introduces it (size classes, freed strings). The 28-byte bitmap is fine; one big contiguous request does not exist because everything is by the 8K window | A first; for B, size classes plus between-statement compaction; or measure before building |
| **Window spanning a bank boundary** | A record crossing an edge needs the pair L, L+1 mapped; logical neighbours need not be physical neighbours, which PLAN already handles (PLAN 257). Heap objects (B) must not exceed 8K and must be placed so the pair-map covers them | Objects are capped at 255 B (strings) or a bank (arrays) |
| **Mapper overhead and the 200-remap budget** | Each slot write is a full `bus.remap()` on the host [R PLAN 625]. A claim at growth time is about 1-2 remaps; the hot path stays PLAN's | Spike in P5.0; measure remaps a frame in T5 |
| **BREAK and errors inside a claim** | A statement-scope claim (FILL) must be released on `BREAK` and any error; R6 gets one more step [R PLAN 324]. A claim that fails halfway (`DIM` of two arrays) must leave no partial state | Claim-all-then-commit; the release step in `GATE_ERR` |
| **Runaway recursion** | `corpus:proc.runaway` expects error 6 `STACK` [M, below]. With P6.4's spill, recursion uses every free bank (about 470K / 14 B = about 33,000 frames [G]) before stopping, and that drains the pool the editor needs | A floor; a cap on the control stack's share; test that it stops in bounded time |
| **T3c and T3r against Leap's limits** | Of 953 recorded T3r cases [M `out/baseline/t3r.json`], **11** end in run-time error 64 (`NOMEM`): `arr.dim_huge` (`DIM a(30000)`), `dim.big.8000` to `.32767` (5), `dim.bigstr.*` (4: 1000 x 32, 3000 x 32, 2100 x 32, 300 x 255), and `manual:app.verr.ve64`; **2** end in error 6 (`proc.runaway`, `manual:app.verr.ve6`). On 512K most of the first nine will now succeed, so they belong in `expected_diffs.json` as lifted limits (PLAN 7.2) and in the `post` checks of P5.2/P5.4 (PLAN 691-695). The two error-6 cases must still end in error 6 | Decide per case: lifted (diff) or kept (exhaustion test on a 128K or small machine in a unit). Limit tests name their machine (PLAN 438) |
| **Programs that hit Leap's limits** | A program that relies on a Leap error (`DIM` too big gives 64; a long join cut at 31) behaves differently when the limit is lifted. PLAN accepts this as lifted limits (OD11, PLAN 437-455), and only 64 and 6 are visible in the corpus | Keep the error codes where memory truly runs out; list the lifted cases in `expected_diffs.json` |
| **Statement-time claim failing where a fixed banks could not** | FILL starts with all banks used by arrays: error 64 where P3.5 works. P3.5's fixed banks guarantee FILL on 8+ banks | Floor of 4 banks for FILL and 1 for the editor; `DIM` sees the floor |
| **Slot-0 and P4 sequencing** | The manager hot paths cost slot-0 bytes; PLAN's slot-0 figures are estimates until P4.4 [R PLAN 156] | Keep every hot path (B, C) behind a spike and a measured room |
| **Owner byte table cost in slot 7** | 224 B vs 192 B free | Put it in bank 0; scan at statement time |
| **Review load** | P5.1 is a level-F part under all P5-P6 parts | Split: P5.1a bank pool and lifetimes; P5.1b FILL claim and statement scope |

## 8. Recommendation and staged plan

**Recommended: design A, written as the definition of P5.1. B and C stay open, each behind a measurement. Nothing is built before P5.**

Staged plan (P3.7 stays the autonomous stopping point: nothing below changes P3.6, P3.7 or any code before it):

| Stage | When | What | Who decides |
|---|---|---|---|
| 0 | now | Owner reads this study. Decisions 1-7 of section 6 (the first two before P4.1) | Owner |
| 1 | P3.6, P3.7 | **No change.** FILL stays on its fixed banks (`LN_SCRTOP`); D1 answered on its own (P3.6) | - |
| 2 | after H1, in P4.1 and P4.2 | Census lists the manager cells; P4.2 reserves the manager's slot-7 room and leaves the run-table base and control-stack top as variables; P4.3's mappers save and restore window shadows as P3.5 asks [R PLAN 237] | P4.1 plan review |
| 3 | P5.0 (new, level L spike, before P5.1) | Measure: mapper hit and miss, claim and release, remaps a frame; string-record waste in the corpus; a go/no-go for B | L-level reviewer, then Opus reads it in P5.1's plan review (same pattern as P6.0) |
| 4 | P5.1 | Build A: owner and lifetime, floor, statement-time claim and release, FILL becomes a claim (`LN_SCRTOP`'s formula replaced), `FREE()` | Opus F review |
| 5 | P5.4 | B only if stage 3 says go | Owner and Opus |
| 6 | P6.0 and P6.4 | C only if stage 3 says go and the owner wants no run-table ceiling | Owner and Opus |

This keeps P4 as planned, uses only what P5.1 already has to build, and puts every hot-path decision after a spike.

## 9. PLAN edits this would need (a list only; PLAN.md is the owner's)

For design A (the recommended one):
1. **PLAN 0.1 / 0.2:** add a decision "OD19: memory manager" with the owner's quote and the choice A/B/C.
2. **PLAN 1.4:** add rows for the manager's slot-7 state (owner table, floor, lifetime marks) and for the second logical map (compile space); correct the "allocator bitmap (28 B), data-space map (256 B)" line (PLAN 220).
3. **PLAN 1.5:** add a "lifetimes and claims" paragraph (statement, run, program, source, session); state what survives `RUN` and what an edit clears (Array Store, PLAN 539).
4. **PLAN 1.6:** add the manager's entry points to the far-call list; state which are slot-0 fast paths.
5. **PLAN 1.8 (R6):** add the step "release statement-scope claims (FILL scratch)".
6. **PLAN 1.9:** change "`$18` >= 16 banks" (PLAN 338) to the refusal threshold the owner picks, and "Fixed RAM is zeroed; the allocator and maps are built" (PLAN 340) to include the manager's tables.
7. **PLAN 3.1 (FILL row, PLAN 405):** "scratch in four fixed high banks" becomes "scratch claimed for the statement".
8. **PLAN 3.3:** add rows for FILL scratch, and the exhaustion error (64, and 6 for the control stack); keep "Limit tests name their machine" and remove the 128K tests if O5 is confirmed (PLAN_EDITS_PROPOSED entry 17(b)).
9. **PLAN 5.1:**
   - P4.1: census includes the manager cells.
   - P4.2: manager room in slot 7; run-table base and control-stack top are variables.
   - P4.3: note that its "fixed banks" are adopted by P5.1.
   - P5.0 (new): a level-L spike with its go/no-go.
   - P5.1: rewrite the Goal to "bank pool owner with lifetimes, a floor and statement-time claims; FILL's four banks become a claim"; budget "0.5K slot 0 + bank 0" becomes the measured figure; tests add "FILL on a machine with free banks only above the floor", "release on BREAK", "`DIM` cannot take the floor".
   - P5.2-P5.4: acceptance tests name the machine size for each limit case (7.2).
   - P6.1, P6.4: claim from the pool; P6.4 adds the runaway-recursion stop test.
10. **PLAN 7.2:** `expected_diffs.json` classes: add "lifted by the manager" for the 9 dimension cases listed in section 7.
11. **PLAN 10:** add "Whether the 256-byte maps for the compile space and the data space are both needed at once" and "cost of a claim and a mapper hit on a Pi 400".
12. **PLAN 11:** add the owner decisions of section 6.

For B or C (only if chosen): PLAN 1.5 (the heap and the handle format), PLAN 1.4 (the arena), P5.4's Goal and budget, P4.2's Goal, and the speed budget rows for strings and arrays (PLAN 611-612).

## 10. Not verified

- All T-state, byte and bank-size figures for A, B and C are estimates [G]; none is assembled or measured. The 36 T for a slot-register write assumes the `$27`/`$2F` register pair PLAN 1.6 describes and standard Z80 timings.
- Where the second and third logical-to-physical maps are budgeted (finding 1). I did not find it in PLAN, STATUS or the part notes I read.
- Whether the compile space and data space live together in memory at once (affects whether two 256-byte maps are needed).
- Whether `$E800-$EAFF` is free of P4's plans (P3.6's own "Not checked [U]").
- That `LP` R10_7's variable-access gain (about -4 T) carries over to LeapNext's accessors.
- The simulator's DMA timing (the HW doc says "invented"); no design depends on it.
- Whether the P3.6 builder's final D1 choice and the P3.6 figures changed after I read the note (the other agent is building P3.6 in the live tree).
- The Pi 400: everything is **not tried on a Pi 400**.
- The count of Leap-limit-dependent programs beyond the 953 recorded cases (corpus counts above are the only data).
- The meaning of "window sizes" in the owner's quote (section 1.1, finding 3 states my reading).
