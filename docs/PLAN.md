# LeapNext: PLAN.md rev 1 (2026-12-10; build-state pass 2026-12-11)

LeapNext is Leap V2 BASIC rebuilt as the ROM of the Hardware-IDE "full machine": SCLD 2, added memory, command ROM
banks, DMA, second AY, storage `c:`, network `w:`/`n:`, new keys and settable speed.

**PLAN.md rev 1** is the revision of `PLAN_DRAFT.md` (kept unchanged for history) after `PLAN_REVIEW_1.md`. The owner
approved it on 2026-12-10. The same day it had a consistency pass, and a pass applying the P0 reviews
(`docs/parts/P0.1-P0.2_check.md`, `P0.3_plan_review.md`, `P0.4_plan_review.md`). A further pass on 2026-12-11 made PLAN match the build after P3.5 (`docs/PLAN_EDITS_PROPOSED.md`; owner-approved as a batch, apart from the entries marked DECIDE there, which are not applied). A second pass on 2026-12-11 applied `docs/PLAN_EDITS_MEMORY_MANAGER.md` and the 512K entries of `docs/PLAN_EDITS_PROPOSED.md`, on the owner's decisions of that day: **OD19** (design A of `docs/MEMORY_MANAGER_STUDY.md` is the definition of P5.1: one owner of the non-fixed bank pool, owner and lifetime per claim, reserve floor, statement-time claims; FILL's four banks become a claim released on error or BREAK); P4.2 keeps Leap's one 15K run-time carve (design C not adopted, B deferred); LeapNext refuses to boot below 512K RAM with a message (minimum 512K, O5); string temporaries capped at **4** (Leap's own count; the 768 B attribute copy stays at `$E800`); FILL's far-call ceiling applies at normal speed only; FILL works in all modes. It also added the P3.7 far-call acceptance and the P3.6 note's hold-rule edits to 1.8 and 1.9. A third pass on 2026-12-11 applied the owner's "accept all" rulings of that day (STATUS.md, OWNER RULINGS 2026-12-11): three user handles (P8.3), `$0055` is 0 from P2.1, G2b, the P3.6 row, the `--all` wording, the 512K needs rule for H1, and the PLAN 10/11 items. Section 9 answers every finding of the review;
section 0.2 lists the owner's decisions.

Nothing in these two trees was changed, built or run:
- `~/2068-Leap`: HEAD `29356c7`, which is tag `v2.1.2-emu.1` plus 2 commits. Its working tree already has unrelated
  local edits.
- `~/Projects/2068-Hardware-IDE`: HEAD `51796b6`, clean.

**Paths:** HW = `~/Projects/2068-Hardware-IDE`, LP = `~/2068-Leap`, LN = `~/Projects/LeapNext`.

**Marks:**
- [R file:line] I read it in the source myself.
- [Rev1] taken from `PLAN_REVIEW_1.md` and not re-checked.
- [Survey 01]/[Survey 02]/[Survey 03] taken from `docs/survey/0n_*.md` and not re-checked.
- [G] a design choice or an estimate of mine.
- [M] a figure measured and recorded in the part note named (2026-12-11 pass).
- [D] taken from the part note named and not re-checked in source (2026-12-11 pass).

## 0.1 Names used in this plan
| Name | Means | Where |
|---|---|---|
| Rev1-C1, Rev1-H1..H4, Rev1-M1..M9, Rev1-L1..L8 | finding C1, H1 ... of `PLAN_REVIEW_1.md` | section 9 |
| **H1-H4** | proposed changes to the Hardware-IDE, **and nothing else** | section 8 |
| SIM1-SIM6 | survey 03's proposed simulator changes. None is needed | section 8 |
| R1-R9 | interrupt and switch rules | 1.8 |
| B1-B3 | compatibility breaks | 1.7 |
| OD1-OD21 | owner decisions | 0.2 |
| P0.1 ... P12.n | parts | 5.1 |
| T0-T6, T3c, T3r | test tiers. T3c = compile parity, T3r = run parity | 7.1 |
| Q-nn, N-n, D11-DISP (a big-float display defect, fixed in Leap) | ids from LP's defect register and decision reviews; each use names its LP file | LP `docs/V2_DEFECT_REGISTER.md` |
| F / C / L | review levels: full, code-only, light | 5.0 |

## 0.2 Owner decisions (OD1-OD18 on 2026-12-10, OD19 on 2026-12-11, OD20 and OD21 on 2026-12-16)
| # | Decision |
|---|---|
| OD1 | LeapNext is a replacement ROM for the Hardware-IDE machine. It is used in the lab and on the Pi 400 |
| OD2 | The added memory is used natively: no `*` copy-through workarounds |
| OD3 | Functions are included (`KEY()`, `TOUCH()`, `SPEED()`, `OPEN()`...) |
| OD4 | Stock words that Leap dropped deliberately stay out. Spelling is Leap-style |
| OD5 | **Exception to OD4:** `COPY`, `DELETE`, `OPEN` and `CLOSE` are reused with new Leap-style meanings, with no line numbers and no `#` streams (section 2) |
| OD6 | V2 omissions that were cut only for ROM room are added: `INSTR`, `ELSEIF`, `ASN`/`ACS`/`ATN`, and the rest of section 2's "cut for room" rows. Deliberate omissions stay out |
| OD7 | Packages become built-in |
| OD8 | Hardware-IDE rules: FPGA feasibility, works on a Pi 400, one machine in three forms, no software-only devices |
| OD9 | Tests: the baseline is built once, unchanged code is never rerun, and the summary can be read by a script |
| OD10 | Sonnet builds; Haiku does routine work; Opus reviews each part's plan and code. Anything above Opus needs the owner, except Fable as in 5.0 |
| OD11 | Limits that exist only because of memory are lifted (section 3.3) |
| OD12 | Useful HW `*`/`@` features are adopted in Leap spelling (section 3.2) |
| OD13 | Tape is dropped. All storage is `c:` (an SD card in the FPGA form). No package ABI compatibility |
| OD14 | SCLD 2 and added memory only. No fallback beyond a refusal screen |
| OD15 | No ULAplus. Hi-colour `MODE 1` is dropped (section 3.1) |
| OD16 | Leap's memory layout may change freely |
| OD17 | **Approved:** H1 (after P3; P11 at the latest); breaks B1-B3, old cell-sprite and hi-colour `MODE 1` programs, and new reserved words; the P12 scope as listed in 5.1; `INPUT "prompt"; v` (one variable; section 2); the 20 corpus `post` memory-safety checks become T2 units in P4.2, P5.2, P5.3 and P5.4, not dropped (7.2) |
| OD18 | **Not approved:** H2, H3 and H4. They are optional and not needed now |
| OD19 | **Memory manager** (`docs/MEMORY_MANAGER_STUDY.md`, design A; owner, 2026-12-11): P5.1 is **one owner of the non-fixed bank pool**, with an owner and a lifetime for every claim, a reserve floor, and statement-time claims. FILL's four scratch banks become a claim, released on error and `BREAK`; this replaces the fixed banks `$18`-2..-5 of O1 and O5. P4.2 keeps **Leap's one 15K carve** for the run tables and the control stack (no run-time arena). The sub-bank string heap is **deferred**; its spike comes before P5.4. P4 caps string temporaries at **4** (Leap's own count) so the 768 B attribute copy stays at `$E800`; FILL's touched-cell table may leave fixed RAM. The far-call ceiling applies to FILL at normal speed only, and FILL works in all modes. **Below 512K LeapNext refuses to boot, with a message** (minimum 512K, O5) |
| OD20 | **One complete release, in fewer steps** (2026-12-16). Every planned feature stays. The parts left after P6.4 are done as the 13 steps of 5.3, with one release at the end (P11 and P12.8 merge into step 13). The P2.1 address pins are removed in step 1. Speed stops only on the limits against Leap in 6.1; per-part shares and the caps against `ref-p37` are reported, not enforced. One Opus code review a step, with a plan review only for memory layout, file formats, interrupts or error handling. STATUS is one page |
| OD21 | **Results of existing programs may change, and limits without a technical reason go** (2026-12-16). Keeping Leap's output is no longer a reason to leave an improvement out. T3 stays as it is: a chosen difference is listed in `expected_diffs.json` with this decision as its reason; an unlisted one is still a failure. **Approved:** (a) step 2: whole numbers without decimals, and other decimals without trailing zeros (`3.5`); (b) step 7: one-line `IF ... THEN statement`, DELETE in `INPUT`, `INPUT` into an array element, `DIM` with any whole-number size that fits, eight float temporaries, `_` in names, `^`, and `INT` rounding down (`INT(-3.5)` = -4). `DIV` and `MOD` stay as they are. Line numbers, `LET`, `GOSUB`/`RETURN` and `READ`/`DATA` stay out |

---

## 0. Decisions in one screen
1. **ROM banks are switched by the command hardware's `$32`, shown over slot 1.** A write shows bank n
   [R HW core/command-hw.js:257; core/mapper.js:83-89]; up to 255 banks of 8K [R mapper.js:29,37]. The simulator
   needs **no change** to build and test LeapNext.
2. **The doors are made inert by mapping slot 0 to RAM.** At boot, a shim copies HOME `$0000-$1FFF` into an
   added-memory bank, maps that bank into slot 0 with `$10`, and write-protects slot 0 with `$19` (1.3).
   - From then on chunk 0 is never "stock HOME", so every door that checks for HOME is dead
     [R doors.js:30-37,79; command-hw.js:116,222,226; config.js:135,157].
   - The one door left is `$0055`, which acts on any fetch at that address [R command-hw.js:201-210,223]. From P2.1,
     LeapNext keeps no instruction there (it holds the KTAB pairing byte as data; T0 `no0055` is a gate).
   - This fixes Rev1-C1 (Leap's `MATH_COMPARE16` is at `$0D31`) and Rev1-H1 (bank H shown with `$32` = `$FF`).
3. **Memory map** (1.4 has the details):

   | Slot | Address | Use |
   |---|---|---|
   | 0 | `$0000-$1FFF` | ROM, as a write-protected RAM copy |
   | 1 | `$2000-$3FFF` | ROM bank window (bank H = HOME's upper half; from P4.4 bank H is the run unit and bank 3, the compiler, is shown only inside a compile call; `PEEK` of this range at RUN reads bank H) |
   | 2-3 | `$4000-$7FFF` | data-window pair; from P4.3 fixed banks F-6/F-7 shown permanently: segment 2 and Array Store `$4000-$5BFF`, pool `$5C00-$7FFF` |
   | 4 | `$8000-$9FFF` | code window; from P4.3 the bytecode, bank F-8 (8,192 B) |
   | 5-6 | `$A000-$DBFF` | **run-time region, 15K, carved as Leap carves it (from P4.4b, not P4.2)** (OD19): at `RUN` the run tables (numbers 5 B each; string and array locators 3 B each) are cut at their exact size from the top, and the control stack (`FOR`/`PROC` frames) grows down to one limit cell (as built at P4.4b; the compile stack stays in the pool, owner ruling 2026-12-12). **From P12.4:** `$A000-$A31F` holds `PLAY`'s three strings and player cells, and the run tables and control stack stop at `$A320` (`RT_FLOOR`) | stock | never |
| 6 | `$DC00-$DFFF` | VM operand stack, 1K (Leap: 124 B); built at P4.4b as a paged stack of 4 x 85 entries. The calculator stack stays in slot 7 (owner ruling 2026-12-12) | stock | never |
| 7 | `$E000-$E3FF` | system variables, ISR state, bank and window shadows, allocator bitmap (28 B), **one 256-entry logical map** (data space counts up from 0, compile space down from 255; there are at most 224 physical banks), the manager's claim cells and floor (about 16-32 B [E review]), array descriptor cache (8 x 16 B; at `$EB00-$EB7F`), the P4.3 window cells `RAM_WIN` at `$E2F8-$E2FF` (8 B: `WIN_SH` 3, `WIN_POOL_LO/HI`, `WIN_CODE`, `WIN_FIT`; a named block in the canary's cluster list) | stock | never |
| 7 | `$E400-$E7FF` | string temporaries 1-4 (4 x 256 B): **capped at 4, Leap's own count** (`STRTAB_TEMP_COUNT equ 4`, a constant, not sized per program [D review H2]) (OD19) | stock | never |
| 7 | `$E800-$EAFF` | the text driver's **768 B attribute copy** (`ATTR_ADDR`, 1K-aligned: the code ANDs the address with 3; `hardware.inc` ASSERTs it) [R src/include/hardware.inc:70-71] | stock | never |
| 7 | `$EB00-$EBFF` | spare 256 B [G, from the address arithmetic] | stock | never |
| 7 | `$EC00-$F17F` | edit and list buffers (2 x 256), `CHUNK_BUF` 520, identifier buffer, file and network driver state, float temps | stock | never |
| 7 | `$F180-$F227` | user characters, codes 144-164 (Leap's 21; Leap's address 61824 is kept; no part plans more). P6.1 (plan review H3, as built): `$F228-$F4A7` the line buffers (`EDIT_LINE_BUF` 256, `DETOK_BUF` 256, `STR_FUNC_POOL`, `SRC_SCR` 48 B; `RAM_BUFS` 640 B); `$F4A8-$F4FF` spare | stock | never |
| 7 | `$F500-$F7FF` | P3's cells (text driver, keys, pixels, FILL; `F5_TCH` 384 B at `$F5C0-$F73F`), then spare. P4.1's census lists what is left | stock | never |
| 7 | `$F800-$FFFF` | machine stack, 2K | stock | never |
| hidden | stock RAM `$4000-$9FFF` under slots 2-4 | **the user's**: `PEEK`/`POKE`/`USR` addresses there (1.7) | - | - |

In P2-P3 (before P4.2) Leap's user-character table is `$F180-$F227` (21 characters) [R sysvars.inc:2439-2448, from P2.2]; `$F180-$F4FF` is P4's map. The gate cells stay at `$F500-$F504` (P4.2 plan review M1; Part A as built keeps them; the packed cells start at `$EB80`). Cells in the spare run: P3.1 `$F510-$F51A`, P3.2 `$F520-$F526`, P3.4 `$F540-$F556` (23 B) [D P2.2.md:277, P3.1.md:260, P3.2.md:191, P3.4.md:72]. P3.3 and P3.5 also added cells; their addresses are not listed here (P4.1's census finds them).

FILL's touched-cell table (`F5_TCH`, 384 B) is in fixed RAM only because the write-back wrote the attribute copy under slot 2 (P3.5) [R docs/parts/P3.5.md:21]; with the copy at `$E800` it may move into FILL's stack bank and leave fixed RAM (OD19). `F5_TCH` stays at `$F5C0`; no part is assigned to move it until a census shows a slot-7 need (owner, 2026-12-13). While the editor is up its bytes hold the undo copy of the last deleted line (`UNDO_*`, up to 258 B, P6.1) and the definition search's cells (`DEF_*`); FILL clears all 384 B before use, and the flag is cleared after every command.

`$C000-$DFFF` is free RAM from P4.4-2 (the EXROM is retired; no ROM byte reads or writes the range until P4.4b carves it). Until P4.4-2 it holds the EXROM (owner ruling 2026-12-12).

**Why this map:**
- Slot 1 is the only place a command bank can show [R mapper.js:83-89].
- Slots 5-7 hold everything the ISR or an absolute address touches, which follows HW's rule
  [R HARDWARE_CONTROL.md:124].
- Windows in slots 2-4 are fast [R mapper.js:80].
- HW's "Leap V2: slot 5 safe" [R HARDWARE_CONTROL.md:129] is wrong for a running Leap program
  [R v2_layout.inc:11-13,86-99]. Fixing that doc line is H4, which is not approved, so LeapNext does not rely on it.
- P4's mappers must save and restore the window shadows around FILL's slot use (a slot-0 mapper of 15 B is used from P3.5) [D P3.5.md:125].

**Recursion depth: the one rule (Rev1-M3).**
- Depth is **never below Leap's 739** for a one-parameter `PROC` (more saved values divide the same space, P12.5) [R LP 07_appendices.md:323]. P4.4b measured 1,267 frames (`CALL r(1266)`, `t2:p42-depth`); from P5.4 the 128 B of string temporaries leave the run tables and the measured maximum is 1,276 frames [M P5.4.md 13].
- The control stack shares the 15K run-time region with the run tables. With an empty program it holds about **1,097** frames of 14 B (Leap's 12 B frame plus 3-byte code addresses from P6) [E, review H1]; every added name takes table room from it. The 739 rule above still holds for a one-parameter `PROC`. The 14 B figure is the P6 estimate; today's 12 B frames give the measured 1,267 above.
- From P6.4 (as built, `docs/parts/P6.4.md`), frames spill to claimed banks: when a push finds the stack full, the oldest part (at most H/2 bytes, where H is the stack's room; never more than one bank) moves to a bank, cut at a T_CALL frame, and refills when the RAM stack empties. Depth is limited by `SPILL_MAX` = 16 banks (about 9H bytes of frames: 10,584 levels of `CALL r(n)` with an empty program since P12.5, measured; 10,602 at P6.4) and by the manager's floor, not by 739. With k saved values (P12.5) a level is 4 + 9k B, not 13. [M P6.4]
- Every other place in the LeapNext documents says "at least 739", meaning for a one-parameter `PROC`.

**Names (run-time region, 15K shared with the control stack):**
- All of Leap's maximums at once (251 numbers, 251 strings, 255 arrays) need 2.8K and fit.
- WIDE ids raise the id limit to 4,095 per kind. The total is bounded by the region: with the stack at its 739-frame minimum (one-parameter `PROC`) (about 10.3K) about 5.0K is left for tables, which is about 1,000 numbers or 1,670 strings or arrays [G, arithmetic: 15,360 - 739 x 14 = 5,014 B; /5 and /3]. P4.4b did not measure the name totals (WIDE ids come at P6).

### 1.5 Program data and window use
| Thing | Where | Format |
|---|---|---|
| Source | **source blocks**: banks of whole lines, chained. The DMA moves the tail inside a bank on insert and delete [R DMA.md:28,44]; a full bank splits | lines up to 255 characters (from P6) |
| Compiler input | `CHUNK_BUF` (P6.1: `CHUNK_SIZE` 264 B, slot 7; before P6.1 520 B), refilled one record at a time with a margin of 4 bytes (`CHUNK_MARGIN`; was 128), inside one map of the source block per call (P6.1 plan review H2) | P6.1 |
| Bytecode | code banks. A code address is the code-bank index (1 B) plus an offset (2 B); jumps and calls carry 3-byte targets; each bank ends with a far jump | from P6 |
| Data space | logical banks mapped to physical ones by a 256-byte table. Element address = 24-bit base + index x size. Window A = L and B = L+1, so a record crossing an edge is contiguous | from P5 |
| Array descriptors (Rev1-M4) | **a descriptor block in the data space**: 16 B each (kind and number of dims in one byte, 4 x dim, element size or width, 24-bit data address, 24-bit count; P5.2). The locator is the descriptor's data address. Slot 6 holds a 3-byte locator per array; slot 7 holds an **8-entry descriptor cache** (LRU by array id), so `a(i) = b(i) + c(i)` maps no descriptor bank inside the loop | P5 |
| Scalar strings | **a sub-bank heap in the data space (P5.4, design B)**: a 3-byte locator per variable in the run tables (offset low; class << 5 | offset high; logical bank); class 0 = no block (the empty string), classes 1-5 = a 16, 32, 64, 128 or 256 B block (content up to 15, 31, 63, 127, 255), aligned by size so a block never crosses a bank edge. Bank 0 allocates, frees (per-class free lists) and grows. A temporary is a 256 B record at `RAM_STRTMP` `$E400-$E7FF` (4 of them) | P5.4 |

**Lifetimes and claims (OD19).** Every claim has an owner and a lifetime, as Leap has them [R LP v2_layout.inc:113-127, via review M3; not re-read]:
- **statement**: FILL scratch, `LOAD` buffers; released on the statement's end, on an error and on `BREAK` (R6);
- **program**: data-space arrays, string-heap pages (data-holder claims, released with the arrays by `ARR_B_RESET`: `RUN`, `CLEAR`, any edit (inserting a blank line excepted), `LOAD`, `NEW`) and session variables, until any edit, `LOAD` or `NEW`; the compile space (symbols, fix-ups) lives with the program text;
- **run** (P6.4): the control stack's spill banks (a chain, at most `SPILL_MAX` = 16; `SPILL_NB` counts them): claimed when a push finds the stack full, released together at the VM exit (`V2_SPILL_EXIT`, after `KTAB_VM_RUN`), so the end, an error and `BREAK` all give them back;
- **until `NEW`**: the Array Store (it survives `RUN` and edits), source blocks, code banks.
The Array Store sits in its own logical range of the data space so it can grow without moving the run arrays [G]. A code-bank index is a physical bank number (banks never move).

**Compiler windows (Rev1-M4) [G]:**
- **Compile space** is a second logical space, like the data space, reached only through 3-byte references. It holds
  the symbol records with their hash index, the label and fix-up lists, and the session tables. It is mapped as a pair
  in slots 2-3.
- **Source:** `CHUNK_REFILL` saves the B shadow, maps the source block into slot 3 alone, copies one record into
  `CHUNK_BUF`, then puts B back. That is two remaps per source line.
- **Output:** slot 4.
- **No raw pointers across a map call.** Leap's absolute `RT_*_PTR` pointers [R v2_layout.inc:91-99] become 3-byte
  references or slot-6 offsets.
- **Spike P6.0** measures remaps per compile over the corpus before P6's budgets are trusted.
- At run time, slots 2-3 are the data space and slot 4 is code.

### 1.6 Far calls and mappers
- **P2-P3:** `CALL FARCALL` followed by `DB bank, DW address` (6 bytes a call site), because every RST is taken
  (Rev1-H2).
- **P4:** the RSTs are re-assigned as the core is re-homed (P4.4; owner ruling 2026-12-12):
  - `RST $30` = FARCALL (`jp FARCALL` at `$0030`; 4 bytes a site, +4 T), from P4.4-2; `CALL FARCALL` stays valid. Leap's compile-error shortcut (`RST $30` today) becomes `jp COMPILE_RAISE_ERROR` inside bank 3, from P4.4-1.
  - `RST $08` and `$20` = compiler (bank-3 entry slots from P4.4-1), `$10` and `$18` = VM, `$28` = calculator.
- **The gate** pushes the bank shadow, writes `$27`=`$32` and `$2F`=bank, calls, then restores. It keeps A, F, BC, DE
  and HL, as HW's gate does [R COMMANDS.md "The gate"].
  - **Fast path:** if the target bank is already shown, the gate is a plain `CALL`, with no `OUT` and no remap.
  - **Form (P2-P3):** `CALL FARCALL / DB bank / DW target`, unconditional `CALL` only; bank `$FF` = bank H; the target is any HOME address. The register contract, the callee row and the `GATE_ERR` precondition are in `docs/parts/P2.2.md` (contract table). Cost 419 T (far) / 189 T (near) [M]. `GATE_ERR` is the error entry (A = code) [D P2.2.md:273].
  - **FARJP** is the same without the return. It is **not built** (P2.2 does not list it): the first part that needs a bank-to-bank tail jump builds it (about 25 B [G]); it must not be used from HOME code (no return frame restores the bank).
  - `CTX_BANK` is the bank the error path selects.
- **Mappers (all in slot 0):**
  - `MAP_DATA L`: slots 2+3 = `map[L]`, `map[L+1]` (P5.2: an array access borrows the window pair and leaves it, the next access compares `WIN_SH` and remaps only when it differs; the pool pair is restored at the VM's exit);
  - ~~`MAP_CSPACE L`~~ (P6.2, as built, D2): there is no such mapper. The compile space is one logical bank at a time in slot 2 (`CS_SHOW`, a plain `MAP_S2` with a shadow test; one window, records never cross a bank edge); the logical banks count down from 255 in the one 256-entry map, and logical bank 255 is the pool-low bank itself (D13);
  - `MAP_SRC b`: slot 3 only;
  - `MAP_CODE c`: slot 4;
  - `MAP_VIDEO v`: `$E0`/`$E1` with `$48` = v;
  - `MAP_STOCK n`: slot n = `$FF`.
  - Each mapper skips the `OUT` when its shadow already matches.
  - **Built in P4.3 (names and figures, measured at the part)**: `MAP_S2`, `MAP_S3`, `MAP_S4` (17 B each; shadow written before the `OUT`, R4; unknown = `$FE`): hit 45 T / 0 remaps, miss 99 T / 1 remap [M, P4.3 note 2.4; the build re-measures them by symbol with `t1:p41-mapper-cost`]; `MAP_P2`, `MAP_P3`, `MAP_P4` (restore a slot from its `WIN_*` cell); `MAP_POOL` (slots 2 and 3, the 4 B form `call MAP_P2 / jr MAP_P3`: 148 T both hit, 256 T both miss [M, P4.3 code review L2]); `WIN_BOOT` (cold start, halts below 64 banks); `WIN_RESHOW` (marks the three shadows unknown and re-maps; the tail of `CHIP_ERR_RESET`, after the engine wait). `MAP_DATA`, `MAP_SRC`, `MAP_CODE` stay P5.1's names; `MAP_STOCK` is P4.5's.
- **The manager's entry points** (claim a bank for an owner and lifetime; release one; release a whole lifetime; free count above the floor) are in bank 0 behind the gate, because claims happen at statement time or when a client grows by a bank. A slot-0 fast path is built only if P5.1's T1 measurement of a claim shows a need (the review's estimate is 0-120 B of slot 0 [E]). Names and registers are set by P5.1's note.

### 1.7 BASIC's address view: `PEEK`, `POKE`, `USR` (Rev1-H3)
| Address | `PEEK` | `POKE` | `USR` |
|---|---|---|---|
| `$0000-$3FFF` | ROM (slot-0 copy; bank H in slot 1) | ignored, as on ROM | allowed (a ROM entry) |
| `$4000-$9FFF` | **hidden stock RAM**: the VM sets that slot to `$FF` for the access (the shadow records `$FF`) and puts the window bank back | same | the VM sets slots 2-4 to `$FF` for the call, then puts the three window banks back |
| `$A000-$FFFF` | fixed RAM | allowed (it can break the system, as in Leap) | allowed |

**Kept:** Leap's machine-code area at 30720 (`$7800`) [R LP v2_layout.inc:103; Rev1 cites manual examples
`kw.usr.1`, `kw.poke.1`], and the user characters at 61824.

`LOAD`, `SAVE` and `VERIFY ... CODE` use the same view for `$4000-$9FFF`; they refuse `$A000-$DFFF` (the live run tables and stacks) and the fixed cells (`$E000-$F17F`, `$F228-$FEFF`; P6.1 code review H1: `$F228-$F4FF` holds the line buffers again; the user characters `$F180-$F227` and `$FF00-$FFFF` stay allowed). The cold start zeroes `$4000-$9FFF` of the hidden stock RAM (the screen range included, owner 2026-12-13), so it holds no power-on noise.

**Compatibility breaks** (accepted, OD17; listed in `expected_diffs.json`):
- **B1:** (from P3.6) the stock screen (16384-23295) is no longer the picture. `POKE`/`PEEK` there changes nothing that is seen.
- **B2:** the system-variable addresses moved from `$8000` to slot 7.
- **B3:** the fixed area `$A000-$FFFF`, apart from the user-character table, is not reserved for user code.

**Guards:**
- `OUT` to a port whose low byte is `$27` or `$2F` gives error 15.
- `REG r, v` refuses `$10-$1F`, `$30-$3F`, `$4A` and `$F0-$FF`.
- `MEMCOPY` allows only place 0 within `$4000-$9FFF`, place 2 (video memory) and fill.
- `USR` code may change slots 2-4. It must leave slots 0, 1 and 5-7, `$19`, `$32` and the stack alone (documented,
  not enforced).

### 1.8 Interrupt and switch rules
| # | Rule |
|---|---|
| R1 | The ISR is in slot 0 and uses slot 5-7 RAM. It samples the new keys `$20-$23` every frame, keeps one latch slot (a level sample, not an OR-latch), **reading and restoring `$27`** [R HARDWARE_CONTROL.md:34-35], and uses no alternate registers [D P3.2.md:129-130]. The new keys have no latch of their own [R keyboard.js:26] (Rev1-L6). It never touches slot registers, `$19`, `$32`, the engine, DMA, storage or network. **From P12.4:** the interrupt may show bank 1 while a tune plays. It saves and restores `$27`, `$32` and `GATE_SHOWN`, does not use the gate, and in bank 1 touches only slots 5-7 and the second AY |
| R2 | After boot, slots 0 and 5-7 and `$19` never change |
| R3 | Only slot-0 code writes `$32` (from P12.4 also the music's interrupt stub, `rom/ln_pltail.asm`, which is in slot 0). Banks reach each other only through the gate. Checked at build time from the listing. The T0 check `r3` finds writes to `$32` by pattern at opcode positions, with an allowance table in `tools/t0.mjs` (bank 6 has 11 rows); a run-time port (`OUT` by a computed value) is outside it (guarded in P4.5). A bank may reach another bank only through a slot-0 far-call stub, which is a nested gate call and re-shows the calling bank on return (G2b; first use `B5_PRINT` to `B4_SCROLL`) [D P2.2.md:274, P2.4.md:223, P3.3.md:179] |
| R4 | Mappers write the shadow before the `OUT`. No raw pointer into a window is held across a map call |
| R5 | `$27` belongs to its writer until that routine's next call: select, then access at once. One routine may poll on its own earlier select (P3.1; `t4:p31-sel-isr` is the proof) [D P3.1.md:262-263] |
| R6 | The error path (not BREAK: it halts between instructions via `VM_HALTED`, where the windows are right by construction, FILL having restored them before it returns; since P3.1 BREAK and immediate-command errors also skip the chip reset; from P5.2 a BREAK may leave a data pair in slots 2-3, and the VM's exit restores the pool pair), in order: SP; `CTX_BANK`; window shadows marked unknown (the cells `$FE` come first, the window `OUT`s after step 4's engine wait, so every slot write follows a not-busy poll, R8; **built by P4.3 as `WIN_RESHOW`, the tail of `CHIP_ERR_RESET`**); wait for the engine and select the ROM's register set; DMA STOP; AY 2 silent; `$08` back to the user's speed; handles opened by the failing statement DISCARDed [R STORAGE.md:49]; statement-lifetime bank claims released (FILL's scratch): statement claims are released at `VM_ERR_COMMON`, after the window restore, and by a catch-all at the head of the shell's command loop (shell errors and BREAK do not pass `VM_ERR_COMMON`); not in `GATE_ERR` (built by P5.1; owner, 2026-12-13). P2.2 builds steps 1-2 for errors a bank routine raises by `jp GATE_ERR`, under a live `VM_RUN_SP`; each later step is added to `GATE_ERR` by the part that creates what it undoes; the chip-text reset (step 4) is a slot-0 call at the head of `VM_ERR_COMMON`; the handle DISCARD (last step) is built by P2.4 in `GATE_ERR` (`FS_UNWIND` when `FS_OWN` is not 0, 14 B). The order on the `GATE_ERR` path is `FS_UNWIND` before `CHIP_ERR_RESET`; they touch different parts [D P2.2.md:274, P2.4.md:222] |
| R7 | DMA only from main code, looping on MORE, with `BREAK` checked between pieces of copies longer than two pieces (P6.1: the editor's moves are at most two pieces and check nothing) [R DMA.md:37-46] |
| R8 | Engine commands only from main code, after a not-busy wait [R SCLD2_REGISTERS.md:167-169,245-250] |
| R9 | T0 build checks: no instruction at `$0055` (a gate from P2.1); no instruction at a watched address among those run before the shim maps slot 0; no `CALL`/`JP` from a bank into another bank's `$2000-$3FFF`; bank sizes and headers; per-bank CRC |

**P4.4 (owner ruling 2026-12-12):**
- **G2b exception, bank 3 only:** its code may use `RST $08/$20`, and slot-0 vectors and stubs may jump into `$2000-$3FFF`, because they land on bank 3's own entry slots (`$2010+3k`). T0 names the exception by label and count; G2b holds unchanged for every other bank.
- **R6:** `CTX_BANK` stays `$FF` (bank H), because the shell stays in bank H; no cell is added.
- **R9:** the watched-address scans cover banks 3-6.
- **Phase fence (a harness invariant):** every instruction fetch in `$2000-$3FFF` must be an instruction start in the listing of the unit that is shown (bank 3's when `GATE_SHOWN` is 3, chunk 1's when it is `$FF`).
- **Rule B (keep-together)** covers the run phase. Compiling (`RUN`'s compile, immediate commands, `LOAD`) is slot 0 plus bank 3, with one gate call to bank H for each float or oversized literal (Q2).

Rules G1-G9 (P2.2 note) and G2b are the gate's contract [D P2.2.md:172]; an error raised by slot-0 or HOME code while a bank is shown is forbidden in P2-P3 (G2b). **hold** (`$45` = 9) only around the driver's own stock writes: no gate call or error exit inside it [D P3.1.md:262-263]. **Retired in P3.6:** `$45` is 0 for the life of the ROM and there is no `HOLD` [D P3.6.md section 12 item 3].

### 1.9 Boot, reset, `NEW`, refusal screen
**Cold start (from P4):**
1. The shim (1.3), then bank H.
2. Requirements check:
   - `$04` bits 0 memory, 1 video, 2 sound, 4 DMA, 6 command banks, 7 storage [R HARDWARE_CONTROL.md:52];
   - `$40` = 2;
   - `$18` >= 64 banks (512K at 8K a bank [R vendor/hw-core/core/config.js:33; 64 = 512K / 8K, my arithmetic]; OD19). Below that the refusal screen says how much RAM was found and that 512K is needed, then the machine halts. **P4.3 builds the halt** (`WIN_BOOT`, `$18` < 64, in the style of `SHIM_HALT`); **P4.5 builds the refusal screen** (a bank-4 routine called at cold start by `FARCALL`, owner ruling 2026-12-12). P2-P3's shim is not changed here: whether it also checks 512K is an open owner question. A stock 48K machine has no register pair and never gets this far: the shim halts it with no text (owner, 2026-12-13);
   - `$35` >= N and the bank headers check out;
   - the network (`$05` bit 0) is optional: its words give an error when it is absent.
3. Fixed RAM is zeroed; the allocator, the logical map and the manager's cells are built; the source chain (warm start) and the shim's copy bank are marked owned **before the first claim** [D review L3].
4. **Warm start:** banks survive Reset [R mapper.js:14,41], so a source-chain signature brings the program back (P6.6, built in step 11a). Source block header bytes 6-7 are `$4C` and `bank XOR $A5` [C `parts/P6.6.md` 2.1]. N held during Reset clears the signatures and starts empty. Open storage and network handles are closed at the cold start.
5. `MACHINE_RESTORE`, `MODE 2`, the editor.

**`$0D31`** is never a door now (1.3).

**`NEW`** calls `MACHINE_RESTORE`, which sets:
- mode default, the reset palette, sprites hidden and cleared, pictures 0/0, view 0, windows reset;
- `$4A` = the ROM's register set, `$45` = 0 (`$45` = 0 from P3.6);
- AY 2 off, DMA STOP, storage ABORT with its handles closed, network handles closed;
- storage statements' open handles closed by `FS_RESET` (P2.4) [D P2.4.md:222];
- `$24` bit 0 = 1, `$08` = `$09`.

**Fallback:** none (OD14). The **refusal screen** is written straight into stock display RAM while the chip is still in
mode 0 after reset [R SCLD2_REGISTERS.md:188; HARDWARE_CONTROL.md:122]. It lists what is missing, then the machine
halts.

---

## 2. Language: what is added, what stays out (OD5, OD6; Rev1-M2)
| Item | Evidence | Class | Decision, part |
|---|---|---|---|
| `INSTR` | ROM-budget row "optional language items" [R LP V2_OWNER_DECISIONS_REVIEW.md:377,432-433]; "Intentionally not in V2" [R V2_RC_STATUS.md:35] | cut for room | **add** (OD6), P5.4 |
| `ELSEIF` | same rows | cut for room | **add** (OD6), P6.5 |
| `ASN ACS ATN EXP LN` | "no dispatch wiring or ROM budget yet" [R CURRENT_LIMITATIONS.md:138-140]; OPTIONAL/DEFERRED [R V2_LANGUAGE_SPEC.md:106-107] | cut for room | **added at P5.5** (OD6): `ASN ACS ATN` give degrees, like `SIN`/`COS`/`TAN`; `LN` of 0 or less and `ASN`/`ACS` beyond 1 are error 15, `EXP` above 88.03 is error 67, underflow gives 0; accuracy 1e-9 relative (owner D5) [M `t2:p55-accuracy-*`]. `BANKS()` also built. Whole-number display: added in step 2 (owner, 2026-12-16) |
| String ordering `< > <= >=` | **already in V2.1.2** [R V2_LANGUAGE_REFERENCE.md:39; manual/04_concepts.md:829] | present | kept; T3c/T3r cover it |
| Glyphs `[ \ ] ^ \` { \| } ~` (LP Q-26) | **already in v2.1.0** [R V2_DEFECT_REGISTER.md:48; V2_1_RELEASE_STATUS.md:73] | present | kept |
| Bare `NEXT` | **already in V2** [R V2_FEATURE_MATRIX.md:27] | present | kept |
| Big-float display (LP D11-DISP: fractions above 32,767 and values above 2^32) | **fixed in Leap** [R LP V2_DEFECT_REGISTER.md:59] | present | kept |
| Whole-number display (`PRINT 65535` shows `65535`, not `65535.0000`) | an optional rule in Leap's own review [R LP V2_OWNER_DECISIONS_REVIEW.md:277-278]; a P5.5 trial cost 19 B of bank 0 and 0 B of HOME [M P5.5.md 11] | a choice, not a technical limit | **add, step 2 of 5.3** (owner, 2026-12-16; replaces the ruling of 2026-12-11). Every float whose four printed decimals are all zero prints without them, in `PRINT` and `STR$`; other floats lose their trailing zeros (`3.5`, OD21). 119 recorded screens hold such a number [M] |
| Multi-dimensional arrays | "archived ... purely for HOME ROM budget" [R CURRENT_LIMITATIONS.md:99-103] | cut for room | **add**, 1-4 dims, P5.2 |
| Run-time `DIM` size; float array elements | fixed allocation; `DIM AS FLOAT` deferred [R V2_LANGUAGE_SPEC.md:111] | memory / room | **add**, P5.2-P5.3 |
| Strings over 31 characters | deferred heap [R V2_LANGUAGE_SPEC.md:100-105] | memory / room | **add**, up to 255, P5.4 |
| `REPEAT ... END REPEAT` with named `EXIT`, `SELECT ON`, `WHEN ERROR`, `PLAY` | OPTIONAL/DEFERRED with ROM costs [R V2_LANGUAGE_SPEC.md:108-112] | cut for room | **add** (OD17), P12.1-P12.4 |
| `PROC`/`DEF FN` with several parameters and locals | `PROC` "downgraded ... ROM budget" [R V2_LANGUAGE_SPEC.md:82-96]; one parameter [R R10_8_GAP_ANALYSIS.md:99] | cut for room | **add** (OD17), P12.5 in two steps: 9a numbers; 9b as built: string parameters and locals, shared arrays (by reference), local arrays, `DEF FN f$` |
| `INPUT "prompt"; v` | **already in Leap**: `INPUT "N? "; n` and the `,` form compile and run [M baseline `corpus:input.prompt`, `input.prompt_comma`; R LP V2_LANGUAGE_REFERENCE.md section 5]. The older R10_8_GAP_ANALYSIS.md:99 (compile error 43) is out of date | present | kept; P12.6 has nothing to build. Several variables in one `INPUT` stay out (Leap's one-variable design) |
| Operand nesting of about 40 | 124-byte operand stack [R LP R9_CUTOVER_LEDGER.md:178] | memory | **lift**: 1K stack, built at P4.4b (340 entries; a program reaches 105 bracket levels before the compiler's stack guard, error 60 [M t2:p65-maxima]; an earlier text said "error 66 at 64 levels") |
| One-line `IF ... THEN stmt` | Leap: "deferred; an optional item, not built" [R LP V2_1_2_RELEASE_STATUS.md:125], estimated at 40-60 B [R LP V2_FEATURE_COST_STUDY.md:128]. PLAN had called it deliberate, wrongly | not built in Leap | **add**, step 7 (OD21). If the token after `THEN` is not a line end, the body runs to the end of that line |
| DELETE in `INPUT`; `INPUT a(1)`; `DIM` with a float whole-number size; eight float temporaries (4 today); `_` in names | no reason recorded for the first, second and last; `docs/IMPROVEMENTS.md` for the other two | not technical | **add**, step 7 (OD21) |
| `INT` rounds down | Leap truncates toward zero [R LP V2_LANGUAGE_REFERENCE.md section 6] | a choice | **change**, step 7 (OD21) |
| Line numbers, `LET`, `GOSUB`/`RETURN`, string slicing, `PRINT AT` items, `CONTINUE`, `USR "a"`, `CLEAR` RAMTOP | language design [R V2_LANGUAGE_REFERENCE.md:190; 04_concepts.md:156-182] | deliberate | stay out |
| `READ`/`DATA`/`RESTORE`, `MERGE` | "explicitly rejected" [R V2_LANGUAGE_SPEC.md:114-118] | deliberate | stay out |
| `^` | listed as by design, no room evidence found [R V2_LANGUAGE_REFERENCE.md:32]; `EXP` and `LN` exist since P5.5 | not technical | **add**, step 7 (OD21) |
| Hex and exponent literals, `DRAW`, `SCREEN$`, `VAL$` | listed as by design, no room evidence found [R V2_LANGUAGE_REFERENCE.md:32,190; R10_8_GAP_ANALYSIS.md:106] | deliberate | stay out |

**Stock names reused with new meanings (OD5).** This is a **deliberate exception** to OD4. None of them uses line
numbers or `#` streams.

| Word | New meaning |
|---|---|
| `COPY` | `COPY x0,y0,x1,y1 TO tx,ty [,picture]` copies a pixel box. `COPY "a" TO "b"` copies a file (also `w:` to `c:`). The first argument's type decides which |
| `DELETE` | `DELETE "name"` erases a file |
| `OPEN` | `h = OPEN("dev:name", "r"/"w"/"a")` is a **function**. It returns a file handle 0-3, on any device: `c:`, `m:`, `w:` (read only), `n:k` |
| `CLOSE` | `CLOSE h` closes a handle |

**Not reused:** `CAT`, `ERASE`, `FORMAT`, `MOVE` (in its file sense), `DRAW`, `RESET`, `ON ERR`. Their jobs are done by
`FILES`, `DELETE`, `RAMDISK`/`NETID`, `COPY`, `LINE` and `WHEN ERROR`.

---

## 3. Feature map

### 3.1 Leap subsystems and hardware
| Item | Decision |
|---|---|
| VM, compiler, editor, calculator | kept, re-homed (1.2) |
| Text output, `CLS`, scroll | **chip**: command 10 for letters, commands 1 and 2 |
| `PLOT`, `LINE`, `POINT` | **chip** commands 8 and 7, question `$80`. Leap's rule wins: the start point is plotted too [R SCLD2_REGISTERS.md:104-106]. `PIXEL()` returns the colour number; it is separate from `POINT`; off-screen it clamps like `POINT`; in the wide modes y counts from the top with clamping [D P3.4.md:44, 114] |
| `FLASH`, `BRIGHT`, `OVER`, `INVERSE` (Rev1-L7) | chip semantics: `FLASH` by the display from cell records; `BRIGHT` turns colours 0-7 into 8-15; `OVER` and `INVERSE` by window flags and parameter 28 [R SCLD2_REGISTERS.md:108-112,152,265,312-313] |
| `CIRCLE`, `FILL`, `INVERT` | software over the chip. `FILL` and `INVERT` do not use `MAP_VIDEO`: they use the chip's `$81` colour question and per-cell command 10, because writing video RAM directly bypasses the cell records (I1) and Leap's clash rule. `FILL` works in all modes (O1). Its scratch is four banks `$18`-2..-5 (32K), fixed through P4 and a **statement-time claim from P5.1** (OD19): claimed when the statement starts, released at its end, on an error and on `BREAK`, and kept above the manager's floor so `FILL` never gives a new error [D P3.5.md:124, 60] |
| `BLOCK`, `FRAME`, `CPLOT` | chip boxes and lines in the wide modes (commands 4 and 10); in the narrow path `BLOCK`, `FRAME` and `CPLOT` use `$81` questions and per-cell command 10 (command 4 cannot do the clash). `CPLOT` is a 4 x 4 block on a grid of width/4 by height/4 (128 x 48 or 128 x 96 in the wide modes), values clamped [D P3.5.md:62, 124] |
| Stock-screen code, hi-colour `MODE 1`, ULAplus, cell sprites, package ABI, tape, printer `LPRINT`/`LLIST` | **dropped** (OD7, OD13, OD15). The machine has no printer device [Survey 03] |
| `CBEEP` | software; writes `$08` = 0 around its loop |
| `PAUSE`, `BEEP` (chip 1), key repeat | frame-timed, unchanged |

**`MODE 0`** is treated as `MODE 2` (Rev1-L7).

**`c:` in each form:**
| Form | What `c:` is |
|---|---|
| Simulator | browser IndexedDB, 64 MB [R STORAGE.md:106,139-143] |
| Pi 400 | one folder on a FAT partition or a USB drive, through the bridge [R STORAGE.md:107,144-151] |
| FPGA | an **SD card** on a helper microcontroller: FAT32 root folder, 8.3 names [R STORAGE.md:83-103] |

### 3.2 HW `*`/`@` features in LeapNext (OD12): which wins
| HW | Leap | LeapNext |
|---|---|---|
| `*mode`, `*palette` | `MODE` 0/1, `PALETTE` (ULAplus) | **HW wins**: `MODE 1-6`, `PALETTE c,r,g,b` |
| `*box` (bottom-left origin, width and height) | `BLOCK x0,y0,x1,y1` (top-left) | **Leap's form wins**, drawn by chip command 4 |
| `*copy` | none | `COPY ... TO` |
| `*sprite`, `*hide`, `*shape`, `*touch`/`@touch`, `*hit`/`@hit` | `GRAB SHOW MOVE HIDE` (cells) | **HW wins**: `SPRITE n,x,y,s[,f]`, `MOVE n,x,y`, `MOVE s(,) [,n]` (P12.8b, owner's request: `*sprites MOVE`'s 2-D array form), `SHOW n`, `HIDE n`, `GRAB s,x,y`, `TOUCH(n)`, `HIT(n,m)` |
| `*draw`, `*show`, `*flip`, `*camera` | none | `PICTURE d,s`, `FLIP`, `CAMERA x,y` |
| `*sound` | `SOUND r,v` | both: `SOUND chip,r,v` is added |
| `*speed`, `@speed`, `@max` | none | `SPEED n`, `SPEED()`, `MAXSPEED()` |
| `@key` | `INKEY$()`, `STICK()` | `KEY(n)` is added; all are kept |
| `@frames`, `@banks` | `FREE()` | `FRAMES()`, `BANKS()`; `FREE()` counts the banks |
| `*dma` | none | `MEMCOPY` (with the guards of 1.7) |
| `CAT`, `ERASE`, `MOVE` file, `OPEN #`, `FORMAT` | none | `FILES`, `DELETE`, `COPY "a" TO "b"`, `OPEN()`/`CLOSE`/`FPRINT`/`FLINE$()`/`FEOF()`, `RAMDISK`, `NETID` |
| `*save`/`*load` screen | none | `SAVE`/`LOAD "n" PICTURE` in **HW's picture file format**, so files move between the two ROMs [R SCLD2_REGISTERS.md:451-455; STORAGE.md:187-196] |
| `*put`, `*get`, `*store`, `*fetch`, `*sprites`, `*keys`, `*tape`, windows | none | not adopted: they are workarounds, a 2-D array form (`*sprites` came back as `MOVE s(,)`, P12.8b), ROM-managed, or tape. Windows: P12.7 (option) |

### 3.3 Limits (OD11) (Survey 01 section 3; Leap Appendix D [R LP 07_appendices.md:299-326])
Limit tests name their machine: 512K by default; 1,792K for maximums (Rev1-L8). A machine below 512K does not boot (OD19), so a 128K machine is used only to test the refusal screen. Memory-exhaustion is tested in P5.1's T1 units with a reduced free-bank count (7.1). LeapNext assumes at least 512K (owner decision O5 of the P3.5 note, 2026-12-11; OD19).

| Limit | Leap now | LeapNext |
|---|---|---|
| Free memory | 8,967 B | all free banks: about 470K on 512K [G]; from P4.3 `FREE(1)` is 7,168 (-256 B); from P5.2 `FREE()` is the manager's free data space; from P5.5 it is the real figure, the largest `DIM` that still fits in bytes (a multiple of 16: free banks above the floor x 8,192 less `DS_NEXT` less 16), an INT up to 32,767 and a float above (458,720 on a fresh 512K machine; `DIM a(FREE()/16)` is run error 11, use `INT(FREE()/16)`) [M `t2:p55-free`] |
| Program text / line length | 8.9K / 127 characters | memory-limited, 65,535 lines / 255 characters |
| Bytecode | 4,011 B | 8,192 B from P4.3 (one whole slot-4 bank; a lifted limit, no oracle case; compile error 55 above it); memory-limited from P6.3 |
| Arrays | 1 dimension, integers, 16,383 (4,063 fit) | 4 dimensions, full numbers, 32,767 per dimension, memory-limited |
| Strings | 31 | 255 (P5.4); a string-array element holds width - 1, up to 254 in width 255 (owner's overnight order, 2026-12-14) |
| Names | 251 / 251 / 255 | ids up to 4,095 per kind; the total is limited by the 15K run-time region it shares with the control stack (Leap's maximums all fit) |
| Out of memory | error 64 for `DIM`, string growth, `LOAD`, source insert and `FILL`; error 6 `STACK` for runaway recursion; compile codes 5, 6, 55, 62 | kept as Leap's (OD19): the manager raises them where memory truly runs out; the floor keeps the editor able to delete a line |
| Recursion | 739 | **at least 739** for a one-parameter `PROC` from P4 (1.4); 10,043 (`CALL r(n)`, empty program) since P12.4 (10,584 at P12.5, 10,602 at P6.4), bounded by `SPILL_MAX` 16 banks and the floor. 5,000 deep holds while H >= 7,228; P12.4's 800 B leave that H to about 900 number variables (was about 1,000; ruling 2026-12-23) |
| Operand nesting | about 40 | about 300 [G] |
| Labels, waiting `GOTO`s, session names | 440 / 274 / about 10 | memory-limited (compile space) |
| Brackets / `IF` / `FOR` nesting | 105 / 211 / 141 | brackets kept at 105; block `IF` **317** and `FOR` **819** as built (`t2:p65-maxima`, P6.5). History: block `IF` was 159 from P6.3 to P6.5 (class N, `P6.3_code_review.md` M-1); P6.5 threads the open slots through the placeholders, class N is retired. P6.2, as built: the compile stack is in the pool's slot-3 half, **910 frames of 9 B since P6.3** (1,170 frames of 7 B before it); the next gives error 62. A one-parameter `PROC` level costs 13 B (4 + 9 per saved value). P12.5: 0-8 parameters and 0-8 locals; from P12.5b parameters are numbers, strings or arrays and locals are of all three kinds; string arguments: three of any form, a fourth unless a literal or function result is added on its right, a fifth plain variable is error 2 (`docs/parts/P12.5b.md` 1) |
| Text screen | 32 x 23 | 64 x 48 (modes 5-6) |
| File names | 10 characters, tape | 8.3 plus device |
| Number format | 16-bit ints, 5-byte floats | kept |

---

## 4. File formats, each built once (Rev1-M5)
| Kind | Format | Built in |
|---|---|---|
| Program | **`NAME.BAS`, plain text**: Leap's source lines as stored, `CR` after each line (the last one too; a file without a final `CR` still loads), ASCII. `LOAD` also accepts `LF` and `CRLF`, skips empty lines, refuses `$00`, limit 255 characters a line (P6.1; 127 before). A longer line is BAD FILE. An empty line made by the editor's insert key is written as a lone `CR`, so the reloaded program has one line less [D P2.5.md:211, 217; P2.5_code_review.md:71]. `LOAD` inserts the lines through the editor's line store, so files from `w:` and from a PC load | P2.5 |
| `CODE` | **stock `.TAP` `CODE` block**: a 17-byte header of type 3 (21 bytes on file with the 2-byte length and parity), then the data, as stock `SAVE "c:x" CODE` writes it [R STORAGE.md:183-185; COMMANDS.md:60-63]. `.TAP` is the default extension for `CODE`, `.BAS` for programs; the command, not the extension, decides the format [D P2.5_note_check.md:11] | P2.5 |
| `ARRAY` | `NAME.ARR`: `"LNA1"`, kind, number of dims, the dims, width, then the elements in P5's format | P5.3, after the element format is final |
| `PICTURE` | HW's picture file format [R SCLD2_REGISTERS.md:451-455] | P8.2 |
| `SAVE ... ALL` | `NAME.LNS`: `$00 "LNS" 1`, the program text padded with `$00`, the Array Store entries, then the variables by name and value; no memory image and no layout id (`parts/P6.6.md` 3.2) | P6.6, built in step 11b |
| Leap V2 tapes | not read | never |

P2.1 removes Leap's tape `SAVE ... ALL`, so P2-P6 have no session file. This gap exists during development only.

---

## 5. Work rules, reviews and parts

### 5.0 Models and review levels (OD10)
**Who does what:**
- **Sonnet** builds every part.
- **Haiku** does routine work: surveys, doc sweeps, status lines, running test commands and reading `summary.txt`.
- **Opus** reviews, at the level each part is given below.
- Above Opus needs the owner. **The one exception is Fable:** once the runbook has started, Fable may be used for one
  specific problem for which Opus has written a "cannot reasonably fix" verdict. Each use is recorded in `STATUS.md`.

| Level | Plan (design note) | Code | Used for |
|---|---|---|---|
| **F** full | Opus review | Opus review | every part that changes ROM code or a file format, and the test parts everything rests on (P0.3 skip rule, P0.4 oracle), except the parts listed under C |
| **C** code-only | a fresh Sonnet agent checks the note against the template | Opus review | P0.5 (the T0 checks guard the slot-0 invariant); P2.5 (owner's say-so 2026-12-10: the formats are fixed in section 4 and the driver under it gets the full F review in P2.4) |
| **L** light | a fresh Sonnet agent (not the builder) checks the note | the same agent checks the output against the pass criteria and writes `Pn.m.review.md` | P0.1, P0.2, P0.2b, P1.2, every speed check, P6.0 (its go/no-go is then read by Opus in P6.2's plan review), P11.2 docs |

A part is **done** when its acceptance tests pass and its review findings are fixed.

**A part's design note** (`docs/parts/Pn.m.md`) gives the goal and interfaces, the ROM and RAM budget, the absolute
addresses it touches, its risks, and the acceptance tests by name. P0's notes exist already.

**The name table has one owner (Rev1-M9).** Part P2.3 owns the name table, the token and function ids and the opcode
numbers. It allocates every word and opcode of P2-P12 at once; words not built yet raise `NOT YET` (a new error).
Later parts only fill handlers. P7-P10 run **one after another**.

**Order:**
- P0 to P3.7, then H1, then P4 to P6.4 in sequence. **From P6.2b on, the 13 steps of 5.3 are the order (OD20)**, with one
  complete release at the end.
- P12 depends on P2.3 (names) and P6.5 (grammar). It is part of the one release (OD20).

### 5.1 Parts
Budgets are [G]. "Tests" are acceptance tests; "T3c, T3r" means both tiers pass against the oracle, apart from lines in
`expected_diffs.json`. "Focus" is what the reviewer must check (plan / code).

| Part | Lvl | Goal | Budget (ROM / RAM) | Acceptance tests | Focus (plan / code) |
|---|---|---|---|---|---|
| **P0.1** Pins | L | `vendor/hw-core` and `vendor/leap` copied by `git archive`; Leap built inside `vendor/leap`; `vendor/PINS.json` | none | `docs/parts/P0.1.md` pass list | what is pinned / nothing written outside LN |
| **P0.2** Machine and I/O | L | `tools/machine.mjs`: the full machine and the oracle machine, typing, screen readers, run-until, trace, dumps | none | stock + `commands.bin` boots (`bootsStockRom`); Leap reaches `IO_READ_KEY` | same machine as the app [R config.js:96-157] / determinism |
| **P0.2b** Fixes from the P0 checks | L | the work list in `docs/parts/P0.2b.md`: git without optional locks, Leap source tree hash, Leap's saved results copied, dateless `content_sha`, `readMapped`, `pressKeys`, `typeKeys` key rule, `leapSyms`, friendly errors | none | its note's pass list | - / each item done |
| **P0.3** Runner | F | `tests/run.mjs`: units, footprint skip, `--why`, `--force`, `--jobs`, `--selftest`, `out/tests/summary.txt` | none | `--selftest`: a byte changed outside a footprint skips the unit; inside, it reruns | soundness (7.3) / footprint capture and image identity |
| **P0.4** Oracle | F | `tools/oracle.mjs`: records from Leap's release images on the plain machine into `out/baseline/` | none | counts 673/671 corpus and 282 manual; the cross-check against Leap's own saved results has no unexplained mismatch; spot checks; a determinism sample | what counts as equal, the T3r loop / budgets, key input, BREAK, packages |
| **P0.5** Build and T0 | C | `src/` = Leap's sources; `tools/build.mjs` (sjasmplus) builds HOME, EXROM and a dummy bank; T0 checks | none | built HOME and EXROM are byte-identical to `leap-0/1.rom`; each T0 check fails on a planted fault | - / check list, listing parser |
| **P1.1** Shim (proving step) | F | Leap V2.1.2 plus the shim (1.3) at `$3EF2` (P5.3b: now ending at `$3FFF`, `SHIM_END` pinned), with the `JP` at `$0001` retargeted | 107 B of 270 B (163 B free) [M P1.1.md:348] | T3c, T3r equal the oracle; doors `seen` = 0 over the suite; T2 invariant at every test end; Reset re-runs the shim; `$0055` count logged | the invariant / copy and protect order, no watched fetch before step 3 |
| **P1.2** Speed baseline | L | creates **`tests/speed.mjs` (T5)** and the benchmark set; frames and host ms for Leap on the plain machine and for P1 on the full machine | none | `docs/SPEED.md` table written; a rerun gives the same frames | method / numbers |
| **P2.1** Room | F | remove tape, package ABI, registry, `$F400` window, ULAplus, hi-colour `MODE 1` and cell sprites (HOME and EXROM) | frees HOME 1,737 B and EXROM 2,370 B (HOME free 1,900 B, EXROM free 2,404 B); about 10.9K of RAM unreferenced until P4.2 [M P2.1.md:231-232] | no name of `tools/removed-symbols.json` in `home.sym`, `exrom.sym` or a byte-bearing listing line, and every lost Leap symbol is listed (T0 gate `removed`); T3c, T3r | what leaves, RAM freed / dead references |
| **P2.2** Gate | F | `CALL FARCALL` gate, fast path, `CTX_BANK`, error-path bank reset | 87 B in slot 0 (gate 67, error entry 20), shim +8 B in chunk 1, 5 B RAM [M P2.2.md:272] | T4: an interrupt at every gate instruction; errors and `BREAK` inside a bank; 8-deep nesting | register and flag contract / every exit path |
| **P2.3** Registry | F | the single name table in bank 2: every keyword, function and opcode of P2-P12; the `NOT YET` error | 1.1K bank 2 (1,104 B, 125 rows) [M P2.3.md:303] | all names lex; T3c equal apart from names now reserved (`expected_diffs.json`, e.g. a variable named `files`); compile error 72 `NOT YET`; a new reserved head word after P2.3 goes to the owner (rule f) | full word list and token map / lexer |
| **P2.4** Storage driver | F | `$C0-$CF` driver: handles, BUSY/ERROR/EOF loops, ABORT, DISCARD | 993 B bank 6 [M P2.4.md:220; the first draft was 981 B] | media off, disk full (the part's codes 1 and 4, BASIC run-time codes 21 and 24), slow host (x100); a failed handle never loops [R STORAGE.md:33-35]; BASIC run-time codes 21-31 are reserved for storage (`FS_TO_BASIC`: part code + 20; 66 BREAK unchanged) [D P2.4.md:218] | error mapping / every loop exit |
| **P2.5** Files | C | `SAVE`/`LOAD`/`VERIFY` of programs (`.BAS`) and `CODE` (`.TAP`) on `c:` and `m:`; 8.3 names | 1,286 B bank 6 (+216 B EXROM); bank 6 combined with P2.4 is 2,279 B (about 2.28K) against 1.2K + 0.8K = 2.0K (2,047 B): +232 B, +11% [M P2.5.md:210] | round trips; a `.BAS` written on the host loads; a `CODE` file from stock + `*` commands loads and goes back | format (section 4) / name rules |
| **P2.6** Speed check | L | T5 for P2 | none | within 6.1, column P2-P4 | - / numbers vs 6.1 |
| **P3.1** Text driver | F | mode 2: 32x24 letters by command 10, scroll, `CLS`, colours, `FLASH`/`BRIGHT`/`OVER`/`INVERSE` | 0.68K slot 0 (678 B), bank 4 per its note [M P3.1.md:257] | T3r equals the oracle apart from `expected_diffs.json` (generated by class; `pixels` are compared by the stock-layout reading plus a purity count) [D P3.1.md:259] | chip state ownership (register set) / letter cost |
| **P3.2** Editor on the chip | F | editor and status row; native keys (`$24`, `$20-$23`, ISR latch R1) | 0.28K slot 0 (283 B) [M P3.2_code_review.md:32] | typed editing cases, a T2 unit compares status row 23 (the row-23 unit moved here from P3.1); including the manual's 19 `keys` and 8 `session` examples as T2 units; `LIST` text cases; a tap during a long `LIST` is not lost | key model / ISR `$27` save |
| **P3.3** Modes | F | `MODE 1-6` (0 = 2), `PALETTE`, `INK`/`PAPER` 0-255, 64-column text in modes 3-6 | bank 5 331 B; the mode-switch core is in bank 4 (bank 4 grew 598 B) [M P3.3.md:175] | each mode: text, clear, scroll; palette read back | numbering and defaults / mode-switch side effects [R SCLD2_REGISTERS.md:188,458] |
| **P3.4** Pixels | F | `PLOT`, `LINE`, `POINT`, `PIXEL()`, `ATTR` on the chip | bank 4 pixel code 1,335 B (slot 0 net -336 B, chunk 1 -10 B, RAM 23 B) [M P3.4.md:111, 122, 72; final figure after the code review fixes, the first build was 1,212 B] | pixel-exact against the oracle's mode-0 screens | end-point rule, clipping / coordinates |
| **P3.5** Built-in graphics | F | `CIRCLE FILL BLOCK FRAME INVERT CPLOT COPY` | about 4.5K bank 5 (shared pixel primitives 796 B, FILL about 1.5K); owner accepted (O4) [M P3.5.md:10, 131, 147]; no end address is given (the notes disagree on the last code byte) | Leap package fixtures (`v2_fill_check` [Survey 03]) as pixel oracles; `FILL` BREAK and worst case | `FILL` memory, visited bitmap in a bank / BREAK paths; FILL's four banks are fixed to P4 and a claim from P5.1 (OD19); `F5_TCH` may later move into the stack bank |
| **P3.6** Stock screen out | F | remove the stock-screen code; display watch off | frees about 0.45K (57 B in slot 0) [D P3.6.md:200] | T3c, T3r; no writes to `$4000-$5AFF` during T3r | what still reads the stock screen / dead code |
| **P3.7** Speed check | L | T5 for P3 | none | within 6.1, column P2-P4; far-call mean non-zero and under 100 per frame at SPEED 1 (SPEED 8 recorded, not budgeted) [D docs/parts/P3.7.md section 2; docs/STATUS.md] | - / numbers vs 6.1 |
| **H1** Lab ROM choice | F (HW's own two Opus reviews) | **the HW change approved on 2026-12-10 (OD17)**, made under HW's `CLAUDE.md` rules (section 8) | in HW: one ROM choice, 3 files in `roms/` | in HW: LeapNext boots to its editor in the lab; HW's impacted tests pass; the picture-tape auto-upgrade leaves a LeapNext machine alone | scope kept to section 8's row / `config.js`, `main.js` diff |
| **P4.1** Re-home census | F | census of every absolute RAM cell and every cross-bank call (a listing tool); the census lists the manager's cells, `ATTR_ADDR` (768 B, 1K-aligned) and every P3 cell in `$F500-$F7FF`, and shows what spare remains (1.4) | none | the census covers 100% of the RAM-valued names in every assembled source, the layout includes among them; the `$0055` fetch count is a hard check (0); the census decides which part moves `F5_TCH` (384 B) out of slot 7 (owner default 2026-12-11) | completeness / tool |
| **P4.2** Fixed RAM (Part A only, as built 2026-12-12; owner ruling 2026-12-12) | F | every fixed RAM cell (system variables, VM, float, string, array and session cells, compile zone, compiler, shell and editor cells, buffers, packed cells) into slot 7 `$E000-$F4FF`, no behaviour change; gate cells stay at `$F500-$F504`; user characters stay at `$F180`; string temporaries capped at 4 and the attribute copy at `$E800` placed (OD19); the manager's cells reserved; `FP_RANGE` refuses `LOAD/SAVE ... CODE` over `$E000-$F17F` and `$F500-$FEFF` (a behaviour change against P2.5). **The 15K carve and the 1K operand stack are NOT in P4.2: they are P4.4b** | slot 7 | T3c, T3r; recursion depth 739 passes (measured on the unchanged carve) and the maximum is recorded; canary over unused fixed RAM (Leap's method [R v2_layout.inc:8-9]); T2 units for the 4 corpus `crash.*` `post` checks; a unit that runs Leap's Appendix D maxima in the unchanged carve (baseline for P4.4b); T5 share 0 | addresses / every `ASSERT` |
| **P4.3** Windows | F | **segment 2 and the Array Store (7,168 B, `$4000-$5BFF`) and the pool (9,216 B, `$5C00-$7FFF`) share the 16K window pair in fixed banks F-6/F-7 (option A of the M4 ruling, owner 2026-12-12); bytecode fills slot 4 (8,192 B, F-8)**; the windows are shown permanently; shadow-checked slot-0 mappers (`MAP_Sn`, `MAP_Pn`, `MAP_POOL`, `WIN_RESHOW`); FILL's restore and the error path put them back; cold start halts below 64 banks (the 512K floor, OD19); still Leap's formats; `FREE(1)` 7,168, `FREE()` +5 B (class L); these fixed banks are adopted as owned when P5.1 starts (OD19), so P4's order does not change; **keep-together rule (owner, 2026-12-11):** during RUN the hot set lives in slot 0 plus one slot-1 unit (chunk 1 or one run bank), reached by plain CALL; a pair over the P4.1 census threshold that would cross two slot-1 units needs a recorded owner ruling | slot-0 mappers about 0.13K (the row said 0.2K) | T3c, T3r (class L: 4 manual `FREE` cases); segment 2 + pool 16K and code 8K limits (`t2:p43-limits`, compile error 55 above 8,192 B); T5 share <= 0.5 point of Leap (6.1) | shadow discipline / R4 |
| **P4.4** Code into banks (two halves, owner ruling 2026-12-12: **P4.4-1** = note steps 0-3, **P4.4-2** = steps 4-5; a full run and a code review each) | F | the compiler (4.8K, with the fuse peepholes) moves to the empty **bank 3** behind an entry table (not "run bank 0": bank 0 stays free for P5); the rest of EXROM joins HOME chunk 1 (bank H): the calculator, number-to-text, float built-ins and array service in P4.4-1; the shell and files front in P4.4-2, with **the editor in bank 4** (chunk 1 has no room for both; the files front calls back into the shell, so it cannot be in a bank). EXROM retired in P4.4-2, the 8K file kept as a version stamp so H1 needs no edit. `RST $30` = FARCALL (P4.4-2). Keep-together rule of P4.3 applies to the run phase | slot 0 about -50 B; bank 3 about 5.2K; chunk 1 net about +0.3K; bank 4 +0.6K [estimates] | T3c, T3r; T0 `$0055` check, `compilefence`, bank-3 rules (P4.4-1) and `noexrom` (P4.4-2); `t1:p44-*`, `t2:p44-*`; bank-3 watched-address scan; T4 again (P4.4-2, with `t4:p44-compile-far`); typed far-call count with the editor in bank 4 (P4.4-2); T5 share <= 1.3 points of Leap (6.1) | call graph / RST sites |
| **P4.4b** Run-time region and operand stack (new row, owner ruling 2026-12-12; the Part B of the P4.2 note) | F | the 15K run-time carve (run tables and control stack, carved as Leap carves it) at `$A000-$DBFF`, and the **paged 1K operand stack** at `$DC00-$DFFF` (4 pages x 85 three-byte entries, `$xxFF` marks an empty page; fast path about +2 T a push, -1 T a pop [C, unmeasured]); the carve leaves the pool, so `FREE()`, the error 64 / 6 boundary and the pool size are re-set here (own expected-diffs class; the pool stays 9,216 B); the canary spans in `$A000-$DFFF` leave (the `storageKit` buffers stay); `FREE()` = `$8000 - ARRAYS_END`, class R; `LOAD`/`SAVE`/`VERIFY ... CODE` refuse `$A000-$DFFF`; needs P4.3 (frees `$A000-$B5FF`) and P4.4 (frees `$C000-$DFFF`) | slots 5-6, operand stack 1K | T3c, T3r; recursion depth 739 and the Appendix D maxima measured against P4.2's figures; T1 unit counting the push/pop fast and slow paths; T5 share <= 0.1 point of Leap (6.1) | `FREE()` definition and error boundaries / `VM_SP` users (push, pop, `VM_TEMP_PICK`) |
| **P4.5** Address view (after P4.4b) | F | `PEEK`/`POKE`/`USR` view and `OUT` guard (1.7); `MAP_STOCK n` built here on P4.3's shadows (`$FE` = unknown); **the 512K refusal screen** (1.9 step 2): a bank-4 routine called at cold start by `FARCALL`, writing stock display RAM in mode 0 before `WIN_BOOT` maps slot 2 (owner ruling 2026-12-12; P4.3 only halts); the interim screen-range hazard of 1.7 ends | about 160 B slot 0 (the mappers must be there; measured) plus 219 B in bank 4 (the refusal screen) | the 30720 `USR` example works; B1 recorded in `expected_diffs.json`; a T2 unit boots a 128K machine and checks the refusal text and the halt, and a stock 48K machine, which just halts; T5 share <= 0.1 point of Leap (6.1) | rules / slot restore |
| **P4.6** Speed check | L | T5 for P4 | none | within 6.1, column P2-P4 | - / numbers vs 6.1 |
| **P4.7** 64-column editor (owner, 2026-12-12) | F | editor, status row and `LIST` at 64x24 (`MODE 4`); `RUN` switches back to `MODE 2`, so programs are unchanged. **Added keys (owner, 2026-12-12, A-F):** A `F1`-`F5` shortcuts (`RUN`, `LIST`, `SAVE`, `LOAD`, clear line; `SAVE`/`LOAD` only type the word), in one key table so they are easy to change; B Shift+left/right = start/end of line; C Shift+up/down = page through the program; D type `[ ] \`; E up arrow on an empty line recalls typed commands; F Shift+`DELETE` = delete under the cursor; G cursor goes to the failing line after an error; H cursor line and column in the status row; J colour keywords, strings and `REM`; K new lines keep the indent above (owner, 2026-12-12). **Amended (owner "accept all", Opus review `docs/parts/P4.7_editor_review.md`):** split into P4.7a 64-column core (F), P4.7b keys (C), P4.7c display (F); E recalls with `EDIT`, not up arrow; F is Shift+Backspace; `F1`/`F2` act only on an empty line; G covers compile errors only, the run-time error cursor is a later part (P4.8, not scheduled); add undo of the last whole-line delete. Also (owner, 2026-12-12, all Opus suggestions): P4.7b gets SYMBOL SHIFT+Y/U/D = `[ ] \` for a bare 2068 keyboard; P4.7c gets go-to-definition of the `PROC`/label under the cursor; acceptance includes time per keystroke and far calls per frame while typing and in `LIST` **Added to P4.7c (owner, 2026-12-13):** when the view moves at the bottom or top, the video chip moves the rows already on screen (status row stays) and only the changed lines are drawn, in place of clearing and redrawing everything. The status row is never cleared by any redraw: a full redraw clears rows 0-22 only and overwrites the status row in place (owner, 2026-12-13). | to be set in the note | typed editing, wrap and `LIST` at 64 columns; program screens unchanged; speed within 6.1 with share 0; typed test by eye on the Pi | wrap and cursor arithmetic, mode switch on `RUN` and return, expected diffs |
| **P4.8** Run-time error cursor (owner, 2026-12-13; after P4.7c, before P4.9) | F | after a run-time error the editor's cursor goes to the failing line (today only compile errors move it: compiled code has no line map, `docs/parts/P4.7_editor_review.md`). The note decides how a run-time error finds its line, and measures the cost in code size, RAM and run speed | to be set in the note | each run-time error class lands on its line, `STOP` and `BREAK` decided in the note; program behaviour otherwise unchanged; speed within 6.1 (share to be agreed with the owner if the line map costs run time) | run-time speed and memory cost / line map correctness |
| **P4.9** Faster drawing in modes 1-2 (owner, 2026-12-13; after P4.7) | C | no behaviour change: `LINE`'s cell walk (`PX_WALK`, bank 4) becomes one loop per octant; `FRAME` skips the cells inside its box; `BLOCK` and `INVERT` work out no mask for cells inside the box (bank 5). Prototyped: `docs/parts/P4.9_prototype_line.diff`, `P4.9_prototype_box.diff` | bank 4 +405 B, bank 5 +103 B (prototype, measured) | same pixels, cell records and shadow attributes as before, on all eight line octants, `OVER`, modes 1, 2, 4 and the box edge sizes; T5 share 0; prototype gains: line programs 10-14% less time, mode-2 `BLOCK` 664K to 331K, `FRAME` 552K to 243K, `INVERT` 655K to 480K T a statement | exactness of the walk and of the interior-cell test / fetch-watched pad addresses that move |
| **P5.1** Memory manager (split into 5.1a/5.1b is decided at its plan review, owner 2026-12-11) | F | **one owner of the non-fixed bank pool** (OD19): bank allocator and bitmap, the one 256-entry logical map used from both ends, `MAP_DATA`; an owner and a lifetime on every claim (statement, program, until `NEW`; 1.5); a **reserve floor** (4, for FILL; the editor's share is added by P6.1 with the first editor claim [G study]); **statement-time claims**: claim everything, then commit; release as R6 says; two build steps: the pool, then FILL's claim; FILL's four banks become a claim, replacing the fixed `$18`-2 .. -5; the fixed banks F-6..F-8 of P4.3 are adopted as owned claims from the `WIN_*` cells (OD19); `FREE()` is unchanged (`$8000 - ARRAYS_END`) | bank 0 about +0.15-0.3K on the old 0.5K [G study]; slot 7 at most 32 B [E review]; slot 0 0-120 B only if T1 shows a fast path is needed [G] (to be measured) | T1: cost in T-states of a `MAP_DATA` hit and miss and of a claim and a release, and remaps a frame (the review's estimates: about 45 T a hit, about 160 T a miss on the window pair, about 100-150 T a string allocation [E]); allocate and free until full, then recover; 512K machine; claim and release of a statement lifetime on an error and on `BREAK` leaves the bitmap as before; the floor holds at the entry level; FILL on a machine with free banks only at the floor; rebuilding the bitmap from the clients' maps gives the live bitmap; the shim's copy bank is owned from the start | fragmentation, lifetimes, error and `BREAK` release / shadows |
| **P5.2** Arrays | F | descriptor block, 8-entry cache, 1-4 dims (numeric arrays; string arrays move to the data space and stay 1-D), run-time `DIM` size | 679 B bank 0 (measured), plus HOME chunk 1 and the slot-0 span it replaces (measured at P5.2) | `FREE()` reads the manager (`MGR_FREE`); `DIM` cannot take the floor (both moved from P5.1's acceptance, owner 2026-12-13); 32,767 per dim; 4 dims; a string element across a bank edge (P5.3: a 5-byte number); cache thrash case; T2 units for the corpus `post` checks `mem.oob_*` (4) and `dim.big.*` (5) and `dim.bigstr.*` (4); a unit for `DIM` out of memory (error 64, with the program kept; for example `DIM a(32767,32767)`); the corpus `dim.big.*`, `arr.dim_huge` and `manual:app.verr.ve64` cases are lifted limits (7.2) | descriptor format / index-maths overflow |
| **P5.3** Elements and Array Store | F | full-number elements; `.ARR` files; the Array Store in the data space | 0.8K | `SAVE`/`LOAD ARRAY` round trip; the store survives `RUN`; T2 unit for the corpus `post` check `mem.float_store` | format / persistence rules |
| **P5.4** Strings | F | 255-character records; temps **at most 4** (Leap's own count; OD19); string arrays up to width 255; `INSTR`; **before P5.4's plan review, a go/no-go spike for a sub-bank string heap (design B, deferred; owner 2026-12-11): the cost of an allocation against `str-concat`, and the string-record waste in the corpus** | 1K bank 0 | 255-length edge cases; join overflow; `INSTR` table; T2 units for the corpus `post` checks `mem.strarr_*` (2); `corpus:lit.str.32` and `manual:app.cerr.ce70` stop giving their compile error here (7.2); a string-growth out-of-memory unit (error 64) | temp sizing / copy paths |
| **P5.5** Numbers | F | `EXP LN ASN ACS ATN`, `FREE()`, `BANKS()` (the whole-number display came later: step 2 of 5.3); the bank code uses the calculator by far call to the chunk-1 stubs | bank 1 1,369 B of a 1.4K limit (owner D1; the plan said 1K) [M P5.5.md 17], HOME +37 B, bank 0 +72 B | values against a host reference to 9 digits | accuracy / calculator reuse |
| **P5.6** Speed check | L | T5 for P5 | none | within 6.1, column P5-P6 | - / numbers vs 6.1 |
| **P6.0** Window spike | L | remaps per compile over the corpus | none | a table, and a go/no-go for P6.2 | method / - |
| **P6.1** Source blocks | F | banked source, DMA editing, 255-character lines; its banks are claims on the manager (OD19) | 1K bank 4 (fact, P6.1: the bank-4 gap is 1,144 B at `$3B51-$3FC8` [M]; the line store (1,349 B with its entries) went to bank 2 by the overflow rule (Opus, P6.1_bank2_ruling.md); bank 4 holds the editor's conversion only; the editor's floor share is 1) | 200K of source on a 512K machine; editor cases; the first editor claim raises the manager's floor by the editor's share, and the editor still claims with free banks only at the floor (moved from P5.1's acceptance, owner 2026-12-13) | split and merge rules / DMA use |
| **P6.2** Compile space (stage A) | F | symbols and the session tables in banks (compile banks, one logical bank in slot 2, a 3-byte reference, a lazy hash from 48 records), and the compile stack in the pool (1,170 frames); compile bank 255 is the pool-low bank (D13); no fix-up table. **WIDE ids, `manual:app.cerr.ce1` / `ce39` and 3,000 variables move to P6.2b** (after P6.4, HOME cap 120 B) | 1.5K banks 2-3 (as built about +620 B; HOME net -4 B; bank 0 about +92 B) | 3,000 names (`t2:p62-labels-3000`: 3,492 records, 6 compile banks, one-byte ids so 250 numbers plus the loop counter); T3c; a compile-space exhaustion unit (`t2:p62-exhaust`: code 62, 55 unchanged, no site raises 5 or 6; the floor keeps the editor usable) | reference discipline (and P6.0's go) / hash |
| **P6.3** Code banks | F | 3-byte targets, far jumps, bank-end padding | 0.5K + slot 0 0.1K | a 64K-bytecode program runs; T3r; **T3c's bytecode compare ends here** | jump encoding / bank crossing |
| **P6.4** Spill | F | the control stack spills to banks; list of every pointer into a frame; its banks are claims on the manager (OD19) | 0.4K (as built: HOME +64 B, bank 0 +338 B, slot 0 -2 B, slot 7 +2 B, banks 1-6 0; budget cap 120/360/0/4/0) | 5,000-deep recursion; error unwind across a spill; `manual:app.verr.ve6` (`CALL r(5000)`) stops giving error 6 here; `corpus:proc.runaway` must still end in error 6 in bounded time (a runaway recursion drains the pool toward the floor, so a cap on the control stack's share is P6.4's decision [D review L6]) | pointer list / unwind |
| **P6.5** `ELSEIF` | F | `ELSEIF`; **at least 212 block-`IF` levels again** (thread the open IF slots through the 3-byte placeholders with one head cell, about 318 levels; fallback a compile-stack frame kind); `ELSEIF` arms compiled in a loop (a 500-arm chain compiles and runs); class N ends here (Fable review 2026-12-16, followed by the owner). **As built:** 317 levels; class N is retired and `ce60` is class Y | 0.2K bank 2 | compile and run cases | grammar / fix-up chains of `ELSEIF`/`ELSE`/`ENDIF` |
| **P6.6** Session file and warm start (step 11 of 5.3; the `LOAD` release moves to step 2) | F | `SAVE ... ALL` (`.LNS`); the program offered back after Reset; **`LOAD` releases the code chain, compile banks and run data banks at `FP_RESET` (the first successful read), about 12 B of bank 6**; boot stays within 90 frames (owner, 2026-12-16) | per place, `parts/P6.6.md` section 4 (plan with, 11a and 11b: bank 0 20 B, bank 2 650, bank 3 0, bank 6 1,100, HOME below the shim 320; HOME floor 704) | round trip; recovery after Reset | format / validation |
| **P6.7** Speed check (**dropped as a separate part, OD20**: every step of 5.3 runs T5) | L | T5 for P6 | none | within 6.1, column P5-P6 | - / numbers vs 6.1 |
| **P7.1** Pictures | F | `PICTURE`, `FLIP`, `CAMERA`, `FRAMES()` | 0.4K bank 5 | frame-exact with "with flip" [R SCLD2_REGISTERS.md:459] | latch use / latch timing at line 39 |
| **P7.2** Sprites | F | `SPRITE MOVE SHOW HIDE GRAB`, `TOUCH()`, `HIT()` | 0.8K | HW's `sprites-words` behaviours as reference [Survey 03] | the break with cell sprites is listed / records protocol |
| **P7.3** Speed check (**dropped as a separate part, OD20**: every step of 5.3 runs T5) | L | T5 for P7 | none | within 6.1, column Final | - / numbers vs 6.1 |
| **P8.1** File words | F | `FILES`, `DELETE`, `COPY` of files, `RAMDISK` | 0.8K bank 6 | each error code; `m:` kept over `NEW` [R STORAGE.md:196] | error mapping to STORAGE.md / name and device parsing |
| **P8.2** Picture files | F | `SAVE`/`LOAD ... PICTURE` in HW's format | 0.6K | a file from `*save "c:x" screen` loads in LeapNext and goes back | format fidelity / `$48` stepping |
| **P8.3** Handles | F | `OPEN()`, `CLOSE`, `FPRINT`, `FLINE$()`, `FEOF()` | 0.8K | a text log; three user handles (0-2); error 27 on a fourth | handle ownership with `SAVE` (the ROM keeps handle 3; owner ruling 2026-12-11) / handle table |
| **P8.4** Speed check (**dropped as a separate part, OD20**: every step of 5.3 runs T5) | L | T5 for P8 | none | within 6.1, column Final | - / numbers vs 6.1 |
| **P9.1** Web | F | `w:` in `LOAD` (text programs), `COPY`, `OPEN` | 0.6K | pretend web; refused addresses; the 1 MB cap [R NETWORK.md:107-110] | refusal and cap handling / waits and BREAK |
| **P9.2** Link | F | `n:` `SAVE`/`LOAD`, handles, `NETID` | 0.9K | two machines in one harness over a lossy pretend network | handle and retry model / BUSY handling |
| **P9.3** Speed check (**dropped as a separate part, OD20**: every step of 5.3 runs T5) | L | T5 for P9 | none | within 6.1, column Final | - / numbers vs 6.1 |
| **P10.1** Sound | F | `SOUND chip,r,v`; AY 2 silent on error, `BREAK` and `NEW` | 0.3K bank 7 | register writes checked | AY 2 register map / every silence path |
| **P10.2** Speed words | F | `SPEED`, `SPEED()`, `MAXSPEED()`; `CBEEP` at 1x | 0.3K | the `CBEEP` period is equal at 1x and 8x | timing model per speed / `$08` saved and restored on error |
| **P10.3** Keys, `REG`, `MEMCOPY` | F | `KEY(n)`, `REG`, `MEMCOPY` with the guards of 1.7 | 0.5K | refused ranges; DMA results | guard completeness / DMA loop |
| **P10.4** Speed check (**dropped as a separate part, OD20**: every step of 5.3 runs T5) | L | T5 for P10 | none | within 6.1, column Final | - / numbers vs 6.1 |
| **P11.1** Final speed check | L | T5 on the release candidate; the Pi 400 run asked of the owner | none | within 6.1 Final and 6.2 | - / numbers |
| **P11.2** Release | L | manual, release notes, H1 ROM files refreshed, owner's T6 | - | owner's typed test (T6); Pi 400 trial | - / docs agree with behaviour |
| **P12.1** `REPEAT`/`END REPEAT`, named `EXIT` | F | own design note | 0.2-0.5K | per note | grammar / loop frames |
| **P12.2** `SELECT ON` | F | own design note | 0.2-0.5K | per note | grammar / dispatch |
| **P12.3** `WHEN ERROR` | F | own design note | 0.2-0.5K | per note | interplay with R6 / unwind |
| **P12.4** `PLAY` | F | own design note. Built as the first version of `docs/parts/P12.4.md`: background playing on the second AY, up to three voices; no ties, dots, triplets, brackets, envelope or noise | 0.2-0.5K (as built: about 1.3K in bank 1, 54 B slot 0 with `PL_BOOT`) | per note | music string format / timing |
| **P12.5a** several numeric parameters and locals of `PROC`/`DEF FN` | F | `docs/parts/P12.5.md`; re-pin the Spill depth N_CAP (`t2:p64-depth`, `t2:p42-depth`) and re-check the 16-bank cap | 0.3K | per note | frame layout (keeps at least 739 for a one-parameter `PROC`) / unwind |
| **P12.5b** strings by value and arrays by reference, locals of both, `FN f$` results (built; opcode 125) | F | own design note, Opus plan and code review; begins with an Opus size review of bank 3 | as built: bank 3 588 B, bank 0 648 B [M `P12.5b.md` As built] | per note | signature and kind bits / unwind |
| **P12.6** `INPUT "prompt"; v` (**nothing to build**: Leap has it and LeapNext kept it, found 2026-12-16; section 2) | - | - | none | `corpus:input.prompt`, `input.prompt_comma` (T3r) | - |
| **P12.7** User windows (option) | F | built and closed 2026-12-24 (`parts/P12.7.md` section 12: HOME 100 B, bank 5 1,132 B, bank 3 97 B) | 0.5K | per note | room left and window model / clipping and scroll per window |
| **P12.8** Speed check and T6 | L | T5 against Final, after the P12 items; owner's T6 | none | within 6.1 Final | - / numbers |

**Why this order:**
- P0 builds and proves the harness on Leap's own images first.
- P1 proves the Rev1-C1 fix with the whole Leap test set and one small change.
- P2 makes room first, because Leap has only 304 B free.
- The display moves (P3) before memory does (P4-P6), so no graphics code is written twice.
- Formats change only in P5-P6, once the map is final.
- H1 comes after P3, because that is when LeapNext first looks like itself on the SCLD 2.

### 5.2 P0 in exact steps
The design notes `docs/parts/P0.1.md`, `P0.2.md`, `P0.2b.md`, `P0.3.md`, `P0.4.md` and `P0.5.md` give each step's paths, commands and pass criteria. In outline:

| Step | Part | Creates | Command | Passes when |
|---|---|---|---|---|
| 1 | P0.1 | `package.json`, `.gitignore`, `tools/pin.mjs`, `vendor/hw-core/`, `vendor/leap/`, `vendor/leap-results/` (from P0.2b), `vendor/PINS.json` | `node tools/pin.mjs` | Leap's built images equal the HW ROMs by SHA-256; HW and LP `git status` and HEAD unchanged (**done**; check PASS WITH FIXES) |
| 2 | P0.2 | `tools/machine.mjs`, `tests/t2/p0-boot-stock.mjs`, `tests/t2/p0-boot-leap.mjs` | `node tests/t2/p0-boot-stock.mjs` (before the runner exists) | both boot tests pass, twice, with identical runs (**done**; check PASS WITH FIXES) |
| 2b | P0.2b | changes to `tools/pin.mjs`, `tools/machine.mjs` and the two boot tests | `node tools/pin.mjs`, `--verify`, the boot tests | the P0.2b note's pass list |
| 3 | P0.3 | `tests/run.mjs`, `tests/lib/footprint.mjs`, `tests/lib/ctx.mjs` | `node tests/run.mjs --selftest`, then `--all` | selftest steps 1-8 and 10 PASS; `summary.txt` lists the P0 units |
| 4 | P0.4 | `tools/export_corpus.py`, `tools/oracle.mjs`, `tests/lib/t3.mjs`, `out/baseline/*`, `tests/t3c/`, `tests/t3r/` units, `expected_diffs.json` (empty list) | `python3 -I -B tools/export_corpus.py vendor/leap`, `node tools/oracle.mjs`, then `node tests/run.mjs --all --jobs N` | counts 673/671 and 282; cross-check with no unexplained mismatch; T3c and T3r units pass on the plain machine |
| 5 | P0.5 | `src/` (copied from `vendor/leap`), `tools/build.mjs`, `tools/watched-addresses.json`, `tests/t0/` | `node tools/build.mjs`, `node tools/build.mjs --selftest` | `out/build/leapnext-0.rom` and `-1.rom` equal `leap-0/1.rom`; every planted fault fails |

---

### 5.3 The remaining steps (OD20, 2026-12-16)
From P6.2b on, **this table is the order**. The rows of 5.1 stay the specification of each part: goal, budget, acceptance
tests and review focus; where a level differs, the one here counts. How a step runs is in RUNBOOK 12.

| Step | Parts | Level | Opus plan review covers |
|---|---|---|---|
| **1** | P6.2b: stage A, then **remove the P2.1 address pins**, then the other stages | F | done (`P6.2b_plan_review.md`); the pin removal is level C |
| **2** | P6.5 `ELSEIF`, plus the `LOAD` release at `FP_RESET` (taken out of P6.6), the number display (section 2, OD21) and the `LIST` fix; **the compiler size review** (RUNBOOK 12.5); then the compile-bank budget below | C | - |
| **3** | P7.1 pictures, P7.2 sprites | F | the latch and interrupt timing |
| **4** | P8.1 file words, P8.2 picture files, P8.3 handles | F | the file format and handle ownership |
| **5** | P9.1 web, P9.2 link | C | - |
| **6** | P10.1 sound, P10.2 speed words, P10.3 keys, `REG`, `MEMCOPY` | F | the error, `BREAK` and `NEW` paths |
| **7** | P12.1 `REPEAT` and named `EXIT`, P12.2 `SELECT ON` (P12.6 is already in Leap), the step-7 items of OD21, and deeper bracket nesting | C | - |
| **8** | P12.3 `WHEN ERROR` | F | all of it |
| **9a** | P12.5a several parameters and locals, numbers | F | the frame layout |
| **9b** | P12.5b strings and arrays (closed 2026-12-23) | F | bank 3 room |
| **10** | P12.4 `PLAY` (closed 2026-12-23) | F | the Opus plan review covers the interrupt, paging and stop paths |
| **11** | P6.6 session file and warm start, without the `LOAD` release: **11a** warm start, then **11b** session file, each with its own code review, full run and close | F | the file format and what Reset keeps |
| **12** | P12.7 user windows, only if there is room (closed 2026-12-24) | C | - |
| **13** | P11.1, P11.2 and P12.8 as one: the final speed check, the Pi 400 run, the owner's typed test, the release | L | - |

- **P6.7, P7.3, P8.4, P9.3 and P10.4 are not separate parts any more.** Every step runs T5 at its close against its 6.1
  column: P5-P6 for steps 1 and 2, Final from step 3.
- **The session file comes last of the memory parts** (step 11), because step 9 (9a, 9b) changes what a level saves and its format
  should be built once. It follows 9b; the frame stays 9 B a value and the file format is not affected by it.
- **Compile-bank budget, at the end of step 2.** Bank 3 has about 1.6K free (1,620 B in its longest run, build
  `408694378ed8` [M]), and most new statements need code there. Before step 3, estimate the bank-3 bytes of each step from
  3 to 12 and say what moves if the sum does not fit. More than 8 command banks still needs H3, which is not approved.

## 6. Speed budget (Rev1-M6)

### 6.1 Against Leap V2.1.2
Frame counts at 1x on the benchmark set, measured by T5 (`tests/speed.mjs`, created in P1.2) against Leap on HW's plain
`leap-v2` machine. Which column applies:
- P2-P4: speed checks P2.6, P3.7 and P4.6.
- P5-P6: P5.6, and steps 1 and 2 of 5.3.
- Final: steps 3 to 13 of 5.3.

| Benchmark class | P2-P4 | P5-P6 | Final |
|---|---|---|---|
| integer loops, `GOTO`, `PROC` calls | <= +3% | <= +8% (3-byte jumps) | <= +8% |
| float arithmetic, `FOR` with a float step | <= +3% (float core in bank H, the run unit) | <= +5% | <= +5% |
| strings | <= +3% | <= +10% (bigger records, banked) | <= +10% |
| arrays | <= +3% | <= +10% (descriptor cache, `MAP_DATA`) | <= +10% |
| `PRINT` and scroll heavy | <= 0% (the chip is faster) | <= 0% | <= 0% |
| compile time | <= +10% | <= +25% (banked source and tables) | <= +25% |

Measured at P3.1: every `PRINT` string case is at or under Leap; `print-scroll` is -78.2%. The one exception is `PUTCHAR` of a block graphic or a UDG, +28 T a call over Leap, accepted for now (owner, 2026-12-11); the P3.7 phase check confirms it [M P3.1.md:258, 198, 223].

The native-key ISR costs +392 T (0.67%) a frame with the part present (+89 T when absent), about +450 T while a key is tracked [M P3.2.md:132]; every later budget pays it. P3.7's T5 confirms `print-scroll` stays near -78%.

- A phase over budget stops for a fix or an owner ruling.
- **Boot: at most 90 frames** (owner, 2026-12-16), read from the `boot.ticks` row of T5 at each step's close. Over it is a stop.
- **From OD20 (2026-12-16) these limits are the only speed stops.** A step stops when a row is over its limit in the table above. The
  per-part shares and the caps against `ref-p37` below are history up to P6.4; from P6.2b on they are reported, not
  enforced. A row that gets more than 1 point of Leap slower in one step gets a one-line reason in the step's note.
- **P4 shares (owner, 2026-12-11; accounting changed 2026-12-12 and 2026-12-13).** Shares of the loop-class limit, per part, in points of Leap, measured by T5 at every P4 part: P4.4 <= 1.3, P4.3 <= 0.5, P4.4b <= 0.1, P4.5 <= 0.1 (over = the part stops), P4.2 0 (Part A is operand-only), P4.6 0, P4.7 0; total 2.0. Up to and including P4.4 a share is read as "delta vs P3.7" (`tests/t5/ref-p37.json`).
- **Per-part references (owner, 2026-12-13).** At each part's close `node tests/speed.mjs --make-ref <part>` records its ticks (`tests/t5/ref-p<nn>.json`, listed in close order in `tests/t5/refs.json`). Each later part is judged row by row against the previous part's reference with its own share (P4.4b and P4.5 against P4.4, P4.6 against P4.5), so earlier parts' costs are not counted again, and P4.4's gain is not spent by a later share. The 2.0 total cap per row stays against `ref-p37.json`, which is not rewritten. A part with no share set (P5 so far) reports the rows as information; the P5 shares are below. P4.4's gain is kept for P5-P6 (owner to rule then).
- **P5 shares (owner, 2026-12-14).** Points of Leap, row by row against the previous part's reference. Caps over P5.2 and
  P5.3 together: arrays 8, `proc-fib` 3 (it is a loops row but uses an array).

  | Part | Rows it may slow | Other run rows | Compile rows |
  |---|---|---|---|
  | P5.2 | arrays 5, `proc-fib` 2 | 0.1 | 5 |
  | P5.3 | arrays and `proc-fib`: what is left of the two caps | 0.1 | 5 |
  | P5.4 | strings 6, `arr-str` 6 (provisional until the string-heap spike) | 0.1 | 5 |
  | P5.5 | float 0.5 | 0.1 | 5 |
  | P5.6 | 0 | 0 | 0 |

- **P6 shares (Opus, 2026-12-15, the first question of RUNBOOK_P6 section 9, under the owner's nighttime rules;
  `docs/parts/P6_first_question.md` Q1).** Points of Leap, row by row against the previous part's reference. The 2.0
  cap per row against `ref-p37.json` still binds and is not changed; at P5.6 it leaves `compile-sum` 0.743,
  `compile-long` 0.864 and `proc-fib` 2.754 points [M P5.6.md], so each row's shares add up to less than its headroom.
  Held in `tests/t5/core.mjs` `PART_SHARE` from P6.1.

  | Part | Rows it may slow | Other run rows | Compile rows |
  |---|---|---|---|
  | P6.0 | 0 | 0 | 0 |
  | P6.1 | - | 0.1 | 0.25 |
  | P6.2 | - | 0.1 | 0.35 |
  | P6.3 | loops 2, `proc-fib` 1.25 | 0.5 | 0.05 |
  | P6.4 | `proc-call` 1, `proc-fib` 1 | 0.1 | 0 |
  | P6.5 | - | 0 | 0.05 |
  | P6.6 | - | 0.1 | 0 |
  | P6.7 | 0 | 0 | 0 |

  **Owner ruling 2026-12-15 (Q4):** for P5-P6 the compile rows' cap against `ref-p37` is 5.0 points; run rows keep 2.0.
  While the 2.0 cap binds compile rows, the P5-P6 column's compile +25% cannot be reached; (superseded by the ruling above; whether compile rows keep
  the 2.0 cap in P5-P6 is the open owner ruling above ("P4.4's gain is kept for P5-P6") (`P6_first_question.md` Q4).

- **P4 overrun policy (owner, 2026-12-11).** On an overrun in P4.2-P4.6 the builder makes ONE attempt with levers that cost no slot-0 bytes and change no behaviour, then stops for the owner.
- The budget is set at 1x so that the comparison is fair. At the machine's own speed ceiling (up to 8x
  [R HARDWARE_CONTROL.md:78-86]), LeapNext is faster anyway.

### 6.2 Host budget (Pi 400)
- Every `$32` or slot write runs a full `bus.remap()` [R bus.js:51-55].
- **Budgets:**
  - at most 100 far calls with a bank switch, and at most 200 remaps in all, per 60 Hz frame, averaged over the
    benchmark set;
  - host time per frame within 10% of Leap V2.1.2 running the same program in the simulator.
- The far-call count is a fetch watch at `FARCALL_FAR` in the harness (0 B and 0 T in the ROM). One far call is 2 remaps (the gate is unchanged by P4.3; a shadow-checked mapper miss is 1 remap, a hit 0). 100 far calls a frame is a ceiling, not a load: the +3% budget (P2-P4) allows about 4 far calls or 9 near calls a frame on average. The ceiling applies at normal speed (SPEED 1). At SPEED 8 graphics loops are not held to it (owner ruling 2026-12-11; top speeds are optional): P3.4's `PLOT`/`POINT`/`ATTR` loops make 110-121 far calls a frame there, P3.5's `CIRCLE x,y,0`, `CPLOT` and one-cell `BLOCK` loops 88, 51 and 44. Slot-0 fast paths for `POINT`, `PIXEL`, `ATTR` and same-attribute `PLOT` (about 190 B of slot-0 room 2) stay an option if P3.7 or T6 shows a need. At SPEED 1 the worst is 15.4 (P3.4) [M P2.2.md:275, P3.4.md:144-147, P3.5.md:98, 164].
- Measured by T5 on this computer from P1.2. The Pi 400 run is asked of the owner at P11.1, or earlier once H1 is in
  place.
- **Main levers:**
  - the gate's fast path;
  - mapper shadows;
  - floats in bank 0;
  - the descriptor cache;
  - hot opcodes in slot 0.

---

## 7. Tests

### 7.1 Tiers and commands
| Tier | What | Command | Created in |
|---|---|---|---|
| T0 | build checks (R9) | `node tools/build.mjs` (always runs them) | P0.5 |
| T1 | routine tests: one routine called with registers and memory set | `node tests/run.mjs --tier t1` | runner P0.3; the first T1 test comes with P2.2 |
| T2 | ROM behaviour: boot, type, run, screen, files, registers. From P1.1, every T2/T3 unit on the full machine ends with the **invariant check**: slot 0 holds the RAM copy and is protected; `doors.seen.startups` = 0; `commands.seen.entries` all 0; `$0055` count logged (and 0 from P2.1; owner ruling 2026-12-11, a hard check at P4.1) | `node tests/run.mjs --tier t2` | P0.2 (boot tests), P0.3 |
| T3c | **compile parity**, one unit per corpus case: compile error code, error line, and bytecode (until P6.3) | `node tests/run.mjs --tier t3c --jobs N` | P0.4 |
| T3r | **run parity**, one unit per case: status, run-time error, message, screen rows 0-22, attributes, pixels (stock-layout reading plus a purity count from P3.1); files written from P2.5. The set: the 671 corpus cases and the 282 manual `run` examples | `node tests/run.mjs --tier t3r --jobs N` | P0.4 (corpus and manual); later parts add cases |
| T4 | torture: an interrupt at every instruction of the gate, mappers and shim; errors and `BREAK` in each bank. The interrupt is injected with `m.cpu.irq()` at an instruction boundary; the shim row is the no-interrupt-before-`$0100` check; mapper rows arrive with the parts that build them | `node tests/run.mjs --tier t4` | P2.2 |
| T5 | speed: 6.1 and 6.2; writes `docs/SPEED.md` | `node tests/speed.mjs` | **P1.2** |
| T6 | the owner types with real keys and looks at the screens (HW's rule [R HW CLAUDE.md:15-16]) | by hand | **from the end of P4** (the first phase end after H1), then at every phase end, P11.2 and P12.8 |

- `node tests/run.mjs --all --jobs N` runs every tier the runner knows (T5 has its own command, `node tests/speed.mjs`) and skips what is unchanged.
- `--why FILE` shows what a change would rerun. `--force` reruns, and needs a recorded reason.
- `--selftest` proves the skip rule.
- The result is in **`out/tests/summary.txt`**: one line per unit (PASS / FAIL / SKIP with its reason), then the
  totals, the pins and the build id. An agent reads only that file.

### 7.2 The baseline
- **Pinned core:** `vendor/hw-core` is a copy of HW `core/`, `roms/` and `tests/lib.mjs` at `51796b6`. It is re-pinned
  only on purpose, as a recorded step that reruns everything. HW's own later commits never rerun LeapNext tests.
- **The oracle** (`out/baseline/`) is Leap's release images (`vendor/hw-core/roms/leap-0.rom` and `leap-1.rom`,
  SHA-256 `5d2aa71d…`/`c52f9669…`) on the pinned core's plain machine: `stock-48k`, `scld`, no command ROM. That
  machine has no new parts and so no doors [R config.js:128-130].
  - **Input:** programs go into Leap's source store with its symbol file, as Leap's harness does
    [R LP tools/qual/qharness.py:226-232].
  - **T3c records** come from stopping at `V2_COMPILE_RUN.compiled`, a message, the command loop or a key wait (`IO_READ_KEY`) (200M budget)
    [R LP tools/qual/qbytecode.py:25-35]; T3c is not cross-checked, as Leap saved no bytecode.
  - **T3r records** come from running `V2_RUN_STORED` exactly as Leap's `call_routine` does: the screen is taken at the
    message, the budget is per segment, and a return to the command loop ends the run [R qharness.py:248-302].
  - The screen is decoded with Leap's own glyph method [R qharness.py:179-223], and a pixel hash is recorded too.
  - **Cases:**
    - the corpus at the pin has **673** cases, 671 of them in the `enhanced` configuration (Leap's own
      `V2_LANGUAGE_REFERENCE.md` still says 667, which is stale);
    - the manual has 282 `run` examples;
    - the manual's `keys` and `session` examples come back as T2 units in P3.2, and its `tape` examples are dropped.
  - **New oracle inputs,** each with its own lock and refusal rules: `out/baseline/examples.json` + `examples.lock.json` (P3.2: 27 manual `keys`/`session` examples and 24 cases of `tools/p32-cases`), `p34.json` + `p34.lock.json` (P3.4: 149 programs, 3,212 lines), and P3.5's recorded programs (`tools/oracle-p35.mjs`) [D P3.2.md:133, P3.4.md:123, P3.5.md:150].
  - **Built once,** keyed by the Leap image hashes, the case files and `PINS.json`'s `content_sha`.
  - **Cross-checked** against Leap's own saved results (`vendor/leap-results/`, copied once from LP's `build/`). An
    unexplained mismatch is a stop. Details: `docs/parts/P0.4.md`.
- **What "equal" means** (P0.4 step 3):
  - status, errors, message and line are exact;
  - screen rows 0-22 are exact. Row 23, the status bar, is compared only in one T2 unit (P3.2);
  - attributes and the pixel hash are exact;
  - a `HUNG` case compares its status only;
  - BREAK, timing and RND cases compare their status and errors only; `timing` is tagged by line content
    (`PAUSE`, `INKEY$`, `STICK`, `PEEK`, `USR`) in the corpus and the manual, not by id;
- **The 20 corpus `post` memory-safety checks** become T2 units against LeapNext's layout (owner decision 2026-12-10):
  - `crash.*` in P4.2 (they check that the program store is kept);
  - `mem.oob_*`, `dim.big.*` and `dim.bigstr.*` in P5.2 (the strings move to the data space there);
  - `mem.float_store` in P5.3;
  - `mem.strarr_*` in P5.4 (the wider format).
- **About Rev1-H4:**
  - The corpus cases carry run results as well as compile results [R LP tools/qual/corpus.py:1-31], so T3r uses them
    too, rather than the curated set alone that Rev1-H4 assumed. Leap's `v2_prod_regress` cases are Python code with
    editor typing and tape, not data, so they are not ported.
  - The `LIST` text Rev1-H4 asked for is not recorded: programs are put into the store directly, so `LIST` would only
    echo the input. The editor and `LIST` get their own T2 cases in P3.2.
- **`expected_diffs.json`:** each entry gives the unit (a `*` suffix is a prefix wildcard), the field, the values and
  the part or decision that explains it (B1-B3, a removed word, a reserved name, a lifted limit). Cases that give an error in Leap and stop at a named part (lifted limits, OD11): `manual:app.verr.ve6` at P6.4; `corpus:lit.str.32` and `manual:app.cerr.ce70` at P5.4; `manual:app.cerr.ce1` and `manual:app.cerr.ce39` at P6.2; the 11 error-64 run cases (`arr.dim_huge`, `dim.big.*`, `dim.bigstr.*`, `manual:app.verr.ve64`) at P5.2 and P5.4 [G: which part each leaves at is my reading of the names; P5.2/P5.4 confirm; all fit in 512K, review H3 [E]]. Cases that must keep their error: `corpus:proc.runaway` (error 6, in bounded time), `manual:app.cerr.ce61`, `corpus:lex.ident.32`. (`manual:app.cerr.ce60`, 300 nested block `IF`s, was on this list until P6.5: it now compiles and runs, class **Y**.) The first matching
  entry wins; `"*"` for a value matches any value; an entry that matches no unit is reported as a warning. From P2.1 the file is written only by `tools/gen-expected-diffs.mjs`, which refuses any difference that no class explains (classes in `tests/lib/classes.mjs`: B, F, H, E, W, P, O, I, and from P4.3 **L**, changed memory sizes: the four manual `FREE` cases and `t2:p42-maxima`; from P5.5 **B** also covers the six number words (`EXP LN ASN ACS ATN BANKS`) where Leap gives compile error 64 and LeapNext runs them (16 entries `corpus:ns.atn`, `corpus:ns.exp`; no new class), and from P5.4 **S**, strings to 255 and `INSTR`: six cases, 40 entries (`corpus:str.instr`, `corpus:lit.str.32`, `manual:app.cerr.ce70`, `corpus:str.concat_cap`, `corpus:print.wrap`, `manual:con.str.1`), each with its own field list; from P6.4 **V**, the control stack's spill: `manual:app.verr.ve6` (`CALL r(5000)`) no longer gives error 6 (two entries, fields `ve` and `msg` only); `corpus:proc.runaway` is unchanged, still error 6; class R's reason now names the free banks falling past the spill point; P2.3 pins are generated from `tools/p23-reserved-cases.json`). Entries are exact (one per field, want/got) [D P3.1.md:179, P2.3.md:341, P3.5.md:150].

### 7.3 Skip rule: the byte footprint (Rev1-H4)
**What is recorded.** While a unit passes, the harness records every byte it **fetched or read** from a ROM image, as
(image, offset). The images are HOME, EXROM, bank H and banks 0-7. Bytes reached through the slot-0 RAM copy count as
HOME offsets.

**How it is recorded:**
- The fetch and read hooks wrap `bus.cpuBus` before the first instruction, which the core allows
  [R bus.js:195-197]. HW's own later wrappers then wrap ours, so ours is always innermost [R command-hw.js:119-133;
  doors.js:49-63].
- The image is identified **after** the read, from the backing buffer of `bus.map.read[chunk]`.
- Unknown buffers are identified on first sight, by comparing them with the images.
- The slot-0 copy bank counts as HOME in any chunk.
- Data reads by the shim's copy loop are excluded.
- A DMA read of the copy bank fails the unit, because the DMA reads added RAM directly [R dma.js:43-44].

**When a unit reruns.** Only when one of these changed:
- a byte in its footprint (old image bytes are kept by hash in `out/tests/images/`);
- **an image's length**, since `$35` reports the bank count [R command-hw.js:249; mapper.js:65,84];
- any harness input the unit read through `ctx`: symbol values, files, its case record, its baseline record, its
  `expected_diffs` entries;
- its unit file;
- the harness (`tests/run.mjs`, `tests/lib/`, `tools/machine.mjs`, `package.json`);
- `PINS.json` `content_sha` (dateless);
- the Node version. A Node change stops the runner for a re-baseline.

The full rule is in `docs/parts/P0.3.md`.

**Why this is sound:**
- The run is a deterministic function of three things: the initial state (zeroed RAM, reset), the harness's actions,
  and the values the CPU fetches and reads.
- ROM bytes enter only through those accesses, plus the three paths handled above: `$35`, the DMA, and unseen buffers.
- Time follows from the instruction path. No fitted part reads a host clock or a random number.
- Boot checks only the bank headers and leaves the full CRC to T0, so boot does not read the bytes of other banks.

---

## 8. Changes to the existing projects
| # | Project | Change | State (2026-12-10) |
|---|---|---|---|
| H1 | HW | LeapNext as a **dev ROM choice**:<br>- `SLOTS.rom` / `ROM_LABELS` [R config.js:25,37];<br>- 3 bundled files in `roms/` [R app/main.js:955-956];<br>- a "needs" rule like `withCommandNeeds` (SCLD 2 and at least 512K added memory; owner ruling 2026-12-11) [R main.js:484-492];<br>- the Leap keyboard profile [R main.js:90];<br>- **no video ROM** [R video-rom.js:54-58].<br>The auto-upgrade for picture tapes [R main.js:440-446] must not switch a LeapNext machine to stock | **APPROVED (OD17).** Done as part H1 after P3.7, in the HW repo under HW's `CLAUDE.md` rules (two Opus reviews, impacted tests, commits as the owner allows). It covers only the listed files. Refreshing the 3 ROM files at a later phase end is part of H1. Nothing else in HW changes. **BUILT 2026-12-11:** HW commits `3c48019` and `a91a811` (local, not pushed); not tried on a Pi 400 |
| H2 | HW | doors act only when the stock HOME is fitted (an identity check, as the tape door checks the EXROM's bytes [R command-hw.js:135]) | **not approved** (OD18); not needed |
| H3 | HW docs | FPGA command-ROM budget above 64K [R FPGA_ARCHITECTURE.md:125] | **not approved** (OD18). LeapNext stays within N <= 8; growing past it would be a stop |
| H4 | HW docs | fix "Leap V2: slot 5 safe" [R HARDWARE_CONTROL.md:129] | **not approved** (OD18); LeapNext does not rely on that line |
| SIM1-SIM6 | HW | survey 03's simulator changes | not needed: `$32` banks (SIM1), parts come with banks (SIM2), the slot-0 RAM copy (SIM3, SIM4), R1 with the `$27` restore (SIM5), ULAplus and printer dropped (SIM6) |
| LP1 | Leap | none. LeapNext builds from `git archive 29356c7` | - |

---

## 9. Review 1: each finding and its fix
| Finding | Fix (where) |
|---|---|
| Rev1-C1 `$0D31` = `MATH_COMPARE16` | **Verified myself** [R test_basic.sym:935; test_basic.lst:20860-20864; SHA-256 equality with HW `leap-0.rom`]. Fix: the slot-0 RAM copy with `$10`/`$19` (1.3); the mechanism was re-checked [R doors.js:30-43,79; command-hw.js:116,201-226; mapper.js:78,81,117]. P1.1 acceptance: startups = 0 |
| Rev1-H1 bank H with `$32` = `$FF` | Verified that `homeIn(0b11)` is false once slot 0 is mapped [R doors.js:31-35]. H stays HOME's upper half, safe under the invariant (1.3), which is checked at every T2 end |
| Rev1-H2 RST collision; shim at `$0000` | `CALL FARCALL` in P2-P3; RSTs re-assigned in P4.4 with a budget; the shim is reached through the `JP` at `$0001` and placed at `$3EF2` (270 B free, measured; P5.3b moved it to end at `$3FFF`) |
| Rev1-H3 `PEEK`/`POKE`/`USR` | the address view (1.7); 30720 kept; breaks B1-B3 listed |
| Rev1-H4 tests | pinned core copy; byte-footprint skip with its soundness argument; T3c/T3r split; oracle defined; `expected_diffs.json` (7.2, 7.3) |
| Rev1-M1 stock names | OD5 (section 2) |
| Rev1-M2 deliberate vs cut for room | section 2's table. String ordering, the 9 glyphs and bare `NEXT` are already in Leap |
| Rev1-M3 recursion | the one rule in 1.4: at least 739 for a one-parameter `PROC` |
| Rev1-M4 descriptors, compiler windows | descriptor block plus cache (1.5); compile space, momentary source map, P6.0 spike |
| Rev1-M5 formats built three times | section 4: each format is built once, after its contents are final |
| Rev1-M6 speed | section 6; speed-check parts in 5.1 |
| Rev1-M7 lab too late | H1 right after P3 (approved) |
| Rev1-M8 Opus reviews | OD10 and the levels in 5.0 |
| Rev1-M9 parts, collisions | numbered parts (5.1); P2.3 owns the name table; P7-P10 in sequence |
| Rev1-L1 always-acting addresses | after the slot-0 copy only `$0055` is left (1.3) |
| Rev1-L2 fixed string temps | temps at most 4, Leap's own count (1.4; OD19) |
| Rev1-L3 operand nesting | lifted: a 1K stack |
| Rev1-L4 dirty Leap tree | `git archive 29356c7` (P0.1) |
| Rev1-L5 EXROM "unchanged" | corrected (1.2) |
| Rev1-L6 R1 too strict; taps lost | the ISR latches the new keys and restores `$27` (R1) |
| Rev1-L7 `FLASH`/`BRIGHT`/`OVER`/`INVERSE`; `MODE 0` | 3.1; `MODE 0` = `MODE 2` |
| Rev1-L8 which machine | 3.3: each limit test names its machine |

---

## 10. Things not verified
1. Host cost of a remap on a Pi 400 (6.2). It is measured on this computer first.
2. The slot-0 and per-bank budgets. They are estimates until P2's build and P4.4.
3. Whether the T3r set covers enough behaviour. P0.4's review checks this.
4. Chip text speed for a full 64x48 redraw (about 400 T per letter [G]).
5. Whether HW's picture file format is stable enough to share. P8.2 pins it.
6. FPGA timing. LeapNext adds no hardware; it inherits HW's "not designed / not tried on a Pi 400" status per part.
7. Whether the shim's 49 ms copy at boot is acceptable. It can be halved by unrolling `LDI` [G].
8. That `make build` of the clean `29356c7` tree reproduces the release images. P0.1 checked this on 2026-12-10, and
   it does.
9. That Leap's saved results (`vendor/leap-results/`) came from exactly the release images; the files hold no image
   hash. P0.4's cross-check measures any disagreement.
10. The cost of a claim, a release and a `MAP_DATA` hit and miss (P5.1's T1 measures; the review's figures are estimates).
11. ~~Whether one 256-entry map used from both ends serves the data and compile spaces (review M1 [G]); P5.1 and P6.2 confirm.~~ Closed by P6.2 (`t1:p62-map-ends`: the data end counts up, the compile end down from 255, neither reaches the other).
12. The Pi 400 cost of a claim (not tried on a Pi 400).
13. Boot time: **at most 90 frames at 1x** (owner, 2026-12-16; replaces "INFO only" of 2026-12-11). It is 82.26 at build `408694378ed8` [M].

## 11. Still needs the owner
1. **Pi 400 speed run** (6.2): at P11.1, or earlier once H1 is in place.
2. **T6 typed tests:** at the end of each phase from P4.
3. **Any speed-budget overrun** (6.1), and anything that would need H2, H3 or H4 after all.
4. **Whole-number display** (section 2): closed. The owner chose to add it, 2026-12-16; it is built in step 2 of 5.3.
5. The string-heap go/no-go (design B) before P5.4.
6. Strings over 255 characters (B).
7. ~~A cap on runaway recursion's share of the pool (P6.4).~~ **Closed at P6.4:** `SPILL_MAX` = 16 banks (the run ends in error 6 when the sixteenth block is full or the manager refuses a claim above its floor); `corpus:proc.runaway` still ends in error 6 in bounded time (`t2:p64-exhaust`).
8. **Slot-0 fast paths** for `POINT`, `PIXEL`, `ATTR` and same-attribute `PLOT` (6.2): rejected for now (owner, 2026-12-11); look again after P4.4.
9. **Hardware FILL command in SCLD 2:** recorded as a proposed future H item. Not approved, not started; revisit at T6 (the software fix comes first). It would change `~/Projects/2068-Hardware-IDE`.
