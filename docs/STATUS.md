# LeapNext status (2026-12-27)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 12, P12.7 user windows**, closed 2026-12-24: branch `windows` (`880dbc0`..`a6b00b0`), merged with main in `5863c05`, `42c7869` (a census renewal), build `e041676ca8f1`, `ref-p127`. Opus design and code review |
| In progress | Step 13 (final speed check, Pi 400 run, release), not started |
| Two programs (2027-01-01) | LeapNext and LeapNext-C each keep their own program across `MENU` and Reset (`docs/parts/two-programs.md`). Opus design and code review, findings applied. Full run 2,412 pass, 0 fail, 52 skip; banks `8a8a15ce9420...` (build id still `14803f4ff345`: it hashes HOME only). Committed (`f695c51`) and pushed. ROM and FPGA download published from Hardware-IDE (`9307dad`), LeapNext-IDE re-pinned (`2faa6c7`, local), card written over USB (2027-01-01: `ROMS/LEAPNEXT`, `ROMS/APPS`, `DEMO.APP`, `STARTER.APP`); not yet tried on the board or a Pi 400. Needs LeapNext-C's half (its session, after its P9); `.APP` files need exporting again; LeapNext-IDE's exporter needs the same low-bank hold |
| `MENU` (2026-12-31) | Typed `MENU`, and BREAK on the app list, return to the FPGA board menu (`docs/parts/menu.md`). Opus design and code review, findings fixed. Full run 2,455 pass, 1 fail, 7 skip; the failure was a test's name list, fixed, rerun alone 1 pass. HOME 751 free (floor 704). Committed and pushed (`a8a4646`, footer `ESC: BOARD MENU`); `MENU` and the app list ESC passed the owner's board test (reported, 2026-12-31); on the card; not tried on a Pi 400; `.APP` files from before `MENU` need exporting again |
| App build (2026-12-30) | `.APP` files run from `c:` with no editor (`docs/parts/APP.md`): built and Opus-reviewed, review findings fixed; full run 2026-12-30: 2,440 pass, 0 fail (the 21 app units skipped as unchanged, passed just before); ordinary ROMs unchanged; committed and pushed (`d964a88`), not tried on a board or a Pi 400 |
| Board news (2026-12-27) | Manual brought up to the board state; test programs in `tests/board/`: SPR5/6, WINDOWS, KEYS, VIDMEM, TWOFILES, RAMDISK, HIT reported passing on a debug build (caveats in its README). Release build with `$84` and `m:` in flash: owner's LeapNext check all passed (reported; card out/in, power-cycle, ROM sets, Setup save, tape/cartridge, save/load on `m:` not tried). Public board download still without both. `NEW` and cold start no longer touch the network when no handle is open (`docs/parts/board-1227.md`). New `leapnext-banks.bin` `0bef19cbe013`; full run 2,438 pass, 0 fail; bank 6 1,059 free. Opus review PASS |
| Version | **3.0.0** (owner, 2026-12-24). `main` also has `FILES` running at once on the empty last line (`docs/parts/files-now.md`) |
| Storage wait fix and `CAT` | Merged to `main` 2026-12-25 (`13c0f51`): a `DELETE` or `CLOSE` given up on BREAK or time-out waits for BUSY = 0; `CAT` is a typed shortcut for `FILES` |
| Drawing and `FONT` | **Merged to `main`** 2026-12-25 after the owner's board test (`FONT`, `FILL`, `CIRCLE`, boxes). Build `925600560c4b`, banks SHA-256 `3fc228cb...`: `--all --jobs 3` 2,425 pass, 0 fail, 13 skip; T5 `--part FONT --column Final` 13/13, boot 84.26 frames. Opus design and code reviews (`docs/parts/P13.D_drawing.md`, `docs/parts/font.md`). A set font prints at 926 T a letter against 486 in mode 2. `LOAD ... CODE` is typed only |
| Licence | MIT (`LICENSE`, owner, 2026-12-25). The GitHub repository is public |
| Full run | `925600560c4b` (above). T5 of drawing alone: 13/13, all faster than P12.7 (`docs/SPEED.md`) |
| Size \(free\) | Build `925600560c4b`: HOME below the shim 947 (floor 704), bank 3 544 (floor 150), bank 4 1,749 (largest run 1,601), bank 5 3,658, bank 6 1,064. Bank 0 (floor 1,500), 1 and 2: see the FONT part note and `docs/SPEED.md` |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 or later has been tried on a Pi 400 |
| Typed `RAMDISK` (2026-12-27) | says `RAM DISK nK` / `RAM DISK REMOVED` (`docs/parts/ramdisk-msg.md`), a typed line that leaves the screen blank says `OK`; HOME +126 B, 821 free (floor 704); committed and pushed (`5da8aa8`); owner's typed test on the board passed (reported, 2026-12-28); not tried on a Pi 400. Bank 6 `FW_END - FA_END` is at its 650 budget |

## Start here (next session)
Step 13 (final speed check, Pi 400 run, release), PLAN 5.3. Never touch `~/2068-Leap`; `examples/` stays untracked. Name the model on every subagent call.
Owner's approval (2026-12-24): (used 2026-12-25) once the storage wait fix, `FONT` or drawing passes its tests and is ready to be tested, merge it to `main`, copy the new ROM into Hardware-IDE, and commit and push only those ROM files there. Nothing else in Hardware-IDE. Tell the FPGA session before touching it; if a merge is in progress there, wait and ask.

## Next
1. Step 13 (final speed check, Pi 400 run, release).
- Lead from the FPGA 8x session: one `N` press held 120 ms after ENTER was lost on the board. A rare way to lose a press was found and fixed (night fix G); it does not explain that report well.
- The FPGA session reports (2026-12-24, not checked here): sprites passed on the real board; storage save, list, load, run and delete passed there under LeapNext; the drawing commands (G1-G4) are being built (since built; the owner tried them 2026-12-25).
2. Owner's typed test (T6) **passed** 2026-12-24 on build `e041676ca8f1` (owner's report): old items 1.1 to 2.6, then the short checklist (`docs/T6_CHECKLIST.md`). The optional headless-only section was not run by the owner.
3. FPGA: separate sessions, with meeting points after W1 (LeapNext on the board at 4x), at the storage brief (LeapNext checks it) and after W3 (8x). Source: Hardware-IDE `docs/HANDOFF_FPGA_RUN.md` (read only).
4. The manual is `docs/MANUAL.md`; `MANUAL_NOTES.md` is its source notes (newer facts go to the manual).
5. Owner may pick: the HW-ROM cross-check, the rest of `docs/IMPROVEMENTS.md`.

## Known faults (not fixed)
- `DIMN` is wrong for a size over 32,767 (`DIM a(40000)` gives -25536). Seen at night row 4, in the simulator.
- After BREAK in a `PROC` with a local array of a stored array's name, typed statements show the local one if no `DIM` of that name is outside the `PROC` (night fix F covers only the other case). Seen at night row 4.
- Array elements past subscript 32,767 cannot be reached (error 11), though `DIM` accepts sizes up to 65,535 (older than 11b). `DIMN` of such an array is wrong (`DIM a(40000)` gives -25536).
- Found writing the manual (2026-12-24, simulator; not judged): a key pressed during a run and not read dismisses the last screen at once; after BREAK in a `PROC` whose local array has a stored array's name, typed statements show the local if no `DIM` of that name is outside the `PROC` (night fix F covers the case with one).

## Blockers
- None.

## Owner decisions open
- P13.D, to tell the owner: `FREE()` is now 32,768 more (475,104 with a program on 512K); `INVERT` in modes 1-2 with a colour above 7 or on a loaded picture is now FLIP (Q5); `FILL` stops at open windows (Q3).
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## Owner decisions taken, not yet built
- 2026-12-23: step 11 variables also load after a ROM update (`P6.6.md`).

## For the owner to know
- **Step 12, windows**: `WINDOW n, left, top, width, height`, `WINDOW n`, `WINDOW`, `WINDOW SCROLL`, `WINDOW PAN`; `window` is now a reserved word. A scrolled line costs 55 T more with no window open (`print-scroll` +0.03 point against Leap). HOME has 8 B left above its floor: the next HOME user needs a size review. Not tried on a Pi 400 or the board.
- **Windows on the board** (the FPGA session's note, its bench, reported, not checked here): any open window makes a mode 4 main-screen scroll about 3.4 times slower; its step R5 is not on the board. Until R5 the board draws the main screen over open windows (P12.7 note section 1).
- **Night 2026-12-24**: `MOVE s(,) [, n]` moves many sprites from one array. The review also found an older fault, now fixed: a `PAUSE 1` loop of `MOVE n`, `SPRITE`, `SHOW` or `HIDE` could lose every update. `$62` is now read and written by LeapNext (the FPGA session has been told). Not tried on a Pi 400 or the board.
- **Step 11b**: `SAVE "x" ALL` keeps the program, variables and arrays in `x.LNS`; `LOAD "x" ALL` brings them back; after a ROM update the variables still load. A variable made by a typed statement and not used in the program is not brought back. After an edit the file holds the program and `LOAD ... ARRAY` arrays only (`SAVED, NO VARIABLES`). With 1,000 variables `SAVE` takes about 3 s and `LOAD` 10 s at 1x. Opus design and code review, fixed. Not tried on a Pi 400 or the board.
- **Step 11a**: after Reset the program comes back with `PROGRAM KEPT`; variables and the screen do not; `NEW` removes it; hold N until the picture appears to start empty; a Reset at the exact moment a line is stored or deleted, or during `LOAD`, gives an empty program. Reset also closes files and links. `LOAD` of 3,000 lines is about 2% slower. Boot 84.26 frames (82.26 before). Not tried on a Pi 400 or the board.
- **P12.9**: built-in function names before `(` show in dark green capitals (finished lines and `LIST`). `SOUND` follows `PLAY`'s stop rules on both chips: BREAK, errors, `RUN` and `NEW` silence it; at program end a dying sound finishes and a steady one stops; typed `SOUND` keeps playing. Opus reviews done and fixed. Not looked at, not heard, not tried on a Pi 400.
- **Step 10**: `PLAY a$[, b$[, c$]]` plays in the background on the second sound chip; `PLAY ""` stops, `PLAY()` is 1 while playing. At program end a tune without `))` finishes and a looped one stops; errors and BREAK stop all. The deepest recursion is now 10,043. `^` is SYMBOL SHIFT + H. Silent on the FPGA board (no second chip). Opus code review done and fixed. Not heard, not tried on a Pi 400.
- **Step 9b**: `PROC`, `CALL`, `DEF FN` and `FN` take strings (copied) and arrays (shared, `a()`); `PROC` has string and array locals; `DEF FN name$` returns a string. One rare fault is left as a manual line: `CLEAR` in a PROC whose local array has the name of an array loaded by `LOAD ... ARRAY` makes the local write into the loaded one (manual: do not use `CLEAR` in a PROC with local arrays). Opus code review: APPROVE. Not tried on a Pi 400.
- **Step 9a**: `PROC`, `CALL`, `DEF FN` and `FN` take up to 8 numbers, `PROC` also up to 8 locals after `;`; errors 26 and 27. "At least 739" levels now means a one-parameter `PROC`. A `DEF FN` with a decimal parameter now returns the right value. Opus review: APPROVE. Not tried on a Pi 400.
- **Step 8**: `WHEN ERROR c, n ... ELSE ... END WHEN` is built; no new reserved word (`PLAY` is the only one left). BREAK and compile errors are not caught. Opus review: APPROVE WITH CHANGES, fixed. Not tried on a Pi 400.
- **Steps 3-7** (details in `docs/STATUS_HISTORY.md` and each part note): pictures, sprites, file words, network, sound/speed/keys, `REPEAT`, `SELECT ON` and OD21 are built; none tried on a Pi 400. Some former variable names are now words (class G). Bank 3 has crossed toward `$3D00` (316 B free after 9a).
- **Speed tool** (2026-12-17): `--make-ref` reports, and no longer enforces, the P6.2b, P6.5 and P6.6 shares and caps (OD20).
- A runaway recursion takes about 13 seconds to reach error 6; `BREAK` stops it at once. `ext_printer_module.asm` gets the trimmed number text (not tested).
- `examples/` is untracked and is never committed.

## Fable use log
Use is allowed only under RUNBOOK 3. Full entries are in `docs/STATUS_HISTORY.md`.

| Date | Part | Outcome |
|---|---|---|
| 2026-12-16 | P6.2 | speed ruling asked for by the owner, followed (`docs/parts/P6.2_fable_ruling.md`) |
| 2026-12-16 | P6 | review of five owner items, followed (`docs/parts/P6_owner_items_fable_review.md`) |

Fable was authorised by the owner (2026-12-17) for P6.2b stage B if Opus could not resolve an issue; not used.
