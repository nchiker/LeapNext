# Look-ahead: LeapNext steps 10 to 13

Opus, 2026-12-22, at the owner's request. Reading only: nothing was built, run or changed. Marks: [R] read in source,
[D] taken from a document, [E] estimate, [G] judgement. The FPGA session's three helps are in
`docs/FPGA_SCLD_HELPS_ANSWERS.md`.

## 1. Room

| Place | After 9a [D] | After 9b [E] | 10 PLAY [E] | 11 session, warm start [E] | 12 windows [E] |
|---|---|---|---|---|---|
| Bank 3 (compiler) | 316 | 235-273 | 40-50 | 0 | 80-100 |
| Bank 0 (manager; floor 1,500) | 2,238 | about 1,740 | 0 | 50-200 | 0 |
| Bank 1 | 6,696 | 6,696 | 350-450 (or bank 5) | 0 | 0 |
| Bank 2 (line store) | 5,561 | about 4,940 | 0 | 200-400 | 0 |
| Bank 4 (text) | 900 | 900 | 0 | 0 | 200-300 |
| Bank 5 (graphics, sound) | 1,634 | 1,634 | (or here) | 0 | 100-200 |
| Bank 6 (files) | 1,694 | 1,694 | 0 | 600-1,000 | 0 |
| HOME below the shim | 775 | about 755 | 10-20 | 20-60 | 10-20 |

- "After 9b" comes from `P12.5b.md` section 6 and a mid-build image (bank 3 was 873 after its size picks, before 9b's
  code) [R]. **Measure again when 9b closes.**
- **Bank 3:** PLAY fits. PLAY and windows together leave about 85-150 B, under the 150 B line of `P12.5b.md`, so
  windows would probably need its size pick 6 first (447 B) [E].
- **Bank 0 is the tight one for step 11:** only about 240 B above its floor. Keep the chain check in bank 2, and only
  "these banks are taken" in bank 0 [G].

## 2. Step 10: PLAY (P12.4, level C)

**State.** The word is reserved and gives "not yet" (`src/rom/exrom_v2_compiler.asm:4680`) [R]. Leap has no `PLAY` and
Hardware-IDE has only `*sound`, so there is no format to match [R]. The next free opcode is 126 [R].

**Proposed format [G]:** `PLAY a$ [, b$ [, c$]]`, one string a voice, in the style of the Spectrum 128.

| In the string | Meaning |
|---|---|
| `c d e f g a b`, `C D E F G A B` | a note; capitals are one octave higher |
| `#` or `$` before a note | sharp, flat |
| `&` | rest |
| `O0`-`O8` | octave (start: 4) |
| `1`-`9` | length from here on: 1 sixteenth, 3 eighth, 5 quarter, 7 half, 9 whole; 2, 4, 6, 8 dotted |
| `5_7` | tie: the two lengths added |
| `T60`-`T240` | tempo, first string only (start: 120) |
| `V0`-`V15` | volume (start: 15) |
| `( )` | play the part twice |
| `N` | separates two numbers |
| space | ignored |

Left out at first: triplets (10-12), envelope (`W X U`), noise (`M`), MIDI. A letter not in the table is a run-time
error; it is not skipped.

**Behaviour [G].** The program waits until the tune ends; BREAK stops it at once and silences the three voices.

**Risks**
- **Timing.** Time is counted in frames of 1/60 s. At tempo 120 a sixteenth is 7.5 frames, so the player must carry the
  half frame, or the voices drift apart.
- **HOME's wait routine is hidden** while a command bank is in `$2000-$3FFF`; the player needs its own, as the start
  chime has (`B0_CHIME`) [R].
- **Three strings, not six.** There are four string temporaries of 256 B [R]. Three voices fit; six would not.
- **Playing in the background** needs interrupt time and slot-0 bytes, and slot 0 is almost full [D P12.3]. It would be
  a separate, larger part.

**Prerequisites:** none beyond 9b. It is the easiest of the three steps.

## 3. Step 11: session file and warm start (P6.6, level F)

These are two features. Build them as two parts, **warm start first**: it is smaller, and the more useful one [G].

**Warm start (the program survives Reset)**
- The program sits in added RAM, which Reset keeps in the simulator [R]. The start clears only the cells that say where it is.
- Each program block has two spare bytes for a signature (`docs/parts/P6.1.md:37`) [D]. The start looks through the
  banks for it, then checks the whole chain: links, line counts, lengths. Any fault means an empty program.
- The memory manager must mark those banks as taken before anything else claims one [D PLAN 1.9].
- `NEW` must remove the signature, or the old program comes back.
- Variables are not kept.

**Session file (`NAME.LNS`)**
- The program text, then the variables and arrays, then a layout number [D PLAN 4].
- **Put the text first, readable on its own [G].** Then a file from another LeapNext version still gives the program,
  and only the variables are refused.
- The image must include 9b's new cells (string heap, `RAM_GEN`) and the variables' names. So the format is fixed only
  after 9b closes.

**Risks**
- **Start time:** 82.26 of 90 frames used [D]. The search should cost under 2 [E].
- **On the FPGA,** power-on RAM is noise, and it is not known whether its reset keeps the RAM. Ask the FPGA session.
- **Carried items:** a restored session must not leave file handle 3 open; the waiting P8 L1 fix is in this step's scope [D].

**Prerequisites:** 9b closed; an Opus plan review of the format and of what Reset keeps [D PLAN 5.3].

**A help that needs no new hardware [G].** The start clears 24,576 bytes twice with `LDIR`
(`src/kernel/graphics/ln_scr.asm`, `WIN_BOOT`) [R]: about 17 of the 82 frames [E]. The DMA chip the machine already
has would take under one [E]. The machine would start about 0.3 s sooner, and step 11 would have ample room. The test
harness watches exactly this fill, so it changes too. Not tried, also not on a Pi 400.

## 4. Step 12: windows (P12.7, level C, "only if room")

- The chip already has windows 2 to 7 with their own scrolling and clearing [R]. LeapNext draws everything in window 0.
- `WINDOW` is not a reserved word; adding one is the owner's decision [D P2.3].
- **Risks:** the editor, `LIST`, error messages and the status row all assume the whole screen, so every exit must close
  the windows. The chip does not let window 0 graphics draw inside an open window. Bank 4 has 900 B.
- **Least value for its cost [G].** `PRINT AT` with `BLOCK` does much of it. Decide after step 11's measured sizes.

## 5. Step 13: final checks and release (P11.1, P11.2, P12.8)

| Needed | State |
|---|---|
| Manual | not written; sentences are collected in `docs/MANUAL_NOTES.md` [D]. The largest piece of work here [G] |
| Pi 400 run | nothing from P6 on has been tried on a Pi 400 [D] |
| Owner's typed test (T6) | owed for steps 2-9a, and later steps add to it [D]. A session after step 10 would keep it short [G] |
| ROM files in Hardware-IDE refreshed (H1) | needed before the typed test |
| Final speed check | on the release build only |
| PLAN text edits waiting | `docs/PLAN_EDITS_PROPOSED.md` |

**FILL in the release [G]:** keep LeapNext's own. The board gets the chip's `FILL` last (F-192), and every feature must
work on all three forms of the machine.

## 6. Order

1. Close 9b and measure every bank.
2. Step 10, `PLAY`.
3. DMA clearing at start, if the owner picks it.
4. Step 11a, warm start.
5. Step 11b, session file.
6. Step 12, only if the owner wants it and the sizes allow.
7. Step 13.

This is PLAN's order, with step 11 split.

## 7. Decisions for the owner

| # | Question | Recommendation |
|---|---|---|
| 1 | What should a `PLAY` string look like? | the table in section 2 |
| 2 | Should the program wait while a tune plays? | wait; background playing only as a later part |
| 3 | What should happen to the program after Reset? | it comes back by itself, with one line saying so; `NEW` removes it |
| 4 | What should a session file from another version do? | load the program, refuse the variables, and say so |
| 5 | Are windows wanted, and under which word? | decide after step 11 |
| 6 | Should the start use the DMA chip for clearing? | yes, before step 11 |
