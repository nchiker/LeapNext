# Board test programs

Short LeapNext BASIC programs to run on the FPGA board. All were run in the headless simulator (current
`out/build` ROM, 2026-12-27). **None has been run on a Pi 400.** Which board features are in the flash comes from
Hardware-IDE `docs/LEAPNEXT_CHANGES.md` and the FPGA session's news of 2026-12-27.

## Board results, 2026-12-27

### Test build

Reported by the FPGA session, not checked here: debug build at 8x, banks `0bef19cbe013`.

| Program | Result |
|---|---|
| SPR5 | pass |
| SPR6 | pass on the second run (the first returned zeros, probably typed keys out of step; not confirmed) |
| WINDOWS | all 5 stops match |
| KEYS | pass, with keys sent by the PC, not the real keyboard |
| VIDMEM | all pass |
| TWOFILES | passes, unchanged |
| RAMDISK | passes, including the copy to `c:` |
| HIT | passes (`bad` = 0; the printed lines were not read back) |

SPR, WINDOWS, KEYS, VIDMEM and RAMDISK were typed in lowercased, without the REM lines and with added markers, not loaded as
the files here. Pictures were read from video memory; the monitor was not seen.

Since then a release build with `$84` (change row 43) and `m:` (row 42) is in the board's flash, with the matching
`STORAGE.BIN` and LeapNext banks on the card. The public download of the board build has neither.

### Release build

As the owner reported it to the FPGA session, not checked here: "all passed", no per-item remarks. The build was not read
back during the run; card banks from commit `eb63508` (HOME/EXROM not re-checked that day). The program was `c:checkln`,
not the files in this folder: top speed 8x; mode 4 printing and scrolling at 8x; sprites in modes 6 and 5, including
how they look; `$84` (10 cases) and moving sprites while it is asked; scrolling windows; RAM disk `m:` at 1x; sound and
`PLAY`; new keys with Shift on the USB keyboard.

Not tried: card out and in; power-cycle, each ROM set, Setup-page saving, tape and cartridge menus; saving and loading
a LeapNext program on `m:`.

## Loading

Copy the `.BAS` files to the card's `FILES` folder. Over USB, with the board on its boot menu (S1 held 2 s), run
from Hardware-IDE: `node tools/fpga-send.mjs <path>/*.BAS` (`fpga/SEND.md`). In LeapNext, on an empty line:

    NEW
    LOAD "c:SPR5"
    RUN

(with the name of the program).

- Type `NEW` before loading: an earlier program is recovered, even after a reload.
- After `LOADED`, press a key before typing `RUN`: the key wait swallows the first key.

Typing a program in also works. "Press a key" means SPACE; after the last screen
press it once more to return to the editor. CAPS SHIFT + SPACE stops a program.

## HIT.BAS: sprite overlap, question $84

No keys. PASS: ten lines with `got` equal to `want`, then `ALL PASS`. The cases are overlapping, the same swapped, one
shared dot, edge to edge, apart, boxes overlapping but dots not, dots meeting, a flipped sprite, hidden, shown again.

Board: passed on a debug build (the release build was checked with `c:checkln`, see above). Needs a build with `$84` (change row 43). Without it every `HIT` is 0, so the six "want 1" lines fail:
`FAILURES: 6` (seen in the simulator with `$84` made to refuse).

## SPR5.BAS, SPR6.BAS: sprites in modes 5 and 6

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
`HIT` is not used here (see HIT.BAS).

## VIDMEM.BAS: MEMCOPY to video banks 256-319

No keys until the end; tests 4 and 5 read the bands back, so they take a few seconds. PASS: lines 1-5 each end `ok`, then `ALL PASS`, and **two** red bands across the whole
width below the text, the same height (10 lines each), 10 lines apart.

Board: needs the build and card set with DMA to video (change row 38). An older board gives run-time error 15 (from the change list, not seen).

## WINDOWS.BAS: windows with scrolling

Press a key at each stop. "Blue" and "red" are the two windows.

| Stop | PASS |
|---|---|
| 1 | blue: `line 5` to `line 10`; red: `abcdefgh`, `ABCDEFGH` at the top, `bottom` on its last row; "row 12 outside both windows" below |
| 2 | blue: two empty rows, then `line 5` to `line 8`; red text moved 3 cells right |
| 3 | blue: `line 6`, `line 7`, `line 8` at the top, rest empty; red: `cdefgh`, `CDEFGH`, and `ttom` on the last row |
| 4 | `scroll 18` to `scroll 30` below the windows; above and beside them only `sc` left of blue (the rest went under the windows: correct); both windows unchanged; `frames =` a number |
| 5 | mode 6: one green window with an empty top row, then `row 4` to `row 7`; `row 47` at the bottom left |

Board: the frame count at stop 4 was 20 in the simulator; note the board's number (not a pass/fail). Bitstreams
without the faster window scroll (change row 32) are about twice the simulator's count with windows open (bench figure, not seen on the board) but give the same picture.

## KEYS.BAS: new keys, registers $20-$23

Needs the USB keyboard. **Part 1:** for each prompt (KEY 0-27) hold that key until `ok`, then let go. Order: Left,
Right, Up, Down, F1-F5, EDIT, Backspace, Caps Lock, Page Up, Page Down, Windows key, left Alt, right Alt, right Ctrl,
`- = [ ] \ ; " , . /` (for `"` press the quote key). SPACE skips a key that does nothing. PASS: `PART 1 PASS`.
Press SPACE. **Part 2:** press each key named once: the four arrows, F1-F5, EDIT, then Shift with Left, Right, Up,
Down, Backspace, EDIT and F1. PASS: `PART 2 PASS` (codes 1-4 and 17-29).

Board: a matrix keyboard has none of these keys. Where EDIT is on the USB keyboard is as Hardware-IDE maps it (not
checked here). Caps Lock may stay on afterwards; press it again. The simulator run set the key registers directly, so
this file has not been run with the real
keyboard (see the release build results above).

## TWOFILES.BAS: several files open for writing on c:

No keys. PASS: three "writer open" lines, five `... lines, 0 wrong ok` lines, then `ALL PASS`. It leaves
`TWOA.TXT`, `TWOB.TXT`, `TWOC.TXT` on the card.

Board: needs the `STORAGE.BIN` of 2026-12-25 or later (change row 24). With an older one the second open fails with
an error after `first writer open` (from the change list, not seen).

## RAMDISK.BAS: the RAM disk m:

Needs a bitstream with the RAM disk **and** its new `STORAGE.BIN` (change row 42). No keys. PASS: `RAMDISK 64 made`; three
`50 lines, 0 wrong ok` lines; a listing with `A.TXT` and `C.TXT` (191 bytes each) and no `B.TXT`;
`m: removed`; `ALL PASS`. It removes any RAM disk you already had.

Board: the listing is not sorted, and the free-bytes figure (65154 in the simulator) may differ.
