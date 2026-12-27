# Board test programs

Short LeapNext BASIC programs to run on the FPGA board. All were run in the headless simulator (current
`out/build` ROM, 2026-12-27). **None of them has been run on the board or a Pi 400.** Which board features are in
the flash comes from Hardware-IDE `docs/LEAPNEXT_CHANGES.md` and the FPGA session's news of 2026-12-27.

## Loading

Copy the `.BAS` files to the card's `FILES` folder. Over USB, with the board on its boot menu (S1 held 2 s), run
from Hardware-IDE: `node tools/fpga-send.mjs <path>/*.BAS` (`fpga/SEND.md`). In LeapNext, on an empty line:

    LOAD "c:SPR5"
    RUN

(with the name of the program). Typing a program in also works. "Press a key" means SPACE; after the last screen
press it once more to return to the editor. CAPS SHIFT + SPACE stops a program.

## SPR5.BAS, SPR6.BAS: sprites in modes 5 and 6 (not tried on the board)

Both look the same. **Screen 1**, white paper, PASS if:
- line 2 reads `TOUCH(5)=1 TOUCH(0)=0`;
- four red L shapes with a small blue dot, labelled flip 0-3: corner of the L top left (dot bottom right), top right
  (dot bottom left), bottom left (dot top right), bottom right (dot top left);
- a fifth L on a green box, with green showing through its empty parts;
- a red square covering the upper left part of a blue square;
- half a red square at the right edge and half at the left edge;
- exactly **16** red squares in the row (17 are asked for; the 17th, rightmost, must not show);
- near the bottom only the top half of one blue square, and no second one.

Press a key. **Screen 2:** a red L crosses from left to right smoothly, then "crossed"; four red squares bounce for
some seconds (under 20 in the simulator) without leaving the screen or leaving trails, then `BOUNCE OK` (it checks only the array numbers; the picture decides). Press a key. **Screen 3:** the L
disappears; the squares stay.

Board: flicker, tearing or a missing sprite is a fail. `TOUCH` counts dots as the display shows them there.
`HIT` is not used (it answers 0 on the board).

## VIDMEM.BAS: MEMCOPY to video banks 256-319 (in flash, not tried)

No keys until the end; tests 4 and 5 read the bands back, so they take a few seconds. PASS: lines 1-5 each end `ok`, then `ALL PASS`, and **two** red bands across the whole
width below the text, the same height (10 lines each), 10 lines apart.

Board: needs the build and card set with DMA to video (change row 38). An older board gives run-time error 15 (from the change list, not seen).

## WINDOWS.BAS: windows with scrolling (windows work on the board; the faster scroll is not tried)

Press a key at each stop. "Blue" and "red" are the two windows.

| Stop | PASS |
|---|---|
| 1 | blue: `line 5` to `line 10`; red: `abcdefgh`, `ABCDEFGH` at the top, `bottom` on its last row; "row 12 outside both windows" below |
| 2 | blue: two empty rows, then `line 5` to `line 8`; red text moved 3 cells right |
| 3 | blue: `line 6`, `line 7`, `line 8` at the top, rest empty; red: `cdefgh`, `CDEFGH`, and `ttom` on the last row |
| 4 | `scroll 18` to `scroll 30` below the windows; above and beside them only `sc` left of blue (the rest went under the windows: correct); both windows unchanged; `frames =` a number |
| 5 | (not tried on the board) mode 6: one green window with an empty top row, then `row 4` to `row 7`; `row 47` at the bottom left |

Board: the frame count at stop 4 was 20 in the simulator; note the board's number (not a pass/fail). Bitstreams
without the faster window scroll (change row 32) are about twice the simulator's count with windows open (bench figure, not seen on the board) but give the same picture.

## KEYS.BAS: new keys, registers $20-$23 (not tried)

Needs the USB keyboard. **Part 1:** for each prompt (KEY 0-27) hold that key until `ok`, then let go. Order: Left,
Right, Up, Down, F1-F5, EDIT, Backspace, Caps Lock, Page Up, Page Down, Windows key, left Alt, right Alt, right Ctrl,
`- = [ ] \ ; " , . /` (for `"` press the quote key). SPACE skips a key that does nothing. PASS: `PART 1 PASS`.
Press SPACE. **Part 2:** press each key named once: the four arrows, F1-F5, EDIT, then Shift with Left, Right, Up,
Down, Backspace, EDIT and F1. PASS: `PART 2 PASS` (codes 1-4 and 17-29).

Board: a matrix keyboard has none of these keys. Where EDIT is on the USB keyboard is as Hardware-IDE maps it (not
checked here). Caps Lock may stay on afterwards; press it again. The simulator run set the key registers directly, so
the USB mapping itself is what the board run tests.

## TWOFILES.BAS: several files open for writing on c: (in flash, not tried)

No keys. PASS: three "writer open" lines, five `... lines, 0 wrong ok` lines, then `ALL PASS`. It leaves
`TWOA.TXT`, `TWOB.TXT`, `TWOC.TXT` on the card.

Board: needs the `STORAGE.BIN` of 2026-12-25 or later (change row 24). With an older one the second open fails with
an error after `first writer open` (from the change list, not seen).

## RAMDISK.BAS: the RAM disk m: -- **only after the next board write**

Needs the next bitstream **and** a new `STORAGE.BIN` (change row 42). No keys. PASS: `RAMDISK 64 made`; three
`50 lines, 0 wrong ok` lines; a listing with `A.TXT` and `C.TXT` (191 bytes each) and no `B.TXT`;
`m: removed`; `ALL PASS`. It removes any RAM disk you already had.

Board: the listing is not sorted, and the free-bytes figure (65154 in the simulator) may differ.
