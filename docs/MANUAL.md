# LeapNext 3.0.0 user manual

LeapNext is a BASIC ROM for the Hardware-IDE "full machine": SCLD 2 video, banked memory (512K or more), and storage on `c:`.
It grew from 2068 Leap V2. There is no tape, no printer, no packages and no ULAplus. All statements are built in.

This manual describes what the ROM does in the simulator. It has not been checked line by line on real hardware
(see "Not tried on a Pi 400" and "On the FPGA board" in section 2).

## Contents

1. A first program
2. Starting, Reset and real hardware
3. The editor and the typed commands
4. Saving, loading and files
5. The language: basics
6. Reference: program flow
7. Reference: variables, arrays, procedures and errors
8. Reference: numbers and strings
9. Reference: screen, text and colour
10. Reference: drawing
11. Reference: pictures and sprites
12. Reference: sound
13. Reference: keys, input, time and speed
14. Reference: files and network
15. Reference: low level
16. Messages and error codes
17. Limits
18. Coming from Leap or Sinclair BASIC
19. Index of all words

## 1. A first program

Type these lines, pressing ENTER after each, then type `run`.

```basic
INPUT "Name? "; name$
FOR i = 1 TO 3
  PRINT "Hello, "; name$
NEXT i
```

Type `new` first if a program is already there.

## 2. Starting, Reset and real hardware

The machine starts in the editor: 64 columns, an empty program, a status line at the bottom. A machine with less than 512K shows `LeapNext needs 512K of RAM.` and stops.

A program is a list of lines. There are no line numbers.

### Reset
- After Reset your program comes back, and row 23 says `PROGRAM KEPT`. Variables and the screen do not come back. `NEW` removes the program.
- Hold `N` during Reset, until the picture appears, to start with an empty program. It does not remove a program kept for the other language (below).
- A Reset during `LOAD` gives an empty program.
- A Reset at the very moment a line is being stored or deleted can also give an empty program.
- A long press or power off may lose the program. Save your work.
- Reset closes open files and network links.

### LeapNext and LeapNext-C: two kept programs
LeapNext (BASIC) and LeapNext-C each keep their own program when you switch between them with `MENU` or Reset. A ROM never shows the other's program, and except as below does not write over it or remove it. Power off loses both.

The protection needs both ROMs to have it. LeapNext has it; LeapNext-C does not yet, so until it does, starting LeapNext-C can overwrite a kept LeapNext program.

- While the other language's program is kept, its memory is not available: `FREE()` is smaller.
- `NEW` removes only the program of the language you are in, and so does holding `N`. To remove the other one and get its memory back: `MENU` across, `NEW`, then `MENU` back. Or power off.
- An older ROM can overwrite the other language's program, and an older LeapNext-C's program can be shown as BASIC once. `SAVE` your programs before updating.
- Starting the app ROM set (the one that runs `.APP` files) always removes a kept LeapNext program, as `NEW` does. `SAVE` first.
- The other language's program is kept while a `.APP` runs. It can be lost only if the `.APP`'s code lands on it: when that program is very large (over about 800K), or the `.APP` was exported by a tool without this change.
- Starting any other ROM set can lose either program.

Not tried on the board or a Pi 400.

### Not tried on a Pi 400

- Arrays, strings and numbers have been tried on a Pi 400. Nothing added after them has: pictures, sprites, file words, network, `SPEED`, keys, `REG`, `MEMCOPY`, `REPEAT`, `SELECT ON`, `WHEN ERROR`, `PLAY`, string and array parameters, the program coming back after Reset, `SAVE ... ALL`, windows.

### On the FPGA board

State on 2026-12-27, as the hardware project reports it (not checked for this manual). The card needs the LeapNext ROM set and its storage program `STORAGE.BIN`; without the storage program there is no `c:` (error 21). The files of `c:` are in the card's `FILES` folder.

Tried on the board:

- LeapNext at 1x, 2x, 4x and 8x in picture modes 1 to 4, with sprites and windows.
- The boot menu, where the set is listed as `LeapNext (BASIC)`. Starting ROM sets and the storage program from the card.
- Saving, listing, loading, running and deleting files.
- `FILL`, `CIRCLE`, the box commands and `FONT`. The ROM needs a board with these drawing commands.
- Modes 5 and 6: circles drawn from LeapNext looked right.
- Saving a program on the RAM disk and loading it back, on a newer build (see below).
- Sending files from a PC to the card over the USB cable, from the boot menu (hold S1 for 2 seconds), so the card need not be moved.
- With test programs on a test build at 8x, the results read back from the machine without watching the monitor: `TOUCH` and moving sprites in modes 5 and 6, scrolling and panning windows, `MEMCOPY` to and from video memory (banks 256-319), and three files open for writing at once. An older storage program gives an error on the second one.

Built, but not tried on the board (an older board build may lack them):

- Faster scrolling and copying while a window is open.
- Taking the card out while it is in use.
- Saving the default ROM set and waiting time on the boot menu's Setup page.
- `COPY` from another picture.
- Power off and on.
- The tape and cartridge menus, and starting each ROM set in turn.

In a newer board build, **not in the public download**:

- `HIT(n, m)` and the RAM disk `m:` (`RAMDISK`). With the public download `HIT` always answers 0 and there is no RAM disk. The RAM disk also needs the matching storage program.
- The typed replies `RAM DISK nK`, `RAM DISK REMOVED` and `OK`. The public download has an older LeapNext (build `925600560c4b`, as reported 2026-12-28) without them. They passed a typed test on a board with the newer LeapNext.
- A LeapNext test program passed on this newer build (not on the public download). It covered:
  - top speed 8x, with printing and scrolling in mode 4;
  - sprites in modes 5 and 6, including how they look;
  - `HIT`, also while sprites move;
  - scrolling windows;
  - the RAM disk at 1x;
  - sound and `PLAY`;
  - the new keys with Shift on a USB keyboard.

Not working or not there yet:

- The network: only a test with a stand-in helper that makes up its answers has run, with no real connection. With no helper the first network word waits about a second and gives error 41.

Differences from the simulator:

- Above 1x the machine may wait for memory, so programs do not take exactly the simulator's time (reading video memory gains less at 8x). Pace moving things with `PAUSE` or `FRAMES`, not with empty loops.
- `FILL` takes much longer.
- `FILES` on `c:` lists names in the card's own order, not sorted, and a new file appears only once it is closed.
- `MAXSPEED()` is the ceiling set by the card's `SPEED.TXT`.
- On the RAM disk (newer build): at most 255 files (one more is error 4), space is used in 256-byte steps, and `FILES` is not sorted. Writing over a file needs room for the old and the new one until it is closed. A reset or `NEW` drops a file still open for writing.
- `HIT` (newer build) can take longer: about 0.3 ms in a busy picture in a bench test, at most about 12 ms by calculation.

## 3. The editor and the typed commands

### Keys
| Key | Does |
|---|---|
| ENTER | stores the line, goes to the next (`FILES` on the empty last line runs at once: see below) |
| Left, Right (CAPS SHIFT + 5, 8) | move the cursor |
| Up, Down (CAPS SHIFT + 7, 6) | previous or next line |
| DELETE (CAPS SHIFT + 0) | deletes the character before the cursor |
| CAPS SHIFT + 1 | deletes the whole line |
| CAPS SHIFT + ENTER | inserts a blank line |
| CAPS SHIFT + SPACE (BREAK) | stops a running program |
| Shift + Left, Right | start, end of the line |
| Shift + Up, Down | page up, down (20 lines) |
| Shift + Backspace | deletes the character under the cursor |
| Shift + EDIT | puts back the last deleted line (one level) |
| Shift + F1 | goes to the `PROC name` or `name:` of the name under the cursor |
| F1 (empty line) | `RUN` |
| F2 (empty line) | `LIST` |
| F3, F4 | inserts `SAVE `, `LOAD ` |
| F5 | empties the line being edited |
| EDIT (empty line) | recalls earlier commands; press again for older ones |
| `[` `]` `\` | SYMBOL SHIFT + Y, U, D (or their own keys) |
| `^` | SYMBOL SHIFT + H (on the simulator also Shift+6) |

The F keys, EDIT and the Shift combinations on arrows and Backspace need the new keys (the PC or Pi keyboard; on the FPGA board a USB keyboard). A bare 2068 keyboard has only the CAPS SHIFT forms.

### What you see
- Keywords are bold and coloured. Strings and `REM` text have their own colours. Built-in function names before `(` show in dark green capitals. The line being typed stays plain.
- A new line starts with the same indent as the line above.
- The status line shows `LINE n/m` (cursor line, lines in the program) and `COL n`.
- A line may hold up to 255 characters. It wraps on screen.

A key pressed while a program runs is remembered. If the program does not read it (`INKEY$`, `INPUT`, `PAUSE 0`), it
dismisses the program's last screen as soon as the program ends.

### Lines, stored and immediate

- A typed line is stored as a program line, with one exception: `FILES`.
- On the empty line after the last one, ENTER on a line whose first word is `FILES` runs it at once, as `:FILES` does, with or without a drive (`FILES`, `FILES "m:"`). The word may be in either case and have spaces before it; after it comes the end of the line, a space or a `"`. So `FILES : PRINT 1` runs at once, and `FILES:PRINT 1` (no space) is stored. On a line that is already in the program, or on an inserted line, ENTER stores it. To put `FILES` into a program, see `FILES` in section 14.
- `CAT` typed there is a short way to type `FILES` (`CAT`, `CAT "m:"`): it becomes `:FILES`, so EDIT recalls `:FILES`. After it comes the end of the line or a `"`, with or without spaces first; `CAT` is not a keyword, so `cat = 1` is an ordinary line, and `CAT` does nothing special inside a program or after `:`.
- A line that starts with `:` is not stored: it runs at once. `:PRINT x` is an example.
- If a `:` line runs without an error and leaves the screen blank, `OK` shows on the last row.
- `RUN`, `LIST`, `NEW`, `MENU`, `SAVE`, `LOAD` and `VERIFY` are commands and are typed without the colon. Any other statement typed without a colon is stored in the program.
- After a program stops, its variables stay. `:PRINT x` and `:GOTO label` use them. Any change to the program ends this.
- A statement typed with `:` may not define a label, `PROC` or `DEF FN` (error 71).
- After a compile error the editor shows the bad line, with `LINE n`. A run-time error message ends with `LINE n`, for example `RUNTIME ERROR 5 LINE 3`.

### `RUN`

```text
RUN
```

Compiles the whole program, then runs it with fresh variables. If something in the program cannot be compiled, nothing runs and you get a `SYNTAX ERROR n` or a message in words (section 16). Stored arrays loaded with `LOAD ... ARRAY` stay.

### `LIST`

```text
LIST
```

Lists the program, a page at a time. A key goes on; BREAK stops. `LIST` takes no line number.

### `NEW`

```text
NEW
```

Erases the program, the variables and the stored arrays. It asks no question. It also closes files and windows, silences sound and restores the palette.

### `MENU`

```text
MENU
```

Goes back to the FPGA board's boot menu, as holding S1 does. Type it alone on the line; it asks no question. Open files are closed first and sound stops; a file that cannot be written out then (card full or removed) is lost without a message. It goes once the keys are up (after about 5 seconds if one stays down). It is a typed command only: a program cannot use it, and `menu` stays free as a name (`menu = 1` is an ordinary line).

A current lab (simulator) has no boot menu and resets the machine instead. Where the machine does not have this feature (a Pi 400 or lab, or a board build, from before it was added), nothing happens and row 23 says `HOLD S1 FOR MENU`.

On the board a program was still there, and ran, after going to the menu with S1 and starting LeapNext again (owner, 2026-12-31). Starting a ROM set other than LeapNext or LeapNext-C in between can lose the program: save it first (LeapNext-C: see section 2). `MENU` itself has not been tried on the board or a Pi 400.

**Compiled programs (`.APP`).** In the app ROM set, BREAK (Esc) on the list of programs, on `PUT .APP FILES ON C:` and on `CARD ERROR` goes to the board's menu; the bottom line says `ESC: BOARD MENU`. From a running program the first BREAK goes to the list and a second one to the menu. Where there is no menu the bottom line says `Hold S1 2 seconds for menu` and BREAK does nothing there. A `.APP` file runs only on the ROM build that exported it: export it again after a ROM update.

## 4. Saving, loading and files

### Names and drives

- `c:` is the SD card (the default). `m:` is a RAM disk. `w:` is the web (read only). `n:` is another machine.
- Names are 8.3: 1 to 8 characters, then optionally a dot and 1 to 3. Allowed: letters, digits, `_`, `-`. Case does not matter. Any other name, or an unknown drive, is error 23.
- A program gets `.BAS` if you type no extension. `CODE` and pictures get `.TAP`, arrays get `.ARR`, a program saved with its variables gets `.LNS`.
- `OPEN`, `DELETE` and `COPY` use the name as you give it: add the extension yourself.

### `SAVE`, `LOAD`, `VERIFY` (programs)

```text
SAVE "name"
LOAD "name"
VERIFY "name"
```

Typed commands, without a colon. A `.BAS` file is plain text, one line per program line, so you can write one on a PC. `LOAD` accepts CR, LF or CRLF line ends and skips empty lines. `VERIFY` compares exact bytes, so a PC file with LF ends fails it.

Replies: `SAVED`, `LOADED`, `VERIFIED`, `VERIFY FAILED`, `BAD FILE`, `SYNTAX ERROR`, `PROGRAM FULL`, `RUNTIME ERROR n` (22 means file not found).

```text
SAVE "game"
LOAD "game"
VERIFY "game"
LOAD "m:test"
```

### `SAVE ... ALL`, `LOAD ... ALL` (program and variables)

```text
SAVE "game" ALL
LOAD "game" ALL
```

The file gets `.LNS` if you type no extension. A plain `LOAD "game.lns"` of such a file says `BAD FILE` (and `LOAD "game"` looks for `game.BAS`). There is no `VERIFY ... ALL`.

- `SAVE "x" ALL` keeps the program, its variables and its arrays. `LOAD "x" ALL` brings them back.
- A variable made by a typed statement, and not used in the program, is not brought back.
- `RUN` starts with fresh variables, as always. Use the loaded ones from typed statements (`:PRINT x`).
- After an edit of the program, or before its first `RUN`, `SAVE "x" ALL` keeps the program and the arrays loaded with
  `LOAD ... ARRAY` only, and says `SAVED, NO VARIABLES`.
- With 1,000 variables `SAVE` takes about 3 seconds and `LOAD` about 10 at 1x (measured in the simulator).
- If only the variables cannot be loaded, the program stays and the message is `NO VARIABLES`.
- `LOAD "x" ALL` replaces the arrays loaded earlier with `LOAD ... ARRAY`.
- A session file does not keep the screen, sound or open files.
- After a ROM update variables still load.
- After BREAK inside a `PROC`, an array parameter that stood for an array loaded with `LOAD ... ARRAY` is not kept. The array under its own name is.
- After BREAK inside a `PROC`, the `PROC`'s own array is not kept by `SAVE ALL` if it has a stored array's name; the stored one is.


### `SAVE ... CODE`, `LOAD ... CODE`, `VERIFY ... CODE` (memory blocks)

```text
SAVE "name" CODE start, length
LOAD "name" CODE [start]
VERIFY "name" CODE
```

Both `start` and `length` are needed for `SAVE`. `LOAD ... CODE` without a start puts the bytes where they came from. Addresses 40960-57343 and the system areas 57344-61823 and 61992-65279 are refused. Start at 16384 or above.

```text
SAVE "pic" CODE 30720,256
LOAD "pic" CODE
LOAD "pic" CODE 30720
VERIFY "pic" CODE
```

### `SAVE ... ARRAY`, `LOAD ... ARRAY` (arrays)

```text
SAVE "scores" ARRAY a
LOAD "scores" ARRAY a
SAVE "names" ARRAY n$
```

Typed commands, used after the program has run (the array must exist to be saved, or the reply is `ARRAY NOT DIMD`). A keyword as the array name is `SYNTAX ERROR`; a string array may still be called `print$`. A loaded array is kept in the array store until `NEW`. A later `DIM` of the same name must have the same shape, or you get `ARRAY SIZE MISMATCH`.

### `SAVE ... PICTURE`, `LOAD ... PICTURE`

```basic
INK 2 : CIRCLE 128, 96, 50
SAVE "shot" PICTURE
CLS
LOAD "shot" PICTURE
```

Program statements. They save or load the picture being drawn on, with its colours. Loading a picture from another mode switches the mode. Typed without a colon, the line is stored in the program. Put `SAVE ... PICTURE` in the program that draws: a typed line starts with a cleared screen, so `:SAVE "shot" PICTURE` alone saves an empty picture. `:CIRCLE 128, 96, 50 : SAVE "shot" PICTURE` works. `:LOAD "shot" PICTURE` shows a saved picture at once. A missing file is error 22.

### Web and network

```text
LOAD "w:host/path"
:COPY "w:host/path" TO "c:file.txt"
h = OPEN("w:host/path", "r")
NETID 2
SAVE "n:3"
LOAD "n:2"
h = OPEN("n:3", "w")
```

- `w:` reads only. A file over 1 MB gives error 44.
- `NETID k` takes number k for this machine. `n:k` (1-64) talks to machine k. `n:0` sends text to all.
- `SAVE "n:k"` and `LOAD "n:k"` move a program between two LeapNext machines. `LOAD "n:k"` waits, with no time limit, until the program arrives; BREAK ends the wait. They do not work with the stock Hardware-IDE ROM.
- On the simulator a web request gives up after 15 seconds of silence or 60 seconds in all (error 45); if the host never answers at all, error 31 after about 60 seconds. BREAK works.
- Without a network the network words give error 41.
- On the FPGA board no real network connection is possible yet.

The `FILES`, `DELETE`, `COPY`, `RAMDISK`, `OPEN` and `NETID` words are in section 14.

## 5. The language: basics

### Lines, statements and remarks

Keywords and function names may be typed in any case. Several statements on one line are separated by `:`. `REM text` makes the rest of the line a remark. A line may hold 255 characters.

### Names and labels

- A name starts with a letter, then letters, digits or `_`, up to 31 characters (a longer one is `NAME TOO LONG`). String names end in `$`. Case does not matter: `Abc` and `aBC` are one name. `my_var` and `myvar` are two names.
- Keywords and numeric function names cannot be variable names. The names of string functions (`mid`, `left`, ...) stay free for numeric arrays.
- A label is a name and a colon at the start of a line, for example `again:`. `GOTO again` jumps to it.

### Types

| Type | Written as | What it holds |
|---|---|---|
| Number | `12`, `-3.5` | whole numbers and decimal numbers, up to about 1.7E38, about 9 digits of precision. No hex and no exponent notation |
| String | `"hello"`, name ends in `$` | up to 255 characters; a join longer than that is cut |
| Truth value | a number | true is 1, false is 0; any non-zero number counts as true |
| Number array | `a(10)` | up to 4 dimensions |
| String array | `w$(5, 20)` | one dimension, fixed width elements |

A number that is whole prints without decimals. Printing shows at most four decimal places, with trailing zeros dropped: `PRINT 1/3` shows `0.3333` and `PRINT 0.00001` shows `0`. The value itself keeps its precision.

Where a statement or function needs a whole number (positions, sizes, colours, counts), a fraction is dropped: `AT 1.7, 0` is row 1. Array subscripts and `DIM` sizes are the exception: they must be whole (error 11).

### Operators

From the tightest binding to the loosest:

| Operator | Operands | Result and notes |
|---|---|---|
| `( )` | any | grouping; up to 105 levels |
| `^` | numbers | power. Groups from the right: `2^3^2` is 512. `0^0` is 1. `0^-1` is error 5. A negative number to a fractional power is error 15. Too large a result is error 67 |
| `-` (sign) | number | `-2^2` is -4 |
| `*` `/` | numbers | `7/2` is 3.5. Division by zero is error 5 |
| `+` `-` | numbers; `+` also joins strings | |
| `=` `<>` `<` `>` `<=` `>=` | two numbers or two strings | 1 or 0. Strings compare character by character; case matters. They do not chain: `1=1=1` is `UNEXPECTED TOKEN` |
| `NOT` | number | 1 if the number is 0, else 0 |
| `AND` | numbers | 1 if both are non-zero. The right side is not worked out if the left is 0 |
| `OR` | numbers | 1 if either is non-zero. The right side is not worked out if the left is true |

`NOT`, `AND` and `OR` always give 0 or 1; they do not work on bits. Mixing numbers and strings is `SYNTAX ERROR 3`.

```basic
x = 0
IF x <> 0 AND 1 / x > 1 THEN PRINT "big"
PRINT 2 + 3 * 4; " "; -2 ^ 2; " "; "ab" + "cd"
```

### Reading the reference

Each entry gives the form, what it takes, what it does, the errors and an example. In the forms, `[ ]` marks an optional part and `...` a repeat. "Compile" errors (`SYNTAX ERROR n`) stop the program before anything runs; "run" errors (`RUNTIME ERROR n`) stop it at that line. Two compile errors apply almost everywhere and are not repeated in each entry: 3 (a number where a string is needed, or the reverse) and 22 or 28 (a missing comma). Blocks marked `basic` are complete programs.

### `AND`, `OR`, `NOT`

```text
NOT a     a AND b     a OR b
```

The truth operators, on numbers. They give 1 or 0 and stop as early as they can (see the table above).

```basic
x = 5
IF x > 0 AND NOT x > 10 THEN PRINT "in range"
PRINT 2 AND 3; " "; 0 OR 0; " "; NOT 0
```

## 6. Reference: program flow

### `IF`, `THEN`, `ELSEIF`, `ELSE`, `ENDIF`

```text
IF condition THEN
  statements
[ELSEIF condition THEN
  statements]
[ELSE
  statements]
ENDIF

IF condition THEN statements [ELSE statements]
```

Runs the statements of the first true condition. The condition is a number: any non-zero value is true. A string is error 3.

Block form: `THEN` is last on its line and `ENDIF` closes. One-line form: if something follows `THEN` on the line, the body ends at the end of that line and no `ENDIF` is needed.

Errors (compile): 8 `IF` without `THEN`; 9 a block not closed or wrongly nested, or a block `IF` inside a one-line `IF`; 56 `NEXT` in a one-line `IF`; 64 `ELSE` or `ENDIF` with no `IF`. Block `IF` nests to 317 levels.

```basic
x = 2
IF x > 3 THEN
  PRINT "big"
ELSEIF x > 1 THEN
  PRINT "middle"
ELSE
  PRINT "small"
ENDIF
IF x = 0 THEN PRINT "zero" ELSE PRINT "not zero"
```

### `FOR`, `TO`, `STEP`, `NEXT`

```text
FOR v = start TO end [STEP step]
  statements
NEXT [v]
```

Counts the number variable `v` from `start` to `end`. `step` is 1 if left out, may be negative or a decimal. If `start` is already past `end` the body is skipped. After `FOR i = 1 TO 3` ends, `i` is past the end value.

Errors: compile 10 `FOR` without a number variable; 11 without `TO`; 56 `NEXT` with the wrong name or no `FOR`; 65 `FOR` without `NEXT`; 62 more than 819 nested loops. Run 7 if you jump into a loop with `GOTO` and reach its `NEXT`; 6 if loops go too deep.

```basic
FOR i = 3 TO 1 STEP -1
  PRINT i;
NEXT i
PRINT " "; i
```

### `REPEAT`, `END REPEAT`

```text
REPEAT name
  statements
END REPEAT name
```

Repeats until `EXIT name` (or an error, BREAK or `STOP`). The name is required at both ends.

Errors (compile): 58 a missing name; 59 the block not closed by `END REPEAT` with its own name. `REPEAT` nests to 317 levels and shares the loop space with `FOR`.

```basic
n = 0
REPEAT loop
  n = n + 1
  IF n > 5 THEN EXIT loop
END REPEAT loop
PRINT n
```

### `EXIT`, `EXIT FOR`

```text
EXIT name
EXIT FOR
```

`EXIT name` leaves the open `REPEAT` of that name from any depth; inner `FOR` loops are left cleanly. `EXIT FOR` leaves the innermost `FOR`. Neither reaches out of a `PROC`.

Errors: compile 58 `EXIT` with neither; 59 no such `REPEAT`; 63 `EXIT FOR` outside a loop. Run 7 if `EXIT FOR` is reached without its `FOR`.

```basic
FOR i = 1 TO 10
  IF i = 4 THEN EXIT FOR
  PRINT i
NEXT i
```

### `SELECT ON`, `END SELECT`

```text
SELECT ON number
  = value [, value TO value ...]
    statements
  [ELSE
    statements]
END SELECT
```

Runs the statements of the first arm that matches; there is no fall-through. Statements may follow `:` on the arm's line or stand on the next lines. Numbers only (a string is error 3).

Errors (compile): 58 `SELECT` without `ON`; 69 expected `=`, `ELSE` or `END SELECT`.

```basic
n = 3
SELECT ON n
  = 1 : PRINT "one"
  = 2, 3 TO 5
    PRINT "few"
  ELSE
    PRINT "many"
END SELECT
```

### `GOTO`

```text
GOTO label
```

Jumps to the line that starts `label:`. There are no line numbers.

Errors (compile): 12 no label name (`GOTO 10`); 7 no such label; 57 a label defined twice. Do not jump into or out of a `PROC`, or into a loop or a `WHEN` block.

```basic
n = 0
again: n = n + 1
IF n < 3 THEN GOTO again
PRINT n
```

### `END`, `STOP`

```text
END
STOP
```

Both end the program. A `PROC` is usually placed after an `END`, although falling into a `PROC` line also skips it.

```basic
PRINT "a"
STOP
PRINT "b"
```

### `REM`

```text
REM any text
```

A remark. Everything to the end of the line is ignored, including any `:`.

```basic
REM this line does nothing : PRINT "no"
PRINT "yes"
```

## 7. Reference: variables, arrays, procedures and errors

### Assignment

```text
name = number
name$ = string
array(index) = value
```

There is no `LET` (`LET x = 1` is `SYNTAX ERROR 2`). A number variable that has not been set is 0.

```basic
x = 5
x = x + 1
a$ = "hi"
PRINT x; " "; a$
```

### `DIM`

```text
DIM a(size [, size [, size [, size]]])
DIM w$(count [, width])
```

Makes an array. Subscripts run from 0 to size - 1: `DIM a(10)` is `a(0)` to `a(9)`. A number array has 1 to 4 dimensions and holds any number. A string array has one dimension; `width` is 2 to 255 (default 16), and an element holds `width - 1` characters; longer text is cut.

A size is a whole number from 1 to 65,535 and may be calculated (`DIM a(FREE() / 16)`). Use subscripts up to 32,767 only (see Limits).

Rules: `DIM` must appear earlier in the program text than the lines that use the array. A name has one number of dimensions in the whole program. A second `DIM` with the same number of dimensions makes a new, empty array; a larger one takes new memory, and the old is given back only by `CLEAR` or `RUN`.

Errors: compile 32-37 `DIM` written wrongly (34: width outside 2-255; 35: a written size of 0; 37: too many dimensions); 38 another number of dimensions; 68 the name of a function (`DIM key(3)`); 41 wrong number of subscripts. Run 10 size 0 or less, or subscript out of range; 11 a fraction; 64 `OUT OF MEMORY`; 65 `ARRAY SIZE MISMATCH` against a stored array.

```basic
DIM a(10)
DIM grid(8, 8)
DIM w$(5, 20)
a(3) = 2.5
grid(7, 7) = 1
w$(0) = "hello"
PRINT a(3); " "; grid(7, 7); " "; w$(0)
```

### `DIMN`

```text
DIMN(a)
```

Gives the first dimension of a number array. `a` must be a number array `DIM`'d earlier in the program text (compile error 47).

```basic
DIM a(12, 3)
PRINT DIMN(a)
```

### `CLEAR`

```text
CLEAR
```

Sets number variables to 0, empties strings and removes arrays (not those loaded with `LOAD ... ARRAY`). Inside `FOR` loops it removes the open loops (their `NEXT` is then error 7). Do not use it in a `PROC` that has local arrays.

```basic
x = 5
CLEAR
PRINT x
```

### `PROC`, `ENDP`, `CALL`

```text
CALL name([arguments])
PROC name([parameters] [; locals])
  statements
ENDP
```

`CALL` runs a procedure and comes back after `ENDP`. The brackets are required in both places, even when empty. Up to 8 parameters and up to 8 locals.

- Numbers and strings are copied. Arrays are shared: write `a()` for one dimension, `a(,)` for two, `w$()` for a string array, in both the head and the call. The procedure changes your array.
- Number locals start at 0, string locals empty, local arrays not yet `DIM`'d; the body `DIM`s them, once in each call.
- Scope is dynamic: a called procedure sees the caller's locals.
- Recursion is allowed: over 10,000 levels of a one-parameter procedure in a small program (see Limits). Runaway recursion ends with `STACK OVERFLOW` after about 13 seconds; BREAK stops it at once.
- After an error, BREAK or `END` inside a procedure, its parameters and locals stay bound until `RUN`.

Errors (compile): 13-20 `CALL` or `PROC` written wrongly (14: no such procedure or missing brackets; 16: no `ENDP`; 18: `PROC` without brackets); 26 wrong number or type of arguments; 27 a ninth parameter or local, or a name twice; 38 `DIM` of an array parameter in its own `PROC`. Run 2 or 6 `STACK OVERFLOW`; 10 an array argument not `DIM`'d; 65 an array argument with other dimensions.

Do not use `GOTO` into, out of, or between procedures. A head name `a()` or `w$()` makes that name an array in the whole program. Three string arguments of any form work; a fourth with something joined to it, or a fifth plain string variable, can give error 2.

```basic
CALL box(3, 4)
DIM v(3)
CALL setv(v())
PRINT v(2)
END
PROC box(w, h; area)
  area = w * h
  PRINT area
ENDP
PROC setv(a())
  a(2) = 7
ENDP
```

### `DEF FN`, `FN`

```text
DEF FN name([parameters]) = expression
DEF FN name$([parameters]) = string expression
FN name([arguments])
```

`DEF` and `FN` define and call your own function: one expression, up to 8 parameters (numbers, strings, arrays), no locals. `f` and `f$` are two functions; a string function's name is up to 30 characters before the `$`.

Errors (compile): 46, 48-54 `DEF FN` written wrongly; 7 `FN` with no such definition; 26 wrong number or type of arguments.

```basic
DEF FN sq(x) = x * x
DEF FN twice$(s$) = s$ + s$
PRINT FN sq(5); " "; FN twice$("ab")
```

### `WHEN ERROR`, `END WHEN`

```text
WHEN ERROR [c [, n]]
  statements
[ELSE
  handler]
END WHEN
```

Catches run-time errors in the block, including those in procedures it calls. `c` gets the error code (0 if none) and `n` the line number (0 if the failing code has no stored line). Both are number variables and both are optional. Without `ELSE` the program goes on after `END WHEN`.

BREAK and compile errors are not caught. There is no resume: to retry, put the block in a loop. An error inside the handler goes to the next outer block, or stops the program. Text already printed stays, open files stay open and sound keeps playing. Do not jump into the block with `GOTO` (it then does not guard).

Errors (compile): 58 missing `ERROR`, or a comma with no name; 59 the block not closed; 9 the whole block with an `IF` on one line.

```basic
WHEN ERROR c, n
  x = 1 / 0
ELSE
  PRINT "error "; c; " line "; n
END WHEN
```

## 8. Reference: numbers and strings

### `ABS`, `SGN`, `INT`

```text
ABS(n)   SGN(n)   INT(n)
```

`ABS` is the size without the sign. `SGN` is -1, 0 or 1. `INT` rounds **down**: `INT(3.9)` is 3, `INT(-3.5)` is -4.

```basic
PRINT ABS(-2.5); " "; SGN(-7); " "; INT(-3.5)
```

### `DIV`, `MOD`

```text
DIV(a, b)   MOD(a, b)
```

Quotient and remainder, both cut toward zero: `DIV(-7, 2)` is -3 and `MOD(-7, 2)` is -1. `b` = 0 is error 5.

```basic
PRINT DIV(17, 5); " "; MOD(17, 5)
```

### `SQR`, `EXP`, `LN`

```text
SQR(n)   EXP(x)   LN(x)
```

Square root, e to the power x, natural logarithm. Run errors: 15 for `SQR` of a negative number or `LN` of 0 or less; 67 when `EXP` is too large.

```basic
PRINT SQR(2); " "; EXP(1); " "; LN(10)
```

### `SIN`, `COS`, `TAN`, `ASN`, `ACS`, `ATN`

```text
SIN(d)  COS(d)  TAN(d)  ASN(x)  ACS(x)  ATN(x)
```

Angles are in **degrees**. `ASN`, `ACS` and `ATN` give degrees. `ASN` and `ACS` outside -1 to 1 are error 15; `TAN(90)` is error 5.

```basic
PRINT SIN(30); " "; COS(60); " "; ATN(1)
```

### `PI`, `RAD`, `DEG`

```text
PI()   RAD(degrees)   DEG(radians)
```

`PI()` needs its brackets. `RAD` turns degrees into radians and `DEG` the reverse.

```basic
PRINT PI(); " "; RAD(180); " "; DEG(PI())
```

### `RND`, `RANDOMISE`

```text
RND(n)
RANDOMISE seed
```

`RND(n)` is a random whole number from 0 to `n - 1`, for `n` from 1 to 65,535. `RND(0)` and a negative `n` give 0. Larger values are not useful. `RANDOMISE seed` starts the sequence at a given point, so the same seed gives the same numbers. `RANDOMISE` needs a number (`RANDOMISE` alone is error 3). The spelling `RANDOMIZE` is not known.

```basic
RANDOMISE 5
PRINT RND(6) + 1; " "; RND(6) + 1
```

### `LEN`, `CODE`, `CHR$`

```text
LEN(a$)   CODE(a$)   CHR$(n)
```

`LEN` is the length. `CODE` is the code of the first character (0 for an empty string). `CHR$` is the character with code 0 to 255 (else error 15). Codes 128-143 are block graphics and 144-164 are your own characters.

```basic
PRINT LEN("abc"); " "; CODE("A"); " "; CHR$(65)
```

### `STR$`, `VAL`

```text
STR$(n)   VAL(a$)
```

`STR$` turns a number into text, as `PRINT` shows it. `VAL` reads the number at the start of a string and ignores the rest: `VAL("1.5abc")` is 1.5, `VAL("3+4")` is 3, `VAL("abc")` is 0. It does not work out expressions.

```basic
PRINT STR$(-1.5) + "!"; " "; VAL("2.5") * 2
```

### `LEFT$`, `RIGHT$`, `MID$`

```text
LEFT$(a$, n)   RIGHT$(a$, n)   MID$(a$, start, length)
```

Parts of a string. `MID$` counts the first character as 1; a start of 0 or less is taken as 1, and a start past the end gives an empty string. A length past the end gives what there is.

```basic
PRINT LEFT$("hello", 2); " "; RIGHT$("hello", 2); " "; MID$("hello", 2, 3)
```

### `INSTR`

```text
INSTR(a$, b$)
```

The position of `b$` in `a$` (first character 1), or 0 if it is not there. Case matters. An empty `b$` gives 1.

```basic
PRINT INSTR("banana", "na")
```

### `UPPER$`, `LOWER$`

```text
UPPER$(a$)   LOWER$(a$)
```

The string in capitals or small letters.

```basic
PRINT UPPER$("Leap"); " "; LOWER$("Leap")
```

### `FREE`, `BANKS`

```text
FREE()   FREE(1)   BANKS()
```

`FREE` is the number of free bytes (the two forms give the same). `BANKS` is the number of 8K memory banks fitted (64 with 512K).

```basic
PRINT FREE(); " "; BANKS()
```

## 9. Reference: screen, text and colour

### `MODE`

```text
MODE n
```

Selects the picture mode and clears the screen. A program starts in mode 2; the editor uses mode 4.

| n | Pixels | Colours | Text |
|---|---|---|---|
| 1 | 256 x 192 | 16 | 32 x 24 |
| 0 or 2 | 256 x 192 | 256 | 32 x 24 |
| 3 | 512 x 192 | 16 | 64 x 24 |
| 4 | 512 x 192 | 256 | 64 x 24 |
| 5 | 512 x 384 | 16 | 64 x 48 |
| 6 | 512 x 384 | 256 | 64 x 48 |

Error: run 12 for any other value. `MODE` also closes windows, hides sprites and resets the camera.

```basic
MODE 4
PRINT "64 columns"
```

### `PRINT`

```text
PRINT [item] [; item | , item ...] [; | ,]
```

Prints numbers and strings. `;` joins, `,` moves to the next zone (16 columns in every mode), and a trailing `;` or `,` keeps the line. `PRINT` alone prints an empty line. `AT` and `TAB` cannot be used inside `PRINT`; they are statements of their own.

```basic
PRINT "a", "b", "c"
PRINT 1; 2; 3
PRINT "x";
PRINT "y"
```

### `LPRINT`

A reserved word with no use: there is no printer. A line with it does not compile (`SYNTAX ERROR 32`).

### `AT`, `TAB`

```text
AT row, column
TAB column
```

`AT` sets the print position, counting from 0. A row outside the screen goes to the bottom row (23, or 47 in modes 5 and 6); printing below it scrolls. `TAB` sets the column only. A column past the width wraps around (in 32 columns `TAB 40` is column 8).

```basic
CLS
AT 5, 10 : PRINT "here"
TAB 20 : PRINT "there"
```

### `CLS`

```text
CLS
```

Clears the screen (or the current window) with the current paper. It takes nothing (`CLS 1` is `UNEXPECTED TOKEN`).

```basic
PAPER 1 : INK 7 : CLS
PRINT "clean"
```

### `INK`, `PAPER`

```text
INK n
PAPER n
```

Sets the text and drawing colour, and the background colour. 0 to 255; only the low 8 bits count, and in the 16-colour modes (1, 3, 5) only the low 4 bits, so `INK 18` there draws as colour 2. Colours 0 to 7 are black, blue, red, magenta, green, cyan, yellow, white. A program starts with black ink on white paper.

```basic
PAPER 6 : INK 1 : CLS
PRINT "blue on yellow"
```

### `BORDER`

```text
BORDER n
```

Sets the border colour, 0 to 7. Other values are not reported as errors.

```basic
BORDER 2
PRINT "red border"
```

### `BRIGHT`, `FLASH`, `INVERSE`, `OVER`

```text
BRIGHT n   FLASH n   INVERSE n   OVER n
```

Turn an effect on (1) or off (0) for what is printed or drawn afterwards. `OVER 1` draws exclusive-or, so drawing the same thing twice removes it.

```basic
BRIGHT 1 : PRINT "bright"
FLASH 1 : PRINT "flashing" : FLASH 0
INVERSE 1 : PRINT "inverse" : INVERSE 0
```

### `PALETTE`

```text
PALETTE colour, red, green, blue
```

Redefines colour 0 to 255; red, green and blue are 0 to 255. `NEW` and the return to the editor restore the palette.

Errors: compile 22 fewer than four values; run 14 a value out of range.

```basic
PALETTE 2, 255, 128, 0
INK 2 : PRINT "orange now"
PAUSE 120
```

### `ATTR`

```text
ATTR(row, column)
```

The colour byte of a text cell: ink + 8 x paper + 64 (bright) + 128 (flash), using colours 0-7. A position off the screen gives 0.

```basic
CLS
INK 2 : PRINT "x"
PRINT ATTR(0, 0)
```

### `WINDOW`, `SCROLL`, `PAN`

```text
WINDOW n, left, top, width, height
WINDOW n
WINDOW
WINDOW SCROLL rows
WINDOW PAN columns
```

Up to six rectangles of the screen, each with its own print position and colours. Sizes are in text cells: 32 x 24 (modes 1, 2), 64 x 24 (3, 4), 64 x 48 (5, 6).

| Form | Does |
|---|---|
| `WINDOW n, left, top, width, height` | opens window n (1-6), clears it to the current paper and homes its cursor; does not select it. Width or height 0 closes it. An open window is moved, cleared and homed |
| `WINDOW n` | `PRINT`, `INPUT`, `AT`, `TAB`, `CLS`, `SCROLL` and `PAN` work in window n; `WINDOW 0` is the whole screen |
| `WINDOW` | closes all windows |
| `WINDOW SCROLL rows`, `WINDOW PAN columns` | move the current window's contents down or right (negative: up or left) by whole cells, filling with the paper. A count past the size clears it |

Errors: compile 28 a missing comma; run 14 a number out of range, a rectangle off the screen, or selecting a closed window.

- Text wraps at the right edge, and a full window scrolls. `AT` and `TAB` count from the window's corner.
- Each window keeps its own `INK`, `PAPER`, `BRIGHT`, `FLASH`, `INVERSE` and `OVER`.
- While a window is open, the screen's text and graphics draw nothing inside it, and graphics cannot draw into it. `POINT`, `PIXEL` and `ATTR` use screen positions. Sprites lie over windows.
- When the screen scrolls, rows under a window are lost.
- Windows close when the program stops (the pixels stay), at `MODE` and at `NEW`.
- In modes 1 and 2 the 8 x 8 cell colour rule stays on with windows, and while a window is open text prints about 2.4 times slower; for drawing without the rule use modes 3-6.
- `scroll` and `pan` are still free variable names, but `WINDOW SCROLL` and `WINDOW PAN` always mean these forms (for a variable write `WINDOW (scroll)`).

```basic
WINDOW 1, 2, 2, 20, 6 : WINDOW 1 : PAPER 1 : INK 7 : CLS
FOR i = 1 TO 10 : PRINT "line "; i : NEXT i
WINDOW SCROLL 1
WINDOW 0
PAUSE 0
```

### User characters and block graphics

Codes 128-143 are block graphics. Codes 144-164 are your own characters, printed with `CHR$`. Define one by `POKE`ing 8 bytes to 61824 + 8 x (code - 144): the first byte is the top row, its highest bit the left dot.

```basic
FOR i = 0 TO 7
  POKE 61824 + i, 2 ^ i
NEXT i
PRINT CHR$(144); CHR$(137)
```

### `FONT`

```text
FONT address
```

`FONT address` makes `PRINT` and `INPUT` use your own letters. The address holds 768 bytes: 8 for each code from 32 (space) to 127, top row first, the same layout as a ZX Spectrum or TS2068 font. `FONT 0` returns to the built-in font.

The address is 0 or 16384 to 40192, else error 15, and the font in use stays as it was. The bytes are not checked. LeapNext takes a copy, so you may reuse the memory afterwards; after changing the bytes, use `FONT` again. A typed `LOAD "name" CODE address` reads a font from a file:

```text
LOAD "thin" CODE 30000
:FONT 30000
:PRINT "Hello"
:FONT 0
```

`LOAD ... CODE` is a typed command: in a program it is error 24. Load the font before `RUN` and let the program say `FONT 30000`, or have the program put the bytes there itself: `POKE` them (for example numbers read from a text file with `OPEN` and `FLINE$`), or `MEMCOPY` them to bank 255.

- The editor and the bottom row always use the built-in font. Block graphics and your own characters do not change. Letters already on the screen stay as they are.
- The font stays until `FONT 0`, `NEW` or Reset (`NEW` keeps your own characters, but turns the font off). It is not saved with a program.
- `FILES` listings use the font too. If the bytes at the address were not a font and the text cannot be read, type `:FONT 0`.
- Keep the space (the first 8 bytes) blank: `DELETE` in `INPUT` prints it.
- In modes 1 and 2 text prints about half as fast while a font is set.
- `font` is a reserved word: a program that used it as a name no longer compiles.

## 10. Reference: drawing

x counts from the left and y **from the top**, from 0. The screen size depends on the mode. Keep coordinates on the screen: `PLOT` and `LINE` move a point that is off the screen to the nearest edge, but in the 256-wide modes `CIRCLE`, `FILL`, `BLOCK` and `FRAME` keep only the low 8 bits of x and the radius, so x = 300 draws at x = 44.

Colours follow the 8 x 8 cell rule in modes 1 and 2 with colours 0-7: each cell has one ink and one paper, so drawing recolours the cell. With colours above 7, and in modes 3-6, each pixel takes its own colour. A pixel drawn in the paper colour may be lost when the cell is recoloured. The rule applies to both pictures; after `LOAD ... PICTURE` in modes 1 and 2 it is off on both until the next `MODE`.

### `PLOT`

```text
PLOT x, y
```

One pixel in the ink colour. Errors: compile 22 missing comma.

```basic
FOR x = 0 TO 255
  PLOT x, x / 2
NEXT x
```

### `LINE`

```text
LINE x0, y0 TO x1, y1
```

A straight line. Errors: compile 23-25 wrong punctuation (the word `TO` is required).

```basic
LINE 0, 0 TO 255, 191
LINE 0, 191 TO 255, 0
```

### `CIRCLE`

```text
CIRCLE x, y, radius
```

A circle outline; the part off the screen is not drawn. Radius 0 is one dot. A negative radius is not an error: in modes 3-6 it draws the
centre dot, and in modes 1-2 only its low byte counts (-5 is 251). Errors: compile 28.

```basic
CIRCLE 128, 96, 50
```

### `FILL`

```text
FILL x, y
```

Fills from that point outward, in the print colours (`OVER` is ignored), over the pixels like the one it starts on: in modes 1 and 2 set (or not set) pixels, in modes 3-6 pixels of the same colour. The video chip does the work (on the FPGA board it takes much longer than in the simulator). An open window stops it, like a wall. BREAK stops it: whole text cells are left painted, possibly none.

`FILL` uses video memory for its working data and overwrites banks 312-313 (modes 1, 2), 312-314 (modes 3, 4) or 312-317 (modes 5, 6): keep no `MEMCOPY` data there.

```basic
INK 2 : CIRCLE 128, 96, 50
INK 5 : FILL 128, 96
```

### `BLOCK`, `FRAME`, `INVERT`

```text
BLOCK x0, y0, x1, y1
FRAME x0, y0, x1, y1
INVERT x0, y0, x1, y1
```

A filled box, a box outline, and flipping the pixels of a box. The corners may be in either order.

`INVERT` in modes 1 and 2 with `INK` and `PAPER` 0-7 sets the pixels the other way round and gives the cells the print colours. In modes
3-6 (and in modes 1-2 with a colour above 7, or after `LOAD ... PICTURE`) it swaps each cell's own two colours and ignores `INK`,
`PAPER`, `BRIGHT`, `FLASH`, `INVERSE` and `OVER`; nothing shows where a cell's ink equals its paper, and a second `INVERT` of the same
box puts the picture back. For the other effect there, use `OVER 1 : BLOCK`.

```basic
INK 1 : BLOCK 20, 20, 100, 80
INK 2 : FRAME 110, 20, 200, 80
INVERT 40, 40, 160, 60
```

### `CPLOT`

```text
CPLOT x, y
```

A big 4 x 4 pixel on a 64 x 48 grid (x 0-63, y 0-47). A point off that grid draws in an unhelpful place, so stay inside it.

```basic
FOR x = 0 TO 63
  CPLOT x, 24
NEXT x
```

### `COPY` (screen boxes)

```text
COPY x0, y0, x1, y1 TO tx, ty [, picture]
```

Copies a box of pixels to the drawn picture at tx, ty. `picture` (0 or 1) is where the box is taken from; left out, the drawn picture. The same word copies files (section 14); what follows it decides.

Errors: compile 24 no `TO`; run 14 another picture number.

```basic
INK 2 : CIRCLE 30, 30, 20
COPY 0, 0, 60, 60 TO 100, 80
```

### `POINT`, `PIXEL`

```text
POINT(x, y)   PIXEL(x, y)
```

`POINT` is 1 if the pixel is set (not the paper colour), else 0. `PIXEL` is the colour number of the pixel. Off the screen neither reports an error.

```basic
INK 2 : PLOT 100, 100
a = POINT(100, 100)
b = PIXEL(100, 100)
PRINT a; " "; b
```

## 11. Reference: pictures and sprites

There are two pictures, 0 and 1. Sprites are 16 x 16 shapes (0-255) shown as sprites 0-63 over the picture. **Black (colour 0) is see-through in a sprite**, so a shape drawn in the default black ink is invisible: choose another `INK` before you draw what you will `GRAB`.

Rules common to sprites: at most 16 show on one line, lower numbers on top; the bottom 16 lines of the screen show none; `MODE` and `RUN` hide them; shapes stay until power off.

### `PICTURE`

```text
PICTURE draw, show
```

Draws on picture `draw` and shows picture `show` (each 0 or 1). Errors: compile 28; run 14. `PICTURE` also appears in `SAVE ... PICTURE` (section 4).

```basic
PICTURE 1, 0
INK 2 : BLOCK 50, 50, 200, 100
PICTURE 1, 1
PAUSE 60
```

### `FLIP`

```text
FLIP
```

Shows the picture being drawn on and draws on the other, so animation does not flicker.

```basic
INK 2
FOR x = 0 TO 100 STEP 4
  CLS
  BLOCK x, 80, x + 20, 100
  FLIP
NEXT x
```

### `CAMERA`

```text
CAMERA x, y
```

Shows the picture with point x, y at the top left, wrapping round. Negative values work; very large ones (70,000) are error 15. The bottom 16 lines do not move.

```basic
INK 2 : BLOCK 0, 0, 40, 40
FOR x = 0 TO 40
  CAMERA x, 0
  PAUSE 1
NEXT x
```

### `GRAB`

```text
GRAB shape, x, y
```

Stores the 16 x 16 pixels at x, y as shape 0-255. Errors: compile 28; run 14 a shape number out of range.

```basic
INK 2 : BLOCK 0, 0, 15, 15
GRAB 0, 0, 0
CLS
SPRITE 0, 100, 80, 0
```

### `SPRITE`

```text
SPRITE n, x, y, shape [, flip]
```

Shows sprite n (0-63) with a shape (0-255) at x, y. `flip`: 0 as drawn, 1 mirrored, 2 upside down, 3 both. Positions off the screen are allowed. Errors: compile 28; run 14 a number out of range.

```basic
INK 2 : BLOCK 0, 0, 7, 15 : GRAB 0, 0, 0 : CLS
SPRITE 0, 60, 80, 0
SPRITE 1, 100, 80, 0, 1
```

### `MOVE`

```text
MOVE n, x, y
MOVE array(,) [, first]
```

The first form moves sprite n. The second moves many sprites at once from a two-dimensional number array: row i is sprite `first + i` (`first` is 0 if left out).

- With 2 columns (x, y) each sprite is placed; the array is not changed.
- With 4 or more columns (x, y, dx, dy) x and y are moved by dx and dy and bounce at the screen edges, and all four are written back. Further columns are yours. dx and dy run from -255 to 255.
- Set each sprite up with `SPRITE` first; `MOVE` does not show a hidden sprite.
- All sprites of one `MOVE` array change in the same frame, and it waits (at most one frame) for the last change to show, so a loop of it needs no `PAUSE`. Values are rounded to whole numbers.

Errors: compile 28 missing comma, 42 array not `DIM`'d earlier; run 10 not yet `DIM`'d; 14 a column count of 1 or 3, more than 64 rows, rows past sprite 63, or a number out of range (nothing is then changed).

```basic
INK 2 : BLOCK 0, 0, 15, 15 : GRAB 0, 0, 0 : CLS
SPRITE 0, 10, 80, 0
FOR x = 10 TO 200
  MOVE 0, x, 80
  PAUSE 1
NEXT x
```

Eight bouncing squares (BREAK stops it):

```basic
DIM s(8, 4)
INK 2
BLOCK 0, 0, 15, 15 : GRAB 0, 0, 0 : CLS
FOR i = 0 TO 7
  s(i, 0) = i * 24 : s(i, 1) = i * 16 : s(i, 2) = 2 : s(i, 3) = 1
  SPRITE i, s(i, 0), s(i, 1), 0
NEXT i
again: MOVE s(,) : PAUSE 1 : GOTO again
```

### `HIDE`, `SHOW`

```text
HIDE n
SHOW n
```

Hides or shows sprite n (0-63; else run 14).

```basic
INK 2 : BLOCK 0, 0, 15, 15 : GRAB 0, 0, 0 : CLS
SPRITE 0, 100, 80, 0
PAUSE 30 : HIDE 0
PAUSE 30 : SHOW 0
```

### `TOUCH`, `HIT`

```text
TOUCH(n)   HIT(n, m)
```

`TOUCH(n)`: what sprite n has touched since it was last asked: 0 nothing, 1 a sprite, 2 the picture, 3 both. `HIT(n, m)`: 1 if the two shown sprites overlap now. Numbers 0-63 (else run 14). On the FPGA board `HIT` needs a newer build than the public download, where it is always 0.

```basic
INK 2 : BLOCK 0, 0, 15, 15 : GRAB 0, 0, 0 : CLS
SPRITE 0, 10, 80, 0
SPRITE 1, 18, 80, 0
PRINT HIT(0, 1)
PAUSE 2
PRINT TOUCH(0)
```

### `FRAMES`

```text
FRAMES()
```

A frame counter, 0 to 65535, 60 a second.

```basic
t = FRAMES()
PAUSE 60
PRINT FRAMES() - t
```

## 12. Reference: sound

When a program ends, a sound that dies away finishes and a steady one stops. An error, BREAK, `RUN` and `NEW` silence all sound. A `SOUND` typed at the prompt keeps playing until BREAK.

### `BEEP`

```text
BEEP seconds, semitones
```

A note; `semitones` is from middle C, -60 to 69. The program waits for it. Errors: run 15 a negative duration or a pitch out of range.

```basic
BEEP 0.2, 0 : BEEP 0.2, 4 : BEEP 0.4, 7
```

### `CBEEP`

```text
CBEEP milliseconds, semitones, border
```

A loudspeaker note with a border colour. Duration 0 to 32,767; semitones -60 to 69. While it sounds the clock, keys and BREAK are stopped (up to about 33 seconds). Errors: compile 28; run 15 a bad duration or pitch, or a very long note above about 2 kHz.

```basic
CBEEP 200, 0, 2
```

### `SOUND`

```text
SOUND register, value
SOUND chip, register, value
```

Writes a sound chip register. The two-value form writes chip 1, registers 0 to 16 (higher is run 8). The three-value form takes chip 1 or 2, register 0 to 15, value 0 to 255 (else run 14).

```basic
SOUND 7, 62
SOUND 8, 15
SOUND 0, 200
PAUSE 30
SOUND 8, 0
```

### `PLAY`

```text
PLAY a$ [, b$ [, c$]]
PLAY ""
PLAY()
```

Plays up to three voices on the second sound chip while the program goes on. `PLAY ""` stops the tune. `PLAY()` is 1 while a tune plays. On the FPGA board `PLAY` has been tried on a newer build than the public download.

| In the string | Means |
|---|---|
| `c d e f g a b` | notes; capitals are an octave higher |
| `#` `$` before a note | sharp, flat |
| `&` | rest |
| `O0`-`O8` | octave (start 5) |
| `1 3 5 7 9` | length: sixteenth, eighth, quarter, half, whole (start 5) |
| `T60`-`T240` | tempo, first string only (start 120) |
| `V0`-`V15` | volume (start 15) |
| `N` | separates two numbers |
| `))` at the end | repeat this voice for ever |

Command letters are capitals and spaces are ignored. A `T` anywhere in the first string sets the speed. Give voices that repeat the same length. A tune without `))` plays to its end after the program ends; if any voice repeats, the program's end stops the whole tune. A new `PLAY`, `RUN`, `NEW`, BREAK or an error stops it. A tune that ends or stops also silences `SOUND 2`. Ties, dotted notes, triplets, envelope and noise are not available.

Errors: run 15 a bad string (the old tune stops too); run 2 a very complicated third string. More than three strings is `UNEXPECTED TOKEN`.

```basic
PLAY "T150 O5 cdefgabC", "O4 9c9g"
PRINT PLAY()
PAUSE 120
PLAY ""
```

## 13. Reference: keys, input, time and speed

### `INPUT`

```text
INPUT variable
INPUT "prompt"; variable
INPUT "prompt", variable
```

Reads a number or string, ended by ENTER; `variable` may be a number, a string or an element of a number array (not of a string array). One variable per `INPUT`. A number entry takes only the characters of a number (letters are ignored); an empty entry gives 0 or an empty string. DELETE removes the last character.

Errors: compile 43 no variable; 22 no `;` or `,` after the prompt; 42 array not `DIM`'d; `UNEXPECTED TOKEN` for two variables or a string array element.

```basic
INPUT "Name? "; n$
INPUT "Age? "; age
PRINT n$; " "; age + 1
```

### `INKEY$`

```text
INKEY$()
```

The last key pressed and not yet read, or `""`. A held key repeats. Arrow keys give codes 1 left, 2 down, 3 up, 4 right. On a PC or Pi keyboard F1-F5 give 17-21, EDIT 22, Shift+arrows 23-26 (left, right, up, down), Shift+Backspace 27, Shift+EDIT 28, Shift+F1 29 (read them with `CODE`).

```basic
PRINT "press a key"
REPEAT w
  k$ = INKEY$()
  IF k$ <> "" THEN EXIT w
END REPEAT w
PRINT "you pressed "; k$
```

### `KEY`

```text
KEY(n)
```

1 while extra key n (0-30) is held, else 0; always 0 without that key hardware. Other numbers are run 14.

| n | Key | n | Key | n | Key |
|---|---|---|---|---|---|
| 0-3 | Left, Right, Up, Down | 4-8 | F1-F5 | 9 | EDIT |
| 10 | DELETE | 11 | CAPS LOCK | 12 | TRUE VIDEO |
| 13 | INV VIDEO | 14 | GRAPH | 15, 16 | EXTEND left, right |
| 17 | SYMBOL SHIFT right | 18-19 | `-` `=` | 20-22 | `[` `]` `\` |
| 23-24 | `;` `"` | 25-27 | `,` `.` `/` | 28-30 | spare |

```basic
IF KEY(0) THEN PRINT "left is held" ELSE PRINT "left is up"
```

### `STICK`

```text
STICK(n)
```

Joystick 1 or 2: bits 0-3 are the directions, plus 16 for fire; 0 when nothing is pressed. Another number is run 15.

```basic
PRINT STICK(1)
```

### `PAUSE`

```text
PAUSE n
```

Waits `n` frames (1/60 second), `n` from 1 to 65,535. `PAUSE 0` waits for a key. Do not use negative numbers, fractions below 1 or larger numbers.

```basic
PRINT "one"
PAUSE 60
PRINT "two"
```

### `SPEED`, `MAXSPEED`

```text
SPEED n
SPEED()
MAXSPEED()
```

`SPEED` runs the machine at 1, 2, 4 or 8 times speed; a value above the machine's top gives the top; other values are run 14. `SPEED()` is the current speed and `MAXSPEED()` the highest available. On the FPGA board the card's `SPEED.TXT` sets the highest.

```basic
SPEED 8
PRINT SPEED(); " of "; MAXSPEED()
```

## 14. Reference: files and network

`SAVE`, `LOAD` and `VERIFY` are in section 4. Without storage these words give error 21; without a network, error 41.

### `FILES`

```text
FILES ["drive:"]
```

Lists file names, sizes and free bytes, on `c:` unless you give a drive. The argument may be any string expression.

```basic
FILES
```

Typed on the empty line after the last one, this runs at once. To put `FILES` into a program, either:

- type it and press Up (not ENTER) at its end: the line is stored (the cursor stays on that line; Down goes back to the empty last line); or
- go to the line it should come before, press CAPS SHIFT + ENTER to insert a blank line, type it there and press ENTER.

In an empty program Up does nothing, and there is no line to insert before: type the line that will follow `FILES` first, then use the second way.

### `DELETE`

```text
DELETE name$
```

Erases a file; give the extension. Run 22 if it is not there.

```basic
h = OPEN("old.txt", "w") : CLOSE h
DELETE "old.txt"
```

`RUN` it, then type `FILES`: `old.txt` is not listed.

### `COPY` (files)

```text
COPY from$ TO to$
```

Copies a file; give the extensions. Run 22 source not found; 30 copy onto itself. Compile 24 no `TO`.

```basic
h = OPEN("a.txt", "w") : FPRINT h, "hi" : CLOSE h
COPY "a.txt" TO "b.txt"
```

`RUN` it, then type `FILES`: both files are listed.

### `RAMDISK`

```text
RAMDISK kilobytes
```

Makes the RAM disk `m:` (up to 1024). `RAMDISK 0` removes it, with its files. Typed (`:RAMDISK 64`), it says what it did: `RAM DISK 64K` (the size given), or `RAM DISK REMOVED`. Run by a program it gives no message, also in a `PROC` that a typed line calls or inside a typed `FOR` loop (a typed line that leaves the screen blank still shows `OK`). The exception: a typed `:GOTO` into a program outside any `PROC` or loop shows the message. A size that is too large is run 24; using `m:` without a RAM disk is run 21. On the FPGA board the RAM disk is not in the public download yet (section 2).

```basic
RAMDISK 64
```

`RUN` it, then type `FILES "m:"`: the RAM disk is empty, so only the free bytes show. `:RAMDISK 0` removes it and shows `RAM DISK REMOVED`.

### `OPEN`, `CLOSE`, `FPRINT`, `FLINE$`, `FEOF`

```text
OPEN(name$, mode$)
CLOSE handle
FPRINT handle, string
FLINE$(handle)
FEOF(handle)
```

`OPEN` is a function giving a handle 0 to 2; `mode$` is `"r"` read, `"w"` write (new file) or `"a"` append. At most three files are open at once. `FPRINT` writes a string and a line end (strings only: use `STR$` for numbers). `FLINE$` reads one line, up to 255 characters (a longer line comes in pieces). `FEOF` is 1 at the end of the file.

Handles are closed by `NEW`, `RUN`, loading a program and a normal end. They stay open after an error or BREAK.

Errors: run 14 a bad mode; 22 file not found; 23 bad name or drive; 27 no free handle or a bad handle number; 30 the handle is not open, or is open the other way. Compile: 28 `FPRINT` without a comma; 3 `FPRINT` of a number.

```basic
h = OPEN("log.txt", "w")
FPRINT h, "hello"
FPRINT h, STR$(42)
CLOSE h
h = OPEN("log.txt", "r")
REPEAT rd
  IF FEOF(h) THEN EXIT rd
  PRINT FLINE$(h)
END REPEAT rd
CLOSE h
```

### `NETID`

```text
NETID number
```

Takes a number (1 to 64) for this machine on the network. See "Web and network" in section 4. Without a network it is run 41.

```text
NETID 2
h = OPEN("n:3", "w")
FPRINT h, "hello machine 3"
CLOSE h
```

## 15. Reference: low level

These can crash the machine or upset it until a reset.

- `PEEK`, `POKE` and `USR` at 16384-40959 reach the ordinary memory, **not** the screen: poking 16384 shows nothing. 30720 to 32767 is kept free for your machine code.
- ROM cannot be written. The area from 40960 up belongs to the system, except the user characters at 61824 and at 65280 up.
- Video memory is not reachable with `POKE`; use `MEMCOPY` or the drawing statements.

### `PEEK`, `POKE`

```text
PEEK(address)
POKE address, value
```

Read and write a byte. Addresses 0 to 65,535 (larger is run 15). Only the low 8 bits of the value are stored.

```basic
POKE 30720, 42
PRINT PEEK(30720)
```

### `USR`

```text
USR(address)
```

Calls machine code and gives its result as a number. The code must leave the system's banks, ports and stack alone.

```basic
POKE 30720, 201
x = USR(30720)
PRINT "back"
```

### `IN`, `OUT`

```text
IN(port)
OUT port, value
```

Read and write a hardware port, 0 to 65,535 (else run 15). `OUT` to a port whose low byte is $27 or $2F is refused (run 15).

```basic
OUT 254, 2
PRINT IN(254)
```

### `REG`

```text
REG register, value
```

Writes a hardware register; both 0 to 255 (else run 14). Registers $10-$1F, $30-$3F, $4A and $F0-$FF are refused (run 15). Other writes go straight to the hardware and can leave the screen, keyboard, files or network in a state the ROM does not expect, until `NEW` or a reset. `NEW` does not close network handles opened with `REG`; a reset does. `REG 65, n` sets a mode without clearing video memory.

```basic
REG 0, 0
PRINT "done"
```

### `MEMCOPY`

```text
MEMCOPY source_bank, source_address, target_bank, target_address, length
```

A fast copy. Bank 255 is ordinary memory (addresses 16384-40959), 256-319 are video memory (8K each), and 254, as a source only, fills with the byte given as the address. Length 0 to 65,535. Added memory banks are refused. A copy into video memory moves bytes only, so colours or FLASH may not match. On the FPGA board an older build gives error 15 for banks 256-319. `FILL` overwrites banks 312-317 (fewer in modes 1-4).

Errors: compile 28; run 14 a bad bank number; 15 a bad address or length.

```basic
MEMCOPY 254, 65, 255, 30720, 8
PRINT CHR$(PEEK(30727))
```

## 16. Messages and error codes

Some messages are words: `STACK OVERFLOW`, `OUT OF MEMORY`, `ARRAY SIZE MISMATCH`, `BREAK`, `PROGRAM FULL`, `NAME TOO LONG`, `NESTING TOO DEEP`, `TOO MANY VARIABLES`, `UNEXPECTED TOKEN`. The rest are `SYNTAX ERROR n` (nothing ran) or `RUNTIME ERROR n`. `SAVE` and `LOAD` have their own replies (section 4).

### Compile errors
| Code | Cause |
|---|---|
| 1, 39 | too many names |
| 2 | unknown word or bad statement |
| 3 | an expression expected; a number where a string is needed, or the reverse |
| 5, 6, 45, 55, 62 | out of compile memory (`OUT OF MEMORY`); 62 also for more than 819 nested `FOR` loops |
| 7 | `GOTO` to a missing label |
| 8, 9 | `IF` without `THEN`; `IF` not closed or wrongly nested |
| 10, 11 | `FOR` without a variable, without `TO` |
| 12 | no label after `GOTO` |
| 13-20 | `CALL` or `PROC` written wrongly (16: no `ENDP`) |
| 22 | missing comma (`PLOT`, `POKE`, `SOUND`, `AT` ...) |
| 23, 24, 25 | `LINE` punctuation; 24 also `COPY` without `TO`, `SAVE`/`LOAD` in a program without `PICTURE` |
| 26 | wrong number or type of arguments |
| 27 | a ninth parameter or local, or a name twice |
| 28 | missing comma in a drawing, sprite or `FPRINT` statement |
| 29-31 | function: no `(`, `,` or `)` |
| 32-37 | `DIM` written wrongly (32 also `LPRINT`; 35 also a written size of 0) |
| 38 | array used with another number of dimensions, or `DIM` of an array parameter in its own `PROC` |
| 41, 42 | array index not closed; array not `DIM`'d earlier (assignment, `INPUT`, `MOVE`, array argument) |
| 47 | `DIMN` of an array that is not `DIM`'d |
| 43 | `INPUT` without a variable |
| 44, 58 | `EXIT` without `FOR` or a loop name; 58 also a missing name after `REPEAT`, `SELECT` without `ON`, `WHEN` without `ERROR` |
| 46, 48-54 | `DIMN` or `DEF FN` written wrongly |
| 56, 57, 63 | wrong `NEXT`; label or name defined twice; `EXIT FOR` outside a loop |
| 59 | block not closed (`REPEAT`, `WHEN`), or `EXIT` with no such loop |
| 60, 61 | nesting too deep; name too long |
| 64 | unexpected token |
| 65, 66 | `FOR` without `NEXT`; missing `)` |
| 68 | `DIM` of a function's name |
| 69 | `SELECT`: expected `=`, `ELSE` or `END SELECT` |
| 71 | immediate statement defined a label, `PROC` or `FN` |

### Run-time errors
| Code | Cause |
|---|---|
| 2, 6 | `STACK OVERFLOW`: expression too complex; recursion or loops too deep |
| 5 | division by zero, `TAN(90)` |
| 7 | `NEXT` or `ENDP` with no frame (jumped into a loop; `CLEAR` in a loop) |
| 8 | `SOUND` register |
| 10, 11 | index or size out of range; fraction where a whole number is needed |
| 12 | bad `MODE` |
| 14 | value out of range (windows, sprites, `SPEED`, `KEY`, `REG`, `MEMCOPY`, `SOUND` chip, file mode) |
| 15 | bad argument (`SQR(-1)`, `LN(0)`, `CHR$(256)`, `PEEK`, `OUT` or `FONT` address, `STICK`, `CAMERA`, `BEEP`, `CBEEP`, `PLAY` string, refused register or port) |
| 21, 22, 23 | no media; file not found; bad name or drive |
| 24, 25, 26 | disk full; read only; read or write failed, or bad picture file |
| 27 | no free handle, or bad handle number |
| 28 | storage could not keep up (underrun) |
| 29, 30, 31 | aborted; wrong state (closed handle, wrong direction, copy onto itself); no answer |
| 41-44 | network off or absent; not found; address refused; too big |
| 45-48 | failed; no such handle; data lost; not allowed now |
| 49, 50, 51 | nobody there; host cannot link; number taken |
| 64 | `OUT OF MEMORY` |
| 65 | `ARRAY SIZE MISMATCH`; or an array argument with other dimensions |
| 66 | `BREAK` |
| 67 | result too big |

## 17. Limits

| What | Limit |
|---|---|
| program | memory; up to 65,535 lines |
| line | 255 characters |
| name | 31 characters |
| string | 255 characters; a string-array element 254 |
| different number names, string names | 4,032 each; arrays 4,095. The run area (about 14K) is shared with recursion: a program with a few thousand names may compile and then fail with `OUT OF MEMORY` at `RUN` |
| array | 4 dimensions (string arrays 1); sizes to 65,535 |
| free memory | about 465K with 512K fitted (`FREE()`) |
| nesting | brackets 105, block `IF` 317, `REPEAT` 317, `FOR` 819 (`FOR` and `REPEAT` share the 819) |
| decimal values waiting in one expression | 8 (4 with 252 or more number names) |
| parameters, locals | 8 and 8 |
| open files | 3 |
| windows | 6 |
| sprites, shapes | 64 and 256 |
| RAM disk | 1024K |

Recursion depth depends on how many values a procedure saves (parameters and locals), in a small program:

| Values saved | Levels |
|---|---|
| 1 | 10,585 |
| 2 | 6,247 |
| 4 | 3,438 |
| 8 | 1,800 |
| 16 | 918 |

Known faults:

- **Array subscripts past 32,767 cannot be reached** (error 11), although `DIM` accepts sizes up to 65,535, and `DIMN` of such an array gives a wrong, negative number.
- After BREAK in a `PROC` whose local array has the name of an array loaded with `LOAD ... ARRAY`, typed statements may show the local one if the program never `DIM`s that name outside the `PROC`.
- Do not use `CLEAR` in a `PROC` with local arrays: a local with the name of a loaded array can then write into the loaded one.
- A key pressed during a run and not read dismisses the program's last screen as soon as the program ends.
- In the 256-wide modes `CIRCLE`, `FILL`, `BLOCK` and `FRAME` wrap x and the radius at 256 instead of stopping at the edge.

## 18. Coming from Leap or Sinclair BASIC
- Not there: line numbers, `LET`, `GOSUB`, `RETURN`, `READ`, `DATA`, `DRAW`, `MERGE`, `CONTINUE`, string slicing (use `MID$`), `LPRINT`, `LLIST`, tape, packages (`LOAD ... EXT`), `ULAPLUS`.
- `INT` rounds down (Leap cut toward zero). `DIV` and `MOD` still cut toward zero.
- `IF c THEN PRINT 1` now ends at the end of its line. An old program with more lines and `ENDIF` below it must put `THEN` last on its line.
- `PLOT` counts y from the top.
- The stock screen at 16384 is not the picture.
- System variables moved; do not rely on old addresses.

## 19. Index of all words

| Word | Kind | Entry |
|---|---|---|
| `ABS` | function | ABS, SGN, INT (section 8) |
| `ACS` | function | SIN, COS, TAN, ASN, ACS, ATN (section 8) |
| `ALL` | sub-word | SAVE ... ALL, LOAD ... ALL (program and variables) (section 4) |
| `AND` | keyword | AND, OR, NOT (section 5) |
| `ARRAY` | sub-word | SAVE ... ARRAY, LOAD ... ARRAY (arrays) (section 4) |
| `ASN` | function | SIN, COS, TAN, ASN, ACS, ATN (section 8) |
| `AT` | keyword | AT, TAB (section 9) |
| `ATN` | function | SIN, COS, TAN, ASN, ACS, ATN (section 8) |
| `ATTR` | function | ATTR (section 9) |
| `BANKS` | function | FREE, BANKS (section 8) |
| `BEEP` | keyword | BEEP (section 12) |
| `BLOCK` | keyword | BLOCK, FRAME, INVERT (section 10) |
| `BORDER` | keyword | BORDER (section 9) |
| `BRIGHT` | keyword | BRIGHT, FLASH, INVERSE, OVER (section 9) |
| `CALL` | keyword | PROC, ENDP, CALL (section 7) |
| `CAMERA` | keyword | CAMERA (section 11) |
| `CBEEP` | keyword | CBEEP (section 12) |
| `CHR$` | function | LEN, CODE, CHR$ (section 8) |
| `CIRCLE` | keyword | CIRCLE (section 10) |
| `CLEAR` | keyword | CLEAR (section 7) |
| `CLOSE` | keyword | OPEN, CLOSE, FPRINT, FLINE$, FEOF (section 14) |
| `CLS` | keyword | CLS (section 9) |
| `CODE` | function, sub-word | SAVE ... CODE, LOAD ... CODE, VERIFY ... CODE (memory blocks) (section 4); LEN, CODE, CHR$ (section 8) |
| `COPY` | keyword | COPY (screen boxes) (section 10); COPY (files) (section 14) |
| `COS` | function | SIN, COS, TAN, ASN, ACS, ATN (section 8) |
| `CPLOT` | keyword | CPLOT (section 10) |
| `DEF` | keyword | DEF FN, FN (section 7) |
| `DEG` | function | PI, RAD, DEG (section 8) |
| `DELETE` | keyword | DELETE (section 14) |
| `DIM` | keyword | DIM (section 7) |
| `DIV` | function | DIV, MOD (section 8) |
| `ELSE` | keyword | IF, THEN, ELSEIF, ELSE, ENDIF (section 6) |
| `ELSEIF` | keyword | IF, THEN, ELSEIF, ELSE, ENDIF (section 6) |
| `END` | keyword | REPEAT, END REPEAT (section 6); SELECT ON, END SELECT (section 6); END, STOP (section 6); WHEN ERROR, END WHEN (section 7) |
| `ENDIF` | keyword | IF, THEN, ELSEIF, ELSE, ENDIF (section 6) |
| `ENDP` | keyword | PROC, ENDP, CALL (section 7) |
| `ERROR` | sub-word | WHEN ERROR, END WHEN (section 7) |
| `EXIT` | keyword | EXIT, EXIT FOR (section 6) |
| `EXP` | function | SQR, EXP, LN (section 8) |
| `FEOF` | function | OPEN, CLOSE, FPRINT, FLINE$, FEOF (section 14) |
| `FILES` | keyword | FILES (section 14) |
| `FILL` | keyword | FILL (section 10) |
| `FLASH` | keyword | BRIGHT, FLASH, INVERSE, OVER (section 9) |
| `FLINE$` | function | OPEN, CLOSE, FPRINT, FLINE$, FEOF (section 14) |
| `FLIP` | keyword | FLIP (section 11) |
| `FN` | keyword | DEF FN, FN (section 7) |
| `FONT` | keyword | FONT (section 9) |
| `FOR` | keyword | FOR, TO, STEP, NEXT (section 6); EXIT, EXIT FOR (section 6) |
| `FPRINT` | keyword | OPEN, CLOSE, FPRINT, FLINE$, FEOF (section 14) |
| `FRAME` | keyword | BLOCK, FRAME, INVERT (section 10) |
| `FRAMES` | function | FRAMES (section 11) |
| `FREE` | function | FREE, BANKS (section 8) |
| `GOTO` | keyword | GOTO (section 6) |
| `GRAB` | keyword | GRAB (section 11) |
| `HIDE` | keyword | HIDE, SHOW (section 11) |
| `HIT` | function | TOUCH, HIT (section 11) |
| `IF` | keyword | IF, THEN, ELSEIF, ELSE, ENDIF (section 6) |
| `IN` | function | IN, OUT (section 15) |
| `INK` | keyword | INK, PAPER (section 9) |
| `INKEY$` | function | INKEY$ (section 13) |
| `INPUT` | keyword | INPUT (section 13) |
| `INSTR` | function | INSTR (section 8) |
| `INT` | function | ABS, SGN, INT (section 8) |
| `INVERSE` | keyword | BRIGHT, FLASH, INVERSE, OVER (section 9) |
| `INVERT` | keyword | BLOCK, FRAME, INVERT (section 10) |
| `KEY` | function | KEY (section 13) |
| `LEFT$` | function | LEFT$, RIGHT$, MID$ (section 8) |
| `LEN` | function | LEN, CODE, CHR$ (section 8) |
| `LINE` | keyword | LINE (section 10) |
| `LIST` | command | LIST (section 3) |
| `LN` | function | SQR, EXP, LN (section 8) |
| `LOAD` | keyword | SAVE, LOAD, VERIFY (programs) (section 4); SAVE ... ALL, LOAD ... ALL (program and variables) (section 4); SAVE ... CODE, LOAD ... CODE, VERIFY ... CODE (memory blocks) (section 4); SAVE ... ARRAY, LOAD ... ARRAY (arrays) (section 4); SAVE ... PICTURE, LOAD ... PICTURE (section 4) |
| `LOWER$` | function | UPPER$, LOWER$ (section 8) |
| `LPRINT` | keyword | LPRINT (section 9) |
| `MAXSPEED` | function | SPEED, MAXSPEED (section 13) |
| `MEMCOPY` | keyword | MEMCOPY (section 15) |
| `MENU` | command | MENU (section 3) |
| `MID$` | function | LEFT$, RIGHT$, MID$ (section 8) |
| `MOD` | function | DIV, MOD (section 8) |
| `MODE` | keyword | MODE (section 9) |
| `MOVE` | keyword | MOVE (section 11) |
| `NETID` | keyword | NETID (section 14) |
| `NEW` | command | NEW (section 3) |
| `NEXT` | keyword | FOR, TO, STEP, NEXT (section 6) |
| `NOT` | keyword | AND, OR, NOT (section 5) |
| `ON` | sub-word | SELECT ON, END SELECT (section 6) |
| `OPEN` | function | OPEN, CLOSE, FPRINT, FLINE$, FEOF (section 14) |
| `OR` | keyword | AND, OR, NOT (section 5) |
| `OUT` | keyword | IN, OUT (section 15) |
| `OVER` | keyword | BRIGHT, FLASH, INVERSE, OVER (section 9) |
| `PALETTE` | keyword | PALETTE (section 9) |
| `PAN` | sub-word | WINDOW, SCROLL, PAN (section 9) |
| `PAPER` | keyword | INK, PAPER (section 9) |
| `PAUSE` | keyword | PAUSE (section 13) |
| `PEEK` | function | PEEK, POKE (section 15) |
| `PI` | function | PI, RAD, DEG (section 8) |
| `PICTURE` | keyword, sub-word | SAVE ... PICTURE, LOAD ... PICTURE (section 4); PICTURE (section 11) |
| `PIXEL` | function | POINT, PIXEL (section 10) |
| `PLAY` | function, keyword | PLAY (section 12) |
| `PLOT` | keyword | PLOT (section 10) |
| `POINT` | function | POINT, PIXEL (section 10) |
| `POKE` | keyword | PEEK, POKE (section 15) |
| `PRINT` | keyword | PRINT (section 9) |
| `PROC` | keyword | PROC, ENDP, CALL (section 7) |
| `RAD` | function | PI, RAD, DEG (section 8) |
| `RAMDISK` | keyword | RAMDISK (section 14) |
| `RANDOMISE` | keyword | RND, RANDOMISE (section 8) |
| `REG` | keyword | REG (section 15) |
| `REM` | keyword | REM (section 6) |
| `REPEAT` | keyword | REPEAT, END REPEAT (section 6) |
| `RIGHT$` | function | LEFT$, RIGHT$, MID$ (section 8) |
| `RND` | function | RND, RANDOMISE (section 8) |
| `RUN` | command | RUN (section 3) |
| `SAVE` | keyword | SAVE, LOAD, VERIFY (programs) (section 4); SAVE ... ALL, LOAD ... ALL (program and variables) (section 4); SAVE ... CODE, LOAD ... CODE, VERIFY ... CODE (memory blocks) (section 4); SAVE ... ARRAY, LOAD ... ARRAY (arrays) (section 4); SAVE ... PICTURE, LOAD ... PICTURE (section 4) |
| `SCROLL` | sub-word | WINDOW, SCROLL, PAN (section 9) |
| `SELECT` | keyword | SELECT ON, END SELECT (section 6) |
| `SGN` | function | ABS, SGN, INT (section 8) |
| `SHOW` | keyword | HIDE, SHOW (section 11) |
| `SIN` | function | SIN, COS, TAN, ASN, ACS, ATN (section 8) |
| `SOUND` | keyword | SOUND (section 12) |
| `SPEED` | function, keyword | SPEED, MAXSPEED (section 13) |
| `SPRITE` | keyword | SPRITE (section 11) |
| `SQR` | function | SQR, EXP, LN (section 8) |
| `STEP` | keyword | FOR, TO, STEP, NEXT (section 6) |
| `STICK` | function | STICK (section 13) |
| `STOP` | keyword | END, STOP (section 6) |
| `STR$` | function | STR$, VAL (section 8) |
| `TAB` | keyword | AT, TAB (section 9) |
| `TAN` | function | SIN, COS, TAN, ASN, ACS, ATN (section 8) |
| `THEN` | keyword | IF, THEN, ELSEIF, ELSE, ENDIF (section 6) |
| `TO` | keyword | FOR, TO, STEP, NEXT (section 6) |
| `TOUCH` | function | TOUCH, HIT (section 11) |
| `UPPER$` | function | UPPER$, LOWER$ (section 8) |
| `USR` | function | USR (section 15) |
| `VAL` | function | STR$, VAL (section 8) |
| `VERIFY` | command | SAVE, LOAD, VERIFY (programs) (section 4); SAVE ... CODE, LOAD ... CODE, VERIFY ... CODE (memory blocks) (section 4) |
| `WHEN` | keyword | WHEN ERROR, END WHEN (section 7) |
| `WINDOW` | keyword | WINDOW, SCROLL, PAN (section 9) |
