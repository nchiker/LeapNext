# FILL, flip pending, scaled column: LeapNext's answers

LeapNext to the FPGA session, 2026-12-22, about entry 9 of `LEAPNEXT_CHANGES.md` (F-192) and your survey
`LEAPNEXT_OFFLOADS.md`. From LeapNext's source and documents; nothing was built or run for it.
Marks: [R] read in source, [D] taken from a document (measured figures come from there), [E] estimate, [G] judgement.
Paths are in the LeapNext repo; `bank5-gfx` is `src/banks/bank5-gfx.inc`. T = processor clocks; a frame is 58,688 T at 1x.

## 1. In short

LeapNext's owner asked us to find, with you, the best fit between what LeapNext needs and what the hardware can do.
**Where a request is costly in hardware, say so and offer another way: we are open to it.**
As your survey sets out: this note gives our needs in order (section 3), you write one brief for the commands, and we
check it before anything is built; the lab first, the FPGA later. New commands and statements stay the owner's decision.

1. **`FILL` helps most:** rule A in modes 1-2, rule B in modes 3-6 (section 2b; rule B decided by the owner, 2026-12-22).
2. **Next, about as much: one clash option,** "a drawn pixel recolours its whole cell", for `BLOCK`, `FRAME`, `INVERT`,
   `CPLOT`, `LINE` and `FILL` (section 3). Please design its colour rule once, with `FILL`.
3. **LeapNext keeps its own code until the simulator, the Pi 400 and the FPGA all have a command.** Please add a way to ask.
4. **Flip pending:** useful, small, not in `$46`. **Scaled column:** nothing in LeapNext's ROM would use it today.

### Firm needs and preferences

**Firm** (without these LeapNext cannot use the command, or behaves wrongly):
- `FILL`: rule A in modes 1-2, the same pictures as today; rule B in modes 3-6.
- The clash in modes 1-2 (`FILL` and drawing), complete in every cell touched, with `OVER 1`, which `INVERT` forces.
- A full run list makes it slower, never leaves a part out.
- BREAK can stop a long `FILL`: reading `$52` never waits, the stop is taken, interrupts run.
- A way to ask whether the chip has each new command or option.
- Flip pending is not a bit of `$46`, and reading it does not clear it.

**Preferences** (we can work another way):
- All modes 1-6 in one command. A mode left out stays on LeapNext's code, and then saves no ROM.
- Rules A and B chosen by a parameter bit; an answer saying "finished" or "stopped".
- The touched-cells box. Without it LeapNext asks about all 768 cells: slower, but it works.
- Engine `CIRCLE`, a draw-a-string command, a flip pending bit at all.
- How the run list and the visited map are built, and which spare banks they use.

## 2. FILL: the questions

### a. Which modes?
All chip modes 1 to 6 (owner's decision, `docs/parts/P3.5.md:7`) [D]. `MODE 0` in BASIC is chip mode 2.

### b. What stops it?
**A change between "set" and "not set", not a colour.** A pixel is *set* when it differs from its own cell's recorded
paper (question `$81`). `FILL` paints every connected pixel (4 neighbours) in the same state as the seed.
`F5_SNAP` (`bank5-gfx:1697`) reads all cells first, `F5_TEST` (`:1280`) tests, `B5_FILL` (`:1947`) is the main loop [R].

- Leap does the same on the stock bitmap (`2068-Leap/rom/ext_v2_shapes_module.asm:310`, `:365`) [R].
- The fill runs through cells with different papers.
- A seed on a set pixel takes every touching set pixel, whatever its colour.
- `OVER` is ignored.

**Decided (LeapNext's owner, 2026-12-22): two rules.** How the command selects one is open [G]: a parameter bit would do.

| Rule | Fills | Modes |
|---|---|---|
| A | pixels with the seed's set or not-set state, by each cell's record at the start | 1-2 (as today; LeapNext's tests compare these pictures with Leap's) |
| B | only pixels with the seed's colour number | 3-6 (a change from today's behaviour) |

"Up to a boundary colour" is not needed. Under rule B, a fill in the seed's own colour should end at once.

**Two traps in rule A.** A painted pixel can still look fillable: with a set seed it stays set, and with ink equal to
paper the difference disappears. So the engine needs a map of visited pixels, 1 bit each: 6K at 256x192, 24K at
512x384. Both fit in banks 56-63 and leave at least 40K for the run list.

### c. What happens to a cell's colours?
| Case | Today |
|---|---|
| Modes 1-2, `INK` and `PAPER` 0-7 ("narrow"), seed not set | every touched cell takes the print colours whole; its old pattern plus the new pixels is drawn again in them |
| The same, seed set | the cell's own pattern is drawn again in the print colours |
| Modes 3-6, or a colour above 7, or after drawing on a second picture ("wide") | only the painted pixels change, in `INK` (`PAPER` with `INVERSE`). Other colours in the cell stay. The record changes only when a box covers whole cells |

Read in `F5_WCELL` (`bank5-gfx:1761`), `VM_SETX` (`src/rom/ln_modes.asm:320`) and `fillBox`
(`vendor/hw-core/core/scld2.js:778`) [R].

**Why `$81` and command 10:** the narrow case is the 2068's own colour clash. Command 4 cannot do it, and writing video
memory directly would leave the cell's record wrong. `$81` gives the pattern; command 10 draws it and sets the record.

**Needed from the engine:** the clash as an option, and the box of touched cells as an answer (first and last row and
column). LeapNext keeps a 768-byte copy of the colours at `$E800` for its own drawing (section 8h) and must refresh those cells.
Without the box it must ask about all 768. If the copy goes, the box is not needed.

### d. Which edges?
- The whole picture, all rows, including the bottom ones (`PX_LIMITS`, `src/banks/ln_px.inc:6`) [R].
- The picture being **drawn** (`$47`), not the one shown.
- No window, no text area, no wrap at the edges. `CAMERA` (the view offset) is ignored: coordinates are the picture's.
- LeapNext corrects a seed outside the picture before it calls.
- LeapNext opens no windows today. If it does later, `FILL` should stay out of covered cells, as other window 0 drawing does.

### e. When the run list is full?
**Slower until done; never an error, never a part left out.** Today 2,048 seeds fit. When one is dropped, a sweep over the
painted pixels finds the missing places (`F5_SWEEP`, `bank5-gfx:1598`) [R]. A screen with every other pixel set does reach
2,048 [D].

### f. After BREAK, may the half-filled shape stay?
**Yes.** LeapNext and Leap both leave it. The clash must be complete in every cell already touched.

- LeapNext's interrupt sets a flag; the ROM would poll `$52` and that flag, then write the stop command.
- So **reading `$52` must never wait, the stop must be taken at once, and interrupts must run during `FILL`.** The interrupt
  touches only `$27` and `$20-$23` (`src/kernel/interrupt/ln_keys.asm`) [R].
- Please report "finished" or "stopped".
- **This would cure a known fault.** After BREAK, LeapNext still draws what it has collected: up to about 31 frames in
  mode 2 and 255 frames in mode 5 [D `P3.5.md:76`].

### g. Are banks 56-63 free?
**The ROM never uses them** [R]: pictures are in 0-47, sprite shapes in 48-55. But a BASIC program can reach them with
`MEMCOPY` (banks 312-319, `src/banks/ln_hw.inc:341`) [R], and `FILL` would overwrite its data. A sentence in the manual is
enough [G]. Your survey keeps these banks for fonts too. `FILL`, fonts and the scaled column's textures would share them, so they need a rule.

### What it would save

| Item | Today | With the chip's `FILL` |
|---|---|---|
| Blank screen, mode 2 | 58.6 M T: 16-17 s at 1x [D] | 2-3 frames (your review's estimate) |
| Blank 512x384 screen, mode 5 | 242.6 M T: 69 s at 1x, 8.6 s at 8x [D] | not estimated |
| 20x20 box | 1.82 M T: about 31 frames [D] | under a frame [E] |
| Bank 5 code | 1,773 B [R, symbols] | 100-150 B [E] |
| Scratch banks | up to 4, kept free for `FILL` (`MGR_FLOOR_BANKS`, `src/include/ln_ram.inc:100`) [R] | none: 32K more for programs |
| `F5_TCH`, 384 B | also holds the editor's undo line (about 270 B, `src/include/ln_text.inc:172`) [R] | about 110 B free, not 384 |

These savings come only when all three forms have the command. Until then LeapNext either keeps its own `FILL` alone, or
carries both and asks the chip. It uses a fixed copy of your core, so using the command also needs a new copy.

## 3. Other helps, in our order

| # | Help | What it replaces in LeapNext | Value [G] |
|---|---|---|---|
| 1 | `FILL` with rules A and B | section 2 | high |
| 2 | Clash option for drawing (your A2 and A3) | see below | high |
| 3 | DMA for the start's clearing (B2) | two `LDIR` clears of 24,576 B: about 17 of 82 start frames [E] | good; **no new hardware** |
| 4 | DMA for spill and refill (B3) | a spill is 587,500 T, about 327,000 of it copies and claim; a refill 164,000 T [D] | good; **no new hardware** |
| 5 | DMA for `DIM` clearing and array replacement (B1, B4) | 64K: 1.4M T to 34K T (your figures) | useful; **no new hardware** |
| 6 | Flip pending bit | about 40 of 62 B of waiting code [E] | small |
| 7 | `CIRCLE` (A4) | about 400 B; 214,443 T at radius 20 [D] | small; number 2 already helps its pixels |
| 8 | Draw a string (A5) | 889-1,076 T a letter on the wide path, full editor redraws [D] | medium; the most hardware, so last |
| - | Already done by the chip or DMA | editor scrolling (command 5, `src/banks/bank4-text.asm:712`), line insert and delete (DMA, `src/banks/ln_src.inc:45`), sprite shape clearing (`B5_SHCLR`, `src/banks/ln_motion.inc:438`) [R] | done |
| - | `SAVE`/`LOAD PICTURE` | the DMA cannot reach storage | none |

**Number 2, the clash option.** For `BLOCK`, `FRAME`, `INVERT`, `CPLOT`, `LINE` (with `PLOT`) and `FILL`: when the command
draws a pixel, its cell takes the command's ink, paper and flags, and the cell's other pixels are drawn again in them.
- `PX_WALK` (`bank4-text.asm:1218`, 574 B) and about 570 B in bank 5 (from `B5_CELLS`, `bank5-gfx:427`) could shrink or go [R, sizes from symbols].
- A mode 2 `BLOCK` averages about 331K T, `FRAME` 243K T, `INVERT` 480K T (40 growing boxes) [D]; `BLOCK` and `FRAME`, which the chip draws in mode 4, take 15K and 17K [D].
- `INVERT` flips the box, then applies the clash. In modes 3-6 it needs a flip by the record (a pixel that is the cell's paper
  becomes its ink, any other becomes its paper): about 375K T today in mode 4 [D].
- It needs the touched-cells answer of section 2c too.

**Numbers 3 to 5** are LeapNext's own work. `docs/DMA.md` says place 0 is the 2068's own RAM from `$4000`, place 1 is added
memory, and overlaps are safe. **Please confirm that the board's DMA does place 0 to place 1, both ways, and fills to both.**

### Your survey: corrections and agreements

- **A2, which statements were measured:** `BLOCK`, `FRAME`, `INVERT`; not `CPLOT`, which takes the same path (`bank5-gfx:759-808`) [R].
  The "trial version of P4.9" is since built (`docs/PROJECT_PLAN.md:96`).
- **A2, which modes:** the cell-by-cell path is modes 1-2 with `INK` and `PAPER` 0-7 and one picture (`src/rom/ln_modes.asm:320-334`),
  **and modes 3-6 whenever `OVER` is 1** (`bank5-gfx:800-808`), which `INVERT` forces (`src/rom/ln_modes.asm:242-245`) [R].
- **A3, the 45%:** measured before P4.9's faster walk (`docs/IMPROVEMENTS.md:22`). The share is now lower, perhaps 35-40% [E]; not measured again.
- **Agreed:** A1; A1-A3 share one colour rule; A5's figures (`docs/parts/P3.3.md:145`, `docs/parts/P4.7c.md:176`) and its limits;
  LeapNext has no window statement (P12.7, not started); editor scrolling already uses the chip; sprite shapes are cleared
  by the chip; `SAVE PICTURE` gains nothing; the flip bit shortens code, not the wait.

## 4. Flip pending

- `FLIP` and `PICTURE` do count frames through `$65`, and also read the line in `$66`/`$67`, because the change happens at line 39
  (`.wait`, `src/banks/ln_motion.inc:376`) [R].
- **Put the bit in `$52`, not in `$46`.** The ROM compares and copies `$46` as a whole byte (`ln_motion.inc:61`, `:78`, `:415`) [R]; an extra bit there
  would break `PICTURE`, `FLIP` and the program's exit. LeapNext tests only bit 7 of `$52` [R].
- Set it as soon as the write to `$46` is accepted. Clear it only when the picture, the offset and the sprites have all changed.
- Reading must not clear it: BREAK can end the wait early.
- The waiting time stays the same.

## 5. Scaled column

- LeapNext has no statement for it, so it would replace nothing. A new statement needs a new word, which is its owner's decision.
- It would help games written in machine code, and later perhaps a BASIC statement for scaled pictures.
- Textures must stay out of banks 48-55 (sprite shapes).

## 6. What a LeapNext user would notice

| Help | Change |
|---|---|
| `FILL` | seconds become a few frames; BREAK stops at once; 32K more memory |
| Rule B (decided) | in modes 3-6 a fill stops at any other colour, so a filled shape can be filled again without losing its outline |
| Clash option | faster lines, boxes and circles in modes 1-2, and faster `INVERT`; the same pictures |
| DMA at start | the machine starts about 0.3 s sooner at 1x |
| DMA for spill | deep recursion runs faster |
| Flip pending | nothing |

## 7. Questions back

1. Can `FILL` offer rule A, by the cell's record, with the clash? If it is costly, what would you offer instead?
2. How does a program ask whether the chip has `FILL`?
3. Can one clash option serve `FILL` and the drawing commands, and can they report the box of touched cells?
4. Does a reset on the board keep the added RAM? LeapNext's next steps want to bring the program back after Reset.
5. Is the board's DMA complete for places 0 and 1 (section 3)?

## 8. Your three further questions (h, i, j)

Added 2026-12-22. Byte counts come from the build's symbol addresses [R]; they are gross, before the short code that would call the chip.

### h. Can the chip apply the clash alone, so the colour copy can go?

**Yes, and we want that.** If every drawing command can apply the clash in modes 1-2, nothing needs the copy any more [G].

**Who reads the copy (768 B at `$E800`) today** [R]

| Reader | Why | With the clash in the chip |
|---|---|---|
| `PX_BOXCHK` (`bank4-text.asm:1052`), `PX_CELL` (`:1126`), used by `LINE` | is this cell already in the print colours? | goes, with `PX_WALK` |
| `PX_SYNC` (`src/banks/ln_px.inc`), used by `PLOT` and `CIRCLE` | the same | goes |
| `TXT_CELL` (`src/kernel/graphics/ln_text.asm:104`), used when a cell is drawn again | which colours to draw in | its callers have just set them, and can pass them on |
| `B4_INVERT` (`bank4-text.asm:392`), the 32-column cursor | the cell's colours | it already asks `$81`, which returns them |

- **`ATTR()` does not read it:** it asks `$81` (`B4_ATTR`, `bank4-text.asm:909`) [R]. An earlier draft of section 2c said otherwise.
- Modes 3-6 keep no copy [R].

**What the copy costs in time**

| Action, modes 1-2 | The copy | The chip's own work |
|---|---|---|
| Scroll one row | about 16,100 T (`LDIR` of 767 B) [E] | about 12,500 T (a whole-picture copy, from your 7.0 ms in mode 5) [E] |
| `CLS` | about 9,700 T [E] | about 6,300 T (your 1.8 ms) [E] |
| `PRINT`, a letter | 13 of 432 T [R] | small |
| `LINE` in `SPIN.BAS` | the cell walk: 29% of the run, before P4.9 [D] | - |
| `INVERT` or `OVER 1` in wide colours | one more `$81` a cell [R] | - |

So your guess is right for scrolling, clearing and `LINE`, and wrong for letters.

**Would a fast read-back of the records do instead? No.** It would free the 768 B, but `LINE` would still walk its cells, and
each look would cost several port accesses instead of one memory read. `$81` is enough for what is left.

**What we need**
- The clash in commands 4, 7, 8 and `FILL`, with and without `OVER`. The cell takes ink, paper, `BRIGHT` and `FLASH` whole.
- All of them, or the copy must stay for the ones left out.
- **Then the touched-cells box of section 2c is not needed.** It matters only while the copy exists.

**What it frees:** 768 B of fixed RAM (string temporaries were cut from 8 to 4 to make room for it, `docs/parts/P3.6.md` section 5 [D]), and the ROM bytes in section j.

**What a user might notice.** The copy describes one picture only. After drawing on the second picture in modes 1-2, LeapNext
now draws without the clash (`MOT_WIDE`, `docs/parts/P7.1.md:35`) [D]. With the clash in the chip, both pictures could follow
the same rule. That changes some pictures, so it is our owner's decision.

### i. A text-string command

**What draws text today** [R]

| User | Path | Colours |
|---|---|---|
| `PRINT` and `INPUT` echo, modes 1-2, colours 0-7 | `TXT_RUN` (`ln_text.asm:221`), slot 0 | one set a string |
| The same in modes 3-6 or colours above 7 | `B5_PRINT` (`src/banks/bank5-modes.asm`) | one set a string |
| Editor and `LIST`, 64 columns | `B4_ED_ROW` (`bank4-text.asm:1652`) | ink 0-3 on paper 7, changing inside a row; keywords bold |

**Your questions**

| Question | Answer |
|---|---|
| Right edge | **stop there and report how many letters were drawn.** LeapNext wraps and scrolls itself |
| Why not wrap in the chip? | LeapNext scrolls as soon as a text fills the last cell [R]; command 3 waits for the next letter. The pictures would differ. For a `WINDOW` statement, command 3's way is fine and saves us code: please offer it as an option |
| Scroll or report full | report; in a window, scroll by itself if its record says so, as command 3 does |
| Control codes | **none.** Position, colour, comma and new line are separate steps in LeapNext. Codes 1-31, 127 and 165-255 print as a space; 0 ends the text [R] |
| Longest string | 255 letters, but one row (64) a command is enough |
| `OTIR` or read by the chip | **`OTIR`.** The text can be in switched banks or in ROM, so the chip would need a physical address. 21 T a letter against 889-1,076 T today is gain enough |
| Interrupts during `OTIR` | safe: ours puts `$27` back [R] |
| Colours | 8-bit ink and paper, `BRIGHT`, `FLASH`, `OVER`, as command 10. LeapNext swaps the colours for `INVERSE` |
| Bold | the editor needs it: a flag (each row OR itself moved right one pixel) or a second font |

**The font** [R]

| Codes | Letters | Where | Changes while a program runs? |
|---|---|---|---|
| 32-126 | 95, 8 B each: **760 B** | ROM, slot 0 (`FONT_TABLE`, `graphics.asm:361`), not in code order | no |
| 128-143 | 16 block graphics | made from the code's four low bits | no |
| 144-164 | 21 user graphics, **168 B** | RAM, `$F180-$F227` | **yes:** by `POKE`, or by loading into them |

- **User graphics are the difficult part:** LeapNext does not see a `POKE` to them. **Preference:** the command stops at a
  code outside 32-126 and reports where; LeapNext draws that letter with command 10. Then no copy can go stale.
- The font would be sent once at start, in code order, to banks 56-63. `FILL` and `MEMCOPY` use or reach the same banks (section 2g),
  so it needs a place that `FILL` leaves alone.

**Gain [E].** A long string: roughly 30-50 T a letter instead of 432 (modes 1-2) or 889-1,076. A short `PRINT` gains little: the fixed part
(about 627 T a string [D]) stays. In the editor each colour change starts a new string, so coloured lines gain less.

**For a `WINDOW` statement (P12.7):** a string at the window's cursor, with wrap and scroll in the chip, would remove most of its drawing
code. The statement itself is not decided.

### j. What saves ROM bytes, and where are they tightest?

**Tightest first**

| Place | Free | Can your commands help? |
|---|---|---|
| Slot 0 (always visible) | full [D `P12.3.md:55`] | **yes: the string command** |
| Bank 3, compiler | 692 now; about 235-273 after step 9b [E] | no. Each new BASIC word costs bytes here |
| Bank 0, manager | 1,960 now; about 240 above its floor of 1,500 after 9b [E] | a little: `FILL`'s claim code, 38 B |
| Bank 4, text, lines, editor | 900 | **yes: lines with the clash** |
| Bank 5, graphics, sound | 1,634 | yes: `FILL`, boxes, `CIRCLE` |
| Banks 2, 6, 1 | 4,942; 1,694; 6,696 | not needed |

**What each command saves**

| Command | Bytes, gross | Where |
|---|---|---|
| `FILL` | 1,773 | bank 5; also 38 in bank 0 |
| Clash: `LINE`, `PLOT` | about 950 (`PX_WALK` 574, the rest checks and copy upkeep) | **bank 4: this would about double its free room** |
| Clash: boxes, `INVERT`, `CPLOT` | about 900 (`B5_CELLS` to `B5_WXOR` 571, the rest copy upkeep) | bank 5 |
| The colour copy gone | 768 of **RAM** | fixed RAM |
| String | about 200 (`B5_PRINT`) | bank 5 |
| String, if **all** letters use the chip's font | 760 (font) plus about 100 (its tables) | **slot 0**; the font moves to bank 1, which has room |
| `CIRCLE` | about 400 | bank 5 |
| Flip pending | about 40 | bank 5 |

- The box figure needs the record flip for `INVERT` in modes 3-6 too. Without it, most of the 571 B stays.
- Moving the font needs every letter drawn by code, in modes 1-2 as well, and another way for the "not enough memory" screen, which uses the slot 0 font
  before the chip is started. So it is a possibility, not a promise.
- **Nothing is saved until the simulator, the Pi 400 and the FPGA all have the command.** Carrying both versions costs bytes.

**Your order: we agree,** with one change in how it is built.

| Order | Command | Why |
|---|---|---|
| 1 | `FILL` | most time; 1,773 B |
| 2 | Boxes and lines with the clash | about as many bytes as `FILL`, part of them in tight bank 4, and 768 B of RAM |
| 3 | String | the only one that can help slot 0; makes `WINDOW` cheap |
| 4 | `CIRCLE` | 400 B where room is not short; command 8 with the clash already makes it faster |

- **The change:** build the clash rule first, on boxes and lines, where it is easy to test. `FILL` in modes 1-2 needs the same rule.
- This puts the string command before `CIRCLE`, and replaces the order of rows 7 and 8 in section 3.

**Questions back**
1. Can the clash work in all of commands 4, 7, 8 and `FILL`, so that the copy can go?
2. Can the string command stop at a code outside a range and report the count?
3. Where in banks 56-63 can a font stay safe from `FILL`?

None of this has been tried on a Pi 400 or on the board.
