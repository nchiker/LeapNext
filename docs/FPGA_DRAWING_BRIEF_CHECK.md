# Check of the SCLD 2 drawing brief, for LeapNext

Opus, 2026-12-22. Checks `SCLD2_DRAWING_BRIEF.md` (Hardware-IDE) against LeapNext's source. No build, no ROM test. One small
calculation was run outside both repos: a model of the brief's `FILL` (section 3). **Draft: not sent.**
Marks: [R] read in source, [D] from a document, [C] calculated, [E] estimate, [G] judgement. Paths are in the LeapNext repo;
`gfx` = `src/banks/bank5-gfx.inc`, `px` = `src/banks/ln_px.inc`, `text` = `src/banks/bank4-text.asm`.

## 1. Result

**The design suits LeapNext. Accept it with three changes.** All our firm needs are met.

| # | Change needed | Why |
|---|---|---|
| 1 | `FILL`: remember which rows are waiting (1 bit a row) | without it a fill can take **10.8 s**, not 0.47 s |
| 2 | Commands 8 and 14: do not take the area height from parameters 12-13, or say that programs must clear them | command 8 does not read them today; LeapNext leaves 256 there after a scroll |
| 3 | "Second picture" (choice D) is really two cases | a loaded picture would be damaged by the colour rule |

## 2. Section 14, all 11 items

**1. A cell that matches but holds a third colour.** It can happen in modes 1-2: `COPY` of a box not on cell edges moves dots without
their records (`gfx:1107`) [R], and so does `MEMCOPY`. It does not matter [G]. Two small differences from today:
- `BLOCK`, `INVERT`, `CPLOT` and `FILL` now redraw every cell they touch, matching or not (`gfx:689`, `gfx:1761`) [R]. With the brief, third-colour dots stay.
- LeapNext's copy holds 3 bits a colour, so a cell in ink 201 looks like ink 1 and is skipped (`px:153`) [R]. The chip compares the real record, which is better.

**2. `INVERT` in modes 3-6.** Recommendation: `FLIP`. The owner decides; see section 5.

**3. Who uses the colour copy.**

| Part | Use [R] |
|---|---|
| `ATTR()` | none: asks `$81` (`text:909`) |
| Scroll, `CLS`, row clear | write it (`text:364`, `:328`, `:481`) |
| `COPY` | writes it, for whole-cell copies (`gfx:1107`, by `B5_SYNCBOX`, `gfx:209`) |
| `SAVE PICTURE` | none |
| `LOAD PICTURE` | none; it switches modes 1-2 to drawing without the clash (`src/rom/ln_modes.asm:560-592`) |
| Editor | runs in mode 4, which has no copy |
| Readers | `LINE`, `PLOT`, `CIRCLE`, the 32-column cursor, `TXT_CELL` (listed in our answers, section 8h) |

Nothing needs `$5C`.

**4. Paper in `PX_INK`** (`px:88`). It sends three bits. That is right where we would use the rule: modes 1-2 with colours 0-7. We would
not turn it on in modes 3-6, nor for colours above 7 in modes 1-2.

**5. Parameter 15 before commands 7 and 8.** **Not written today.** `LINE` sends 8-14 (`text:1036`), `PLOT` only 0-3 (`px:133`) [R]. Both must
send it every time, as a box may leave any value there. For `LINE` it is one more byte after 14.
Correction to the brief's section 2: LeapNext's boxes write 0 (`gfx:185`) **and 1** (`text:517`, `text:798`). Both are harmless.

**6. `FILL` without the rule.** Right for all six modes. We draw each cell's dots as boxes inside the cell, and only a whole 8 x 8 box sets the
record (`gfx:1761`) [R].

**7. Banks 56-61.** Yes, a program can have data there: `MEMCOPY` banks 312-317 (`src/banks/ln_hw.inc:341`) [R]. We add a manual sentence.

**8. The second picture.** Yes for a drawn one, no for a loaded one; see section 5.

**9. Other code in the BREAK loop.** Only our frame interrupt. It uses `$20-$23` and puts `$27` back (`src/kernel/interrupt/ln_keys.asm:29-64`) [R].
We would test the flag it sets (`VM_HALTED`), not the key.

**10. `CIRCLE`.** The same dots, none twice, by reading `gfx:944-1090` against section 7. The order of the first four differs, which cannot show.
We keep our clamp: centre -2048 to 2559 / 2431, radius 0 to 2047. In modes 1-2 we cut the numbers to a byte first, as Leap does.

**11. The string.** Codes 32 and 126 are right, and bold as a flag. Code 96 is an ordinary letter in our font (a back quote); there is no pound
sign. Code 127 prints as a space, so stopping there is fine. Two points:
- Our print state is not one 13-byte block (`src/include/ln_text.inc`, `TXT_*`) [R]; it has to be put together first.
- Our texts end in a 0 and have no length, so the ROM must count first.

## 3. Trying to break it

### A. FILL can take 10.8 s (serious)
The method goes over all rows between the lowest and the highest waiting row. If the fill has **two ends far apart, each going up and down in
small steps**, every pass crosses the empty rows between them.

The picture: a path one dot wide that zigzags 3 rows high across the screen, band under band, with the seed in the middle band.

| Picture | Passes | Slots | Time [C] |
|---|---|---|---|
| Snake of columns, 512 x 384 (the brief's worst) | 256 | 7.7 M | 0.55 s |
| **Zigzag, 512 x 384** | 12,146 | **151.6 M** | **10.8 s** |
| Zigzag, 256 x 192 | 3,002 | 9.6 M | 0.69 s |
| Zigzag, 512 x 384, **with one "waiting" bit a row** | 12,146 | 3.9 M | 0.28 s |

- My count is a little higher than the brief's on its own picture (7.7 M against 6.5 M), so read these as sizes, not exact figures.
- **Fix:** 384 bits, one a row, set when a row gets a reached dot and cleared when it is spread. Rows without the bit cost no memory access. How that
  fits the chip is for the FPGA session.
- Without the fix the result is still right and BREAK still works. But the owner was told "about half a second", and the lab would work it out in
  one go, so the emulator could stop for a while, longest on a Pi 400 (not tried).

### B. The area height (serious, modes 5-6)
The brief says command 8 reads parameters 12-13 [V]. **The lab's code does not:** `point()` uses the whole window
(`core/scld2.js:760`); only `line()` uses the area (`:738`) [R].

LeapNext's scroll writes 1 to parameter 13 (`text:373`) [R]. With 0 in parameter 12 that is a height of 256. If commands 8 and 14 begin to obey it, then
in modes 5-6, after the screen has scrolled, `PLOT` and `CIRCLE` draw nothing below line 255. **Today's ROM on the new chip would fail too.**

Best: leave command 8 as it is, and give command 14 the whole window. Otherwise `CIRCLE` must send ten bytes, not the brief's six.

### C. Smaller points
| Point | Finding |
|---|---|
| `OVER` without the rule "is what `B5_WXOR` does today" | Not with `BRIGHT 1`: the letter command also brightens the cell's paper and records it (`gfx:714`, `core/scld2.js:687`) [R]. The brief's version keeps the paper, and is better |
| Outline, corners off the screen | We cut the box first (`gfx:386`), which would draw a false edge. `FRAME` must send the uncut box, limited to one dot outside the screen; a width above 32,767 counts as negative. About 25 B [E] |
| `BLOCK` | must still send the cut box, or whole-cell boxes stop setting records |
| "Modes 1-2: parameter 15 = 2" | only with colours 0-7. With `INK 201` we use 0, or 4 for `OVER` |
| `FILL`, one pass each way (weak place 3) | holds: 3,000 random pictures, 128 x 16, all equal to a plain fill [C] |
| Flip bit | right, also for the same picture. Nothing in LeapNext reads `$52` except bit 7 |
| `$40` = 3 | LeapNext does not read it [R]. Setting it in the last lab part is cleaner [G] |
| Bits left in parameter 15 (weak place 2) | a BASIC program can write any value with `REG`. LeapNext sets it before every box, so only lines and points of an old ROM could be affected, and only if a program does this |

Not checked: program words, cell counts, the engine's real speed, and a stop in the lab together with a save or a DMA.

## 4. ROM bytes

Free now, step 9b in review [R, build image]: bank 0 1,590 (floor 1,500); bank 3 285; bank 4 900; bank 5 1,634.

| Part | Brief: out | Checked [R, symbols] | Brief: new | My estimate of new code |
|---|---|---|---|---|
| Lines, points | about 950, bank 4 | 952. Right | 16 | 20-30 |
| Boxes, `INVERT` | about 900, bank 5 | 899, and about 320 more: `FRAME`'s four boxes 169, `B5_CMD10` 78, `COPY`'s copy upkeep about 75 | 20 | 60-80 |
| `FILL` | 1,773 + 38 | right | 85 | 115-135 |
| `CIRCLE` | about 400 | 399. Right | 44 | 45-60 |
| String | about 200; 860 in slot 0 | 216 (`B5_PRINT` and its letter routine); slot 0 only if every letter uses the chip's font | 47 | 110-130 for each print path |
| Flip pending | about 40 | about 50 | 10 | 10 |

- **The brief's new-code figures count only the port writes.** LeapNext also has to choose parameter 15, limit coordinates, set colours and count text.
- **Net [E]:** about 900 B in bank 4 and 3,000 B in bank 5, and 768 B of RAM. The gain is real.
- **The 768 B go only when lines, points, boxes, `FILL`, `CIRCLE` and `COPY` have all changed.** If colours above 7 and loaded pictures stay without
  the rule, that is no obstacle: those paths only write the copy.
- Bank 3, the compiler, gains nothing.

## 5. For the owner

### INVERT in modes 3-6
| | Today | `FLIP` |
|---|---|---|
| Over text | background becomes the present `INK`; letters become the background colour | each cell swaps its own two colours |
| Twice | the shapes come back, but **all in the present `INK`** | the picture comes back, colours too |
| On an empty area | a box in the present `INK` | a box in the ink the area was cleared with. **If ink and paper were the same at `CLS`, nothing shows** |
| A third colour in a cell | lost | lost |

- **What is promised:** `docs/MANUAL_NOTES.md` says nothing about `INVERT`. The design note only says "`BLOCK` with `OVER 1`" (`docs/parts/P3.5.md:87`). A comment in the
  code (`gfx:711-713`) and the test `t2:p35-wide` say that twice gives the picture back, but the test only tries it on an empty screen.
- **Recommendation: `FLIP`.** It does what the word says. **Nothing is lost:** `OVER 1 : BLOCK` still gives today's result.
- Modes 1-2 with colours 0-7 stay as they are, as in Leap. I would use `FLIP` for colours above 7 there too.
- One test has to change with it.

### The colour rule in modes 1-2 (the brief's choice D)
LeapNext draws without the rule in two cases today, both until the next `MODE`:

| Case | With the rule | Recommendation |
|---|---|---|
| After `PICTURE` or `FLIP` moves drawing to the other picture (`src/banks/ln_motion.inc:355`) | both pictures behave alike, and `PRINT` is faster (it now costs about 1.85 times as much, `docs/parts/P7.1.md:204`) | **use the rule** |
| After `LOAD ... PICTURE` | a line across a 256-colour picture turns every 8 x 8 cell it crosses into two colours | **no rule, as today** |

### The other choices
| Choice | Recommendation |
|---|---|
| A. A long `FILL` shows nothing until it paints | yes, **once change 1 is made**; then about half a second is right for the worst pictures tried |
| B. After BREAK the painted part stays | yes, as today |
| E. `FILL` overwrites video banks 56-61 | yes, with a manual sentence |

### What a LeapNext user would notice
| Change | Where |
|---|---|
| `FILL` in a few frames instead of seconds; BREAK stops it at once | all modes |
| A fill stops at any other colour (already decided) | modes 3-6 |
| Lines, boxes and circles much faster, almost always the same picture | modes 1-2 |
| `INVERT` keeps each letter's colour, if chosen | modes 3-6 |
| The second picture follows the colour rule, if chosen | modes 1-2 |
| 32K more memory for programs | all |

Nothing changes until the simulator, the Pi 400 and the FPGA all have the commands. None of it has been tried on a Pi 400 or on the board.

## 6. Answers to send back
1. Add the waiting bit for each row, or show another way to bound the zigzag picture. Please put that picture in the tests.
2. Leave command 8 without an area; give command 14 the whole window.
3. `INVERT`, and the two cases of choice D, wait for our owner.
4. Correct sections 2 (we write 0 and 1), 4.4 and 4.5 (colours above 7), and 13 (new code).
5. All other items of section 14: agreed as above.
