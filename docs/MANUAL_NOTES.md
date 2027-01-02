# Manual notes (for P11.2, step 13, which writes the manual)

The manual is now `docs/MANUAL.md` (full draft, 2026-12-24) and is what to correct. These were the sentences owed to it, collected where they were found. Started in step 7 (P12.1). Marks: [R] read in source, [D] taken from a document, [M] measured. Not tried on a Pi 400.

## Warnings owed since steps 2-6 (HANDOFF_STEP7 3(f))
1. **REG** [R ln_hw.inc guard; vendor/hw-core/core/*.js]. The guard refuses only registers `$10-$1F`, `$30-$3F`, `$4A`, `$F0-$FF` (PLAN 1.7). Everything else is written: the SCLD 2 registers `$40-$49` (`$45` the stock-screen link and video-ROM switch, `$48` the video window base, `$44` banks), `$50-$6F` (drawing engine and sprites), `$20-$2F` keyboard (`$24` bit 0 stops new keys pressing stock keys), `$A0-$BF` Pi, `$C0-$CF` storage, `$D0-$DF` network. Wording: "REG writes the hardware directly; outside the registers this manual documents, a write can leave the screen, keyboard, files or network in a state LeapNext does not expect, until NEW or a reset."
2. **CBEEP** [R ln_hw.inc:145-218]. A negative duration is refused, so a duration is at most 32,767 ms; the cycle count is refused above 65,535, which limits only notes above about 2 kHz. **Any** long CBEEP holds interrupts off (no clock, no keys, no BREAK) for up to about 33 s; BREAK acts at the next statement after it.
3. **MEMCOPY** [R ln_hw.inc place-2 path; vendor/hw-core/core/scld2.js:59-60]. A copy into video memory (banks 256-319) moves bytes only; the chip's cell records (ink, paper, flags used for FLASH and by LeapNext's colour logic) are not updated, so colours or FLASH may not match the copied pixels. [U] whether a place-0 copy into `$4000-$5AFF` is drawn by the watch link.
4. **Function names and arrays (class G).** A numeric-result function's name is no array name: `DIM key(3)` (and `DIM abs(3)`, `DIM speed...` is a keyword, error 32) is compile error 68 since step 7, because `key(1)` always reads the function. The string-result names (`MID`, `LEFT`, ...) stay free as array names. `key`, `speed` and `maxspeed` are functions (`PRINT key` is error 29: a function needs its bracket); `speed` is also the statement. `DIMN` is not covered.
5. **FILES / COPY first argument** is any string expression (`COPY a$ + "B.BAS" TO "CD.BAS"`, `FILES "c" + ":"`); the form of `COPY` is chosen by its first token.
6. **Error 6 example** [D STATUS_HISTORY.md:37 item 11]: carried from step 4; check the wording when the manual quotes error 6.
7. **Words that are no longer free names:** `save`, `load` (statements since P8.2), the sprite words `SPRITE MOVE SHOW HIDE GRAB` and the functions `TOUCH`, `HIT` (class G, P7.2), `REPEAT`, `SELECT` (step 7) and every other keyword of PLAN 2.

## FPGA board checks (SC17; 2026-12-22)
Sprite shapes 0-255 read empty after a cold start [R: the simulator; not tried on the board or a Pi 400].
- **Video memory is not all cleared.** `REG 65,n` sets a mode without clearing video memory, and memory outside the current mode's pictures is not cleared either (`MEMCOPY` can read it).
- **Speed on the FPGA board.** Out of date: the picture-mode limit (SC18) was ended by the board project's decision F-181 (its notes, reported, not checked here).
- **`MEMCOPY` on the FPGA board.** Banks 256-319 (video memory): the board's DMA to video memory is in its flash; VIDMEM.BAS passed on a debug build (2026-12-27, reported); an older build gives error 15.
- **Board state:** the list in the manual, section 2, "On the FPGA board" (2026-12-27; source Hardware-IDE `docs/LEAPNEXT_CHANGES.md` and the FPGA session's later reports).
- **`HIT` and `m:` (2026-12-27).** The FPGA session reports: HIT.BAS passed on a debug build (`bad` = 0; printed lines not read back); a release build with `$84` (change row 43) and `m:` (row 42) is in the board's flash, with the matching `STORAGE.BIN` and LeapNext banks on the card. A LeapNext program (`c:checkln`) then passed on that release build (the owner's check, reported by the FPGA session, not checked here; items in `tests/board/README.md`). The public download lacks both: drop that wording when it is renewed. From row 42, not in the manual: the first `$CD` read after a reset or `NEW` reads as no `m:` until the storage program has been visited (effect on LeapNext not checked).

## Step 7 (P12.1, P12.2, OD21 a-g)
- **One-line IF (OD21-a).** If the token after THEN is not a line end or `:`, the body runs to the end of the line (or to an `ELSE`, `ELSEIF` or `ENDIF` on it, which closes it as before): `IF x THEN PRINT 1 ELSE PRINT 2` needs no ENDIF. `IF c THEN GOTO l`, `IF c THEN PRINT "y" ENDIF` and `IF c THEN : ... : ENDIF` keep their meaning. **Changed meaning:** a program that had `IF c THEN PRINT 1` with more lines and an `ENDIF` after it now ends the IF at the end of the first line (the `ENDIF` is error 64); `IF c THEN NEXT i` inside a FOR no longer compiles (error 56: write it as a block IF). A one-line IF's body ends where its source line ends, also after `REM`, after a trailing `:`, and at a bare `ELSE` at a line end (an empty ELSE body). A block IF straight inside a one-line IF's body is error 9.
- **`_` in names (OD21-b).** A name may contain `_` after its first character (`my_var`, `n_1`); `_x` is still an error. `my_var` and `myvar` are two names.
- **`^` (OD21-c).** Power: tighter than `*` and `/`, right-associative (`2^3^2` = 512), `-2^2` = -4 (the minus applies to the power), `2^-1` = 0.5. A whole exponent from -127 to 127 multiplies (an INT result while it fits, else a number with decimals); any other exponent is `EXP(y * LN x)`, as accurate as EXP and LN; `0^0` = 1; `0^-1` is error 5; a negative base with a fractional (or very large) exponent is error 15; a result over about 1.7E38 is error 67. The word `POW` is not a function. `^` is typed with SYMBOL SHIFT + H.
- **`INT` rounds down (OD21-d).** `INT(-3.5)` = -4, `INT(-0.5)` = -1 (Leap truncated). `DIV` and `MOD` still truncate toward zero.
- **`INPUT a(i)` (OD21-e).** Reads a number into an element of a declared numeric array (any number of subscripts); an undeclared array is error 42. String arrays are not built.
- **DELETE in INPUT (OD21-f).** Key DELETE removes the last typed character in numeric and string INPUT (nothing when none is typed). If the text wrapped from the line above, the character leaves the text but not the screen.
- **DIM with a whole-number float size (OD21-g).** `DIM a(FREE() / 16)` runs: a whole number from 1 to 65,535 is a size however it was computed; a fraction is error 11, zero or negative error 10, 65,536 or more error 64.
- **REPEAT (P12.1).** `REPEAT name` ... `END REPEAT name` (the name is required); `EXIT name` leaves the open REPEAT of that name from any depth (inner FOR loops are left cleanly); `EXIT FOR` is unchanged; `NEXT` and `EXIT FOR` do not reach out of a PROC. `EXIT` with neither FOR nor a name is error 58; a REPEAT not closed by `END REPEAT` of its own name is error 59.
- **SELECT ON (P12.2).** `SELECT ON expr`, then arms `= v1, v2 TO v3` followed by statements (on the arm's line after `:` or on the next lines), an optional `ELSE`, and `END SELECT`. A numeric selector only (a string selector is error 3); the first matching arm runs and there is no fall-through; an `END` or `STOP` in an arm still halts. `WHEN` is not used.
- **Deeper bracket nesting** was dropped from step 7: brackets stop at 105 levels (error 60).

## Step 8 (P12.3, WHEN ERROR)
- **Form.** `WHEN ERROR [c [, n]]`, protected statements, optional `ELSE` and handler, `END WHEN`. `c` and `n` are numeric variables: `c` is 0 on entry; after an error `c` is the run-time error code and `n` the line number the message would show (0 if the failing code has no stored line). With no `ELSE`, the program goes straight on after `END WHEN`.
- **What is caught.** Run-time errors anywhere inside the block, in PROC and DEF FN calls too; parameters get their old values back. Not caught: BREAK, compile errors. An error in the handler goes to the next outer block, or stops. There is no resume or retry word: retry with a loop round the block. User file handles stay open.
- **Errors.** `WHEN` without `ERROR`, or a comma with no name: 58. A block not closed by `END WHEN`: 59.
- **Hidden variable.** A head with a missing name adds one hidden variable to the program.
- **Sound and DMA.** A caught error leaves the sound playing (P12.9), stops a running DMA and puts back the speed `CBEEP` had changed.
- **`GOTO` out of a block.** A block left by `GOTO` still catches, also after `EXIT FOR`; the `NEXT` of a loop outside the block ends it.
- **`GOTO` into a block.** The block does not guard the statements reached that way, and its `END WHEN` does nothing; outer blocks still catch.
- **Text before the error** stays on its row, so the handler prints after it: `PRINT "ab"; 1/0` and then `PRINT "h"` in the handler shows `abh`.
- **One line.** `WHEN ERROR c : IF x THEN ... : END WHEN` on one line is error 9, as for `REPEAT`.
- **`CLEAR` in a block** keeps the block and removes the open `FOR` loops.

## Step 9a (P12.5, several parameters and locals)
- **Form.** `PROC name(a, b; c, d)`, `CALL name(...)`, `DEF FN name(a, b) = ...`, `FN name(...)`: up to 8 parameters and, for `PROC`, up to 8 locals after `;`; numbers only in 9a. Empty lists are allowed: `PROC p()`, `PROC p(; x)`, `DEF FN f()`. A local starts at 0.
- **Scope is dynamic.** A called `PROC` sees the caller's locals.
- **Values left bound.** An uncaught error, BREAK or `END` leaves parameters and locals bound until `RUN`.
- **Depth.** "At least 739" is for a one-parameter `PROC`; more saved values divide the same space. A level is 4 + 9k B for k parameters and locals (each value's own name also takes 8 B of table):

| Values saved (k) | Levels, smallest program | 739 kept up to about |
|---|---|---|
| 1 | 10,585 | every runnable program |
| 2 | 6,247 | 1,690 numeric names |
| 4 | 3,438 | 1,500 |
| 8 | 1,800 | 1,130 |
| 16 | 918 | 380 |

- **`GOTO` out of a `PROC`** leaks a level a pass. Do not `GOTO` from one `PROC` into another: with different numbers of saved values it ends in error 7 at `ENDP`, with equal numbers a parameter is not restored.
- **Waiting floats.** At most 8 decimal numbers may wait at once (4 with 252 or more numeric names), including those inside the argument being worked out; one more is error 2.
- **Errors 26 and 27.** 26: a call has the wrong number of arguments. 27: a ninth parameter or local, or a name twice in the head. A plain label counts as taking one argument, so calling it with none or with two is error 26.
- **`DEF FN` with a decimal parameter** now returns the right value.

## Step 9b (P12.5b, strings and arrays as parameters and locals)
Supersedes "numbers only in 9a" above.
- **Numbers and strings are copied. Arrays are shared:** `a()` gives the PROC your array. To keep it, copy it yourself.
- **Array marks** `a()`, `a(,)`, `w$()` in the head and in the call (up to four dimensions; string arrays have one).
- A string local starts empty. A local array starts not DIM'd; the body DIMs it.
- **DIM a local array once in a call.** A second DIM of another size keeps memory until `RUN` or `CLEAR`.
- **Do not use `CLEAR` in a PROC that has local arrays.** With an array loaded by `LOAD ... ARRAY` under a local's name, the local can get the stored array and write into it.
- **One array name has one number of dimensions in the whole program,** for global arrays, parameters and locals alike (`sort(a())` and `det(a(,))` cannot both be used). Breaking this is error 38, which also means a `DIM` of an array parameter in its own PROC; rename one array.
- After `CLEAR` inside a PROC, the callers' strings are empty and their arrays not DIM'd; numbers keep their old values.
- A stop inside a PROC leaves the parameter naming the caller's array until `RUN`.
- A `DIM a(...)` run while `a` is a parameter acts on the caller's array (the name is the global one, as for numbers).
- A head name `a()` or `w$()` makes `a(` or `w$(` an array in the rest of the program, and a plain `w$` can no longer be read; give the string another name. Numbers are not affected (`a` and `a()` work together).
- **String arguments.** Three of any form work. A fourth works unless a literal or a function result is added on its right (`d$ + "x"`: run error 2; also `d$ + e$ + f$` when `d$` has a string id of 256 or more). A fifth plain variable is error 2.
- **String functions.** `DEF FN name$(...)`, `FN name$(...)`: names up to 30 characters before the `$`. `f` and `f$` are two functions. `DEF FN` takes number, string and array parameters, no locals.
- **Errors.** 26: the count or a type of the arguments differs. 38: see above; also `DIM` of an array parameter in its own PROC. 10: an array argument not DIM'd. 65: the argument has another number of dimensions than the parameter.
- Do not `GOTO` into or between PROCs.
- **T6 lines:** a PROC that changes a string; one that fills an array; one with a local array; `PRINT FN pad$`.

## Step 10 (P12.4, `PLAY`)
- `PLAY a$ [, b$ [, c$]]` starts a tune and the program goes on. `PLAY ""` stops it. `PLAY()` is 1 while it plays.
- Notes `c d e f g a b` (capitals an octave higher), `#` `$` before a note, `&` a rest, `O0`-`O8` octave (start 5), `1 3 5 7 9` length (start 5), `T60`-`T240` tempo (first string only, start 120), `V0`-`V15` volume, `N` separates two numbers.
- End a voice with `))` to repeat it for ever. Give all voices the same length.
- When a program ends (`END`, `STOP` or the last line), a tune without `))` plays to its end. If any voice ends in `))` the whole tune stops, its other voices too.
- A run-time error or BREAK stops any tune. `RUN` and `NEW` stop it.
- A `T` anywhere in the first string counts, also after its last note: `PLAY "T240", "cccc"` is fast.
- A bad string in `PLAY` is error 15 and stops the old tune too.
- Music uses the second sound chip. `SOUND` and `BEEP` are free for effects. A voice you leave empty is free for `SOUND 2`.
- A very complicated third string can give error 2.
- `CBEEP` holds the music while it sounds.
- On the FPGA board `PLAY` passed on the newer release build (2026-12-27, reported), not the public download.
- Ties, dotted notes, triplets, brackets, envelope and noise are not in this version.
- **T6 lines:** a three-voice looped tune at the prompt; type and list while it plays; BREAK; a tune at the end of a program.

## P12.9 (function colour, `SOUND` stop rules)
- Built-in function names before `(` show in dark green capitals, on finished lines and in `LIST`. The line being typed and the saved text do not change. A string function is coloured only with its `$`; `PLAY` and `SPEED` only as `PLAY()` and `SPEED()`.
- When a program ends, a sound that dies away finishes and a steady one stops. An error, BREAK, `RUN` and `NEW` silence all sound. A `SOUND` typed at the prompt keeps playing (BREAK stops it). BREAK that ends a `LIST` page does not silence `SOUND`.
- A tune that ends or stops also silences `SOUND 2`.

## Step 11a (P6.6, warm start)
- After Reset your program comes back, and row 23 says `PROGRAM KEPT`. Variables and the screen do not come back. `NEW` removes the program.
- Hold `N` during Reset, until the picture appears, to start with an empty program.
- A Reset during `LOAD` gives an empty program.
- A Reset at the very moment a line is being stored or deleted can also give an empty program.
- A long press or power off may lose the program. Save your work.
- Reset closes open files and network links.
- **T6 lines:** type a few lines, press Reset, `LIST` and `RUN`; Reset with `N` held.

## Step 11b (P6.6, the session file)
- `SAVE "x" ALL` keeps the program, its variables and its arrays (file `x.LNS`). `LOAD "x" ALL` brings them back.
- A variable made by a typed statement, and not used in the program, is not brought back.
- `RUN` starts with fresh variables, as always. Use the loaded ones from typed statements (`:PRINT x`).
- After an edit of the program, `SAVE "x" ALL` keeps the program and the arrays loaded with `LOAD ... ARRAY` only, and says `SAVED, NO VARIABLES`.
- If only the variables cannot be loaded, the program stays and the message is `NO VARIABLES`.
- `LOAD "x" ALL` replaces the arrays loaded earlier with `LOAD ... ARRAY`.
- A session file does not keep the screen, sound or open files.
- After a ROM update variables still load.
- After BREAK inside a `PROC`, an array parameter that stood for an array loaded with `LOAD ... ARRAY` is not kept. The array under its own name is.
- After BREAK inside a `PROC`, the `PROC`'s own array is not kept by `SAVE ALL` if it has a stored array's name; the stored one is.
- **T6 lines:** make numbers, strings and arrays, `SAVE "a" ALL`, Reset with `N` held, `LOAD "a" ALL`, `:PRINT` them.

## Small fixes (2026-12-24)
- `DIM` may be used again for a name with the same number of dimensions, for example after `CLEAR`. The array is new and empty. Without `CLEAR`, a `DIM` larger than the old one takes new memory and the old is only given back by `CLEAR` or `RUN`. A stored array (`LOAD ... ARRAY`) keeps its elements when the new `DIM` has its shape, and is error 65 otherwise. A stored string array also keeps its width: a `DIM` with another width is error 65.
- Error 38 is now: another number of dimensions (`DIM a(3)` then `DIM a(3, 3)`), or a `DIM` of an array parameter in its own `PROC`. Two `DIM`s of one shape are no error.
- `EXIT FOR` reached without its `FOR` (by `GOTO` into the loop) is `RUNTIME ERROR 7` in every case; before, a program whose first variable held a decimal ran on with a damaged stack.
- `LOAD "x" ARRAY print` (a keyword as the array name) is `SYNTAX ERROR`, as is `SAVE`. A string array may still be called `print$`.
- After a program stops inside a `PROC` whose own array has a stored array's name, typed statements read the stored array (they showed the PROC's elements).
- On a board without sprites `TOUCH(n)` and `HIT(n,m)` are 0 (the chip refuses the question). On the FPGA board both were tried: see "Board state" above.
- `COPY x0,y0,x1,y1 TO tx,ty,p` takes the box from picture `p` (0 or 1) and puts it on the drawn picture. Without `p` the drawn picture is the source. Another number is error 14. The FPGA board may not have this yet: not tried on it or on a Pi 400.

## P12.8b: many sprites from one array
- `MOVE s(,)` moves many sprites in one statement. `s` is a number array with two dimensions: row `i` is sprite `i`. `MOVE s(,), n` starts at sprite `n`: row `i` is sprite `n + i`. Indexes start at 0.
- With 2 columns (x, y) each sprite is placed, and the array is not changed.
- With 4 or more columns (x, y, dx, dy) x and y move by dx and dy, and the sprite bounces at the edges of the screen. All four numbers are written back, so calling it again moves the sprites on. Columns after the fourth are yours.
- x and y are as in `SPRITE`: from the top left, y downwards. A sprite bounces so that it stays on the screen whole.
- All the sprites of one `MOVE s(,)` change in the same frame.
- `MOVE s(,)` waits, at most one frame, until any sprite change not yet shown has been shown (also one made by `SPRITE` or `MOVE n`). So a loop of `MOVE s(,)` runs no faster than 60 times a second and needs no `PAUSE`. After `FLIP`, the change shows with the next `FLIP`.
- Several `MOVE s(,)` in one frame: put them in rising order of n; they then show together.
- It only moves: set each sprite up with `SPRITE` first. A hidden sprite stays hidden, and shapes and mirroring stay.
- Numbers are rounded to whole numbers (halves go up) and written back whole. Speeds are whole numbers (0.5 becomes 1, -0.5 becomes 0): for slower movement, move every second frame. `n` is cut, as in `MOVE n, x, y`.
- `DIM` the array earlier in the program text than the `MOVE s(,)` (else error 42).
- Errors: 10 the array is not `DIM`'d yet; 14 not 2 or at least 4 columns, more than 64 rows, rows past sprite 63, x or y outside -32768 to 32767, dx or dy outside -255 to 255. Nothing moves and nothing is written when there is an error.
- No sprite shows in the bottom 16 lines of the screen, so sprites turn round above them.
- From `*sprites MOVE` on the classic ROM: y there counts from the bottom. Use `H - 16 - y` for y and `-dy` for dy, where H is 176, or 368 in modes 5 and 6.

```
DIM s(8, 4)
BLOCK 0, 0, 15, 15 : GRAB 0, 0, 0 : CLS
FOR i = 0 TO 7
  s(i, 0) = i * 24 : s(i, 1) = i * 16 : s(i, 2) = 2 : s(i, 3) = 1
  SPRITE i, s(i, 0), s(i, 1), 0
NEXT i
again: MOVE s(,) : PAUSE 1 : GOTO again
```
- **T6 lines:** the two entries "Many sprites" in Session 4 of the checklist. Not tried on a Pi 400 or an FPGA board.

## P12.7: user windows
- `WINDOW n, left, top, width, height` opens window n (1-6), clears it to the current paper and homes its cursor. It does not select it. A width or height of 0 closes it. Sizes are in cells: the screen is 32 x 24 (modes 1, 2), 64 x 24 (3, 4) or 64 x 48 (5, 6).
- `WINDOW n` makes `PRINT`, `INPUT` and `CLS` work in window n; `WINDOW 0` is the screen. `WINDOW` closes all windows. A number out of range, a rectangle off the screen or selecting a closed window is error 14.
- Text in a window wraps at its right edge. A full window scrolls when the next letter arrives.
- While a window is open the screen's text and graphics draw nothing inside it. `FILL` does not treat a window as a wall: it runs through the window's empty cells and paints nothing inside. `POINT`, `PIXEL` and `ATTR` use screen positions. Sprites lie over windows. Graphics do not draw into a window.
- When the screen scrolls, what was on rows under a window is lost. Give text that scrolls a window of its own.
- `COPY` leaves a cell unchanged when its source is inside a window.
- `CAMERA` moves only the top 176 lines (368 in modes 5, 6): a window over the bottom rows is cut in two.
- Windows close when the program stops (the pixels stay), at `MODE`, and at `NEW`. A trapped error keeps them. A typed line's windows last for that line.
- In modes 1 and 2, from the first `WINDOW` to the next `MODE` or program end, text prints about 2.4 times slower and graphics follow the chip's colour rule, as after `FLIP`.
- `window` is a reserved word: a program that used it as a name stops with a compile error at that line. `scroll` and `pan` stay free.
- Not tried on a Pi 400 or an FPGA board.
- `WINDOW n, ...` for a window that is already open moves it, clears it and homes its cursor.
- With two pictures, `WINDOW` and `CLS` clear the window on the drawn picture only.
- Each window keeps its own print position, `INK`, `PAPER`, `BRIGHT`, `FLASH`, `INVERSE` and `OVER`. A new window takes the ones in force; `WINDOW 0` brings the screen's back.
- In a window `AT` and `TAB` count from the window's corner: the column wraps at the width and the row stops at the last row. Comma zones are 16 columns, cut at the width. `INPUT` types in the window; `DELETE` cannot go back over a wrapped line (narrow windows meet this often).
- `WINDOW SCROLL rows` and `WINDOW PAN columns` move the current window's contents down or right (negative numbers: up or left) by whole cells and fill the space with the current paper. The print position stays. A count past the size clears the window. On the screen (window 0) the open windows stay, and what comes out from under one is blank. A graphics-only program uses them the same way.
- A statement starting `WINDOW SCROLL` or `WINDOW PAN` always means these; a variable named `scroll` needs `WINDOW (scroll)`.

## Two programs (docs/parts/two-programs.md, 2027-01-01)
- LeapNext signs source blocks `$4C`, LeapNext-C `$43`; each reserves the other's chain at start. Manual: section 2, "LeapNext and LeapNext-C". The LeapNext-C manual needs the same steps. Not true until LeapNext-C has its half. Not tried on the board or a Pi 400.
