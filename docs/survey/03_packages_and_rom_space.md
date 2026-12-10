# 03 - Leap V2 packages, ROM space, and what the Hardware-IDE machine can give a replacement ROM

Read-only survey, 2026-12-10. Nothing in `~/2068-Leap` or `~/Projects/2068-Hardware-IDE` was changed.
Tags: **[S]** read from source/doc, **[M]** measured by me from build artifacts, **[G]** guess/estimate (mine).
Paths: `LV2` = `/home/charlie.day/2068-Leap`, `HW` = `/home/charlie.day/Projects/2068-Hardware-IDE`,
`IDE` = `/home/charlie.day/Projects/Leap-IDE`.

## 0. Short answers

1. The six shipped packages total **3,078 bytes** of image (6 files). Leap V2.1.2 has **304 bytes free** in 24K
   (HOME 270, EXROM 34). Building them in (3.0-4.5 KB, [G]) does **not** fit in the 24K (option A is out).
2. The simulator today accepts exactly **16,384 B HOME + 8,192 B EXROM** as the "ROM". Anything bigger needs
   either (a) a `.dck` cartridge (works today, gives only about +8K usable by Leap), (b) the "command ROM"
   (up to 255 x 8K, but tied to stock-ROM address "doors" and to slot 1), or (c) a new simulator change that
   needs owner approval (section 3.4).
3. Recommendation: **B, a banked ROM of 64K-128K** with a documented bank-call gate, packages built in, and a
   **C-lite** later (user packages from c:/tape into the existing `$F400` window) only if the owner wants it.
   First decisions in section 6.

## 1. Package inventory

Sizes are the files in `LV2/build/v2_package_<name>.bin` (identical to `build/release-v2-rc/packages/` and
`IDE/packages/2.1.2-emu.1/*.bin`) [M]. Each image is position-fixed at `$F400`, max 1,024 B
(`include/v2_package_abi.inc` constants, `docs/PACKAGE_ABI.md:78`). `docs/PACKAGE_ABI.md:482-487` and
`docs/V2_FEATURE_COST_STUDY.md:42` still quote older sizes (SHAPES 795, SPRITE 832): the D7 FILL change grew
SHAPES to 1,007 (`V2_FEATURE_COST_STUDY.md:65`) and the manual (`docs/manual/05_packages.md:7-12`) matches the files.

| Package (tape name) | Statements / functions it adds (args) | Image bytes [M] | RAM it needs | Needs from core ROM | Hardware that would replace the software (Hardware-IDE) |
|---|---|---:|---|---|---|
| **SHAPES** | `CIRCLE x,y,r` (3), `FILL x,y` (2) - `rom/ext_v2_shapes_module.asm:25-26`; installs `v2_package_shapes.asm:11-23` | **1,007** (code+private vars to `$F7EF`; 10 trailing zero bytes are vars) | pinned `GFX_CIRCLE_*` `$8140-$8148` (9 B), `GFX_FILL_*` `$814C-$8151` (6 B); FILL uses hidden RAM `$C000-$D7FF` bitmap (6,144 B) + stack `$D800-$DBFF` (1,024 B) **with EXROM paged out** (`PACKAGE_ABI.md:325-326,342-347`) | services 0,5,6,7,11,12,13 (register, clipped plot, read/write pixel, mul16, clamp, print attr) | **Mostly none.** Chip has box, copy, line, point (`SCLD2_REGISTERS.md:278-285`); no circle and no flood fill. Stock CIRCLE exists in the stock ROM only. A hardware-assisted `CIRCLE` (point/line commands) is possible; `FILL` stays software (could use hardware box for spans) |
| **SPRITE** | `GRAB slot,row,col,w,h` (5), `SHOW slot,row,col` (3), `HIDE slot` (1), `MOVE slot,row,col` (3) - `ext_sprite_module.asm:119,208,315,388,505-532` | **834** | pinned `SPRITE_SLOT_*` `$8185-$81B5` (49 B), sprite buffers `$E800-$EC7F` + `$EC80-$F0FF` (2 x 1,152 B), scratch `$BFB0-$BFBA` (11 B) (`PACKAGE_ABI.md:318-319,324-325`) | services 0,3,4,10 (capture/draw, mul16). HOME already holds `GFX_SPRITE_CAPTURE/DRAW/INVALIDATE` (about 46 B, [G] from symbol gaps) | **Yes, replaced.** 64 hardware sprites, 16x16, per-pixel (`*sprite`, `*sprites`, `*hide`, `*shape`, `*touch`, `*hit`: `COMMANDS.md:147-160`). Leap's SPRITE is 8 slots of 4x4 character cells with save-under in RAM, so semantics differ. Same word `MOVE`/`HIDE`/`SHOW` collides with HW stock `MOVE` (file copy) |
| **MODE** | `MODE m` (0/1), `ULAPLUS u` (0/1), `PALETTE i,v` (i 0-63) - `ext_mode_module.asm:62,81,105,140-152` | **165** | none own; `MODE 1` colour file `$6000-$77FF` shares with arrays (`V2_1_2_RELEASE_STATUS.md:39`) | services 0,1 (`GFX_SET_MODE`) ; writes ULAplus ports `$BF3B/$FF3B` directly (`ext_mode_module.asm:92-118`) | **Yes, replaced and extended.** SCLD2 modes 0-6 (256x192 in 16/256 colours, 64-col text) via reg `$41`; palette is 256 x 24-bit via `$42/$43` (`SCLD2.md:25-35`; `COMMANDS.md:8-15`). The sim has **no ULAplus** (no `BF3B` in `HW/core/*.js`), so `ULAPLUS`/`PALETTE` 0-63 have nothing to talk to. Stock extended-colour `MODE 1` ($FF=2) stays in HOME `GFX_SET_MODE` |
| **GRAPHICS** | `CPLOT x,y` (2), `BLOCK x0,y0,x1,y1` (4), `FRAME` (4), `INVERT` (4) - `ext_v2_graphics_module.asm:36-65` | **467** | none pinned except `CURRENT_OVER`; private state in image (`PACKAGE_ABI.md:485`) | services 0,7,12,13 | **Partly.** BLOCK = chip command 4 (filled box), FRAME = 4 x command 7 (line) or box, copy/overlay exist. `INVERT` and the coarse `CPLOT` have no direct chip command (colour ops `$4F` unchecked, [G]) |
| **PRINTER** | `LPRINT n`/`LPRINT$ s` (1, num or string, two registry slots), `LLIST` (0) - `ext_printer_module.asm:264,288,304,360-385` | **345** | pinned `PRINT_*` `$8232-$8259` (40 B) | services 0,2,8,9,14,15 (font, line walker, number-to-text with EXROM wrapper); `COMPILE_LPRINT` stays in HOME (49 B, [G] gap); port `$FB` written directly | **No ZX-printer port in the sim** (no `$FB` device in `HW/core`). Replacement is the file device: `OPEN #3,"c:+log"` for `LPRINT`/`LLIST` (`STATUS.md` step S1). A built-in `LPRINT` must target a channel, not port `$FB` |
| **CBEEP** | `CBEEP ms,semitones,border` (3) - `ext_cbeep_module.asm:13-17`; `v2_package_cbeep.asm:1-12` | **260** | none (private) | service 0 only; port `$FE` bit 4; `SOUND_BEEP` assembled into the image; timing loop with interrupts off | **Partly.** Core `BEEP` already plays on the AY. Loudspeaker still exists in the sim (`$FE`). Second AY (`*sound`, reg `$80+r`) gives more voices, not the beeper. The slow door (`HARDWARE_CONTROL.md:88-97`) tags **stock** timing loops only, so a Leap beeper loop is unprotected at 2x-8x (section 3.5) |
| (test only) fntest, fptest | ABI 2.1 function and float test packages | 325, 360 | - | - | not features; reuse as tests (section 7) |

Fixed per-package overhead inside each image: the `jp install`, install routine, name strings and arg-count
tables (CBEEP: 17-23 B; SHAPES/SPRITE: 60-90 B, [G]). Inside the core, the package **mechanism** costs HOME space too
(symbol gaps in `build/test_basic.sym`, upper bounds [G]): `EXT2_REGISTER` 148, `EXT2_EXPORTS` 25, `EXT2_CLEAR_ALL` 14,
`PKG_FP_OP` 83, `OP_CALL_EXT` up to 288, `COMPILE_EXT_CALL` 58, the service table `$0092-$00FF` about 110
(`PACKAGE_ABI.md:207-216`), plus RAM: registry `$BF00-$BFA7` (168 B, `ext_registry.asm:111`), pinned cells above,
the 1 KB window `$F400-$F7FF` and the hidden `$C000-$DBFF` FILL scratch. Together up to **about 0.7 KB of HOME**
could be freed if the ABI were dropped entirely (not if kept for compatibility).

Registry capacity trap: `EXT2_MAX = 12` (`kernel/extensions/ext_registry.asm:87`, `PACKAGE_ABI.md:90`), and the six
packages register 3+4+3+2+4+1 = **17 names**. Built-in-via-registry is therefore not possible without raising the cap
(each record 14 B).

## 2. Totals and current Leap ROM use

| Quantity | Bytes | Source |
|---|---:|---|
| All six package images (if each ran as-is, ROM-resident) | **3,078** | sum of section 1 [M] |
| Same, minus install/name overhead | about 2,900 | [G] |
| Same as true built-in language features (statement keywords, VM opcodes, decompiler) | **3,000-4,500** | [G]. Precedent: SPRITE as resident opcodes cost **1,399 B** vs 834 as package (`ext_sprite_module.asm:5-7`); PRINTER cost 174 + 253 = 427 resident vs 345 (`ext_printer_module.asm:5-10`) |
| Leap HOME used | 16,114 of 16,384 (**270 free**) | `V2_1_2_RELEASE_STATUS.md:89`; I re-ran `python3 tools/report_budget.py build/test_basic.lst build/exrom.lst build/test_basic.sym`: `0x3ef2`, 270 free [M]; `v2_home.bin` last non-`$FF` byte = 16,114 [M] |
| Leap EXROM used | 8,158 of 8,192 (**34 free**) | same; `v2_exrom.bin` last non-`$FF` byte 8,157 [M] |
| Both | 24,272 used, **304 free** | emergency reserves are 64 (HOME) and 32 (EXROM) (`V2_1_2_RELEASE_STATUS.md:62`) so about 208 truly spendable |
| Shortfall for packages built in | **about 2.7-4.2 KB** (2.0-3.5 KB if the 0.7 KB ABI were dropped) | [G] |
| What else was already moved out for space | trig +250 HOME est; sprite services +60..120 est (`V2_ROM_RAM_BUDGET.md:77-89`); no measured shrink lane left | [S] |

The HOME and EXROM images are also 100% of the "language-first" budget the owner already cut once (V2 rewrite,
`docs/ROM_BUDGET.md:114-147`; `V2_ARCHITECTURE.md` Architecture B). The hardware-specific code the new ROM needs on
top (SCLD2 modes and palette, hardware sprites, DMA, second AY, `c:` files, `w:`/`n:` network, `@` functions) is a
separate and larger budget: today's equivalent in the Hardware-IDE is **`roms/commands.bin` = 40,960 B (5 banks)**
for the `*` commands alone (file size [M]; banks F1 and F4 end near byte 4,165 and F3 near 6,000, others are padded
to the end, [G] from the fill pattern). So the real ROM need is **larger than the packages by a wide margin**.

## 3. What ROM space the Hardware-IDE machine can give a replacement ROM

### 3.1 Stock mapping today

- `createMemory` **throws** unless HOME is exactly 16,384 B and EXROM exactly 8,192 B (`HW/core/memory.js:10-11`).
  The lab's "Load" takes "16K replaces HOME, 8K replaces the EXROM" (`HW/roms/README.md:16-17`).
- Stock paging: port `$F4` bit n moves chunk n out of HOME; `$FF` bit 7 picks EXROM or DOCK; the 8K EXROM shows in
  every chunk whose `$F4` bit is set (`memory.js:1-2,70-85`). Leap uses **chunk 6 only** (`$C000-$DFFF`) for its EXROM
  (`kernel/bank/bank.asm:1-40`; `PORT_BANK_HOME $F4 = %01000000`).
- Cartridge pages (`.dck`): DOCK has up to eight 8K pages, EXROM-cart eight, HOME-cart chunks 0-1 only; each page
  shows **only in its own chunk** (`memory.js:32-52,70-85`). So there is no true "bank number" in stock paging: for a
  window at `$C000` the choices are: stock EXROM (or an EXROM-cart page) and DOCK chunk 6, i.e. **two 8K images**.
  Leap's own cartridge builder already uses this pattern: HOME in DOCK chunks 0-1, EXROM in chunk 6, program in
  chunk 3 (`IDE/docs/LEAP_CARTRIDGE_BUILD.md:60-70`; `HW` `parseDck` in `core/tsrun/dock.js`). Chunks 2-5 and 7
  are Leap's RAM (screen, pool/bytecode `$8000-$BFFF`, stack and package window), so they cannot hold ROM pages
  (`IDE/docs/ARCADE_CARTRIDGE_MAP.md` makes the same point for its different layout).
- **Net with stock mapping: 16K + 8K + one extra 8K DOCK page at `$C000` = 32K** usable by Leap [G from the above].

### 3.2 Invented added memory and the command ROM (`HW/core/mapper.js`)

- Registers `$10-$17` (slot) + `$38-$3F` (high byte) choose what each 8K slot shows. `$FF` = stock. Banks `$00-$DF`
  new RAM, `$E0-$E5` video RAM window, **`$E6-$FE` kept and read `$FF`** (free for a ROM-bank type; `mapper.js:1-3,18-20`;
  `SCLD2.md:71-72`; `HARDWARE_CONTROL.md:119-120`), `$FF00+` system RAM. Register `$19` write-protects a slot, but
  RAM banks are cleared at power-on, so a protected RAM bank is not a ROM (nothing preloads it).
- **Command ROM:** `createMapper({commandRom})` takes **1 to 255 banks of 8K** (`mapper.js:29,37-38`: `MOST_ROM_BANKS = 255`),
  shown **only over slot 1** (`$2000-$3FFF`) by hardware register `$32` (`command-hw.js:246,257`; `COMMANDS.md:362`).
  It hides the second half of HOME while in; code that runs there needs the same "gate" bytes at the same address in
  every bank (`rom-ext/commands/gate.inc`, `GATE equ $2F00`). Bank numbering is its own (0-254), not the `$E6-$FE` map.
  Shipped: 5 banks (`HW/roms/commands.bin`, 40,960 B). The FPGA study allows a 64K command ROM
  (`FPGA_ARCHITECTURE.md:121-143`; "ROM images in RAM: the helper copies the images into the RAM chip before the Z80
  leaves reset"), so **ROM size is not an FPGA/Pi limit**; it is a memory-map and address-window limit.

### 3.3 Why the command ROM cannot simply carry a Leap replacement as it stands

1. **Parts are gated on `commandRom`.** DMA, second AY, storage `c:`, network, the new keys, the command hardware, the
   video ROM and a system-RAM bank are all created only `if (commandRom)` (`HW/core/config.js:128-157`). The `leap-v2`
   preset passes `home`+`exrom` only (`app/main.js:955`), so **Leap V2 today runs on the machine without DMA, 2nd AY,
   `c:`, or the `*` hardware**. A new ROM that wants them must either carry a dummy command ROM or the simulator
   must be changed.
2. **Doors are stock-address hooks.** `command-hw.js:179-214` and `doors.js:30-47` act on fetches at stock
   addresses (`$0D31` start-up reset, `$1A73`, `$0008`, `$3D00` "return door", `$13CD`, `$146E`, `$2AAD`, tape
   `$0068/$00FC` in the EXROM...). `homeIn()` only asks "is HOME there", not "is it the stock HOME" (`doors.js:30-39`).
   With a Leap HOME fitted, an instruction fetch at `$3D00` or `$0D31` would trigger the hardware (guess: spurious
   door 2 and a parts reset). So a replacement HOME + command hardware needs the doors **off or re-tabled**.
3. **Slow-door tags are stock addresses.** `memory.js:16` tags HOME bytes `$03F3-$0435`, `$0354-$0358`,
   `$09ED-$09F1` and EXROM `$0068-$01AA`, `$08B0-$08B4` for **any** image given (`slow-door.js:11-19`). In Leap those
   addresses are other code (and Leap's own tape loader, `BEEP` loop and CBEEP loop are untagged), so at 2x-8x
   Leap's timing loops would run too fast. A per-ROM tag table is needed.
4. **Window.** Slot 1 holds Leap's hot VM (`OP_CALL_EXT` at `$200A`, `V2_COLD_START`/`VM_RUN`/ISR are in chunk 0:
   `KBD_ISR_TICK $0E1D`, `VM_RUN $113C`). Using slot 1 as the bank window means re-laying out the core so chunk 1 is
   switchable.

### 3.4 Simulator changes that would be needed (OWNER-APPROVAL items; not made)

| # | Change | Why | Size/risk |
|---|---|---|---|
| S1 | Allow a replacement ROM set of HOME 16K + EXROM 8K + **N x 8K ROM banks** (file, 1-255) | the actual need | small in `config.js`/`mapper.js`; ROM-bank type in the free `$E6-$FE` range (or a new high byte) shown in any slot via the existing `$10-$17` registers; reads from file, writes to `bus.sink` (pattern: `romViews` for the command ROM, `mapper.js:44,84`) |
| S2 | Make the new parts (DMA, AY2, `c:`, net, keys, SCLD2 helpers) **independent of `commandRom`** | Leap can reach the hardware by registers (`$27/$2F`) with no `*` hooks | `config.js:128-157`: replace `commandRom &&` by a `parts` switch; add a `leap-next` preset (`ROM_LABELS`, `config.js:25,37`) |
| S3 | **Disable or re-table doors** per ROM (a table of door addresses carried with the ROM, or "no doors") | `doors.js`, `command-hw.js` fire on stock addresses | FPGA: comparators are already planned as tables (`FOUNDATIONS.md` "The three forms") |
| S4 | **Per-ROM slow-door tag tables** for HOME/EXROM/banks (a file beside the image) | `memory.js:16`, `slow-door.js:11-19` | small; FPGA: "ninth bit of each ROM byte" is already the plan (`slow-door.js:6-7`) |
| S5 | **Atomic bank switch**: the "eight further ports ... one write each" that `HARDWARE_CONTROL.md:74-76` keeps unassigned | bank change through `$27/$2F` takes two writes (about 36 T plus delays) and an interrupt between them that touches `$27` would hit the wrong register; also `$38+n` high byte is consumed by the next low-byte write (`mapper.js:15-16,114-119`) | one decode per slot; FPGA trivial |
| S6 | ZX-printer port `$FB` and ULAplus `$BF3B/$FF3B`, if built-in `LPRINT`/`ULAPLUS`/`PALETTE` 0-63 are to keep working | not in `HW/core` | optional; or drop them (section 6, decisions 5-6) |

None of S1-S6 is needed to run an **unchanged** Leap V2 plus packages (already works on `leap-v2`).

### 3.5 Free bank numbers (answer to "which bank numbers are free")

- Added-memory bank numbers with high byte 0: **`$E6-$FE`** are free ("kept; read `$FF`"). `$E0-$E5` video window, `$FF` stock.
- Command-ROM bank numbers: 0-4 taken by `commands.bin`; **5-254 free** (if the ROM ships its own file, all of 0-254).
- DOCK/EXROM-cart: eight chunk pages each, one image per chunk.
- Port numbers: `$27/$2F` pair; one-write-per-slot ports reserved but **unassigned** (`HARDWARE_CONTROL.md:74`).

## 4. Options for the new system

Common facts: Leap's EXROM pager `BANK_PAGE_EXROM_IN/OUT` is a counted, nest-safe, **no-DI** two-instruction switch
(`bank.asm:65-93`; hardware-confirmed, same file header) and relies on "the ISR never touches chunk 6"; the package
call pages EXROM **out** and uses the same chunk as RAM (`PACKAGE_ABI.md:338-347`).

### A) Everything built in to the existing 24K
- **Numbers:** need 3.0-4.5 KB [G] against **304 free** (about 208 above reserve). Dropping the whole ABI frees at most
  about 0.7 KB [G]. Remaining deficit about 2-3.5 KB. Closing it means deleting core features (trig, `SAVE ALL`, etc.,
  `V2_ROM_RAM_BUDGET.md:77-89`) and still leaves nothing for SCLD2 drivers.
- **Pros:** one stock-compatible 24K image, zero simulator change, no bank safety issues, trivially FPGA-able.
- **Cons:** infeasible as stated; the 17-name registry limit (section 1) also bites if registry-based.
- **ABI compat:** old package tapes keep working only if the ABI table and pins are kept (costs the 0.7 KB again).
- **Test burden:** low. **Risk:** high (cannot be done). **Verdict: reject** (feasible only for a small subset, e.g. MODE +
  CBEEP, 425 B, if HOME space is first freed).

### B) Larger banked ROM image, 64K-128K (core in HOME, feature banks switched in by the ROM)
- **Shape:** HOME 16K (core, VM, editor, ISR) + EXROM 8K as today (calculator, compiler, shell) + **8-16 feature
  banks of 8K**: SCLD2 modes/palette, sprites, drawing (circle, fill, box, frame, invert, cplot), print/file,
  `c:`/network, sound. Switch in the **chunk-6 window** (Leap's existing pager generalised to a bank number) or in slot 1
  (command-ROM style).
- **Bank-call mechanism (needs documenting):** an 8-byte far-call stub in HOME that saves the current bank number,
  switches, calls, restores; depth counter like `BANK_EXROM_DEPTH`; the feature's entry table at a fixed address in each
  bank (cf. command-bank header and gate, `FOUNDATIONS.md` "Bank header").
- **Pros:** room for the hardware features too (the real need, section 2); built-in statements all work with no load
  step; no 1 KB limit; no registry cap if statements are compiled natively; matches FPGA plan (ROM copied to RAM at
  reset, `FPGA_ARCHITECTURE.md:141-143`); one source tree, one test path.
- **Cons:** needs S1, S2-S5 in the simulator (owner approval); every call across banks costs T-states and a stack
  frame; the window `$C000-$DFFF` is FILL's hidden RAM scratch and `$C09C` EXROM trap (`PACKAGE_ABI.md:245-253`) shows
  the kind of bug a mis-paged call causes; the ABI package services `$0096-$00FF` must stay in HOME if packages are
  kept.
- **ABI compat:** old tapes for shapes/sprite/mode/graphics/printer/cbeep still load only if (a) the ABI is retained,
  (b) the window `$F400`, pins and service table keep addresses. If a built-in keyword with the same name exists it wins
  (`PACKAGE_ABI.md:132-139`), so an old tape loads and its names are unreachable (harmless but silent). A major bump
  would refuse them (`BAD TAPE VERSION`, `PACKAGE_ABI.md:59-63`).
- **Interrupts/bank safety:** ISR stays in chunk 0 and touches no bank; any ISR work that needs hardware registers
  (second-AY player, sprite latch) must save/restore `$27` (`HARDWARE_CONTROL.md` rule 5) and never need a banked routine.
  With the `$27/$2F` pair a switch is two writes: wrap with `DI` or use S5. Counted-nesting rule from `bank.asm` applies;
  `BREAK` and run-time errors must restore the bank (the VM already resets paging depth in `VM_ERR_COMMON`,
  `PACKAGE_ABI.md:272-277`).
- **FPGA/Pi:** yes. Pi: just a bigger file. FPGA: ROM is in external RAM anyway (`FPGA_ARCHITECTURE.md:137-143`); bank
  register file is already planned for added memory.
- **Test burden:** high but incremental. Every package test becomes "statement works without LOAD"; add bank-call tests
  (nesting, error, `BREAK`, interrupt-at-every-instruction as the Hardware-IDE did, `EXTENSION_ROM.md` step 1-2 style).
- **Cost [G]:** 2 sessions simulator (S1-S5), 1-2 sessions Leap pager + bank layout, then feature moves.

### B') Variant on stock mapping only (no simulator change)
- HOME 16K + EXROM 8K + one **DOCK page at `$C000`** (section 3.1): 32K total, a "second EXROM". Needs a `.dck` with the
  extra page and `$FF` bit 7 flips; **works today**, real-2068 faithful (a cartridge), but only +8K, one bank only, and
  the stock `$FF` switch also toggles EXROM/DOCK for every paged chunk. Good as a stepping stone, not as the goal.

### C) Features in ROM banks **plus** user-loadable packages kept (tape and `c:`) into added memory
- As B, plus keep the ABI 2.1 loader for third-party code. Packages stay position-fixed at `$F400-$F7FF` (chunk 7 holds
  the stack, so a bank cannot be mapped there; the loader must `LDIR` the image from tape/c: or from an added-memory
  bank into `$F400`, about 1 KB, about 6 ms, [G]).
- **Pros:** no break for the six existing tapes (if names are kept as aliases or the built-in wins); third parties.
- **Cons:** keeps about 0.7 KB of HOME mechanism, the 12-slot registry (raise it), the pinned RAM list, the
  one-package-at-a-time limit and the 1 KB window; **most of the hardware needs are far larger than 1 KB** so packages
  cannot carry them. Two ways to do each feature to test.
- **ABI:** unchanged (2.1). **Test burden:** B plus all current `abi-*`/`qpkg*` tests. **Risk:** medium. **FPGA:** same as B.

### D) Packages loaded from `c:` into added memory at start-up
- A start-up script copies selected packages to `$F400` (or maps an added bank over slot 6 for bigger ones). Needs `c:`
  working from Leap (S2) and the Leap file driver that does not exist yet.
- **Pros:** zero ROM cost, hot-swappable; **Cons:** boot-time dependency on the file device; still the 1 KB / one-at-a-time
  / 12-slot limits; features from the hardware do not fit in 1 KB; start-up timing and failure modes (`c:` missing).
  Not a replacement for B; a distribution method for C.

## 5. What the hardware replaces, in one view (feeds the decision)

| Feature | Keep as software | Replace by hardware (new ROM calls registers) |
|---|---|---|
| MODE 0/1 stock extended colour | `GFX_SET_MODE` in HOME (104 B) | |
| MODE 2-6, palette 256 | | SCLD2 `$41`, `$42/$43` |
| ULAPLUS/PALETTE 0-63 | needs S6 or dropped | |
| SPRITE slots (8 x 4x4 cells) | keep only for stock-screen compatibility | 64 hardware sprites |
| CIRCLE | software over chip point/line | |
| FILL (flood) | software (hidden RAM `$C000-$DBFF`) | span fill by box command possible |
| BLOCK, FRAME | | chip box/line commands |
| INVERT, CPLOT | software | |
| LPRINT/LLIST | channel to `c:`/stream | no `$FB` port in the sim |
| CBEEP | software loop (needs slow-door tags) | AY2 for extra voices only |

## 6. Recommendation and first owner decisions

**Recommend B, with 64K as the first target (HOME 16K + EXROM 8K + 5-6 x 8K feature banks), growing to 128K.**
Reasons: A is arithmetically impossible (about 3-4 KB vs 304 B free); packages are only about 3 KB while the hardware
features that actually need ROM are about 10x that (command ROM 40,960 B); B is the only option that satisfies "include
package features built in" without limits (1 KB, one-at-a-time, 12 registry slots). Keep **C-lite** (ABI 2.1 loader into
`$F400`) only if there are third-party packages worth keeping: today only the six shipped ones are known
(`IDE/packages/*` contains the same six per release).
Do B in stages: (1) B' with a `.dck` DOCK page to prove the pager and the first moved feature (zero simulator change);
(2) then S1-S5.

**First decisions for the owner (in order):**
1. **Approve S1-S5** (simulator changes in section 3.4), or choose B' (stock mapping, 32K) as the limit. Without this,
   the ROM is capped at 24K plus one 8K DOCK page.
2. **Bank window:** chunk 6 `$C000-$DFFF` (Leap's current EXROM window, no core re-layout) or slot 1 `$2000-$3FFF`
   (command-ROM style; forces a re-layout of the VM out of chunk 1). Recommended: chunk 6.
3. **Bank switch hardware:** atomic one-write ports per slot (S5, `HARDWARE_CONTROL.md:74`) or `$27/$2F` with `DI`.
   Recommended: atomic ports.
4. **Package compatibility policy:** keep ABI 2.1 (and its 0.7 KB, 17-name registry fix, pinned addresses) or break it
   (ABI major 3: old tapes refused with `BAD TAPE VERSION`). Decides C vs plain B.
5. **Fate of `ULAPLUS`/`PALETTE 0-63`**: sim has no ULAplus; drop or add device S6.
6. **Fate of the ZX-printer `LPRINT`:** drop port `$FB`, route `LPRINT/LLIST` through channel `#3`/`c:`?
7. **SPRITE semantics:** keep the 8-slot cell sprites for Leap-V2 source compatibility, or move to hardware sprites
   only (word clash with `MOVE`, `HIDE`, `SHOW`: see `survey/02_commands_vs_leap.md` section 3).
8. **Bank-call convention document:** who writes the gate and entry-table spec (needed before any code moves).
9. **Leap-IDE impact:** its `LEAP_PACKAGES`, `packagesUsed`, "one package at a time", the lint `SYNTAX ERROR 2` rule and
   the `packages/<version>` copy step (`IDE/CLAUDE.md:441,976-1013`) all assume packages; they change if features are built in.
10. **Documentation clean-up:** `PACKAGE_ABI.md:482-487` size table is stale (SHAPES 795 vs 1,007 in the build).

## 7. Existing package tests that can be reused

All in `LV2` unless noted. Reuse = run the same assertions against the built-in statement (drop the `LOAD ... EXT`).

| Test | What it covers | Reuse |
|---|---|---|
| `tools/v2_prod_regress.py` cases `pkg-shapes`, `pkg-sprite`, `pkg-mode-errors`, `pkg-mode-return`, `pkg-graphics`, `pkg-printer-*` (`:518-596`) | one statement per package on the real ROM, pixel and error-code checks | **High** (error codes 12-20 can be kept) |
| same file, `abi-*` (`:639-791`), `pkg-registry-cleared-by-new` (`:596`) | service table, tape version words, SAVE/LOAD EXT round trips | only if C (ABI kept); else retire |
| `tools/check_package_abi.py` (428 lines, in `make check`) | the ABI contract (pins, service closure, EXROM edges) | only if C; its walker idea is reusable for "no feature bank code reaches the wrong bank" |
| `tools/qual/qpkgfn.py`, `qpkgtape.py`, `qpkgstack.py` | function/float form, tape stamp, stack depth (<= 32/50 B) | stack numbers reusable for far-call frame budget; others only if C |
| `tools/v2_fill_check.py` (10 fixtures, 133 lines), `study_fill_time.py`, `study_fill_break.py` | FILL exactness, BREAK, worst-case time | **High** (oracle for built-in `FILL`, incl. the two 800 M-instruction scenarios) |
| `rom/test_v2_mode_module.asm`, `test_v2_sprite_module.asm`, `test_v2_printer_module.asm`, `test_v2_graphics_module.asm`, `test_v2_graphics_module_ram.asm`, `test_v2_shapes_circle.asm`, `test_v2_ext_concurrent.asm`, `tools/run_v2_graphics_pixel_test.sh` | standalone component harness per package (`tools/run_v2_standalone_tests.sh`) | **Medium** (bodies reusable; harness registers via `EXT2_REGISTER`) |
| `docs/manual` examples tagged `pkg=` (45 blocks: 03_keywords 16, 05_packages 14, 07_appendices 12, others 3), run by `tools/qual/manual_examples.py` / `make doc-examples` (329/329) | user-visible behaviour with screen shots | **High** (remove the tape step) |
| `tests/*.txt` V1-era (`block*`, `circle*`, `fill*`, `frame*`, `invert*`, `ulaplus_bad_mode.txt`, `tests/extensions/block.txt`) | old V1 statement tests | low (V1 syntax) |
| `IDE/tests/rom-checks.mjs` "Packages" section (`:146-218`) | IDE run path with SHAPES, lint, `SYNTAX ERROR 2` | adapt (the "needs its package" rule disappears) |
| `HW`: `tests/sprites-words.mjs`, `scld2-*`, `dma-words.mjs`, `sound-cmd.mjs`, `star`/`rom-compare` | **hardware** oracles, written for stock + `*` words | use as behavioural references only; none runs Leap |

Gaps to add for B: bank-call nesting, error-in-bank, `BREAK` in bank, interrupt forced at every instruction of the
gate (method of `HW/docs/EXTENSION_ROM.md` step 1-2), `NEW`/reset restores the bank, 2x-8x timing with per-ROM slow tags.

## 8. Cited facts to re-check before relying on them

- Sizes of per-mechanism HOME routines (section 1) are symbol-gap upper bounds, not measured by a listing diff.
- Built-in cost 3.0-4.5 KB is a guess from two precedents (SPRITE, PRINTER).
- That doors/slow-door tags misfire under a Leap HOME is read from source, not run.
- The `exRom`-cart/DOCK "two images at `$C000`" reading is from `memory.js:70-85`, not tested.
- `HW/docs/SCLD2.md` "Goal" section (`:67-78`) is older than `COMMANDS.md`; the later docs (STATUS.md, COMMANDS.md) win.
