# FONT: design review (Opus), of font.md rev 1

2026-12-24. Read in the source of branch `font` (`ab9f637` + the note). Nothing built, run or measured.
Marks: **[S]** read in source, **[D]** document, **[E]** my estimate.

## Verdict: APPROVE WITH CHANGES
The design is sound. The copy at `$E800`, the wide path instead of a slot-0 change, and the reset rules all hold against the source. No blocker. Changes 1-6 are required, 7 is recommended.

## What I checked, and holds
| Point | Finding |
|---|---|
| Print paths | `TXT_PVEC` is called at five places: `VM_PRINT_COMMON`, the two `INPUT` echoes and `VM_INPUT_BACK` (`exrom_v2_vm_core.asm`), and `FW_PRINTLN` (`ln_modes.asm`) [S]. Behind it are only `TXT_RUN`, `B5_PRINT` and `UW_PRINT`. Bank 5 calls `TXT_GLYPH` in exactly the last two. The other callers are bank 4's editor, status row and messages: ROM font, as wanted |
| Section 11, question 1: is `B4_CELLS` + `VM_SETX` enough? | **Yes.** They are the only writers of `TXT_PVEC` [S]. `V2_RESET_DISPLAY` -> `B4_SETMODE` -> `B4_CELLS` runs before every edit. `B4_ED_LEAVE` then calls `B4_MODE`, which does not touch the vector but clears `UW_OPEN` and `MOT_WIDE`, so at a run's start the font is the only reason to be wide. `PROGRAM FULL` (`.reenter`) skips the reset, harmless. A wrong vector could only print in the ROM font, never crash |
| Section 11, question 2: same picture? | **Yes, by reading.** Same command 10. Flags: the same `attr >> 4 and $0C`, OVER x 2. Colours: `CURRENT_INK/PAPER` and `TXT_INK8/PAPER8` are always set together (`OP_INK_X`, `OP_PAPER_X`, `B4_CELLS` with `V2_RESET_DISPLAY`, the window load), and INVERSE swaps once in each path. Wrap, off-screen and scroll rules match. P13.D 2b already runs this path in modes 1-2 with a window open. Test 2 stays the proof |
| `$E800-$EAFF` free | Yes on this branch. The ASSERT in `ln_ram.inc` pins the end of the string temporaries to `$E800`; the longest write (255 characters and the NUL, `OP_PRINT_STR`) ends at `$E7FF`. **Not free on `main`, `store-wait`, `files-now` or `windows`** (`ATTR_ADDR EQU $E800`) |
| Boot, Reset | `MEM_COLD_INIT` zeroes `$E000-$F4A7` every time. There is no warm path that skips it: "warm start" takes back source banks only, after the clear |
| NEW, RUN, LOAD, windows, modes | No writer of the buffer or of `$EBE9`. `HW_RESET` has two callers, cold start and `NEW`, and A is 0 where the note wants the store |
| Paging | `MAP_STOCK3`, `LDIR`, `VIEW_RESHOW` is right: `USR`'s pair, both in slot 0, both already exported to the banks. Target and stack are in slot 7. `WIN_RESHOW` puts back the pool pair and the running code bank, and marks the shadows, so a lazily mapped array pair is mapped again on its next use |
| Address range | `$4000-$9D00` is exact: 40192 + 768 = 40960. `VM_POP_ADDR` gives error 15 at 65536 up; -1 is the pattern 65535, so also 15 |
| `B5_GLYPH` | Arithmetic right (`$1D00 x 8 = $E800`); C is free at both sites; DE kept |
| Opcode 129, token 103 | Both free on all local branches and scratch trees. 129 reaches `OP_COPY_PIC` as A = 9. `add a,a` on the token is safe to 127 |

## Required changes
1. **The cell must be a named cluster from the first build.** `$EB00-$F0FF` less the clusters is filled with `$A5` by the T3 canary (`t3.mjs deadGaps`). An unnamed `TXT_FONT` at `$EBE9` then reads as "font on", and T3 cases can print from an empty buffer. Simplest: make it `RAM_UW + 4` and `RAM_UW_SIZE` 5, with no edit to `CLUSTERS`. (`$E800-$EAFF` is not in the canary's gaps at all, so it needs no entry there.)
2. **Claim the buffer by name.** `RAM_FONT EQU $E800` and `RAM_FONT_SIZE EQU 768` in `ln_ram.inc`, replacing the "is free" comment. ASSERT that it starts at `RAM_STRTMP + RAM_STRTMP_SIZE`, ends at `RAM_ACACHE`, and that `RAM_FONT = $1D00 * 8`. Change `tools/census-planned.json` (still "attribute copy"), `docs/CENSUS.md`, the PLAN 1.4 row and `t2:p42-layout`'s keep-clear row, or the next part will take the space.
3. **The registry tests will fail; list them as certain, not "if".** `t2:p23-registry`: 129 rows, token limit 102 (two places) and `BUILT_LATER`. `t2:p21-layout`: its name list has no `OP_FONT` or `OPC_FONT`. `t1:p62b-id-sites` may need its census renewed, as in P12.7.
4. **Settle token 103 with `CAT`.** If `CAT` is added as a shortcut for `FILES`, `make-names` and `p23-registry` both refuse two rows with one token, so its builder may reach for 103 too. Proposed: `FONT` = 103; `CAT` is a second name row with `FILES`'s token 86 and a named exception in those two checks (no table word, no opcode). Whichever merges second redoes the row counts.
5. **The bank routine's order.** Test the range *before* `MAP_STOCK3`, so an error never leaves stock RAM mapped. Copy, `VIEW_RESHOW`, then set the cell to 1, then `or a`: `VIEW_RESHOW` does not promise the carry, and a set carry would read as error 15.
6. **Correct three statements.** (a) `VM_PRINT_WIDE` is already in `write_v2_crossbank.py`: nothing to add. (b) T5 will not be all "no change": only the narrow path is untouched; wide rows (modes 3-6, windows, INK above 7) gain about 35 T a letter, and each `INK`, `PAPER`, `MODE` or motion word about 17 T in `VM_SETX` [E]. Measure and record both. (c) `RANGES.tok` is applied only to unbuilt rows; the real limits are `p23-registry`, the `cp` and the table ASSERT.

## Recommended
7. **Put it all in bank 5, with no new entry address.** Make FONT function 10 of `B5_E_HW` (today "10 up is not a function"): `OP_FONT` is `ld b,1 / call GFX5_ARGS / ld a,10`, the far call, `jp c,VM_ERR_RANGE / call VM_SETX / jp (iy)`, about 19 B plus 5 B of dispatch. The copy, `B5_GLYPH` and the `NEW` reset are then in one bank with 3,647 B free, and bank 4 keeps only its vector choice.
8. **Edit without moving code**, which avoids most watched-address pads:
   - bank 4: the last 7 bytes of `B4_CELLS` become `jp B4_PVEC` and 4 pad bytes; `B4_PVEC` (about 16 B) goes after the existing code;
   - bank 5: in `B5_HW_RESET`, `call B5_HW_EXIT` becomes `call B5_FONT_OFF` (`ld (TXT_FONT),a / jp B5_HW_EXIT`); this and `B5_GLYPH` go after the last include.
   - `VM_SETX` (+4 B), `STMT_TABLE` (+2 B) and the name row (+6 B) still move code in HOME, bank 3 and bank 2.

## Budgets
All fit. HOME: about 28 B of the 274 B above its 704 floor (978 free [D STATUS]). Bank 3: 2 B of 547 (floor 150). Bank 2: 6 B of 2,572. Bank 4: about 20 B of 1,751. Bank 5: about 90 B of 3,647. Slot 0: nothing. On `main` it would not fit comfortably: HOME has 8 B above the floor and bank 5 has 268 B.

## Speed
From the listing, a wide letter is now about 850-900 T against about 420-450 T narrow: **about 2 times**, not 2.4 (that figure included the colour copy P13.D removed) [E]. Each `PRINT` adds one far call. `B5_GLYPH`'s lookup including its test is about the ROM's own cost, not cheaper. A full screen of 768 letters costs about 0.1 s more at 3.5 MHz, and less at higher speeds. That does not justify a second letter loop now.

## Is there a simpler design?
No better one found.
- Reading the letters at the user's address would need slots 2-4 switched for every letter.
- Patching the narrow path needs slot-0 bytes that are not there (its `LOW_FONT` table holds absolute addresses), and would slow every ordinary `PRINT`.
- Dropping the cell and keeping a ROM copy in the buffer loses codes 96 and 127 and makes all text wide.

## Reserved word
Cost is small: 6 B + 2 B, and old programs with a variable, array or `PROC` named exactly `font` stop compiling (`fontsize` is safe). `examples/` has none. State it in the release notes, as for `window`.

## Tests to add to section 7
- `font-keeps`: also after a trapped error (`WHEN ERROR`), BREAK, and closing a window in mode 2.
- `font-range`: `-1`, 61824 and 65280 also give 15; a trapped error 15 leaves the font *and* the window slots as they were.
- **New, paging:** `FONT` inside a loop that reads and writes a large array, in a program long enough to run from a second code bank, with a `PLAY` tune on. Results, slots 2-4 and the shadows are right afterwards.
- `font-same`: compare the cell records as well as the pixels.
- `p13d-no-copy`: keep it as it is (no FONT in its program); it now proves that nothing else touches the buffer.

## Manual
Add two lines: `FILES` also uses the font, so with bad bytes at the address type `FONT 0`; and the font's space should be blank, because DELETE in `INPUT` prints it. Say "about half as fast in modes 1 and 2" once measured.

## Owner questions
| | Answer |
|---|---|
| Q1 keep across RUN and the editor | **Yes.** Resetting at the editor would make a typed `FONT` useless. `NEW` turning it off is right, though it differs from user characters, which `NEW` keeps [S]: say so in the manual |
| Q2 a copy | **Yes.** It is safe from later writes and needs no paging per letter |
| Q3 slower text in modes 1-2 | **Accept, and do not plan stage 3.** Measure in stage 1; reopen only if it is clearly worse than 2 times or the owner sees it |
| Q4 wait for `drawing` | **Yes, stay on `drawing`.** The buffer and the room exist only there, and merging `font` brings `drawing` with it. STATUS says that merge waits for the board; whether it still does is the owner's call |
