# LeapNext: PLAN.md rev 1 (2026-12-10; build-state pass 2026-12-11)

LeapNext is Leap V2 BASIC rebuilt as the ROM of the Hardware-IDE "full machine": SCLD 2, added memory, command ROM
banks, DMA, second AY, storage `c:`, network `w:`/`n:`, new keys and settable speed.

**PLAN.md rev 1** is the revision of `PLAN_DRAFT.md` (kept unchanged for history) after `PLAN_REVIEW_1.md`. The owner
approved it on 2026-12-10. The same day it had a consistency pass, and a pass applying the P0 reviews
(`docs/parts/P0.1-P0.2_check.md`, `P0.3_plan_review.md`, `P0.4_plan_review.md`). A further pass on 2026-12-11 made PLAN match the build after P3.5 (`docs/PLAN_EDITS_PROPOSED.md`; owner-approved as a batch, apart from the entries marked DECIDE there, which are not applied). Section 9 answers every finding of the review;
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
| OD1-OD18 | owner decisions | 0.2 |
| P0.1 ... P12.n | parts | 5.1 |
| T0-T6, T3c, T3r | test tiers. T3c = compile parity, T3r = run parity | 7.1 |
| Q-nn, N-n, D11-DISP (a big-float display defect, fixed in Leap) | ids from LP's defect register and decision reviews; each use names its LP file | LP `docs/V2_DEFECT_REGISTER.md` |
| F / C / L | review levels: full, code-only, light | 5.0 |

## 0.2 Owner decisions (all 2026-12-10)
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

---

## 0. Decisions in one screen
1. **ROM banks are switched by the command hardware's `$32`, shown over slot 1.** A write shows bank n
   [R HW core/command-hw.js:257; core/mapper.js:83-89]; up to 255 banks of 8K [R mapper.js:29,37]. The simulator
   needs **no change** to build and test LeapNext.
2. **The doors are made inert by mapping slot 0 to RAM.** At boot, a shim copies HOME `$0000-$1FFF` into an
   added-memory bank, maps that bank into slot 0 with `$10`, and write-protects slot 0 with `$19` (1.3).
   - From then on chunk 0 is never "stock HOME", so every door that checks for HOME is dead
     [R doors.js:30-37,79; command-hw.js:116,222,226; config.js:135,157].
   - The one door left is `$0055`, which acts on any fetch at that address [R command-hw.js:201-210,223]. From P4,
     LeapNext keeps no instruction there.
   - This fixes Rev1-C1 (Leap's `MATH_COMPARE16` is at `$0D31`) and Rev1-H1 (bank H shown with `$32` = `$FF`).
3. **Memory map** (1.4 has the details):

   | Slot | Address | Use |
   |---|---|---|
   | 0 | `$0000-$1FFF` | ROM, as a write-protected RAM copy |
   | 1 | `$2000-$3FFF` | ROM bank window (bank H = HOME's upper half) |
   | 2-3 | `$4000-$7FFF` | data-window pair |
   | 4 | `$8000-$9FFF` | code window |
   | 5-6 | `$A000-$CBFF` | 11K control stack |
   | 6 | `$CC00-$DFFF` | 4K variable tables, then the 1K operand stack |
   | 7 | `$E000-$FFFF` | system area, buffers, user characters, 2K machine stack |

   `PEEK`/`POKE`/`USR` at `$4000-$9FFF` reach the hidden stock RAM, so Leap's machine-code area at 30720 still works.
4. **Dropped:** packages, tape, ULAplus, hi-colour `MODE 1` and cell sprites. Their useful features are built in
   (OD7, OD13, OD15). The program file is **plain text `.BAS`**, fixed now (section 4).
5. **Speed:** the float core sits in the default run bank. Each phase has a speed check against Leap V2.1.2 and a host
   (Pi 400) budget (section 6).
6. **Tests:**
   - the HW core is pinned as a copy in `vendor/hw-core`;
   - a test is skipped only when none of the ROM bytes it read or ran changed;
   - T3c (compile parity) is kept apart from T3r (run parity);
   - the oracle is Leap V2.1.2's release images on the pinned core (section 7).
7. **Work split (OD10):**
   - Sonnet builds.
   - Haiku does routine work.
   - Opus reviews the plan and the code of every part at level F, and the code at level C (5.0).
   - Anything above Opus needs the owner, except Fable after an Opus "cannot reasonably fix" verdict.
8. **H1 is approved (OD17).** It is done as part H1 right after P3 (5.1). Owner typed tests (T6) start at the end of
   P4, the first phase end with H1 in place.

---

## 1. Target architecture

### 1.1 Machine facts used (verified)
| Fact | Source |
|---|---|
| Slot registers are `$10-$17` (`$FF` = stock) and RAM banks `$00-$DF`. A mapped slot is fast and carries no slow-door tags | [R mapper.js:1-5,73-82,110-116] |
| `$19` write-protects slots, one bit each. Writes to a protected mapped slot go nowhere | [R mapper.js:50,78,117] |
| The largest memory choice is 224 banks, so one-byte bank numbers always suffice | [R config.js:33; mapper.js:22-23] |
| DMA, the second AY, storage, network and new keys are fitted only with a command ROM | [R config.js:128-157] |
| Reset resets every register part: slots to stock, `$19` = 0, `$32` = none, `$08` = ceiling | [R bus.js:199-206; hwregs.js:72; mapper.js:101] |
| HOME must be 16K and the EXROM 8K | [R memory.js:10-11] |
| Fetch doors watch the CPU address, whatever is mapped there | [R bus.js:58-66,136] |
| DMA place 0 is stock RAM `$4000-$FFFF` only. The DMA cannot read ROM | [R DMA.md:25-31] |
| The SCLD 2 starts in mode 0 and refuses engine commands there. In modes 1-6, text is the ROM sending letter patterns (command 10) | [R SCLD2_REGISTERS.md:188-199,250,284] |
| The FPGA memory table allows 64K of command ROM | [R FPGA_ARCHITECTURE.md:125] |
| An interrupt handler may use `$27/$2F` if it puts `$27` back | [R HARDWARE_CONTROL.md:34-35] |
| The video ROM's doors are `home: 0`, so it must not be fitted with LeapNext | [R core/video-rom.js:54-58] |
| Leap's release HOME (LP `build/test_basic.bin`, 16,384 B) is byte-identical to HW `roms/leap-0.rom` (SHA-256 `5d2aa71d…`). The EXROM (`build/exrom.bin`) equals `roms/leap-1.rom` (`c52f9669…`) | [R sha256sum] |
| In that HOME, `MATH_COMPARE16` is at `$0D31`. `$0055` (`xor d`), `$0EC8` (`ei`), `$3D00` (`jr z`) and `$13CD` (`call`) are instruction starts | [R LP build/test_basic.sym:935; test_basic.lst:20860-20864] |
| Leap's HOME has one free run, 270 B at `$3EF2-$3FFF`. `$0000` holds `DI; JP $0100` (`V2_COLD_START`). Leap has 304 B free in its two images, about 208 above its reserves | [R scan of test_basic.bin; test_basic.sym:1457; Survey 03 citing LP `V2_1_2_RELEASE_STATUS.md:62`] |
| Leap uses every RST: `$08` lexer, `$10`/`$18` VM pop, `$20` emit, `$28` calculator, `$30` compile error, `$38` ISR | [Rev1-H2; R LP rom/v2_rst_vectors.inc:1-20 for `$08-$20`] |
| The machine pieces the tests use are `machineFor(slots, roms, {storageHost, netHost})`, `bootsStockRom()`, `m.cpu.state`, `m.memory.ram`, `m.added.{memory,doors,commands}.seen`/`slots`, `m.bus.cpuBus`, which a test may wrap. HW `core/` imports nothing outside `core/` | [R config.js:96-157,170-196; machine.js:69-93; bus.js:134-197; mapper.js:63-72; command-hw.js:112,217; doors.js:26,72] |

### 1.2 ROM images
| File | Size | Contents |
|---|---|---|
| `leapnext-0.rom` (HOME) | 16K | `$0000-$1FFF`: the core, which runs from its RAM copy in slot 0. `$2000-$3FFF`: **bank H**, shown in slot 1 while `$32` = `$FF`: boot stub, cold start, hardware check, refusal screen, warm start, rare routines |
| `leapnext-1.rom` (EXROM) | 8K | P1-P3: Leap's EXROM as LeapNext builds it (P2.1 removed the tape code from HOME and EXROM, and the package ABI, registry, `$F400` window and cell sprites from HOME; ULAplus had no code in the built images) [D P2.1.md:228]. From P4: a version stamp, never paged |
| `leapnext-banks.bin` | N x 8K. **N <= 8 (64K)** is the budget; more would need H3, which is not approved (OD18) | command banks 0..N-1, ORG `$2000`, shown by `$32` |

**Bank header:** 16 bytes at `$2000`: `"LN"`, format, bank number, ROM build id (2 bytes), then a `JP` entry table from
`$2010`. At boot the ROM checks only `$35` >= N and each header's signature, bank number and build id. The full CRC
check runs at build time (T0), so boot reads no other bank bytes (this keeps test footprints small, 7.3). In P2-P3 the shim checks only that `$35` is at least `BANKS_NEEDED` (7 now) and at most 8; the header check starts at P4 [D P2.3.md:300, P2.4.md:221].

**Bank plan (from P4) [G]:**
| Bank | Contents | Shown |
|---|---|---|
| H | boot, hardware check, refusal, memory test, allocator init, warm start, machine restore | `$32` = `$FF` |
| 0 | **VM part 2 + float core** (add, subtract, multiply, divide, compare, convert); strings, arrays, index maths, `INPUT`, error texts | RUN default |
| 1 | `SIN COS TAN ASN ACS ATN SQR EXP LN`, number <-> text, number display | far call |
| 2 | compiler A: lexer, **name table (keywords and functions)**, statements, expressions | compile default |
| 3 | compiler B: compile space (symbols, fix-ups), code-bank emission, session compile | far call |
| 4 | editor, shell, chip text driver, messages | prompt default |
| 5 | graphics, pictures, sprites | far call |
| 6 | storage and network: file words, handles, `SAVE`/`LOAD`/`VERIFY`, `SAVE ... ALL` | far call |
| 7 | sound, speed, keys, `REG`, `MEMCOPY`, spare | far call |

**Slot-0 budget (8K) [G]:**

These figures are for the P4 layout and are measured at P4.4. Until P4, slot 0 holds Leap's own HOME chunk 0, and new
code fits only in the room P2.1 freed: 1,900 B of HOME (slot 0 803 B in four runs, chunk 1 1,097 B) and 2,404 B of EXROM [M P2.1.md:229]. Use by later parts is in the STATUS.md part log (after P3.4: slot-0 rooms free 21 / 51 / 483 / 29 B; after P3.5 room 2 free 468 B, chunk 1 largest free run 893 B, EXROM free 2,310 B) [M P3.4.md:122, P3.5.md:147]; these are the last measured figures and later parts change them.

| Item | Size |
|---|---|
| Vectors and ISR | 0.3K |
| Gate and mappers | 0.3K |
| VM dispatch and hot opcodes | 3.5K |
| Error entry and restore stub | 0.3K |
| Font, codes 32-127 (all printable ASCII has had a glyph since Leap v2.1.0, LP Q-26 [R LP V2_DEFECT_REGISTER.md:48]) | 0.77K |
| Key read and letter primitive | 0.5K planned; built 0.96K (961 B) at P3.2: text driver 678 B (657 B in room 2, 18 B `CHIP_ERR_RESET`, 3 B call) + keys 283 B [M P3.1.md:257, P3.2.md:191] |
| Spare | 2.3K |

The name table is in bank 2, not in slot 0 (Rev1-M9).

### 1.3 Boot shim, and why the doors cannot act
**Where the shim lives:** HOME `$2000-$3FFF` from P4; Leap's free run at `$3EF2` in P1-P3. It is reached by changing
the target of the `JP` at `$0001`, so the RST `$08` at `$0008` is not touched (Rev1-H2).

**What it does:**
1. `DI` (already at `$0000`). Probe the register pair: `$27`=0, `$2F` must read `$4C`, then the scratch test
   [R HARDWARE_CONTROL.md:39-44]. If the pair is missing: halt (P2.3 on; before P2.3 go on as plain Leap); from P4, show the refusal
   screen (1.9). `$18` = 0 (pair present, no added RAM) also halts. The shim halts if `$35` is below `BANKS_NEEDED` or above 8 [D P1.1.md:350, P2.3.md:298].
2. Take the last fitted RAM bank (`$18` - 1). Map it into slot 2 with `$12`, then `LDIR` HOME `$0000-$1FFF` into
   `$4000-$5FFF`. That is 8,192 x 21 T = 172K T, about 49 ms at 1x. The DMA cannot do this copy, because it cannot
   read ROM.
3. Write `$19` = `%00000001` first, then `$10` = that bank (there is no instruction boundary at which slot 0 is writable RAM). Execution carries on unbroken, because the bytes are identical.
   Put `$12` back to `$FF`. Initialise `GATE_SHOWN` = `$FF` and the `C3` of `GATE_JP` (P2.2) [D P1.1.md:349, P2.2.md:276].
4. Leave register 0 selected (`$27` = 0), as Reset does [D P1.1.md:351]. Continue: `JP $0100` (P1) or into bank H (P4).

**Why the doors are then dead [R]:**
- `homeIn(mask)` is false for chunk 0 once `mapper.slots[0] !== STOCK` [doors.js:30-37]. Whatever slot 1 shows, that
  kills:
  - start-up `$0D31` [doors.js:79];
  - report path `$0EC8` [config.js:135,157];
  - character reads `$001B`/`$007B` [command-hw.js:226];
  - the word latch on reads of `$1946-$1949` [command-hw.js:222];
  - every door that tests `stockInFirst16K()` [command-hw.js:116,160-197];
  - the tape doors, which need `mapper.slots[0] === STOCK` [doors.js:41-43].
- **Bank H with `$32` = `$FF` is therefore safe** (Rev1-H1), so H stays HOME's upper half.
- **Invariant:** from the shim on, slot 0 is never stock HOME. T2 checks it at the end of every test (7.1).
- **Still live: `$0055`** (`home: 0`). It calls `stale()` and `network.failed()`, which drops open link handles
  [R command-hw.js:201-210; net-part.js:296].
  - From P2.1 `$0055` holds the KTAB pairing byte as data; nothing fetches it, and T0 `no0055` is a gate from P2.1. The fetch count is taken with `bus.watchFetches([0x0055], ...)` and logged [D P1.1.md:352, P2.1.md:230].
- **Before the shim** the CPU runs only `$0000-$0003` and the shim's own bytes; T0 proves none of them is a watched
  address. Reads by the copy loop can set the `word` latch, but that latch acts only through `stockInFirst16K()`,
  which is false from step 3 on. Reset clears it.
- **Slow-door tags:** the mapped slot 0 has none [R mapper.js:81], and the tagged HOME ranges are all below `$2000`
  [R slow-door.js:12-16], so no tag-placement rule is needed.
- **Cost:** one RAM bank and 129 B in HOME chunk 1 (107 B at P1.1; 115 B with P2.2's gate cells; 129 B with P2.3's halt and bank-count check; `SHIM_END` `$3F72`) [M P1.1.md:348, P2.2.md:276, P2.3.md:176-186, P3.1.md:284]. It is FPGA-neutral: it uses only existing registers.
- **Rejected alternative:** move `MATH_COMPARE16` off `$0D31` and keep HOME in place. `$3D00`, `$13CD` and the bank-H
  case would each still need their own rule.

### 1.4 Memory-slot map (final, from P4)
| Slot | Address | Holds | Register | Changes |
|---|---|---|---|---|
| 0 | `$0000-$1FFF` | RAM copy of the HOME core, write-protected | `$10`, `$19` | at boot only |
| 1 | `$2000-$3FFF` | ROM window: a command bank, or bank H | `$32` | by the gate |
| 2 | `$4000-$5FFF` | window A: data space or compile space (paired with B); FILL's scratch banks for the statement only (P3.5) | `$12` | cached by a shadow |
| 3 | `$6000-$7FFF` | window B: A's next logical bank, or a source block during `CHUNK_REFILL`; FILL's scratch banks for the statement only (P3.5) | `$13` | cached by a shadow |
| 4 | `$8000-$9FFF` | code window: the bytecode bank holding `VM_IP` | `$14` | far jump/call/return |
| 5-6 | `$A000-$CBFF` | **control stack, 11K** (`FOR`/`PROC` frames; the compile stack while compiling) | stock | never |
| 6 | `$CC00-$DBFF` | run-time tables, 4K: numbers 5 B each; string and array locators 3 B each | stock | never |
| 6 | `$DC00-$DFFF` | VM operand stack and calculator stack, 1K (Leap: 124 B) | stock | never |
| 7 | `$E000-$E3FF` | system variables, ISR state, bank and window shadows, allocator bitmap (28 B), data-space map (256 B), array descriptor cache (8 x 16 B) | stock | never |
| 7 | `$E400-$EBFF` | string temporaries: up to 8 x 256 B, the count fixed per program as Leap sizes its temps [R LP v2_layout.inc:98] | stock | never |
| 7 | `$EC00-$F17F` | edit and list buffers (2 x 256), `CHUNK_BUF` 520, identifier buffer, file and network driver state, float temps | stock | never |
| 7 | `$F180-$F4FF` | user characters, codes 144-255. **Leap's address 61824 is kept** | stock | never |
| 7 | `$F500-$F7FF` | spare 768 B | stock | never |
| 7 | `$F800-$FFFF` | machine stack, 2K | stock | never |
| hidden | stock RAM `$4000-$9FFF` under slots 2-4 | **the user's**: `PEEK`/`POKE`/`USR` addresses there (1.7) | - | - |

In P2-P3 (before P4.2) Leap's user-character table is `$F180-$F227` (21 characters) [R sysvars.inc:2439-2448, from P2.2]; `$F180-$F4FF` is P4's map. The gate cells are at `$F500-$F504` (P4.2 moves them to `$E000-$E3FF`). Cells in the spare run: P3.1 `$F510-$F51A`, P3.2 `$F520-$F526`, P3.4 `$F540-$F556` (23 B) [D P2.2.md:277, P3.1.md:260, P3.2.md:191, P3.4.md:72]. P3.3 and P3.5 also added cells; their addresses are not listed here (P4.1's census finds them).

**Why this map:**
- Slot 1 is the only place a command bank can show [R mapper.js:83-89].
- Slots 5-7 hold everything the ISR or an absolute address touches, which follows HW's rule
  [R HARDWARE_CONTROL.md:124].
- Windows in slots 2-4 are fast [R mapper.js:80].
- HW's "Leap V2: slot 5 safe" [R HARDWARE_CONTROL.md:129] is wrong for a running Leap program
  [R v2_layout.inc:11-13,86-99]. Fixing that doc line is H4, which is not approved, so LeapNext does not rely on it.
- P4's mappers must save and restore the window shadows around FILL's slot use (a slot-0 mapper of 15 B is used from P3.5) [D P3.5.md:125].

**Recursion depth: the one rule (Rev1-M3).**
- Depth is **never below Leap's 739** [R LP 07_appendices.md:323]. P4.2's acceptance test is 739.
- The 11K control stack holds about **804** frames of 14 B (Leap's 12 B frame plus 3-byte code addresses from P6).
  That figure is an estimate [G], measured at P4.2.
- From P6.4, frames spill to banks and depth is limited only by memory.
- Every other place in the LeapNext documents says "at least 739".

**Names (run tables, 4K):**
- All of Leap's maximums at once (251 numbers, 251 strings, 255 arrays) need 2.8K and fit.
- WIDE ids raise the id limit to 4,095 per kind. The total is bounded by the 4K table: about 800 numbers, or 1,365
  strings or arrays.

### 1.5 Program data and window use
| Thing | Where | Format |
|---|---|---|
| Source | **source blocks**: banks of whole lines, chained. The DMA moves the tail inside a bank on insert and delete [R DMA.md:28,44]; a full bank splits | lines up to 255 characters (from P6) |
| Compiler input | `CHUNK_BUF` (520 B, slot 7), refilled one record at a time, as Leap does [R v2_layout.inc:22-41] | unchanged design |
| Bytecode | code banks. A code address is the code-bank index (1 B) plus an offset (2 B); jumps and calls carry 3-byte targets; each bank ends with a far jump | from P6 |
| Data space | logical banks mapped to physical ones by a 256-byte table. Element address = 24-bit base + index x size. Window A = L and B = L+1, so a record crossing an edge is contiguous | from P5 |
| Array descriptors (Rev1-M4) | **a descriptor block in the data space**: 16 B each (kind, number of dims, 4 x dim, element size or width, 24-bit base, 24-bit count). Slot 6 holds a 3-byte locator per array; slot 7 holds an **8-entry descriptor cache** (LRU by array id), so `a(i) = b(i) + c(i)` maps no descriptor bank inside the loop | P5 |
| Scalar strings | 256-byte records (length + 255) in the data space, aligned on 256 bytes so they never cross a bank edge. A 3-byte locator in slot 6 | P5 |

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
- **P4:** the RSTs are re-assigned as the core is re-homed. P4.4 has a budget line for this. Proposed:
  - `RST $30` = FARCALL (4 bytes a site); Leap's compile-error shortcut moves to `CALL`.
  - `RST $08`, `$10`, `$18`, `$20` and `$28` stay with the VM and the calculator.
- **The gate** pushes the bank shadow, writes `$27`=`$32` and `$2F`=bank, calls, then restores. It keeps A, F, BC, DE
  and HL, as HW's gate does [R COMMANDS.md "The gate"].
  - **Fast path:** if the target bank is already shown, the gate is a plain `CALL`, with no `OUT` and no remap.
  - **Form (P2-P3):** `CALL FARCALL / DB bank / DW target`, unconditional `CALL` only; bank `$FF` = bank H; the target is any HOME address. The register contract, the callee row and the `GATE_ERR` precondition are in `docs/parts/P2.2.md` (contract table). Cost 419 T (far) / 189 T (near) [M]. `GATE_ERR` is the error entry (A = code) [D P2.2.md:273].
  - **FARJP** is the same without the return. It is **not built** (P2.2 does not list it): the first part that needs a bank-to-bank tail jump builds it (about 25 B [G]); it must not be used from HOME code (no return frame restores the bank).
  - `CTX_BANK` is the bank the error path selects.
- **Mappers (all in slot 0):**
  - `MAP_DATA L`: slots 2+3 = `map[L]`, `map[L+1]`;
  - `MAP_CSPACE L`: the compile-space pair;
  - `MAP_SRC b`: slot 3 only;
  - `MAP_CODE c`: slot 4;
  - `MAP_VIDEO v`: `$E0`/`$E1` with `$48` = v;
  - `MAP_STOCK n`: slot n = `$FF`.
  - Each mapper skips the `OUT` when its shadow already matches.

### 1.7 BASIC's address view: `PEEK`, `POKE`, `USR` (Rev1-H3)
| Address | `PEEK` | `POKE` | `USR` |
|---|---|---|---|
| `$0000-$3FFF` | ROM (slot-0 copy; bank H in slot 1) | ignored, as on ROM | allowed (a ROM entry) |
| `$4000-$9FFF` | **hidden stock RAM**: the VM sets that slot to `$FF` for the access and marks the shadow unknown | same | the VM sets slots 2-4 to `$FF` for the call, then marks all three unknown |
| `$A000-$FFFF` | fixed RAM | allowed (it can break the system, as in Leap) | allowed |

**Kept:** Leap's machine-code area at 30720 (`$7800`) [R LP v2_layout.inc:103; Rev1 cites manual examples
`kw.usr.1`, `kw.poke.1`], and the user characters at 61824.

**Compatibility breaks** (accepted, OD17; listed in `expected_diffs.json`):
- **B1:** the stock screen (16384-23295) is no longer the picture. `POKE`/`PEEK` there changes nothing that is seen.
- **B2:** the system-variable addresses moved from `$8000` to slot 7.
- **B3:** the fixed area `$A000-$FFFF`, apart from the user-character table, is not reserved for user code.

**Guards:**
- `OUT` to a port whose low byte is `$27` or `$2F` gives an error.
- `REG r, v` refuses `$10-$1F`, `$30-$3F`, `$4A` and `$F0-$FF`.
- `MEMCOPY` allows only place 0 within `$4000-$9FFF`, place 2 (video memory) and fill.
- `USR` code may change slots 2-4. It must leave slots 0, 1 and 5-7, `$19`, `$32` and the stack alone (documented,
  not enforced).

### 1.8 Interrupt and switch rules
| # | Rule |
|---|---|
| R1 | The ISR is in slot 0 and uses slot 5-7 RAM. It samples the new keys `$20-$23` every frame, keeps one latch slot (a level sample, not an OR-latch), **reading and restoring `$27`** [R HARDWARE_CONTROL.md:34-35], and uses no alternate registers [D P3.2.md:129-130]. The new keys have no latch of their own [R keyboard.js:26] (Rev1-L6). It never touches slot registers, `$19`, `$32`, the engine, DMA, storage or network |
| R2 | After boot, slots 0 and 5-7 and `$19` never change |
| R3 | Only slot-0 code writes `$32`. Banks reach each other only through the gate. Checked at build time from the listing. The T0 check `r3` finds writes to `$32` by pattern at opcode positions, with an allowance table in `tools/t0.mjs` (bank 6 has 11 rows); a run-time port (`OUT` by a computed value) is outside it (guarded in P4.5) [D P2.2.md:274, P2.4.md:223] |
| R4 | Mappers write the shadow before the `OUT`. No raw pointer into a window is held across a map call |
| R5 | `$27` belongs to its writer until that routine's next call: select, then access at once. One routine may poll on its own earlier select (P3.1; `t4:p31-sel-isr` is the proof) [D P3.1.md:262-263] |
| R6 | The error/`BREAK` path, in order: SP; `CTX_BANK`; window shadows marked unknown; wait for the engine and select the ROM's register set; DMA STOP; AY 2 silent; `$08` back to the user's speed; handles opened by the failing statement DISCARDed [R STORAGE.md:49]. P2.2 builds steps 1-2 for errors a bank routine raises by `jp GATE_ERR`, under a live `VM_RUN_SP`; each later step is added to `GATE_ERR` by the part that creates what it undoes; the chip-text reset (step 4) is a slot-0 call at the head of `VM_ERR_COMMON`; the handle DISCARD (last step) is built by P2.4 in `GATE_ERR` (`FS_UNWIND` when `FS_OWN` is not 0, 14 B). The order on the `GATE_ERR` path is `FS_UNWIND` before `CHIP_ERR_RESET`; they touch different parts [D P2.2.md:274, P2.4.md:222] |
| R7 | DMA only from main code, looping on MORE, with `BREAK` checked between pieces [R DMA.md:37-46] |
| R8 | Engine commands only from main code, after a not-busy wait [R SCLD2_REGISTERS.md:167-169,245-250] |
| R9 | T0 build checks: no instruction at `$0055` (a gate from P2.1); no instruction at a watched address among those run before the shim maps slot 0; no `CALL`/`JP` from a bank into another bank's `$2000-$3FFF`; bank sizes and headers; per-bank CRC |

Rules G1-G9 (P2.2 note) are the gate's contract [D P2.2.md:172]. **hold** (`$45` = 9) only around the driver's own stock writes: no gate call or error exit inside it [D P3.1.md:262-263].

### 1.9 Boot, reset, `NEW`, refusal screen
**Cold start (from P4):**
1. The shim (1.3), then bank H.
2. Requirements check:
   - `$04` bits 0 memory, 1 video, 2 sound, 4 DMA, 6 command banks, 7 storage [R HARDWARE_CONTROL.md:52];
   - `$40` = 2;
   - `$18` >= 16 banks;
   - `$35` >= N and the bank headers check out;
   - the network (`$05` bit 0) is optional: its words give an error when it is absent.
3. Fixed RAM is zeroed; the allocator and maps are built.
4. **Warm start:** banks survive Reset [R mapper.js:14,41], so a source-chain signature offers the program back (P6.6).
5. `MACHINE_RESTORE`, `MODE 2`, the editor.

**`$0D31`** is never a door now (1.3).

**`NEW`** calls `MACHINE_RESTORE`, which sets:
- mode default, the reset palette, sprites hidden and cleared, pictures 0/0, view 0, windows reset;
- `$4A` = the ROM's register set, `$45` = 0 (P2-P3: `$45` stays 1, watch only; `$45` = 0 is P4's);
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
| `ASN ACS ATN EXP LN` | "no dispatch wiring or ROM budget yet" [R CURRENT_LIMITATIONS.md:138-140]; OPTIONAL/DEFERRED [R V2_LANGUAGE_SPEC.md:106-107] | cut for room | **add** (OD6), P5.5 |
| String ordering `< > <= >=` | **already in V2.1.2** [R V2_LANGUAGE_REFERENCE.md:39; manual/04_concepts.md:829] | present | kept; T3c/T3r cover it |
| Glyphs `[ \ ] ^ \` { \| } ~` (LP Q-26) | **already in v2.1.0** [R V2_DEFECT_REGISTER.md:48; V2_1_RELEASE_STATUS.md:73] | present | kept |
| Bare `NEXT` | **already in V2** [R V2_FEATURE_MATRIX.md:27] | present | kept |
| Big-float display (LP D11-DISP: fractions above 32,767 and values above 2^32) | **fixed in Leap** [R LP V2_DEFECT_REGISTER.md:59] | present | kept |
| Integral float display (`PRINT 65535` shows `65535`, not `65535.0000`) | an **optional rule** costed at EXROM -10..-20 B [R LP V2_OWNER_DECISIONS_REVIEW.md:277-278]; current behaviour [R V2_LANGUAGE_REFERENCE.md:42]. Rev 1 wrongly labelled it D11-DISP. No record says room was the only reason it was left out | **owner to confirm** (section 11) | recommendation: **leave out**, because it changes the output of existing programs and lifts no limit. If added: P5.5, with a T3r wildcard diff |
| Multi-dimensional arrays | "archived ... purely for HOME ROM budget" [R CURRENT_LIMITATIONS.md:99-103] | cut for room | **add**, 1-4 dims, P5.2 |
| Run-time `DIM` size; float array elements | fixed allocation; `DIM AS FLOAT` deferred [R V2_LANGUAGE_SPEC.md:111] | memory / room | **add**, P5.2-P5.3 |
| Strings over 31 characters | deferred heap [R V2_LANGUAGE_SPEC.md:100-105] | memory / room | **add**, up to 255, P5.4 |
| `REPEAT ... END REPEAT` with named `EXIT`, `SELECT ON`, `WHEN ERROR`, `PLAY` | OPTIONAL/DEFERRED with ROM costs [R V2_LANGUAGE_SPEC.md:108-112] | cut for room | **add** (OD17), P12.1-P12.4 |
| `PROC`/`DEF FN` with several parameters and locals | `PROC` "downgraded ... ROM budget" [R V2_LANGUAGE_SPEC.md:82-96]; one parameter [R R10_8_GAP_ANALYSIS.md:99] | cut for room | **add** (OD17), P12.5 |
| `INPUT "prompt"; v` | compile error 43 today [R R10_8_GAP_ANALYSIS.md:99]; no room evidence found | recommended and approved (OD17) | **add** the prompt form with one variable, P12.6. Several variables in one `INPUT` stay out (Leap's one-variable design) |
| Operand nesting of about 40 | 124-byte operand stack [R LP R9_CUTOVER_LEDGER.md:178] | memory | **lift**: 1K stack, P4.2 |
| Line numbers, `LET`, `GOSUB`/`RETURN`, one-line `IF ... THEN stmt`, string slicing, `PRINT AT` items, `CONTINUE`, `USR "a"`, `CLEAR` RAMTOP | language design [R V2_LANGUAGE_REFERENCE.md:190; 04_concepts.md:156-182] | deliberate | stay out |
| `READ`/`DATA`/`RESTORE`, `MERGE` | "explicitly rejected" [R V2_LANGUAGE_SPEC.md:114-118] | deliberate | stay out |
| `^`, hex and exponent literals, `DRAW`, `SCREEN$`, `VAL$` | listed as by design, no room evidence found [R V2_LANGUAGE_REFERENCE.md:32,190; R10_8_GAP_ANALYSIS.md:106] | deliberate | stay out |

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
| `CIRCLE`, `FILL`, `INVERT` | software over the chip. `FILL` and `INVERT` do not use `MAP_VIDEO`: they use the chip's `$81` colour question and per-cell command 10, because writing video RAM directly bypasses the cell records (I1) and Leap's clash rule. `FILL` works in all modes (O1), scratch in four fixed high banks [D P3.5.md:124, 60] |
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
| `*sprite`, `*hide`, `*shape`, `*touch`/`@touch`, `*hit`/`@hit` | `GRAB SHOW MOVE HIDE` (cells) | **HW wins**: `SPRITE n,x,y,s[,f]`, `MOVE n,x,y`, `SHOW n`, `HIDE n`, `GRAB s,x,y`, `TOUCH(n)`, `HIT(n,m)` |
| `*draw`, `*show`, `*flip`, `*camera` | none | `PICTURE d,s`, `FLIP`, `CAMERA x,y` |
| `*sound` | `SOUND r,v` | both: `SOUND chip,r,v` is added |
| `*speed`, `@speed`, `@max` | none | `SPEED n`, `SPEED()`, `MAXSPEED()` |
| `@key` | `INKEY$()`, `STICK()` | `KEY(n)` is added; all are kept |
| `@frames`, `@banks` | `FREE()` | `FRAMES()`, `BANKS()`; `FREE()` counts the banks |
| `*dma` | none | `MEMCOPY` (with the guards of 1.7) |
| `CAT`, `ERASE`, `MOVE` file, `OPEN #`, `FORMAT` | none | `FILES`, `DELETE`, `COPY "a" TO "b"`, `OPEN()`/`CLOSE`/`FPRINT`/`FLINE$()`/`FEOF()`, `RAMDISK`, `NETID` |
| `*save`/`*load` screen | none | `SAVE`/`LOAD "n" PICTURE` in **HW's picture file format**, so files move between the two ROMs [R SCLD2_REGISTERS.md:451-455; STORAGE.md:187-196] |
| `*put`, `*get`, `*store`, `*fetch`, `*sprites`, `*keys`, `*tape`, windows | none | not adopted: they are workarounds, a 2-D array form, ROM-managed, or tape. Windows: P12.7 (option) |

### 3.3 Limits (OD11) (Survey 01 section 3; Leap Appendix D [R LP 07_appendices.md:299-326])
Limit tests name their machine: 128K for boot, refusal and out-of-memory; 512K by default; 1,792K for maximums
(Rev1-L8). LeapNext assumes at least 512K (owner decision O5 of the P3.5 note, 2026-12-11).

| Limit | Leap now | LeapNext |
|---|---|---|
| Free memory | 8,967 B | all free banks: about 470K on 512K [G] |
| Program text / line length | 8.9K / 127 characters | memory-limited, 65,535 lines / 255 characters |
| Bytecode | 4,011 B | memory-limited |
| Arrays | 1 dimension, integers, 16,383 (4,063 fit) | 4 dimensions, full numbers, 32,767 per dimension, memory-limited |
| Strings | 31 | 255 |
| Names | 251 / 251 / 255 | ids up to 4,095 per kind; the total is limited by the 4K table (Leap's maximums all fit) |
| Recursion | 739 | **at least 739** from P4 (1.4); memory-limited from P6.4 |
| Operand nesting | about 40 | about 300 [G] |
| Labels, waiting `GOTO`s, session names | 440 / 274 / about 10 | memory-limited (compile space) |
| Brackets / `IF` / `FOR` nesting | 105 / 211 / 141 | kept (the compile stack has room) |
| Text screen | 32 x 23 | 64 x 48 (modes 5-6) |
| File names | 10 characters, tape | 8.3 plus device |
| Number format | 16-bit ints, 5-byte floats | kept |

---

## 4. File formats, each built once (Rev1-M5)
| Kind | Format | Built in |
|---|---|---|
| Program | **`NAME.BAS`, plain text**: Leap's source lines as stored, `CR` after each line (the last one too; a file without a final `CR` still loads), ASCII. `LOAD` also accepts `LF` and `CRLF`, skips empty lines, refuses `$00`, limit 127 characters a line until P6 (255 from P6). An empty line made by the editor's insert key is written as a lone `CR`, so the reloaded program has one line less [D P2.5.md:211, 217; P2.5_code_review.md:71]. `LOAD` inserts the lines through the editor's line store, so files from `w:` and from a PC load | P2.5 |
| `CODE` | **stock `.TAP` `CODE` block**: a 17-byte header of type 3 (21 bytes on file with the 2-byte length and parity), then the data, as stock `SAVE "c:x" CODE` writes it [R STORAGE.md:183-185; COMMANDS.md:60-63]. `.TAP` is the default extension for `CODE`, `.BAS` for programs; the command, not the extension, decides the format [D P2.5_note_check.md:11] | P2.5 |
| `ARRAY` | `NAME.ARR`: `"LNA1"`, kind, number of dims, the dims, width, then the elements in P5's format | P5.3, after the element format is final |
| `PICTURE` | HW's picture file format [R SCLD2_REGISTERS.md:451-455] | P8.2 |
| `SAVE ... ALL` | `NAME.LNS`: program text plus a session image (run tables, data-space contents, Array Store), with a layout id | P6.6, after every memory format is final |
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
- P0 to P3.7, then H1, P4 to P10 in sequence, then P11 (first release), then the P12 items in sequence.
- P12 depends on P2.3 (names) and P6.5 (grammar). It comes after the release, so the release is not held up by new
  language design.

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
| **P1.1** Shim (proving step) | F | Leap V2.1.2 plus the shim (1.3) at `$3EF2`, with the `JP` at `$0001` retargeted | 107 B of 270 B (163 B free) [M P1.1.md:348] | T3c, T3r equal the oracle; doors `seen` = 0 over the suite; T2 invariant at every test end; Reset re-runs the shim; `$0055` count logged | the invariant / copy and protect order, no watched fetch before step 3 |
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
| **P3.5** Built-in graphics | F | `CIRCLE FILL BLOCK FRAME INVERT CPLOT COPY` | about 4.5K bank 5 (shared pixel primitives 796 B, FILL about 1.5K); owner accepted (O4) [M P3.5.md:10, 131, 147]; no end address is given (the notes disagree on the last code byte) | Leap package fixtures (`v2_fill_check` [Survey 03]) as pixel oracles; `FILL` BREAK and worst case | `FILL` memory, visited bitmap in a bank / BREAK paths |
| **P3.6** Stock screen out | F | remove the stock-screen code; display watch off | frees about 0.5K [G] | T3c, T3r; no writes to `$4000-$5AFF` during T3r | what still reads the stock screen / dead code |
| **P3.7** Speed check | L | T5 for P3 | none | within 6.1, column P2-P4 | - / numbers vs 6.1 |
| **H1** Lab ROM choice | F (HW's own two Opus reviews) | **the HW change approved on 2026-12-10 (OD17)**, made under HW's `CLAUDE.md` rules (section 8) | in HW: one ROM choice, 3 files in `roms/` | in HW: LeapNext boots to its editor in the lab; HW's impacted tests pass; the picture-tape auto-upgrade leaves a LeapNext machine alone | scope kept to section 8's row / `config.js`, `main.js` diff |
| **P4.1** Re-home census | F | census of every absolute RAM cell and every cross-bank call (a listing tool) | none | the census covers 100% of the `EQU`s in the layout includes | completeness / tool |
| **P4.2** Fixed RAM | F | system variables, VM cells, buffers and stacks to slots 5-7 (1.4); 1K operand stack; user characters stay at `$F180` | slots 5-7 | T3c, T3r; recursion depth 739 passes and the measured maximum is recorded; canary over unused fixed RAM (Leap's method [R v2_layout.inc:8-9]); T2 units for the 4 corpus `crash.*` `post` checks | addresses / every `ASSERT` |
| **P4.3** Windows | F | the pool into the window pair (fixed banks); bytecode into slot 4 (one bank); still Leap's formats | slot-0 mappers 0.2K | T3c, T3r; pool 16K and code 8K limits | shadow discipline / R4 |
| **P4.4** Code into banks | F | EXROM code to command banks; EXROM retired; RSTs re-assigned (`RST $30` = FARCALL); `$0055` made data | RST rewrite 0.3K | T3c, T3r; T0 `$0055` check; T4 again | call graph / RST sites |
| **P4.5** Address view | F | `PEEK`/`POKE`/`USR` view and `OUT` guard (1.7) | 0.2K | the 30720 `USR` example works; B1 recorded in `expected_diffs.json` | rules / slot restore |
| **P4.6** Speed check | L | T5 for P4 | none | within 6.1, column P2-P4 | - / numbers vs 6.1 |
| **P5.1** Allocator | F | bank allocator, data-space map, `MAP_DATA`; reserves the four scratch banks `$18`-2 .. -5 (32K) for FILL, or makes the reservation a statement-time allocation | 0.5K slot 0 + bank 0 | allocate and free until full, then recover; 512K machine; P5.1 must not hand out banks `$18`-2 .. -5 (O1) | fragmentation / shadows |
| **P5.2** Arrays | F | descriptor block, 8-entry cache, 1-4 dims, run-time `DIM` size | 1.2K bank 0 | 32,767 per dim; 4 dims; an element crossing a bank edge; cache thrash case; T2 units for the corpus `post` checks `mem.oob_*` (4) and `dim.big.*` (5) | descriptor format / index-maths overflow |
| **P5.3** Elements and Array Store | F | full-number elements; `.ARR` files; the Array Store in the data space | 0.8K | `SAVE`/`LOAD ARRAY` round trip; the store survives `RUN`; T2 unit for the corpus `post` check `mem.float_store` | format / persistence rules |
| **P5.4** Strings | F | 255-character records; temps counted per program, up to 8; string arrays up to width 255; `INSTR` | 1K bank 0 | 255-length edge cases; join overflow; `INSTR` table; T2 units for the corpus `post` checks `mem.strarr_*` (2) and `dim.bigstr.*` (4) | temp sizing / copy paths |
| **P5.5** Numbers | F | `EXP LN ASN ACS ATN`, `FREE()`, `BANKS()` (plus integral float display only if the owner says so, section 11) | 1K bank 1 | values against a host reference to 9 digits | accuracy / calculator reuse |
| **P5.6** Speed check | L | T5 for P5 | none | within 6.1, column P5-P6 | - / numbers vs 6.1 |
| **P6.0** Window spike | L | remaps per compile over the corpus | none | a table, and a go/no-go for P6.2 | method / - |
| **P6.1** Source blocks | F | banked source, DMA editing, 255-character lines | 1K bank 4 | 200K of source on a 512K machine; editor cases | split and merge rules / DMA use |
| **P6.2** Compile space | F | symbols, fix-ups and session tables in banks; WIDE ids | 1.5K banks 2-3 | 3,000 names; T3c | reference discipline (and P6.0's go) / hash |
| **P6.3** Code banks | F | 3-byte targets, far jumps, bank-end padding | 0.5K + slot 0 0.1K | a 64K-bytecode program runs; T3r; **T3c's bytecode compare ends here** | jump encoding / bank crossing |
| **P6.4** Spill | F | the control stack spills to banks; list of every pointer into a frame | 0.4K | 5,000-deep recursion; error unwind across a spill | pointer list / unwind |
| **P6.5** `ELSEIF` | F | `ELSEIF` | 0.2K bank 2 | compile and run cases | grammar / fix-up chains of `ELSEIF`/`ELSE`/`ENDIF` |
| **P6.6** Session file and warm start | F | `SAVE ... ALL` (`.LNS`); the program offered back after Reset | 1K | round trip; recovery after Reset | format / validation |
| **P6.7** Speed check | L | T5 for P6 | none | within 6.1, column P5-P6 | - / numbers vs 6.1 |
| **P7.1** Pictures | F | `PICTURE`, `FLIP`, `CAMERA`, `FRAMES()` | 0.4K bank 5 | frame-exact with "with flip" [R SCLD2_REGISTERS.md:459] | latch use / latch timing at line 39 |
| **P7.2** Sprites | F | `SPRITE MOVE SHOW HIDE GRAB`, `TOUCH()`, `HIT()` | 0.8K | HW's `sprites-words` behaviours as reference [Survey 03] | the break with cell sprites is listed / records protocol |
| **P7.3** Speed check | L | T5 for P7 | none | within 6.1, column Final | - / numbers vs 6.1 |
| **P8.1** File words | F | `FILES`, `DELETE`, `COPY` of files, `RAMDISK` | 0.8K bank 6 | each error code; `m:` kept over `NEW` [R STORAGE.md:196] | error mapping to STORAGE.md / name and device parsing |
| **P8.2** Picture files | F | `SAVE`/`LOAD ... PICTURE` in HW's format | 0.6K | a file from `*save "c:x" screen` loads in LeapNext and goes back | format fidelity / `$48` stepping |
| **P8.3** Handles | F | `OPEN()`, `CLOSE`, `FPRINT`, `FLINE$()`, `FEOF()` | 0.8K | a text log; four handles; an error on a fifth | handle ownership with `SAVE` (the ROM keeps handle 3) / handle table |
| **P8.4** Speed check | L | T5 for P8 | none | within 6.1, column Final | - / numbers vs 6.1 |
| **P9.1** Web | F | `w:` in `LOAD` (text programs), `COPY`, `OPEN` | 0.6K | pretend web; refused addresses; the 1 MB cap [R NETWORK.md:107-110] | refusal and cap handling / waits and BREAK |
| **P9.2** Link | F | `n:` `SAVE`/`LOAD`, handles, `NETID` | 0.9K | two machines in one harness over a lossy pretend network | handle and retry model / BUSY handling |
| **P9.3** Speed check | L | T5 for P9 | none | within 6.1, column Final | - / numbers vs 6.1 |
| **P10.1** Sound | F | `SOUND chip,r,v`; AY 2 silent on error, `BREAK` and `NEW` | 0.3K bank 7 | register writes checked | AY 2 register map / every silence path |
| **P10.2** Speed words | F | `SPEED`, `SPEED()`, `MAXSPEED()`; `CBEEP` at 1x | 0.3K | the `CBEEP` period is equal at 1x and 8x | timing model per speed / `$08` saved and restored on error |
| **P10.3** Keys, `REG`, `MEMCOPY` | F | `KEY(n)`, `REG`, `MEMCOPY` with the guards of 1.7 | 0.5K | refused ranges; DMA results | guard completeness / DMA loop |
| **P10.4** Speed check | L | T5 for P10 | none | within 6.1, column Final | - / numbers vs 6.1 |
| **P11.1** Final speed check | L | T5 on the release candidate; the Pi 400 run asked of the owner | none | within 6.1 Final and 6.2 | - / numbers |
| **P11.2** Release | L | manual, release notes, H1 ROM files refreshed, owner's T6 | - | owner's typed test (T6); Pi 400 trial | - / docs agree with behaviour |
| **P12.1** `REPEAT`/`END REPEAT`, named `EXIT` | F | own design note | 0.2-0.5K | per note | grammar / loop frames |
| **P12.2** `SELECT ON` | F | own design note | 0.2-0.5K | per note | grammar / dispatch |
| **P12.3** `WHEN ERROR` | F | own design note | 0.2-0.5K | per note | interplay with R6 / unwind |
| **P12.4** `PLAY` | F | own design note | 0.2-0.5K | per note | music string format / timing |
| **P12.5** `PROC`/`DEF FN` with several parameters and locals | F | own design note | 0.2-0.5K | per note | frame layout (keeps at least 739) / unwind |
| **P12.6** `INPUT "prompt"; v` | F | own design note | 0.2K | per note; Leap's error-43 cases move to `expected_diffs.json` | grammar / editor reuse |
| **P12.7** User windows (option) | F | done only if room is left; own design note | 0.5K | per note | room left and window model / clipping and scroll per window |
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

## 6. Speed budget (Rev1-M6)

### 6.1 Against Leap V2.1.2
Frame counts at 1x on the benchmark set, measured by T5 (`tests/speed.mjs`, created in P1.2) against Leap on HW's plain
`leap-v2` machine. Which column applies:
- P2-P4: speed checks P2.6, P3.7 and P4.6.
- P5-P6: P5.6 and P6.7.
- Final: P7.3, P8.4, P9.3, P10.4, P11.1 and P12.8.

| Benchmark class | P2-P4 | P5-P6 | Final |
|---|---|---|---|
| integer loops, `GOTO`, `PROC` calls | <= +3% | <= +8% (3-byte jumps) | <= +8% |
| float arithmetic, `FOR` with a float step | <= +3% (float core in run bank 0) | <= +5% | <= +5% |
| strings | <= +3% | <= +10% (bigger records, banked) | <= +10% |
| arrays | <= +3% | <= +10% (descriptor cache, `MAP_DATA`) | <= +10% |
| `PRINT` and scroll heavy | <= 0% (the chip is faster) | <= 0% | <= 0% |
| compile time | <= +10% | <= +25% (banked source and tables) | <= +25% |

Measured at P3.1: every `PRINT` string case is at or under Leap; `print-scroll` is -78.2%. The one exception is `PUTCHAR` of a block graphic or a UDG, +28 T a call over Leap, accepted for now (owner, 2026-12-11); the P3.7 phase check confirms it [M P3.1.md:258, 198, 223].

The native-key ISR costs +392 T (0.67%) a frame with the part present (+89 T when absent), about +450 T while a key is tracked [M P3.2.md:132]; every later budget pays it. P3.7's T5 confirms `print-scroll` stays near -78%.

- A phase over budget stops for a fix or an owner ruling.
- The budget is set at 1x so that the comparison is fair. At the machine's own speed ceiling (up to 8x
  [R HARDWARE_CONTROL.md:78-86]), LeapNext is faster anyway.

### 6.2 Host budget (Pi 400)
- Every `$32` or slot write runs a full `bus.remap()` [R bus.js:51-55].
- **Budgets:**
  - at most 100 far calls with a bank switch, and at most 200 remaps in all, per 60 Hz frame, averaged over the
    benchmark set;
  - host time per frame within 10% of Leap V2.1.2 running the same program in the simulator.
- The far-call count is a fetch watch at `FARCALL_FAR` in the harness (0 B and 0 T in the ROM). One far call is 2 remaps, until the mappers arrive (P4.3). 100 far calls a frame is a ceiling, not a load: the +3% budget (P2-P4) allows about 4 far calls or 9 near calls a frame on average. The ceiling applies at normal speed (SPEED 1). At SPEED 8 graphics loops are not held to it (owner ruling 2026-12-11; top speeds are optional): P3.4's `PLOT`/`POINT`/`ATTR` loops make 110-121 far calls a frame there, P3.5's `CIRCLE x,y,0`, `CPLOT` and one-cell `BLOCK` loops 88, 51 and 44. Slot-0 fast paths for `POINT`, `PIXEL`, `ATTR` and same-attribute `PLOT` (about 190 B of slot-0 room 2) stay an option if P3.7 or T6 shows a need. At SPEED 1 the worst is 15.4 (P3.4) [M P2.2.md:275, P3.4.md:144-147, P3.5.md:98, 164].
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
| T2 | ROM behaviour: boot, type, run, screen, files, registers. From P1.1, every T2/T3 unit on the full machine ends with the **invariant check**: slot 0 holds the RAM copy and is protected; `doors.seen.startups` = 0; `commands.seen.entries` all 0; `$0055` count logged (and 0 from P4) | `node tests/run.mjs --tier t2` | P0.2 (boot tests), P0.3 |
| T3c | **compile parity**, one unit per corpus case: compile error code, error line, and bytecode (until P6.3) | `node tests/run.mjs --tier t3c --jobs N` | P0.4 |
| T3r | **run parity**, one unit per case: status, run-time error, message, screen rows 0-22, attributes, pixels (stock-layout reading plus a purity count from P3.1); files written from P2.5. The set: the 671 corpus cases and the 282 manual `run` examples | `node tests/run.mjs --tier t3r --jobs N` | P0.4 (corpus and manual); later parts add cases |
| T4 | torture: an interrupt at every instruction of the gate, mappers and shim; errors and `BREAK` in each bank. The interrupt is injected with `m.cpu.irq()` at an instruction boundary; the shim row is the no-interrupt-before-`$0100` check; mapper rows arrive with the parts that build them | `node tests/run.mjs --tier t4` | P2.2 |
| T5 | speed: 6.1 and 6.2; writes `docs/SPEED.md` | `node tests/speed.mjs` | **P1.2** |
| T6 | the owner types with real keys and looks at the screens (HW's rule [R HW CLAUDE.md:15-16]) | by hand | **from the end of P4** (the first phase end after H1), then at every phase end, P11.2 and P12.8 |

- `node tests/run.mjs --all --jobs N` runs every tier and skips what is unchanged.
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
  - `mem.oob_*` and `dim.big.*` in P5.2;
  - `mem.float_store` in P5.3;
  - `mem.strarr_*` and `dim.bigstr.*` in P5.4.
- **About Rev1-H4:**
  - The corpus cases carry run results as well as compile results [R LP tools/qual/corpus.py:1-31], so T3r uses them
    too, rather than the curated set alone that Rev1-H4 assumed. Leap's `v2_prod_regress` cases are Python code with
    editor typing and tape, not data, so they are not ported.
  - The `LIST` text Rev1-H4 asked for is not recorded: programs are put into the store directly, so `LIST` would only
    echo the input. The editor and `LIST` get their own T2 cases in P3.2.
- **`expected_diffs.json`:** each entry gives the unit (a `*` suffix is a prefix wildcard), the field, the values and
  the part or decision that explains it (B1-B3, a removed word, a reserved name, a lifted limit). The first matching
  entry wins; `"*"` for a value matches any value; an entry that matches no unit is reported as a warning. From P2.1 the file is written only by `tools/gen-expected-diffs.mjs`, which refuses any difference that no class explains (classes in `tests/lib/classes.mjs`: B, F, H, E, W, P, O, I; P2.3 pins are generated from `tools/p23-reserved-cases.json`). Entries are exact (one per field, want/got) [D P3.1.md:179, P2.3.md:341, P3.5.md:150].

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
| H1 | HW | LeapNext as a **dev ROM choice**:<br>- `SLOTS.rom` / `ROM_LABELS` [R config.js:25,37];<br>- 3 bundled files in `roms/` [R app/main.js:955-956];<br>- a "needs" rule like `withCommandNeeds` (SCLD 2, at least 128K) [R main.js:484-492];<br>- the Leap keyboard profile [R main.js:90];<br>- **no video ROM** [R video-rom.js:54-58].<br>The auto-upgrade for picture tapes [R main.js:440-446] must not switch a LeapNext machine to stock | **APPROVED (OD17).** Done as part H1 after P3.7, in the HW repo under HW's `CLAUDE.md` rules (two Opus reviews, impacted tests, commits as the owner allows). It covers only the listed files. Refreshing the 3 ROM files at a later phase end is part of H1. Nothing else in HW changes |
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
| Rev1-H2 RST collision; shim at `$0000` | `CALL FARCALL` in P2-P3; RSTs re-assigned in P4.4 with a budget; the shim is reached through the `JP` at `$0001` and placed at `$3EF2` (270 B free, measured) |
| Rev1-H3 `PEEK`/`POKE`/`USR` | the address view (1.7); 30720 kept; breaks B1-B3 listed |
| Rev1-H4 tests | pinned core copy; byte-footprint skip with its soundness argument; T3c/T3r split; oracle defined; `expected_diffs.json` (7.2, 7.3) |
| Rev1-M1 stock names | OD5 (section 2) |
| Rev1-M2 deliberate vs cut for room | section 2's table. String ordering, the 9 glyphs and bare `NEXT` are already in Leap |
| Rev1-M3 recursion | the one rule in 1.4: at least 739 |
| Rev1-M4 descriptors, compiler windows | descriptor block plus cache (1.5); compile space, momentary source map, P6.0 spike |
| Rev1-M5 formats built three times | section 4: each format is built once, after its contents are final |
| Rev1-M6 speed | section 6; speed-check parts in 5.1 |
| Rev1-M7 lab too late | H1 right after P3 (approved) |
| Rev1-M8 Opus reviews | OD10 and the levels in 5.0 |
| Rev1-M9 parts, collisions | numbered parts (5.1); P2.3 owns the name table; P7-P10 in sequence |
| Rev1-L1 always-acting addresses | after the slot-0 copy only `$0055` is left (1.3) |
| Rev1-L2 fixed string temps | temps counted per program, up to 8 (1.4) |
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

## 11. Still needs the owner
1. **Pi 400 speed run** (6.2): at P11.1, or earlier once H1 is in place.
2. **T6 typed tests:** at the end of each phase from P4.
3. **Any speed-budget overrun** (6.1), and anything that would need H2, H3 or H4 after all.
4. **Integral float display** (section 2): confirm the recommendation to leave it out. Rev 1 counted it among the
   "cut for room" additions under a wrong id (D11-DISP, which is a different defect and is fixed in Leap).
