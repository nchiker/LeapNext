# LeapNext user manual (full draft, build `e041676ca8f1`, 2026-12-24)

LeapNext is a BASIC ROM for the Hardware-IDE "full machine": SCLD 2 video, banked memory (512K or more), and storage on `c:`.
It grew from 2068 Leap V2. There is no tape, no printer, no packages and no ULAplus. All statements are built in.

This draft covers everything up to and including user windows. It describes the simulator: the facts come from the source,
the design notes, and programs run on the ROM in the simulator's core. Nobody has read the whole draft against a screen.

## A first program
```
new
INPUT "Name? "; name$
FOR i = 1 TO 3
  PRINT "Hello, "; name$
NEXT i
```
Then type `run`. Each line you type is stored; `run` starts it.

## Not tried on real hardware
- Nothing built after stage P5 (arrays, strings, numbers) has been tried on a Pi 400: pictures, sprites, file words, network, `SPEED`, keys, `REG`, `MEMCOPY`, `REPEAT`, `SELECT ON`, `WHEN ERROR`, `PLAY`, string and array parameters, the program coming back after Reset, `SAVE ... ALL`, windows. The owner typed on a P5 build (2026-12-15).

### The FPGA board
Reported by the Hardware-IDE project (its notes of 2026-12-23 and 24), not checked by us:
- LeapNext has run on the board at 1x, 2x, 4x and 8x, in picture modes 1 to 4, with no tearing and the same sound.
- Not built on the board yet: storage (`c:` and `m:`, so no `SAVE`, `LOAD` or file words), the second sound chip
  (`PLAY` and `SOUND 2` are silent), the extra PC keys, sprites, modes 5 and 6, the network, and copying to video memory
  (`MEMCOPY` to banks 256-319 is error 15).
- Without sprites `TOUCH(n)` and `HIT(n, m)` are 0.
- Windows: an open window is not protected on the board yet; text on the main screen draws over it.
- `COPY` from another picture may not work yet: not tried there.

## 1. Starting
The machine starts in the editor: 64 columns, an empty program, a status line at the bottom. A machine with less than 512K shows `LeapNext needs 512K of RAM.` and stops.

A program is a list of lines. There are no line numbers. Type a line and press ENTER. Then type `RUN`.
A line that starts with `:` is not stored: it runs at once. `RUN`, `LIST`, `NEW`, `SAVE`, `LOAD` and `VERIFY` are
commands and are typed without the colon. Any other statement typed without a colon is stored as a program line.

### Reset
- After Reset your program comes back, and row 23 says `PROGRAM KEPT`. Variables and the screen do not come back. `NEW` removes the program.
- Hold `N` during Reset, until the picture appears, to start with an empty program.
- A Reset during `LOAD` gives an empty program.
- A Reset at the very moment a line is being stored or deleted can also give an empty program.
- A long press or power off may lose the program. Save your work.
- Reset closes open files and network links.

## 2. The editor

### Keys
| Key | Does |
|---|---|
| ENTER | stores the line, goes to the next |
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

The F keys, EDIT and the Shift combinations on arrows and Backspace need the new keys (the PC or Pi keyboard). A bare 2068 keyboard has only the CAPS SHIFT forms.

### What you see
- Keywords are bold and coloured. Strings and `REM` text have their own colours. Built-in function names before `(` show in dark green capitals. The line being typed stays plain.
- A new line starts with the same indent as the line above.
- The status line shows `LINE n/m` (cursor line, lines in the program) and `COL n`.
- A line may hold up to 255 characters. It wraps on screen.

A key pressed while a program runs is remembered. If the program does not read it (`INKEY$`, `INPUT`, `PAUSE 0`), it
dismisses the program's last screen as soon as the program ends.

### Commands you type
| Command | Does |
|---|---|
| `RUN` | compiles the whole program, then runs it with fresh variables |
| `LIST` | lists the program, a page at a time. A key goes on; BREAK stops |
| `NEW` | erases the program, variables and stored arrays. No question asked |
| `: statement` | runs a statement at once, for example `: PRINT x` |
| `SAVE`, `LOAD`, `VERIFY` | files (section 3) |

After a program stops, its variables stay. `: PRINT x` and `: GOTO label` use them. Any change to the program ends this. A statement typed with `:` may not define a label, `PROC` or `DEF FN` (error 71). The other file words are typed with a colon: `:FILES`, `:COPY`, `:DELETE "x"`, `:RAMDISK 64`.

After a compile error the editor shows the bad line at once, with `LINE n`. After a run-time error the message ends with `LINE n`, for example `RUNTIME ERROR 5 LINE 3`.

## 3. Saving and loading

### Names and drives
- `c:` is the SD card (the default). `m:` is a RAM disk. `w:` is the web (read only). `n:` is another machine.
- Names are 8.3: 1-8 characters, then optionally a dot and 1-3. Allowed: letters, digits, `_`, `-`. Case does not matter.
- A program gets `.BAS` if you type no extension. `CODE` and pictures get `.TAP`, arrays get `.ARR`, a program saved with its variables gets `.LNS`.

### Programs
```
SAVE "game"
LOAD "game"
VERIFY "game"
LOAD "m:test"
```
A `.BAS` file is plain text, one line per program line. You can write one on a PC and load it. `LOAD` accepts CR, LF or CRLF and skips empty lines. `VERIFY` compares exact bytes, so a PC file with LF ends fails it.

Replies: `SAVED`, `LOADED`, `VERIFIED`, `VERIFY FAILED`, `BAD FILE`, `SYNTAX ERROR`, `PROGRAM FULL`, `RUNTIME ERROR n`.

`SAVE`, `LOAD` and `VERIFY` are typed without a colon. To keep the variables too, see below.

### Program and variables
```
SAVE "game" ALL
LOAD "game" ALL
```
These are typed commands. The file gets `.LNS` if you type no extension. A plain `LOAD "game.lns"` of such a file says
`BAD FILE` (and `LOAD "game"` looks for `game.BAS`). There is no `VERIFY ... ALL`.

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

### Memory blocks
```
SAVE "pic" CODE 30720,256
LOAD "pic" CODE
LOAD "pic" CODE 30720
VERIFY "pic" CODE
```
Addresses `$A000-$DFFF` (40960-57343) and the system areas `$E000-$F17F` and `$F228-$FEFF` are refused. Start at 16384 or above.

### Arrays
```
SAVE "scores" ARRAY a
LOAD "scores" ARRAY a
SAVE "names" ARRAY n$
```
These are typed commands, used after the program has run (the array must exist to be saved). A keyword as the array name (`LOAD "x" ARRAY print`) is `SYNTAX ERROR`; a string array may still be called `print$`. A loaded array is kept in the array store until `NEW`. A later `DIM` of the same name must have the same shape, or you get `ARRAY SIZE MISMATCH`. `SAVE` of an array that does not exist says `ARRAY NOT DIMD`.

### Pictures
`SAVE "shot" PICTURE` and `LOAD "shot" PICTURE` are program statements. They save or load the picture being drawn on, with its colours. Loading a picture from another mode switches the mode. Typed without a colon, the line is stored in the program; `:SAVE "shot" PICTURE` does it at once.

### Listing and managing files
| Statement | Does |
|---|---|
| `FILES` or `FILES "m:"` | lists names and sizes, and free bytes |
| `DELETE "old.bas"` | erases a file (give the extension) |
| `COPY "a.txt" TO "b.txt"` | copies a file (give extensions) |
| `RAMDISK 256` | makes `m:` of 256K (up to 1024). `RAMDISK 0` removes it |

The first argument of `FILES` and `COPY` may be any string expression (`COPY a$ + "B.BAS" TO "CD.BAS"`).

### File handles
```
h = OPEN("log.txt", "w")
FPRINT h, "hello"
CLOSE h
h = OPEN("log.txt", "r")
REPEAT rd
  IF FEOF(h) THEN EXIT rd
  PRINT FLINE$(h)
END REPEAT rd
CLOSE h
```
- `OPEN(name$, mode$)`: mode `"r"`, `"w"` or `"a"`. Gives a handle 0-2. Three files at most (a fourth is error 27).
- `FPRINT h, a$` writes a string and a line end. Strings only: use `STR$` for numbers.
- `FLINE$(h)` reads a line (up to 255 characters; a longer line comes in pieces).
- `FEOF(h)` is 1 at the end.
- Handles are closed by `NEW`, `RUN`, loading a program and a normal end. They stay open after an error or BREAK.

### Web and network
```
LOAD "w:host/path"
: COPY "w:host/path" TO "c:file.txt"
h = OPEN("w:host/path", "r")
NETID 2
SAVE "n:3"
LOAD "n:2"
h = OPEN("n:3", "w")
```
- `w:` reads only. A file over 1 MB gives error 44.
- `NETID k` takes number k for this machine. `n:k` (1-64) talks to machine k. `n:0` sends text to all.
- `SAVE "n:k"` and `LOAD "n:k"` move a program between two LeapNext machines. `LOAD "n:k"` waits, with no time limit, until the program arrives; BREAK ends the wait. They do not work with the stock ROM of Hardware-IDE.
- On the simulator a web request gives up after 15 seconds of silence or 60 seconds in all (error 45); if the host never
  answers at all, error 31 after about 60 seconds. BREAK works.

## 4. The language

### Lines, names, labels
- Keywords may be typed in any case. Several statements on a line are separated by `:`.
- `REM text` is a remark to the end of the line.
- A name starts with a letter, then letters, digits or `_`. Up to 31 characters. String names end in `$`. Case does not matter.
- Keywords and function names cannot be variable names. Programs brought from Leap should watch for the newer words:
  `save`, `load`, `move`, `show`, `hide`, `grab`, `sprite`, `touch`, `hit`, `repeat`, `select`, `key`, `speed`,
  `play`, `reg`, `copy`, `frames`, `window`. (`scroll` and `pan` are still free.)
- A numeric function's name is not an array name either (`DIM key(3)` is error 68). The names of string functions
  (`mid`, `left`, ...) stay free for numeric arrays.
- A label is a name and a colon: `again:`. `GOTO again` jumps to it.

### Numbers and strings
- Whole numbers and decimal numbers (about 9 digits, up to about 1.7E38). No hex or exponent notation.
- A number that is whole prints without decimals: `PRINT 65535` shows `65535`. Trailing zeros are dropped.
- True is 1, false is 0. Any non-zero value counts as true.
- Strings hold up to 255 characters. A join longer than that is cut.

### Operators (tightest first)
| Operator | Notes |
|---|---|
| `^` | power. `2^3^2` = 512. `-2^2` = -4. `0^0` = 1 |
| `-` (sign) | |
| `*` `/` | |
| `+` `-` | `+` also joins strings |
| `=` `<>` `<` `>` `<=` `>=` | numbers and strings |
| `NOT`, `AND`, `OR` | give 0 or 1; `AND` and `OR` stop early |

Brackets nest to 105 levels. A negative number to a fractional power is error 15. `0^-1` is error 5.

### Variables and arrays
There is no `LET`: `x = 5`, `a$ = "hi"`.
```
DIM a(10)          : REM a(0) to a(9)
DIM grid(8, 8)     : REM up to 4 dimensions
DIM w$(5, 20)      : REM 5 strings, 19 characters each
a(3) = 2.5
```
- Numeric arrays hold any number. Indexes start at 0; memory sets the real limit (about 450K on 512K).
- Sizes may be calculated: a whole number from 1 to 65,535 (`DIM a(FREE() / 16)`). A fraction is error 11, zero or less
  error 10 (a written `0` is `SYNTAX ERROR 35`), and 65,536 or more error 64.
- **Use subscripts up to 32,767 only.** A larger array is accepted, but subscripts past 32,767 give error 11, and
  `DIMN` of a size above 32,767 gives a wrong (negative) number. Both are known faults.
- String arrays have one dimension. The second number is the width, 2-255, default 16. An element holds width - 1 characters (at most 254).
- `DIMN(a)` gives the first dimension of a numeric array.
- An array must be `DIM`'d earlier in the program text than the lines that use it (otherwise a `SYNTAX ERROR`: 42 for
  an assignment, `INPUT` or `MOVE`; in an expression `UNEXPECTED TOKEN`).
- One array name has one number of dimensions in the whole program. A second `DIM` with another number of dimensions is error 38 (`DIM a(3)` then `DIM a(3, 3)`); with the same number it makes a new, empty array, for example after `CLEAR`. Without `CLEAR`, a larger `DIM` takes new memory and the old is given back only by `CLEAR` or `RUN`. A `DIM` of an array parameter in its own `PROC` is also error 38. A stored array (`LOAD ... ARRAY`) keeps its elements when the new `DIM` has its shape, and is error 65 otherwise; a stored string array also keeps its width.
- After a program stops inside a `PROC` whose own array has a stored array's name, typed statements read the stored array,
  provided the program also `DIM`s that name outside the `PROC`; if not, they show the `PROC`'s array until the next `RUN`.

### Flow
**IF.** Block form:
```
IF x > 3 THEN
  PRINT "big"
ELSEIF x > 1 THEN
  PRINT "middle"
ELSE
  PRINT "small"
ENDIF
```
One-line form: if something follows `THEN` on the line, the body runs to the end of that line. No `ENDIF` is needed.
```
IF x THEN PRINT 1 ELSE PRINT 2
IF x = 0 THEN GOTO done
done: PRINT "next"
```
`NEXT` cannot be in a one-line IF (error 56). A block IF cannot be inside a one-line IF (error 9). The one-line body
ends where its line ends, also after `REM` or a trailing `:`. `ELSEIF` and `ENDIF` may close it on the same line.

**FOR.**
```
FOR i = 1 TO 10 STEP 2
  IF i = 7 THEN EXIT FOR
  PRINT i
NEXT i
```
`STEP` and the name after `NEXT` are optional. `EXIT FOR` reached without its `FOR` (by `GOTO` into the loop) is error 7.

**REPEAT.** The name is required.
```
n = 0
REPEAT loop
  n = n + 1
  IF n > 5 THEN EXIT loop
END REPEAT loop
```
`EXIT name` leaves that loop, from any depth; inner `FOR` loops are left cleanly. `NEXT`, `EXIT FOR` and `EXIT name`
do not reach out of a `PROC`. A `REPEAT` must be closed by `END REPEAT` with its own name (error 59); `EXIT` with neither
`FOR` nor a name is error 58.

**SELECT ON.** Numbers only (a string is error 3). The first matching arm runs; there is no fall-through. Statements may
follow `:` on the arm's line or stand on the next lines. `END` or `STOP` in an arm still stops the program.
```
SELECT ON n
  = 1 : PRINT "one"
  = 2, 3 TO 5
    PRINT "few"
  ELSE
    PRINT "many"
END SELECT
```

**GOTO, END, STOP.** `GOTO label`. `END` and `STOP` stop the program.

### Procedures and functions
```
CALL box(3, 4)
END
PROC box(w, h; area)
  area = w * h
  PRINT area
ENDP
```
```
DEF FN sq(x) = x * x
DEF FN twice$(s$) = s$ + s$
PRINT FN sq(5); FN twice$("ab")
```
- Up to 8 parameters; a `PROC` also up to 8 locals after `;`. `PROC p()` and `CALL p()` are allowed. A call with the wrong number or type of arguments is error 26.
- Numbers and strings are copied. Arrays are shared: `a()` for one dimension, `a(,)` for two, `w$()` for strings. The procedure changes your array.
- Numeric locals start at 0, string locals empty, local arrays not yet DIM'd.
- Scope is dynamic: a called procedure sees the caller's locals.
- A string local starts empty. A local array starts not `DIM`'d; the body `DIM`s it, once in each call.
- `DEF FN` takes number, string and array parameters, no locals. `f` and `f$` are two functions; a string function's
  name is up to 30 characters before the `$`.
- A `DIM a(...)` run while `a` is a parameter acts on the caller's array.
- After an error, BREAK or `END` inside a procedure, its parameters and locals stay bound until `RUN`.
- Recursion is allowed: over 10,000 levels of a one-parameter procedure in an empty program (see the table). Runaway
  recursion ends with `STACK OVERFLOW` after about 13 seconds; BREAK stops it at once.
- Do not: use `GOTO` into or out of a `PROC`; use `CLEAR` in a `PROC` with local arrays; DIM a local array twice in one call.
- After `CLEAR` inside a `PROC`, callers' strings are empty and their arrays gone.
- Do not `GOTO` from one `PROC` into another. A `GOTO` out of a `PROC` uses up one level each time.
- Three string arguments of any form work. A fourth with something joined to it can give error 2, and a fifth plain
  string variable does.
- A head name `a()` or `w$()` makes `a(` or `w$(` an array in the whole program; a plain string `w$` can then not be read.
  Numbers are not affected (`a` and `a()` work together).
- At most 8 decimal numbers may wait at once in one expression (4 with 252 or more number names); more is error 2.

**Depth.** A level costs more when a procedure saves more values (parameters and locals):

| Values saved | Levels in the smallest program |
|---|---|
| 1 | 10,585 |
| 2 | 6,247 |
| 4 | 3,438 |
| 8 | 1,800 |
| 16 | 918 |

### Errors in a program: WHEN ERROR
```
WHEN ERROR c, n
  x = 1 / 0
ELSE
  PRINT "error "; c; " line "; n
END WHEN
```
- `c` gets the error code (0 if none), `n` the line. Both are optional. Without `ELSE` the program goes on after `END WHEN`.
- Run-time errors are caught, also from procedures called inside. BREAK and compile errors are not.
- `c` and `n` are number variables; a head that leaves them out adds one hidden variable. `n` is 0 if the failing
  code has no stored line.
- There is no resume. To retry, put the block in a loop.
- An error inside the handler goes to the next outer block, or stops the program. Parameters get their old values back.
- Text already printed on the row stays: `PRINT "ab"; 1/0` then `PRINT "h"` in the handler shows `abh`. Open files stay
  open. A caught error leaves sound playing.
- Do not jump into the block with `GOTO`; it then does not guard. A block left by `GOTO` (or `EXIT FOR`) still catches,
  until the `NEXT` of a loop outside it.
- `CLEAR` inside a block keeps the block and removes the open `FOR` loops.
- `WHEN ERROR c : IF x THEN ... : END WHEN` on one line is error 9. A missing `ERROR`, or a comma with no name, is
  error 58; a block not closed is error 59.

## 5. Screen, text and colour

### Modes
`MODE n` clears the screen. A program starts in mode 2. The editor uses mode 4.

| n | Pixels | Colours | Text |
|---|---|---|---|
| 1 | 256 x 192 | 16 | 32 x 24 |
| 0 or 2 | 256 x 192 | 256 | 32 x 24 |
| 3 | 512 x 192 | 16 | 64 x 24 |
| 4 | 512 x 192 | 256 | 64 x 24 |
| 5 | 512 x 384 | 16 | 64 x 48 |
| 6 | 512 x 384 | 256 | 64 x 48 |

Another value is error 12.

### Printing
| Statement | Does |
|---|---|
| `PRINT a; b, c` | `;` joins, `,` goes to the next zone, a trailing one keeps the line. Zones are 16 columns wide in every mode |
| `AT row, col` | sets the print position. Rows and columns from 0. A row past the bottom goes to the last row (23, or 47 in modes 5-6). Printing below it scrolls |
| `TAB col` | sets the column (taken modulo the screen width) |
| `CLS` | clears the screen with the current paper |
| `INPUT v`, `INPUT "Name? "; a$` | reads a number or string; `;` or `,` after the prompt. DELETE works |
| `INPUT a(i)` | reads into an element of a numeric array. Not into string arrays |

`AT` and `TAB` are statements of their own (`AT 5, 0 : PRINT "x"`), not items inside `PRINT`. If typed text in `INPUT` has
wrapped to a new line, DELETE removes the character but not from the line above.

### Colours
| Statement | Does |
|---|---|
| `INK n`, `PAPER n` | 0-255 (only the low 8 bits count). 0-7 are black, blue, red, magenta, green, cyan, yellow, white |
| `BORDER n` | 0-7 |
| `BRIGHT n`, `FLASH n`, `INVERSE n`, `OVER n` | 0 or 1. `OVER 1` draws exclusive-or |
| `PALETTE c, r, g, b` | sets colour c (0-255) to red, green, blue (each 0-255). Out of range is error 14. `NEW` and the return to the editor restore the palette |
| `ATTR(row, col)` | colour byte of a text cell: ink + 8 x paper + 64 bright + 128 flash, low colours only |

In the 16-colour modes (1, 3, 5) only the low 4 bits of a colour count: `INK 18` draws as colour 2.

### Windows
Up to six rectangles of the screen with their own print position and colours. Sizes are in cells: 32 x 24 (modes 1, 2), 64 x 24 (3, 4), 64 x 48 (5, 6).

| Statement | Does |
|---|---|
| `WINDOW n, left, top, width, height` | opens window n (1-6), clears it to the current paper and homes its cursor; does not select it. Width or height 0 closes it. A window already open is moved, cleared and homed |
| `WINDOW n` | `PRINT`, `INPUT`, `AT`, `TAB`, `CLS`, `WINDOW SCROLL` and `PAN` work in window n; `WINDOW 0` is the screen |
| `WINDOW` | closes all windows |
| `WINDOW SCROLL rows`, `WINDOW PAN columns` | move the current window's contents down or right (negative: up or left) by whole cells; the current paper fills in; the print position stays |

A number out of range, a rectangle off the screen or selecting a closed window is error 14.

```
WINDOW 1, 2, 2, 20, 6 : WINDOW 1 : PAPER 1 : INK 7 : CLS
FOR i = 1 TO 10 : PRINT "line "; i : NEXT i
WINDOW 0
```

- Text wraps at the window's right edge. A full window scrolls when the next letter arrives.
- `AT` and `TAB` count from the window's corner: the column wraps at the width and the row stops at the last row. Comma zones are 16 columns, cut at the width. `DELETE` in `INPUT` cannot go back over a wrapped line.
- Each window keeps its own `INK`, `PAPER`, `BRIGHT`, `FLASH`, `INVERSE` and `OVER`. A new window takes the ones in force; `WINDOW 0` brings the screen's back.
- While a window is open the screen's text and graphics draw nothing inside it, and graphics cannot draw into it. `FILL` does not treat it as a wall. `POINT`, `PIXEL` and `ATTR` use screen positions. Sprites lie over windows. `COPY` leaves a cell unchanged when its source is inside a window.
- When the screen scrolls, what was on rows under a window is lost. Give text that scrolls a window of its own.
- `WINDOW SCROLL` and `PAN` on the screen leave the open windows where they are; what comes out from under one is blank.
- `CAMERA` moves only the top 176 lines (368 in modes 5, 6): a window over the bottom rows is cut in two.
- With two pictures, `WINDOW` and `CLS` clear the window on the drawn picture only.
- Windows close when the program stops (the pixels stay), at `MODE` and at `NEW`. A trapped error keeps them. A typed line's windows last for that line.
- In modes 1 and 2, from the first `WINDOW` to the next `MODE` or program end, text prints about 2.4 times slower and graphics follow the chip's colour rule, as after `FLIP`.
- `WINDOW SCROLL` and `WINDOW PAN` always mean these; for a variable named `scroll` write `WINDOW (scroll)`. A count
  past the window's size clears it. A graphics-only program uses them the same way.
- Not tried on a Pi 400.

### User characters and graphics characters
Codes 128-143 are block graphics. Codes 144-164 are your own characters, printed with `CHR$`. Define one by `POKE`
of 8 bytes to 61824 + 8 x (code - 144): the first byte is the top row, and its highest bit the left dot.
```
FOR i = 0 TO 7
  POKE 61824 + i, 2 ^ i
NEXT i
PRINT CHR$(144)
```

## 6. Drawing
x counts from the left, y **from the top**. The screen size depends on the mode. Points off screen move to the nearest edge for `PLOT` and `LINE`.

| Statement | Does |
|---|---|
| `PLOT x, y` | one pixel |
| `LINE x0, y0 TO x1, y1` | a line |
| `CIRCLE x, y, r` | a circle outline |
| `FILL x, y` | fills outward until set pixels. Stops on BREAK with the part done |
| `BLOCK x0, y0, x1, y1` | filled box |
| `FRAME x0, y0, x1, y1` | box outline |
| `INVERT x0, y0, x1, y1` | flips the pixels of a box |
| `CPLOT x, y` | a big 4 x 4 pixel on a 64 x 48 grid |
| `COPY x0, y0, x1, y1 TO tx, ty [, p]` | copies a box of pixels to the drawn picture, taken from picture p (0 or 1; left out: the drawn one). Another p is error 14 |
| `POINT(x, y)` | 1 if the pixel is set |
| `PIXEL(x, y)` | the colour number of the pixel |

Colours follow the 8 x 8 cell rule in modes 1-2 with colours 0-7. With colours above 7, and in modes 3-6, drawing uses the chip's colour rule. A pixel drawn with ink equal to the paper may be lost when the cell is recoloured.

```
MODE 2 : INK 2
CIRCLE 128, 96, 50
INK 5
FILL 128, 96
```

## 7. Pictures and sprites
There are two pictures, 0 and 1.

| Word | Does |
|---|---|
| `PICTURE d, s` | draw on picture d, show picture s |
| `FLIP` | shows the drawn picture and draws on the other |
| `CAMERA x, y` | picture point shown at the top left; wraps |
| `GRAB s, x, y` | shape s (0-255) from the 16 x 16 pixels at x, y |
| `SPRITE n, x, y, s [, f]` | sprite n (0-63) with shape s at x, y. f: 0 as is, 1 mirrored, 2 upside down, 3 both |
| `MOVE n, x, y` | moves sprite n |
| `MOVE s(,) [, n]` | moves or places sprites n, n+1, ... from the rows of the array s: x, y or x, y, dx, dy (bouncing) |
| `HIDE n`, `SHOW n` | hides, shows |
| `TOUCH(n)` | 0 none, 1 touched a sprite, 2 the picture, 3 both, since last asked |
| `HIT(n, m)` | 1 if the two shown sprites overlap now |
| `FRAMES()` | frame counter 0-65535 (60 a second) |

**Many sprites at once.** `MOVE s(,) [, n]` takes a number array with two dimensions: row `i` is sprite `n + i` (n is 0 if left out).
- 2 columns (x, y) place each sprite; the array is not changed.
- 4 or more columns (x, y, dx, dy) move x and y by dx and dy and bounce at the screen edges; all four are written back. Later columns are yours.
- Set each sprite up with `SPRITE` first. Shapes, mirroring and hidden sprites stay as they are.
- Numbers are rounded to whole numbers (halves go up). dx and dy run from -255 to 255.
- All sprites of one `MOVE s(,)` change in the same frame. It waits, at most one frame, until any sprite change not yet shown has been shown, so a loop of it needs no `PAUSE`. After `FLIP` the change shows with the next `FLIP`.
- Several `MOVE s(,)` in one frame: put them in rising order of n; they then show together.
- `DIM` the array earlier in the program text (else error 42). Error 10: not yet `DIM`'d. Error 14: 1 or 3 columns, more than 64 rows, rows past sprite 63, or a number out of range; then nothing is changed.
- From the classic `*sprites MOVE`: y counts from the top here. Use `H - 16 - y` and `-dy`, where H is 176, or 368 in modes 5 and 6.

- A value out of range is error 14.
- The bottom 16 lines (last two text rows) do not move with `CAMERA` and show no sprites.
- At most 16 sprites on one line; lower numbers are on top.
- On a board without sprites `TOUCH(n)` and `HIT(n, m)` are 0.
- `MODE` and `RUN` hide sprites and reset the camera. Shapes stay until power off. The ROM clears all 256 shapes at power-on.
- The old Leap cell sprites are gone. An old `MOVE slot,row,col` or `HIDE slot` now means something else.
- `MOVE s(,)` only moves: set each sprite up with `SPRITE` first. A hidden sprite stays hidden.

Black (colour 0) is see-through in a sprite. A shape drawn in the default black ink is invisible, so choose another `INK`
before you draw what you will `GRAB`.

Eight bouncing squares (BREAK stops it):
```
DIM s(8, 4)
INK 2
BLOCK 0, 0, 15, 15 : GRAB 0, 0, 0 : CLS
FOR i = 0 TO 7
  s(i, 0) = i * 24 : s(i, 1) = i * 16 : s(i, 2) = 2 : s(i, 3) = 1
  SPRITE i, s(i, 0), s(i, 1), 0
NEXT i
again: MOVE s(,) : PAUSE 1 : GOTO again
```

```
INK 2
BLOCK 0, 0, 15, 15
GRAB 0, 0, 0
CLS
SPRITE 0, 10, 80, 0
FOR x = 10 TO 200
  MOVE 0, x, 80
  PAUSE 1
NEXT x
```

## 8. Sound

| Statement | Does |
|---|---|
| `BEEP seconds, semitones` | note from middle C (-60 to 69). The program waits |
| `SOUND reg, value` | sound chip 1, registers 0-16. 17 or more is error 8 |
| `SOUND chip, reg, value` | chip 1 or 2, registers 0-15, value 0-255; out of range is error 14 |
| `CBEEP ms, semitones, border` | loudspeaker note. ms 0-32767, semitones -60 to 69, border colour |
| `PLAY a$ [, b$ [, c$]]` | plays a tune in the background on chip 2 |
| `PLAY ""` | stops the tune |
| `PLAY()` | 1 while a tune plays |

`CBEEP` stops the clock, keys and BREAK while it sounds (up to about 33 seconds). BREAK acts at the next statement.
A negative duration is refused, so the longest is 32,767 ms; a very long note above about 2 kHz is error 15. When a program ends, a sound that dies away finishes and a steady one stops. An error, BREAK, `RUN` and `NEW` silence all sound. A `SOUND` typed at the prompt keeps playing (BREAK stops it; the BREAK that ends a `LIST` page does not).
A tune that ends or stops also silences `SOUND 2`.

### PLAY strings
| Text | Means |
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

- Command letters are capitals. Spaces are ignored.
- A `T` anywhere in the first string sets the speed, also after its last note.
- A very complicated third string can give error 2. `CBEEP` holds the music while it sounds.
- Give all voices the same length if they repeat.
- A tune without `))` plays to its end after the program ends. If any voice repeats, the program's end stops the whole tune.
- A new `PLAY`, `RUN`, `NEW`, BREAK or an error stops the tune. A bad string is error 15.
- An unused voice is free for `SOUND 2`. `SOUND` chip 1 and `BEEP` work during a tune.
- Not yet: ties, dotted notes, triplets, brackets, envelope, noise.

```
PLAY "T150 O5 cdefgabC", "O4 9c9g"
```

## 9. Input, keys, time, speed
| Word | Does |
|---|---|
| `INKEY$()` | the last key pressed and not yet read (even if already released), or `""`. A held key repeats |
| `KEY(n)` | 1 while new key n (0-30) is held; 0 without the key hardware. Out of range: error 14 |
| `STICK(n)` | joystick 1 or 2: bits 0-3 directions, plus 16 for fire. Another n is error 15 |
| `PAUSE n` | waits n frames (1/60 s). `PAUSE 0` waits for a key |
| `SPEED n` | 1, 2, 4 or 8 times speed (other values error 14; above the machine's top gives the top) |
| `STOP`, `END` | end the program |
| `SPEED()`, `MAXSPEED()` | current and highest speed |

`KEY` numbers: 0 Left, 1 Right, 2 Up, 3 Down, 4-8 F1-F5, 9 EDIT, 10 DELETE, 11 CAPS LOCK, 12 TRUE VIDEO, 13 INV VIDEO, 14 GRAPH, 15 EXTEND left, 16 EXTEND right, 17 SYMBOL SHIFT right, 18 `-`, 19 `=`, 20 `[`, 21 `]`, 22 `\`, 23 `;`, 24 `"`, 25 `,`, 26 `.`, 27 `/`, 28-30 spare.

`INKEY$` codes for new keys (use `CODE`): F1-F5 17-21, EDIT 22, Shift+arrows 23-26 (left, right, up, down), Shift+Backspace 27, Shift+EDIT 28, Shift+F1 29. Arrows are 1 left, 2 down, 3 up, 4 right.

## 10. Functions
| Function | Gives | Example |
|---|---|---|
| `ABS(n)` | size without sign | `ABS(-3)` is 3 |
| `SGN(n)` | -1, 0, 1 | |
| `INT(n)` | rounds **down** | `INT(-3.5)` is -4 |
| `DIV(a,b)`, `MOD(a,b)` | quotient, remainder, toward zero | `MOD(7,3)` is 1 |
| `SQR(n)` | square root | |
| `EXP(x)`, `LN(x)` | e to the x, natural log | `LN(EXP(1))` |
| `SIN COS TAN` | of an angle in **degrees** | `SIN(30)` is 0.5 |
| `ASN ACS ATN` | angle in degrees | `ATN(1)` is 45 |
| `PI()`, `RAD(d)`, `DEG(r)` | conversions | |
| `RND(n)` | random whole number 0 to n-1 | `RND(6)+1` |
| `LEN(a$)` | length | |
| `CODE(a$)`, `CHR$(n)` | character code and back | `CODE("A")` is 65 |
| `STR$(n)`, `VAL(a$)` | number to text and back | `VAL("2.5")` |
| `LEFT$(a$,n)`, `RIGHT$(a$,n)` | ends of a string | |
| `MID$(a$,start,len)` | a part; first character is 1 | `MID$("hello",2,3)` is `ell` |
| `INSTR(a$,b$)` | position of b$ in a$, 0 if absent, 1 if b$ is empty; case matters | `INSTR("abc","b")` is 2 |
| `UPPER$(a$)`, `LOWER$(a$)` | change case | |
| `FREE()` | free bytes (`FREE(1)` gives the same) | |
| `BANKS()` | 8K memory banks fitted | |
| `DIMN(a)` | array size | |
| `PEEK(a)`, `IN(port)`, `USR(a)` | see section 11 | |

Others: `POINT PIXEL ATTR` (sections 5, 6), `TOUCH HIT FRAMES` (7), `PLAY` (8), `INKEY$ KEY STICK SPEED MAXSPEED` (9), `OPEN FLINE$ FEOF` (3).

`RANDOMISE n` sets the start of the `RND` sequence.
`CLEAR` zeroes variables and removes arrays (not the loaded array store).

## 11. Low level
These can crash the machine.

| Word | Does |
|---|---|
| `PEEK(a)`, `POKE a, v` | read, write a byte (a 0-65535) |
| `USR(a)` | calls machine code; result is a number |
| `IN(port)`, `OUT port, v` | ports. `OUT` to `$27`/`$2F` (low byte) is error 15 |
| `REG r, v` | writes a hardware register (0-255, 0-255) |
| `MEMCOPY sb, sa, tb, ta, n` | fast copy (source bank and address, target bank and address, length) |

- `PEEK`, `POKE` and `USR` at 16384-40959 reach stock RAM, **not** the screen. Poking 16384 shows nothing. 30720 (2K to 32767) is kept free for your machine code.
- ROM cannot be written. The fixed area from 40960 up belongs to the system, except the user characters at 61824 (and 65280 up).
- `USR` code must leave the system's banks, ports and stack alone.
- Writing to video memory with `POKE` is not possible; use `MEMCOPY` or the drawing statements.
- `REG 65, n` sets a mode without clearing video memory.
- `REG` refuses registers `$10-$1F`, `$30-$3F`, `$4A` and `$F0-$FF` (error 15). REG writes the hardware directly; outside the registers this manual documents, a write can leave the screen, keyboard, files or network in a state LeapNext does not expect, until NEW or a reset.
- `MEMCOPY` banks: 255 = own RAM (addresses 16384-40959), 256-319 = video memory (8K each), 254 = fill (source only; the address is the byte). n 0-65535. Added memory banks are refused. Bad number: error 14; bad place: error 15.
- A copy into video memory moves bytes only. Cell colour records are not updated, so colours or FLASH may not match.
- Video memory outside the current mode's pictures is not cleared.

## 12. Messages and error codes
Messages with words: `STACK OVERFLOW`, `OUT OF MEMORY`, `ARRAY SIZE MISMATCH`, `BREAK`, `PROGRAM FULL`, `NAME TOO LONG`, `NESTING TOO DEEP`, `TOO MANY VARIABLES`, `UNEXPECTED TOKEN`. Others are `SYNTAX ERROR n` (nothing ran) or `RUNTIME ERROR n`. `SAVE` and `LOAD` have their own replies (section 3).

### Compile errors
| Code | Cause |
|---|---|
| 1, 39 | too many names |
| 2 | unknown word or bad statement |
| 3 | an expression expected; a string where a number is needed |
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
| 15 | bad argument (`SQR(-1)`, `LN(0)`, `CHR$(256)`, `BEEP`, `CBEEP`, `PLAY` string, refused register or port) |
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

`NOT YET` (code 72) marks a form that is reserved but not built.

## 13. Limits
| What | Limit |
|---|---|
| program | memory; up to 65,535 lines |
| line | 255 characters |
| name | 31 characters |
| string | 255 characters; string-array element 254 |
| different number names, string names | 4,032 each; arrays 4,095. But the run area (about 14K) is shared with recursion: a program with a few thousand names may compile and then fail with `OUT OF MEMORY` at `RUN` |
| array | 4 dimensions; subscripts up to 32,767 |
| free memory | about 450K on 512K (`FREE()`) |
| nesting | brackets 105, block `IF` 317, `REPEAT` 317, `FOR` 819 (`FOR` and `REPEAT` share the 819) |
| float values waiting in one expression | 8 (4 with 252 or more number names) |
| parameters, locals | 8 and 8 |
| open files | 3 |
| RAM disk | 1024K |

## 14. Coming from Leap or Sinclair BASIC
- Not there: line numbers, `LET`, `GOSUB`, `RETURN`, `READ`, `DATA`, `DRAW`, `MERGE`, `CONTINUE`, string slicing (use `MID$`), `LPRINT`, `LLIST`, tape, packages (`LOAD ... EXT`), `ULAPLUS`.
- `INT` rounds down (Leap cut toward zero). `DIV` and `MOD` still cut toward zero.
- `IF c THEN PRINT 1` now ends at the end of its line. An old program with more lines and `ENDIF` below it must put `THEN` last on its line.
- `PLOT` counts y from the top.
- The stock screen at 16384 is not the picture.
- System variables moved; do not rely on old addresses.
