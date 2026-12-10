# LeapNext: plan draft (2026-12-10)

LeapNext is Leap V2 BASIC rebuilt as the ROM of the Hardware-IDE "full machine": SCLD 2, added memory, command ROM
banks, DMA, second AY, storage `c:`, network `w:`/`n:`, new keys, settable speed. This is a plan only. Nothing in
`~/2068-Leap` or `~/Projects/2068-Hardware-IDE` was changed, built or run.

**Paths:** HW = `~/Projects/2068-Hardware-IDE`, LP = `~/2068-Leap` (HEAD `29356c7`, release v2.1.2-emu.1).
**Marks:** [R file:line] I read it in the source myself. [S01]/[S02]/[S03] taken from a survey and not re-checked.
[G] my guess or design choice.
**Owner updates of 2026-12-10 are folded in:** lift memory-caused limits; adopt useful `*`/`@` features in Leap
spelling; no tape at all; SCLD 2 and added memory only (no fallback machine); no ULAplus; Leap may change its memory
layout freely.

---

## 0. Decisions in one screen

1. **The ROM switches its banks through the command hardware's own bank switch (`$32`, slot 1).** It is already
   in the simulator: a write to `$32` shows command-ROM bank n over `$2000-$3FFF` [R HW core/command-hw.js:257;
   core/mapper.js:83-89]. Up to 255 banks of 8K [R mapper.js:29,37]. **Simulator changes S1-S6 are not needed**
   (section 4). Survey 03 recommended S1 (ROM banks in any slot); with `$32` this is unnecessary.
2. **The command hardware's doors cannot fire on LeapNext, with two build rules.** The doors that could hurt check
   that "stock HOME fills the first 16K", and a bank shown over slot 1 makes that false [R command-hw.js:116;
   doors.js:30-37]. LeapNext keeps a bank shown at all times after its first instructions. Three door addresses act
   whatever slot 1 shows: `$0055`, `$0D31`, `$0EC8` [R command-hw.js:201,223; doors.js:79; config.js:135,157].
   LeapNext puts data, not instructions, at those addresses, and a build check enforces it.
3. **Memory map** (section 1.3): slot 0 is fixed ROM; slot 1 is the ROM bank window; slots 2-3 are a pair of data
   windows; slot 4 is the code window; slots 5-7 are fixed system RAM. This settles survey 01's slot 3 / slot 5
   question. All program data lives in added-memory banks, reached through the windows, with no copy-through
   commands.
4. **Packages go away.** Their features are built into ROM banks. The package ABI, its registry, the `$F400` window
   and the tape loader are removed (owner: no ABI compatibility).
5. **Tape is gone.** `SAVE`/`LOAD`/`VERIFY` use files: `c:` by default, also `m:`, `n:` and `w:` (read only).
   Leaving tape out also removes the slow-door problem: the one CPU-timed loop left (`CBEEP`) sets the speed register
   to 1x around itself.
6. **Testing** runs on HW's own core (`core/*.js`), imported read-only by a LeapNext Node harness. ZEsarUX cannot run
   this machine. A Leap V2.1.2 "oracle" is captured once on HW's plain `leap-v2` machine. A test skips itself when
   nothing it depends on has changed (per-bank ROM hashes plus the HW core hash), as HW's `tests/run.mjs` does.
7. **Every build phase before lab integration needs no owner approval for either project.** Only adding LeapNext as
   a ROM choice in the lab/Pi page (H1) touches HW (section 4).

---

## 1. Target architecture

### 1.1 What the machine gives (verified)
| Fact | Source |
|---|---|
| Slot registers `$10-$17`: `$FF` = stock, any other value shows that bank above stock paging. RAM banks `$00-$DF`, video window `$E0-$E5`, `$E6-$FE` kept | [R mapper.js:1-5,110-116] |
| A mapped slot is "fast" (no video delay) | [R mapper.js:80; bus.js:23-27] |
| The largest memory choice is 1,792K = 224 banks, so **one-byte bank numbers always suffice** (the high-byte registers `$38-$3F` are never needed) | [R config.js:33; mapper.js:22-23] |
| The command ROM is 1-255 banks of 8K, shown only over slot 1, through `$32` (`$FF` = none); `$35` gives the number fitted | [R mapper.js:29,37-40,83-89; command-hw.js:250-258] |
| DMA, second AY, storage, network and the new keys are fitted only when a command ROM is fitted | [R config.js:128-157] |
| Machine reset resets every register part: slots go back to stock, `$32` to none, `$08` to the ceiling | [R bus.js:199-206; hwregs.js:72; mapper.js:101] |
| HOME must be exactly 16K and the EXROM exactly 8K | [R memory.js:10-11] |
| Slow-door tags apply to **any** HOME image at `$03F3-$0435`, `$0354-$0358`, `$09ED-$09F1`, and to the EXROM image. Command banks are never tagged | [R memory.js:16; slow-door.js:12-21; mapper.js:81] |
| The SCLD 2 starts in mode 0. Modes 1-6 draw into 512K of separate video memory. Engine commands are refused in mode 0. Text in modes 1-6 is the ROM sending 8 pattern bytes per letter (command 10) | [R SCLD2_REGISTERS.md:188-199,225-231,250,284] |
| The FPGA plan allows a command ROM of 64K | [R FPGA_ARCHITECTURE.md:121-133] |
| The register-pair rule: an interrupt handler that touches `$27/$2F` must put `$27` back | [R HARDWARE_CONTROL.md:34-35] |

### 1.2 ROM images
| File | Size | Contents | Shown by |
|---|---|---|---|
| `leapnext-0.rom` (HOME) | 16K | `$0000-$1FFF`: fixed core (slot 0). `$2000-$3FFF`: **bank H** (cold start, hardware check, memory test, rarely used routines) | slot 0 always. Bank H shows in slot 1 only while `$32` = `$FF` (after reset, or when the gate selects H) |
| `leapnext-1.rom` (EXROM) | 8K | P1-P3: Leap's EXROM unchanged (paged at `$C000` by `$F4`, as today). From P4: a version stamp only; never paged | port `$F4`/`$FF` (P1-P3 only) |
| `leapnext-banks.bin` | N x 8K, **N <= 8 target (64K), 16 hard cap** | command banks 0..N-1, ORG `$2000` | `$32` |

**Bank header [G]:** 16 bytes at `$2000`: `"LN"`, format, bank number, ROM version, CRC-16 of the bank, then an entry
table of `JP` vectors from `$2010`. At cold start the ROM checks `$35` >= N and every bank's header. A wrong or
missing bank is a refusal (1.8), not a crash.

**Planned bank use [G] (budget about 85% full, so each bank keeps 1.2K of room to grow):**
| Bank | Contents | Shown when |
|---|---|---|
| H | cold start, hardware check and refusal, memory test, allocator init, warm-start recovery | after reset; by far call |
| 0 | VM part 2: string, array and multi-dimensional index ops, `INPUT`, error texts | RUN (default) |
| 1 | numbers: Leap's calculator, `SIN COS TAN SQR EXP LN`, number <-> text | far call |
| 2 | compiler A: lexer, statements, expressions | compile |
| 3 | compiler B: symbol tables, fix-ups, decompiler | compile, `LIST` |
| 4 | editor, shell, chip text driver (32/64 columns), messages | at the prompt (default) |
| 5 | graphics: modes, palette, `PLOT LINE CIRCLE FILL BLOCK FRAME INVERT CPLOT COPY`, pictures, sprites | far call |
| 6 | files and network: `SAVE LOAD VERIFY FILES DELETE`, file handles, `SAVE ... ALL`, `w:` `n:` | far call |
| 7 | sound, speed, keys, DMA words, `REG`, spare | far call |

**Slot 0 (8K, fixed) budget [G]:** vectors and ISR 0.3K; gate and map routines 0.3K; VM dispatch and hot opcodes
(push/pop, integer arithmetic, compare, jumps, variable load/store, `FOR`/`NEXT`, array index fast path) 3.5K; error
entry and machine restore 0.4K; font (96 x 8) 0.75K; keyword table (shared by the compiler and `LIST`) 0.5K; key read
and chip letter primitive 0.5K; spare 1.7K. The font and keyword table are placed deliberately to cover the
forbidden and tagged addresses (1.6).

### 1.3 Memory-slot map (final, from phase P4)
| Slot | Address | Holds | Register | Changes when |
|---|---|---|---|---|
| 0 | `$0000-$1FFF` | HOME ROM core: RST vectors, ISR at `$0038`, far-call gate, window mappers, VM hot path, font | none | never |
| 1 | `$2000-$3FFF` | **ROM window:** command bank n, or bank H | `$32` | by the gate only (far call, context switch) |
| 2 | `$4000-$5FFF` | **data window A:** data-space bank L (arrays, string records), or a source block, or the video window `$E0` | `$12` | each data access (cached in a shadow) |
| 3 | `$6000-$7FFF` | **data window B:** bank L+1 (a record that crosses a bank edge), or a compiler table bank | `$13` | with A, or by the compiler |
| 4 | `$8000-$9FFF` | **code window:** the bytecode bank that holds `VM_IP` | `$14` | far jump/call/return between code banks |
| 5 | `$A000-$BFFF` | fixed RAM: VM control stack (`FOR`/`PROC` frames) 7K; compile stack 1K | stock | never |
| 6 | `$C000-$DFFF` | fixed RAM: run-time variable tables 6K; data-space bank map 256 B; bank allocator bitmap 32 B; string temps 6 x 256 B | stock | never |
| 7 | `$E000-$FFFF` | fixed RAM: system variables and ISR state 1K; edit, list and decompile buffers plus `CHUNK_BUF` 1.4K; float temps and calculator stack 0.5K; user characters 0.9K; user machine-code area 2K; machine stack 2K at the top | stock | never |

Why this layout [G]:
- Slot 1 is the only place a command bank can show [R mapper.js:83-89], so the ROM window must be slot 1. That
  leaves 8K of fixed ROM in slot 0.
- Slots 5-7 are stock RAM and are not delayed by video [R bus.js:23-27 with stock contention on `$4000-$7FFF` only,
  HARDWARE_CONTROL.md:139]. The ISR, the stack and every absolute-address VM cell live there, which meets HW's rule
  "changing the slot that holds your code, stack, interrupt handler or system variables will crash"
  [R HARDWARE_CONTROL.md:124].
- The windows are slots 2-4. Mapped banks there are fast [R mapper.js:80], which removes stock contention on
  `$4000-$7FFF`. No stock display is used, so nothing needs the stock RAM underneath. That 24K of hidden stock RAM
  (`$4000-$9FFF`) is used only for the refusal screen (1.8) and as DMA staging (place 0 reaches it [R DMA.md:27]).
- **This replaces survey 01's slot question.** Leap's pool, bytecode and VM cells no longer sit in slot 5
  [R LP include/v2_layout.inc:11-13,86-99]: they move to banks and to slots 5-7. Slot 3 stops being the "only
  candidate window": there are three windows.
- **HW's doc claim "Leap V2: slot 5 is safe" [R HARDWARE_CONTROL.md:129] is wrong for a running Leap V2 program**
  (pool tail, bytecode `$A655-$B5FF` and VM cells `$B600+` are there [R v2_layout.inc:11-13,86-99]). It is
  proposed below as a doc fix (H4).

### 1.4 Where program data lives, and the new limits
| Thing | Leap V2.1.2 | LeapNext | Format change |
|---|---|---|---|
| Source text | flat line store in the 9,211-byte pool [R LP README.md:104; S01] | **source blocks**: banks of whole lines (no line crosses a bank), chained; insert/delete moves the tail inside one bank by DMA (place 1 to place 1, overlap-safe [R DMA.md:28,44]); a full bank splits in two | yes: block chain plus per-bank used length |
| Compiler input | 264-byte rolling `CHUNK_BUF` refilled one record at a time [R v2_layout.inc:14,22-41] | unchanged design. `CHUNK_REFILL` maps the source block into window A. Buffer 520 B for 255-character lines | size only |
| Bytecode | 4,011 B at `$A655` [R v2_layout.inc:11-13] | **code banks**: 24-bit code addresses (code-bank index plus offset). Jumps and calls carry 3-byte targets. The compiler ends each bank with a far jump into the next. The VM remaps slot 4 only when the bank changes | yes: jump/call operands 2 -> 3 bytes |
| Scalar numbers | run-time table (5 B each) [S01] | same, in fixed slot 6 | no |
| Scalar strings | 32-byte records, 31 characters [S01 vm_core.asm:402] | 256-byte records (length byte plus 255) in the data space; slot 6 holds a 3-byte locator per name | yes |
| Arrays | one dimension; 16-bit integer elements; segment 2 of 7,424 B [R v2_layout.inc:100-117] | **data space**: 1-4 dimensions; numeric elements are full Leap numbers (5 B); string elements 1-255 wide; an array may cover many banks; the element address is base + index x size, as 24 bits, split into logical bank and offset; window A shows L and window B shows L+1, so an element that crosses a bank edge is contiguous | yes: descriptor with dimension list, 24-bit base |
| Data space | n/a | logical banks 0..k, mapped to physical banks through a 256-byte table in slot 6 (so the allocator never needs consecutive physical banks) | new |
| Array Store (arrays that live across `RUN`) | `ARR2_BASE..PAS_END` [R v2_layout.inc:113-117] | the same rule, in the data space | entries keep their format plus the new descriptor |
| `FOR`/`PROC` frames | 12 B each from the free gap, depth 739 [R LP 07_appendices.md:322-324] | 7K in slot 5 (about 600 frames). When it fills, the oldest 4K moves to a bank by DMA ("spill"), so depth is limited only by memory | new spill routine |

### 1.5 Far calls and window mapping
- **Far call [G]:** `RST $30` followed by `DB bank, DW address`. The gate in slot 0 reads the 3 bytes, pushes the
  current bank (from the shadow `ROM_BANK`), writes `$27`=`$32` and `$2F`=bank, calls, then on return selects the
  old bank. A, F, BC, DE and HL are kept both ways, as HW's command gate does [R COMMANDS.md "The gate"]. Cost about
  250 T [G]. `RST $30` with bank H writes `$FF`. **FARJP** is the same without the return, used for context switches
  (prompt -> compile -> run).
- **Context default bank:** `CTX_BANK` (editor = 4, run = 0, compile = 2). The error path selects it, so a stack
  of stale far-call frames never matters after an error.
- **Window mappers in slot 0:** `MAP_DATA L` (slots 2+3 = map[L], map[L+1]; no `OUT` when the shadow already
  matches), `MAP_SRC b` (slot 2 only), `MAP_TABLE b` (slot 3 only), `MAP_CODE c` (slot 4), `MAP_VIDEO v` (slots 2-3
  = `$E0`/`$E1` with `$48` = v, for FILL/INVERT direct pixel work).
- **Interrupt-at-every-instruction proof** for the gate and every mapper, as HW proved its gate [S03 sec 7,
  EXTENSION_ROM.md step 1-2]. A test in P1.
- Far calls are for statements and feature routines, **never in the per-opcode hot path** (the simulator remaps
  every chunk on each `$32` write [R bus.js:51-55]; host cost on a Pi 400 is not measured, see section 6).

### 1.6 Interrupt and bank-switch safety rules
| # | Rule | Why |
|---|---|---|
| R1 | The ISR lives in slot 0 and uses only slot 5-7 RAM and port `$FE`. It **never touches `$27/$2F`**, slot registers, `$32`, the engine, DMA, storage or network | then the two-write register access in main code needs no `DI` [R HARDWARE_CONTROL.md:34-35], and S5 (atomic ports) is not needed |
| R2 | Slots 0, 5, 6 and 7 are never remapped after cold start | ISR, stack, VM cells [R HARDWARE_CONTROL.md:124] |
| R3 | Only slot-0 code writes `$32`. Bank code reaches another bank only through the gate. Checked at build time from the listing (no `CALL`/`JP` from a bank to `$2000-$3FFF` of another bank) | a bank cannot unmap itself |
| R4 | Window shadows are written before the `OUT`. Any routine that may map a window says so; a caller holds no pointer into a window across such a call | stale pointers |
| R5 | `$27` belongs to whoever writes it, until that routine's next call. Always select, then access straight away | the gate and drivers reselect `$27` |
| R6 | The error/`BREAK` path (`VM_ERR_COMMON`) resets SP, selects `CTX_BANK`, marks every window shadow unknown, waits for the engine and selects the ROM's register set, stops the DMA, silences AY 2, puts `$08` back to the user's speed, and discards file handles opened by the failed statement | HW's "restore on every exit" [S01 5b; FOUNDATIONS.md:152-161] |
| R7 | DMA only from main code, looping on MORE; `BREAK` is checked between pieces on long transfers | [R DMA.md:38-46] |
| R8 | Engine commands only from main code, after waiting for not-busy; one command is under a frame | [R SCLD2_REGISTERS.md:131,167-169,245-250] |
| R9 | BASIC `OUT` to ports whose low byte is `$27` or `$2F` gives an error. Hardware registers are reached with `REG`, which refuses the ROM-owned ranges `$10-$1F`, `$30-$3F`, `$4A` | survey 01 4.6a hazard [S01] |
| R10 | `USR` code may change slots 2-4. On return the VM marks those shadows unknown. It must leave 0, 1, 5-7, `$32` and the stack alone (documented) | cannot be enforced |
| R11 | **Build checks:** no instruction byte is fetched at `$0055`, `$0D31` or `$0EC8` in slot 0, and none in `$0000-$3FFF` on the boot path before the first `$32` write. No hot code sits in the slow-tagged HOME ranges `$0354-$0358`, `$03F3-$0435`, `$09ED-$09F1`. Placement: keyword table at `$0300-$04FF`, font at `$0D00-$0FFF`, a data table over `$0055` and `$09ED` | doors [R command-hw.js:201; doors.js:79; config.js:135,157]; tags [R memory.js:16] |

### 1.7 Boot, reset and `NEW` (the `$0D31` issue)
**`$0D31` resolved:** LeapNext never runs an instruction at `$0D31`; the font covers it (R11). The ROM does not rely
on any stock-address door. Power-on and the Reset button already reset every new part [R bus.js:199-206;
hwregs.js:72]. `NEW` calls the ROM's own `MACHINE_RESTORE` (below) instead of the door.

**Cold start [G]:**
1. `$0000`: `DI`, `IM 1`, SP = `$0000`. The probe (`$27`=0, `$2F` = `$4C`, scratch `$02`/`$03` check
   [R HARDWARE_CONTROL.md:39-44]), then `$32` = bank H straight away. This uses no door address.
2. Requirements: `$04` bits 0 memory, 1 video, 2 sound, 4 DMA, 6 command banks, 7 storage [R HARDWARE_CONTROL.md:52];
   `$40` = 2 (SCLD 2); `$18` >= 16 banks (128K minimum, decision E14); `$35` >= N and good bank headers. The
   network (`$05` bit 0) is optional: its words give an error if it is missing.
3. If a check fails: the **refusal screen** (1.8) and stop.
4. Map windows; zero fixed RAM; build the allocator and data-space map. **Warm start:** banks keep their contents
   through Reset [R mapper.js:14,41; HARDWARE_CONTROL.md:123]. A source-chain signature in bank 0 offers to recover
   the program (decision E16).
5. `MACHINE_RESTORE`; the default mode and palette; `CTX_BANK` = editor; `EI`; the editor.

**`MACHINE_RESTORE` (cold start, `NEW`, refusal of a broken state) [G]:** mode (`$41`) to the default, palette 0-15
to defaults, sprites hidden and records cleared, pictures shown/drawn 0, view offset 0, windows reset, `$4A` = ROM
set, `$45` = 0 (watch off), AY 2 mixer off and volumes 0, DMA STOP, storage ABORT and every handle closed, network
handles closed, `$24` bit 0 set (native new keys), `$08` = `$09` (the ceiling). About 150 B in bank H plus a 20 B stub
in slot 0.

### 1.8 Fallback when the machine lacks something
None, by owner decision: only the SCLD 2 machine with added memory is supported. The one path kept is a **refusal
screen**. While the chip is still in mode 0 after reset, the ROM writes a short message ("LeapNext needs: SCLD 2,
128K added memory, the command ROM banks...") straight into stock display RAM at `$4000`, using the slot-0 font, then
`HALT`s. Mode 0 is used only for this and for the moments before the first mode write; no stock-screen drawing code
stays in the ROM. Stock RAM at `$4000` shows in mode 0 whatever the slots hold [R HARDWARE_CONTROL.md:122].

---

## 2. Feature map

### 2.1 Leap subsystems
| Subsystem | Decision | How |
|---|---|---|
| VM | keep software, re-homed | hot path in slot 0; the rest in bank 0; operands for code addresses 3 B; WIDE prefix for name ids >= 251 |
| Compiler | keep, re-homed | banks 2-3; symbol tables and fix-ups in window B banks; output into code banks |
| Editor | keep, rewritten for the chip and banked source | bank 4; source blocks; DMA for line moves; 32 or 64 columns by mode; native arrows/F-keys from `$20-$23` |
| Calculator / floats | keep | bank 1; temps in slot 7 |
| Strings | keep, format change | 255 characters; records in the data space; 6 x 256-byte temps in slot 6 |
| Arrays and Array Store | keep, format change | data space, 1-4 dimensions, full-number elements, size from an expression at run time (decision E8) |
| Text output | **hardware** | chip command 10 letters (font sent from slot 0); `CLS` = command 1; scroll = command 2 (or 5 in a window) [R SCLD2_REGISTERS.md:271-284] |
| Stock screen graphics, hi-colour MODE 1, ULAplus | **drop** | owner items 4-5. The chip has its own modes and palette |
| `PLOT`, `LINE`, `POINT` | **hardware** | commands 8 and 7, question `$80`. The chip's line skips the first point [R SCLD2_REGISTERS.md:104-106]; Leap draws both ends, so the ROM plots the start point with command 8 (Leap's rule wins) |
| `CIRCLE` | software over hardware | points by command 8, or filled spans by command 4 |
| `FILL` (flood) | software, direct pixels | reads and writes pixels through the video window (`MAP_VIDEO`); visited bitmap in a RAM bank; boxes for long runs |
| `BLOCK`, `FRAME` | **hardware** | command 4 / 4 x command 7 |
| `INVERT` | software, direct pixels | the chip has no XOR [S01 row 13]; read-modify-write through the video window. 256 colours: `c -> 255-c`; 16 colours: `c -> 15-c` [G] |
| `CPLOT` (64x48 grid) | hardware | one 4x4 box per point (command 4) |
| Cell sprites (`GRAB SHOW MOVE HIDE`, 8 slots, 2,304 B buffers) | **replaced by hardware sprites** | 64 sprites, 16x16, any pixel, 256 colours, touches in hardware [R SCLD2_REGISTERS.md:360-383] |
| `SOUND`, `BEEP` | keep, extend | `SOUND` gains a chip-2 form; `BEEP` stays on chip 1 (decision E22) |
| `CBEEP` (loudspeaker) | keep, software | writes `$08`=0 around the timing loop, then puts the user's speed back (works the same in all three forms; no slow-door tags needed) |
| `PAUSE`, key repeat, `FRAMES` | keep | already frame-timed (`HALT`), so speed does not matter [S01 4.6c] |
| Storage | **hardware** | `$C0-$CF` driver in bank 6 [R STORAGE.md:14-50]; four handles; the ROM owns handle 3 for `SAVE`/`LOAD` |
| Tape | **drop** | owner item 3 |
| Printer `LPRINT`/`LLIST` | **drop** (decision E12) | the machine has no `$FB` printer device [S03 sec 1]; text goes to files instead |
| Package ABI, registry, `$F400` window | **drop** | owner item 5 |
| Interrupt (`FRAMES`, keys) | keep | `FRAMES` widened to 24 bits; ISR rule R1 |

### 2.2 Hardware features
| Hardware | Use | Word(s) |
|---|---|---|
| Added memory (banks) | natively, for source, bytecode, arrays and strings | `FREE()` (now 24-bit, can be a float), `BANKS()` |
| SCLD 2 modes 1-6 | natively; default MODE 2 (decision E3) | `MODE n` |
| Palette (256 x RGB) | natively | `PALETTE c, r, g, b`; `INK`/`PAPER` 0-255 |
| Draw engine (box, copy, line, point, letter, scroll) | natively | as 2.1, plus `COPY` |
| Two pictures, view offset | new words | `PICTURE`, `FLIP`, `CAMERA` |
| Sprites, touches | new words on Leap's sprite names | `SPRITE`, `GRAB`, `MOVE`, `SHOW`, `HIDE`, `TOUCH()`, `HIT()` |
| Windows (`$53-$55`) | ROM uses window 0 only; user windows deferred (decision E24) | none now |
| DMA | natively (editor moves, clears, picture files, stack spill); one optional word | `MEMCOPY` |
| Second AY | new form of an existing word | `SOUND chip, reg, value` |
| Speed `$08/$09` | ROM runs at the ceiling; `CBEEP` drops to 1x | `SPEED n`, `SPEED()`, `MAXSPEED()` |
| New keys `$20-$25` | the editor uses them natively; programs read them | `KEY(n)` |
| Frame/line `$65-$67` | the ROM keeps its own 24-bit `FRAMES` | `FRAMES()` |
| Storage `c:`, `m:` | default device for every file word | `SAVE`, `LOAD`, `VERIFY`, `FILES`, `DELETE`, `COPYFILE`, `RAMDISK`, file handles |
| Web `w:` (read only), link `n:` | file words with a device prefix; handles | as above, plus `NETID` |
| Command banks | the ROM's own code | none |
| Raspberry Pi part `$A0-$BF` | not used by the ROM; `REG` reaches it | `REG` |

**What `c:` is in each form (owner item 3 checked):** simulator: a memory disk saved in the browser's IndexedDB,
64 MB [R STORAGE.md:106,139-143]; Pi 400: one folder on a separate small FAT partition (or a USB drive) through the
bridge, not tried by the owner's typed `SAVE` yet [R STORAGE.md:107,144-151; PI_HARDWARE.md:25,100]; FPGA: **an SD
card** on a helper microcontroller (FAT32 root folder, 8.3 names; not designed) [R STORAGE.md:83-103;
FPGA_ARCHITECTURE.md:22,106]. So "SD card" is literally right for the FPGA. On the Pi it is a folder on the Pi's own
card or a USB drive; in the browser it is browser storage. Names are 8.3, capitals, `A-Z 0-9 _ -` [R STORAGE.md:7].

### 2.3 `*`/`@` features: adopt, and which wins
| HW feature | Leap counterpart | Winner and LeapNext form |
|---|---|---|
| `*mode`, `*palette` | `MODE` 0/1, `PALETTE i,v` (ULAplus) | **hardware.** `MODE 1-6`, `PALETTE c,r,g,b` |
| `*box x,y,w,h` (bottom-left origin) | `BLOCK x0,y0,x1,y1` (top-left) | **Leap's form** (corners and top-left, as `LINE`, and the chip counts from the top left too [R SCLD2_REGISTERS.md:164]); done by command 4 |
| `*copy` | none | adopt: `COPY x0,y0,x1,y1 TO tx,ty [,picture]` |
| `*sprite`, `*hide`, `*shape`, `*touch`/`@touch`, `*hit`/`@hit` | `GRAB SHOW MOVE HIDE` (cells) | **hardware** behaviour on Leap's words (table 2.4) |
| `*sprites s()` | none | not adopted (needs a 2-D array form; a `PROC` loop does it) |
| `*draw`, `*show`, `*flip` | none | adopt: `PICTURE drawn, shown`, `FLIP` |
| `*camera` | none | adopt: `CAMERA x, y` |
| `*sound chip,...` | `SOUND reg,value` | **superset:** `SOUND chip, reg, value` (3 arguments) beside the 2-argument form |
| `*speed`, `@speed`, `@max` | none | adopt: `SPEED n`, `SPEED()`, `MAXSPEED()` |
| `*keys` | none | not adopted: the ROM manages `$24` itself |
| `@key(n)` | `INKEY$()`, `STICK(n)` | both kept: `KEY(n)` is per key, `INKEY$()` is typed text |
| `@frames` | `PAUSE` | adopt: `FRAMES()` |
| `@banks` | `FREE()` | adopt: `BANKS()`; `FREE()` now counts the added memory |
| `*dma` | `PEEK`/`POKE` loops | adopt late, optional: `MEMCOPY` |
| `*put`/`*get`, `*store`/`*fetch` | none | **not adopted**: they work around stock BASIC; LeapNext keeps its data in banks itself |
| `*save`/`*load` screen | `SAVE ... CODE 16384,6912` | adopt: `SAVE "n" PICTURE`, `LOAD "n" PICTURE` |
| `CAT`, `ERASE` | none | adopt the capability as `FILES`, `DELETE` (decision E5) |
| `MOVE "a" TO "b"` (file copy, web fetch) | `MOVE` = sprite | adopt as `COPYFILE "a" TO "b"` (`MOVE` stays the sprite word) |
| `OPEN #`, `PRINT #`, `INPUT #`, `INKEY$ #` | none (`#` streams are absent) | the capability, in Leap's bracketed-function style: handles (table 2.4, decision E13) |
| `FORMAT "m:";n`, `FORMAT "n:";k` | none | `RAMDISK kb`, `NETID k` |
| `*tape`, `t:` | tape | dropped with tape |
| `*cls #n`, `*scroll`, `*pan`, `*window` | `CLS` | deferred (decision E24) |

### 2.4 New and changed words (Leap spelling: no `*`, no line numbers, functions always bracketed)
| Word | Syntax | Meaning | Phase |
|---|---|---|---|
| `MODE` | `MODE n` | chip mode 1-6 (MODE 0 is refused: no stock screen) | P3 |
| `PALETTE` | `PALETTE c, r, g, b` | palette entry c (0-255) to red, green, blue (0-255 each; the chip keeps 8 bits each [R SCLD2_REGISTERS.md:189-190]) | P3 |
| `INK`, `PAPER` | `INK n` | now 0-255 (0-15 in 16-colour modes) | P3 |
| `CIRCLE`, `FILL`, `BLOCK`, `FRAME`, `INVERT`, `CPLOT` | as in Leap's packages [R LP 03_keywords.md:223,383,496,783,966,1350] | built in, no `LOAD ... EXT` | P3 |
| `COPY` | `COPY x0,y0,x1,y1 TO tx,ty [,p]` | copy a pixel box (overlap-safe; from picture p) | P3 |
| `PIXEL()` | `PIXEL(x, y)` | colour number at a pixel (question `$80` byte 1) | P3 |
| `PICTURE` | `PICTURE d, s` | draw on picture d, show picture s (0/1) | P7 |
| `FLIP` | `FLIP` | show the drawn picture, draw on the other, wait for the frame | P7 |
| `CAMERA` | `CAMERA x, y` | view offset (smooth scroll) | P7 |
| `SPRITE` | `SPRITE n, x, y, s [, f]` | sprite n (0-63) at x,y, shape s (0-255), f bit 0 mirror, bit 1 upside down; shows it | P7 |
| `MOVE` | `MOVE n, x, y` | move sprite n, same shape (pixels now; was cells) | P7 |
| `SHOW`, `HIDE` | `SHOW n`, `HIDE n` | sprite visible / not | P7 |
| `GRAB` | `GRAB s, x, y` | 16x16 pixels of the drawn picture into shape s (command 11) | P7 |
| `TOUCH()` | `TOUCH(n)` | 0 none, 1 sprite, 2 picture, 3 both, since last asked | P7 |
| `HIT()` | `HIT(n, m)` | 1 if sprites n and m overlap now | P7 |
| `FRAMES()` | `FRAMES()` | frames since start (24-bit) | P7 |
| `SAVE`/`LOAD`/`VERIFY` | `SAVE "[dev:]name" [ALL / ARRAY a / CODE s,l / PICTURE]` | files; device `c:` by default; `m:`, `n:k`; `w:` loads only | P2 (program, CODE, ARRAY, ALL), P8 (PICTURE) |
| `FILES` | `FILES ["m:"]` | list files and free space | P8 |
| `DELETE` | `DELETE "name"` | erase a file | P8 |
| `COPYFILE` | `COPYFILE "a" TO "b"` | copy a file, e.g. `w:host/path` to `c:x` | P8/P9 |
| `RAMDISK` | `RAMDISK kb` | make (0 removes) the `m:` RAM disk, up to 1,024 KB [R STORAGE.md:48] | P8 |
| file handles | `h = OPEN("c:log", "w")` (`"r"`, `"w"`, `"a"`), `FPRINT h, a$`, `a$ = FLINE$(h)`, `FEOF(h)`, `CLOSE h` | text and data files on any device; `OPEN` here is a function, not the stock `OPEN #` statement | P8 |
| `NETID` | `NETID k`, `NETID()` | this machine's number on `n:` | P9 |
| `SOUND` | `SOUND chip, reg, value` | the 3-argument form reaches chip 2 (registers `$80+r` [R HARDWARE_CONTROL.md:67]) | P10 |
| `SPEED` | `SPEED n` (1,2,4,8), `SPEED()`, `MAXSPEED()` | CPU speed up to the ceiling [R HARDWARE_CONTROL.md:78-86] | P10 |
| `KEY()` | `KEY(n)` | 1 while new key n (0-30) is held | P10 |
| `REG` | `REG r, v`, `REG(r)` | hardware register access; ROM-owned registers refused (R9) | P10 |
| `MEMCOPY` | `MEMCOPY sb, sa TO tb, ta, len` | DMA copy/fill; place numbers as HW's `*dma` [R DMA.md:51-53] | P10 (optional) |
| `BANKS()` | `BANKS()` | added 8K banks fitted | P5 |
| `INSTR()` | `INSTR(a$, b$ [, start])` | position of b$ in a$, 0 if none | P5 (decision E11) |
| `EXP()`, `LN()` | bracketed | deferred in V2 for ROM room only [R LP V2_LANGUAGE_SPEC.md:106-107] | P5 (decision E11) |
| `DIM` | `DIM a(n [, m [, p [, q]]])`, `DIM a$(n [, m...], w)` | 1-4 dimensions; sizes may be expressions (decision E8); w up to 255 | P5 |

**Not added back (Leap's deliberate list [R LP V2_LANGUAGE_REFERENCE.md:190; 04_concepts.md:156-185]):** line
numbers, `GOSUB`/`RETURN`, `LET`, one-line `IF ... THEN stmt`, `ELSEIF`, string slicing, `READ`/`DATA`/`RESTORE`,
`MERGE`, `PRINT AT`/colour items inside `PRINT`, `CONTINUE`, `USR "a"`, `CLEAR` setting RAMTOP, `#` streams. The
power operator and hex/exponent literals have no documented memory reason, so they stay out unless the owner asks
(decision E11). Items on that list that were memory or ROM limits (one-dimensional arrays, literal-only `DIM`, integer-
only array elements, 31-character strings, `INSTR`) are lifted, as the owner's update says.

### 2.5 Every limit (survey 01 section 3 and Leap's Appendix D [R LP 07_appendices.md:299-326])
| Limit | Now | Decision | New value |
|---|---|---|---|
| Free memory | 8,967 B [R README.md:104] | lift | all free banks: 128K machine about 100K, 512K about 480K [G] |
| Program text | about 8.9 KB, 896 `PRINT` lines | lift | memory-limited; 65,535 lines (16-bit line number for error reports) |
| Line length | 127 | lift | 255 (edit buffer 256 B; `CHUNK_SIZE` 520 by Leap's own proof [R v2_layout.inc:27-36]) |
| Compiled code | 4,011 B | lift | memory-limited (code banks, 24-bit addresses) |
| Array Store / segment 2 | 7,424 B | lift | memory-limited |
| MODE 1 vs arrays (error 64) | [R v2_layout.inc:103-108] | gone | video memory is separate |
| String length | 31 | lift | 255 (decision E7 for more) |
| Number / string names | 251 / 251 | lift | 4,095 per kind (WIDE prefix), within the 6K run-time table (about 1,200 numbers, or a mix) |
| Array names | 255 | lift | 4,095 |
| Array size | 16,383; 4,063 fit; integers only | lift | 32,767 per dimension; memory-limited total; full numbers |
| Dimensions | 1 | lift | 4 (decision E10) |
| String array | 508 x 15 or 254 x 31 | lift | memory-limited, width up to 255 |
| Labels, waiting forward `GOTO`s | about 440, 274 | lift | memory-limited (compile tables in banks) |
| Recursion / active `FOR`+`PROC` | 739 | lift | about 600 in slot 5, then spill to banks: memory-limited |
| Session names | about 10 (`SESS_GAP` 80) [R v2_layout.inc:136] | lift | session tables in banks: hundreds |
| Nested brackets / `IF` / `FOR` / operands | 105 / 211 / 141 / 40 | keep | compile stack in fixed RAM; already ample, and not a memory complaint |
| Characters in a numeric `INPUT` | 20 | keep | format |
| Tape name | 10 | replace | 8.3 file names plus device prefix |
| Whole numbers, float range | 16-bit ints, 5-byte floats | keep | number format, not memory |
| User characters | 21 (`144-164`, `POKE 61824`) [R LP 07_appendices.md:227] | lift | codes 144-255 (112), in slot 7; `CHARS()` gives the address (decision E19) |
| Text screen | 32 x 23 | lift | 64 x 48 in modes 5-6 |
| Sprite buffers, package window | 2,304 B, 1 KB | gone | hardware sprites; no packages |

---

## 3. Phased build order

Each phase is split into **parts**. Every part gets a short design note (`docs/parts/Pn.m.md`: purpose, interfaces,
RAM/ROM budget, risks), an Opus review of that note, the code, its acceptance tests, then an Opus review of the
code (owner requirement 8). Budgets are [G]; each phase ends by measuring them against the bank map.

| Phase | Goal | Deliverable | ROM / RAM budget | Main risks | Acceptance tests | Opus reviews |
|---|---|---|---|---|---|---|
| **P0** Harness | test on HW's core without touching HW | `tools/machine.mjs` (builds the full machine from `HW/core` read-only: `scld2`, 512K, command banks = our file, memory disk, pretend network), key typing, chip screen reader (cell text by font match against slot-0 font), symbol-aware trace/run-until/`mem` tools, `tests/run.mjs` with skip-unchanged, `summary.txt`; build checks (R11, R3, bank size, header); **Leap oracle** capture | none | importing core may differ from how the app builds the machine; HW core changing under us | harness boots stock ROM + `commands.bin` from HW `roms/` (read-only) to the stock prompt; oracle reproduces 20 known Leap outputs; HW `git status` unchanged after a run | plan; harness code (light) |
| **P1** Proving step: Leap on banks, nothing new | Leap V2.1.2 boots and runs on the full machine with a command bank always shown | Leap HOME with a 12-byte shim at `$0000` (`$32` = 0); bank 0 = Leap's HOME upper half, byte-identical; Leap EXROM unchanged; listing check of door/tag addresses | +12 B HOME, 8K banks file | Leap's HOME fetches `$0055` (`xor d`) and `$0EC8` (`ei`) [R LP build/test_basic.lst, built 2026-11-13]: network "failed" hook and AY2/keys reset. Harmless to Leap [G], to be confirmed; `$3D00` (`jr z`) and `$13CD` are made inert by the shown bank | boots; oracle parity on the qualification corpus (text output identical); doors counters `seen.entries` all 0; ISR runs at 1x-8x | plan; code (small) |
| **P2** Gate and room | far calls; tape, packages, ULAplus, hi-colour and cell sprites removed; `SAVE`/`LOAD`/`VERIFY` on `c:` | gate (`RST $30`), `CTX_BANK`, error-path bank reset, storage driver in a bank, files in Leap's own format on `c:` (program, `CODE`, `ARRAY`, `ALL`) | gate 60 B slot 0; driver 1.5K bank; frees about 0.7K ABI + 0.4K tape + ULAplus/hi-colour/sprite code [S03] | error inside a far call; `SAVE ... ALL` image layout | interrupt-at-every-instruction over the gate; error/`BREAK` in a bank; nested far calls 8 deep; file round trips; "no tape code left" (listing check); oracle parity minus the removed words | plan; gate code (**critical**); driver code |
| **P3** Display on the chip | stock screen gone; mode 2 default; text and graphics through the engine | chip text driver (32/64 columns), `CLS`/scroll by commands, `PLOT LINE POINT` by commands, `MODE PALETTE INK PAPER` 0-255, built-in `CIRCLE FILL BLOCK FRAME INVERT CPLOT COPY PIXEL` | graphics bank about 4K; text driver 1K; frees stock-screen routines [S01 rows 12-14] | pixel rules (`LINE` ends, `OVER`/`INVERSE`), y origin, letter cost per character | screen-text parity with the oracle in mode 2; pixel tests of each graphics word against Leap package oracles (`tools/v2_fill_check.py` fixtures [S03 sec 7]); editor typed test in modes 2 and 5 | plan; text driver; graphics |
| **P4** Final memory map | slots as in 1.3; EXROM content moved into banks; still Leap's formats | VM cells, sysvars, stack into slots 5-7; pool as a flat 16K in the window pair (banks fixed); bytecode in one 8K code bank | pool 9K -> 16K, code 4K -> 8K as a free bonus; EXROM image retired | hidden absolute addresses (`ASSERT`s in `v2_layout.inc`); `SAVE ... ALL` image | oracle parity; RAM census canary (Leap's own method [R v2_layout.inc:8-9]); limits tests at the new sizes | plan; code (large: split into parts per subsystem) |
| **P5** Data space | arrays and strings in banks; formats change | bank allocator, data-space map, `MAP_DATA`, multi-dimensional arrays, full-number elements, run-time `DIM` sizes, 255-character strings and string arrays, Array Store, `INSTR EXP LN`, `FREE() BANKS()` | about 3K bank 0, 1K bank 1, 0.2K slot 0 | element across a bank edge; old Array Store files (no compatibility needed: no tapes) | limits (32,767 x 4 dims; 255 chars); a full-machine fill to `OUT OF MEMORY` and recovery; edge-crossing elements; parity for programs within old limits | plan; allocator; arrays; strings |
| **P6** Program space | source and bytecode in banks; names lifted | source blocks with DMA editing, 255-character lines, code banks with far jumps, WIDE ids, symbol tables in banks, control-stack spill, warm-start recovery | compiler +1.5K; editor +1K; slot 0 +0.3K | compiler output for jumps; error line mapping; DMA in the editor | `qbytecode`-style: same programs give the same results as P5; 200K-source and 64K-bytecode programs run; 5,000-deep recursion; 3,000 names | plan; source store; code banks; spill |
| **P7** Pictures and sprites | adopted motion features | `PICTURE FLIP CAMERA SPRITE MOVE SHOW HIDE GRAB TOUCH() HIT() FRAMES()` | about 1.2K bank 5 | latch at line 39 and "with flip" [R SCLD2_REGISTERS.md:459] | HW `sprites-words`/`motion-flip` behaviours as references [S03 sec 7]; frame-exact tests | plan; code |
| **P8** Files | the full file set | `FILES DELETE COPYFILE RAMDISK`, `PICTURE` files, handles (`OPEN() FPRINT FLINE$() FEOF() CLOSE`), plain-text source files (decision E6) | about 2.5K bank 6 | stuck BUSY, handle errors [R STORAGE.md:29-35] | media off (error 1), full (error 4), host 100x slower; round trips; `.BAS` readable on the host | plan; code |
| **P9** Network | `w:` read, `n:` link | `LOAD "w:..."`, `COPYFILE "w:..."`, `n:` `SAVE`/`LOAD`, handles on `n:`, `NETID` | about 1.5K bank 6 or 7 | waiting forever; network off | pretend network that loses blocks (HW's method [R NETWORK.md "Tests"]); two machines in one harness | plan; code |
| **P10** Sound, speed, keys, DMA | the rest | `SOUND` 3-argument, AY2 silence, `SPEED`, `KEY()`, `REG`, `MEMCOPY`, `CBEEP` at 1x | about 1K bank 7 | `CBEEP` pitch at 8x | CBEEP period equal at 1x and 8x; AY2 silent after error/`BREAK`/`NEW` | plan; code |
| **P11** Lab, Pi, release | owner uses it | H1 (owner approval), keyboard profile, manual, release notes | none | lab/Pi integration | owner's typed test; Pi 400 trial | plan; end review |

**Why this order:** P1 is the smallest change that proves the mechanism: one write to `$32`, with the whole Leap
test corpus as the check. P2 frees ROM room before anything is added; Leap has 304 bytes free [S03 sec 2]. The
display moves (P3) before memory moves (P4-P6), so no graphics code is written twice. Formats change only in P5-P6,
after the map is final. Features that only add (P7-P10) come last and can run in parallel.

### 3.1 Test tiers and the baseline
| Tier | What | Cost | Skips when unchanged |
|---|---|---|---|
| T0 build checks | assemble; bank sizes and headers; R11 forbidden fetches and tag ranges (from the listing); R3 cross-bank calls; no tape/ABI symbols left | seconds | always run with the build (cheap) |
| T1 routine tests | call one routine in the harness with registers and memory set (allocator, index maths, string ops, mappers) | ms each | test file + the bank(s) holding the routine |
| T2 ROM behaviour | boot, type, run, read the screen, files and registers | 0.1-2 s each | test file + banks used + slot 0 + HW core hash |
| T3 parity corpus | Leap's 667 qualification programs [R LP TESTING.md:147] run on LeapNext against the oracle; known differences listed (lifted limits, dropped words) | minutes, parallel | corpus file + all ROM bytes |
| T4 torture | interrupt at every instruction of gate/mappers; error and `BREAK` inside every bank; DMA/engine waits across frame end | minutes | gate/mapper bytes |
| T5 speed | 2068-rom-benchmarks [skill benchmark-z80] frames vs Leap oracle; host ms per bank switch | minutes | ROM bytes |
| T6 owner | typed with real keys, screens looked at (HW's own rule [R HW CLAUDE.md:15-16]) | by hand | per phase end |

**Baseline built once:** (1) the **Leap oracle**: Leap V2.1.2's release images (hash-pinned) run on HW's plain
`leap-v2` machine (no new parts, so no doors [R config.js:128-130]). Each corpus program is put straight into Leap's
source store through its symbol file, as Leap's own harness does (`P.put_store` [R LP TESTING.md:67-70]). The
screen text and error code are stored in `out/baseline/oracle.json`, keyed by the hash of (Leap images, corpus file,
HW core). It is rebuilt only when one of those changes. (2) the **P1 baseline**: LeapNext P1 on the full machine
must equal the oracle. From then on each unit's dependency hash decides whether it runs.

**Dependency hash per unit:** the test file, the LeapNext source files it imports, **the bytes of each 8K bank it
names** plus slot 0, and the hash of `HW/core/*.js` with HW's `git rev-parse HEAD` recorded. A banked ROM suits
this well: a change to the graphics bank does not rerun storage tests. `--why FILE` and `--force` work as in HW
[R HW tests/run.mjs:1-16]. The runner writes `out/tests/summary.txt` (one line per unit: PASS / FAIL / SKIP with
reason; then totals and the HW commit). An agent reads only that file.

**Debugging:** ts2068-debug and ZEsarUX cannot model the SCLD 2, banks or storage. LeapNext's harness gives the
equivalent on HW's core: run-until-symbol, step, registers, memory and bank dump, a 4K-instruction trace ring,
`bus.watchFetches` breakpoints [R bus.js:58-66]. The `2068-debug` skill stays for the oracle side only.

---

## 4. Changes to the existing projects (none made; all OWNER APPROVAL REQUIRED)

| # | Project | Change | Why | Smallest form | Risk | Needed by |
|---|---|---|---|---|---|---|
| S1 | HW | ROM banks in any slot | survey 03's plan for more ROM | - | - | **not needed**: `$32` over slot 1 gives 255 banks [R mapper.js:29,83-89]. Recommend: do not build |
| S2 | HW | parts independent of the command ROM | survey 03 | - | - | **not needed**: LeapNext ships command banks, so every part is fitted [R config.js:133-157]. Do not build |
| S3/H2 | HW | doors act only when the **stock** HOME is fitted (compare a few HOME bytes at each door, as the tape door already checks EXROM bytes [R command-hw.js:135]) | makes the three always-acting doors (`$0055`, `$0D31`, `$0EC8`) safe for any ROM, not only by LeapNext's build rule | an identity check in `doors.js` `homeIn` and the `$0055` hook | low-medium: HW's `programs`/`rom-compare` must still match stock | **optional**; LeapNext does not depend on it (R11) |
| S4 | HW | per-ROM slow-door tags | survey 03 | - | - | **not needed**: no tape; `CBEEP` writes `$08` itself; no hot code in the tagged ranges (R11) |
| S5 | HW | one-write slot ports | survey 03 | - | - | **not needed** with rule R1. Revisit only if T5 shows switch cost matters |
| S6 | HW | ZX printer `$FB`, ULAplus | survey 03 | - | - | **not needed**: ULAplus dropped by the owner; printer decision E12 |
| H1 | HW | add LeapNext as a ROM choice in the lab and Pi page: `config.js` `SLOTS.rom`/`ROM_LABELS` [R config.js:25,37], `app/main.js` bundled ROMs [R app/main.js:955-956], `roms/leapnext-*.rom` and `leapnext-banks.bin`, a keyboard profile (reuse Leap's) | the owner can use it in the lab and on the Pi 400 | one ROM choice that fits the full machine's parts (SCLD 2, at least 128K) and no video ROM | low | **P11 only** |
| H3 | HW docs | FPGA ROM budget: only if banks exceed 64K | `FPGA_ARCHITECTURE.md` allows 64K of command ROM [R :125] | one table line | none | only if N > 8 |
| H4 | HW docs | correct "Leap V2: slot 5 safe" [R HARDWARE_CONTROL.md:129] | wrong for a running Leap program [R LP v2_layout.inc:11-13,86-99] | one table row | none | anytime |
| L1 | Leap | **none required.** LeapNext copies Leap's source at `29356c7` (owner's MIT code) into its own tree | requirement: Leap is read-only | - | - | - |
| I1 | Leap-IDE | none now. Later: LeapNext support (packages, lint) | [S03 decision 9] | - | - | not planned |

**Phases P0-P10 need no approval.** P11 needs H1. H2-H4 are optional clean-ups.

---

## 5. Open owner decisions (recommendation first; cost of the other choice)

| # | Decision | Recommendation | Cost of the alternative |
|---|---|---|---|
| E1 | ROM banks through `$32` (slot 1), no simulator change | **yes** | S1 = a simulator change and FPGA decode work, for nothing LeapNext needs |
| E2 | ROM size | **16K HOME + at most 64K banks** (fits HW's FPGA figure) | up to 128K: one HW doc line (H3), no hardware change |
| E3 | Default display mode at start and `NEW` | **MODE 2** (256x192, 256 colours, 32x24: Leap programs' coordinates and `AT` rows keep working) | MODE 5 (64x48 editor): nicer editing, but every Leap program's `AT`/`PLOT` coordinates need a `MODE 2` line |
| E4 | Sprite words get hardware meaning (`SPRITE MOVE SHOW HIDE GRAB`, pixels, 0-63) | **yes** | keeping 8 cell sprites too costs about 1.4K ROM and 2.3K RAM for an older, weaker feature |
| E5 | Directory and erase words | **`FILES`, `DELETE`** (Leap-style new words; no stock token revived) | `CAT`/`ERASE`: familiar, but they revive stock words survey 02 listed as excluded |
| E6 | Program file format on `c:` | **plain text `.BAS`** (Leap stores source as text already [S01 row 3]; readable on a PC, loadable from `w:`) | Leap's binary block format: smaller, but unreadable off the machine |
| E7 | String length | **255** (256-byte records, in-place assignment, no garbage collector) | up to 8K strings: a heap with compaction, about 1.5K ROM and a new class of bugs |
| E8 | `DIM` sizes from expressions at run time | **yes** (the literal-only rule was about fixed allocation) | keep literals: no cost, less useful |
| E9 | Numeric array elements | **full Leap numbers (5 B)** | keep 16-bit integer arrays as well: a second element type, about 0.3K |
| E10 | Most dimensions | **4** | 8: a larger descriptor, about 60 B more |
| E11 | Lifted for ROM-room reasons: `INSTR`, `EXP`, `LN` | **add**. Keep `^`, hex and exponent literals out (no memory reason documented) | adding `^`: about 0.2K and a language-design change the V2 docs chose against |
| E12 | `LPRINT`/`LLIST` | **drop** (no printer device in the machine) | add a printer device (S6) with its FPGA note |
| E13 | File handles `OPEN()`/`FPRINT`/`FLINE$()`/`FEOF()`/`CLOSE` | **yes, P8** | `SAVE`/`LOAD` forms only: no text logs, no web text reading |
| E14 | Minimum added memory | **128K** | 512K: simpler capacity promises, but fewer machines start |
| E15 | `SAVE`/`LOAD ARRAY`, `CODE`, `PICTURE` also inside programs (program `SAVE`/`LOAD` stays typed only [S02 sec 0]) | **yes** | typed only: data cannot be kept by a running program |
| E16 | Offer the program back after Reset (banks survive Reset) | **yes, P6** | none (feature absent) |
| E17 | `OUT` to `$27/$2F` refused; `REG` with protected ranges | **yes** | allowing it: one `OUT` crashes the VM |
| E18 | Name and version | **"Leap V3 (LeapNext)"**, source-compatible with V2 except the listed breaks | a separate language name |
| E19 | User characters | **codes 144-255 in RAM, `CHARS()` gives the address** | keep 21 at the old address (61824 is in slot 7 now, so it moves anyway) |
| E20 | Approve H1 at P11 | **yes, when P10 is done** | Node harness only: the owner cannot try it in the lab or on the Pi |
| E21 | H2 (doors check the HOME identity) | **optional; low priority** | none for LeapNext |
| E22 | `BEEP` chip | **chip 1** (as now) | chip 2 lets music on chip 1 continue; trivial either way |
| E23 | `MEMCOPY` (from `*dma`) | **yes, late and optional** | none |
| E24 | User windows (`*window`/`*scroll`/`*pan` capability) | **not now**; possible later as `WINDOW n, col, row, w, h` | about 1K ROM and editor interplay work |
| E25 | Old cell-sprite and `MODE 1` hi-colour programs break | **accept** (owner items 4-5) | none possible without the dropped code |
| E26 | Keep `ATTR(row,col)` (low 3 bits of ink/paper), no `SCREEN$` | **yes** | `SCREEN$` via question `$81`: cheap, but it is absent from V2 |

---

## 6. Things I could not verify

1. **Leap's listing is from 2026-11-13** (`build/test_basic.lst`), newer than HEAD's commit date. I did not rebuild
   Leap. That `$0055` and `$0EC8` are instruction starts and `$0D31` is not needs a rebuild at the release tag in
   LeapNext (P0). Survey 01 called LP's `build/*.sym` "V1/old"; I did not settle that.
2. Whether Leap V2.1.2 actually **executes** `$0055`, `$0EC8`, `$3D00` or `$13CD` on common paths, and whether the
   `$0055` network "failed" hook does anything visible to Leap. Answered by P1.
3. **Host cost of a `$32` write** (a full `bus.remap()` per switch [R bus.js:51-55]) on a Pi 400. Nothing has run on a
   Pi; T5 measures it on this computer first.
4. Whether the lab page can carry a third ROM file without other app changes (I read only `app/main.js:955-956`).
5. Slot-0 and bank size budgets: estimates from Leap's 24K, the package sizes [S03] and the routines removed. The
   first real figure comes from P2's build.
6. The chip's text speed for a whole 64x48 editor redraw (3,072 letters, command 10 each) has not been measured. The
   engine time per letter is 2.3 us in mode 2 [R SCLD2_REGISTERS.md:135-136]; the Z80's `OUT` cost per letter is
   my estimate (about 400 T).
7. That a **mode write clears sprites and offsets** and keeps pictures [R SCLD2_REGISTERS.md:188,458] does what the
   editor needs when a program changes `MODE` and returns to the prompt.
8. FPGA and Pi notes: LeapNext adds no hardware, so it inherits HW's own "not designed / not tried on a Pi 400"
   status for each part it uses.
9. Whether the HW core can be imported from outside its tree without writing files (the harness checks with
   `git status`; not tried).
10. Survey claims I did not re-read: package sizes and HOME/EXROM free bytes [S03]; `HIT()` status in V2 [S02];
    the Leap ISR's exact cell list [S01]; FILL's hidden-RAM use [S03].
