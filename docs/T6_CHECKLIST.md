# T6 checklist: the owner's typed test (steps 2-10, P12.9, 11a, 11b, night fixes, sprites, windows)

**ROM build:** `e041676ca8f1` (`out/build/`, 2026-12-24). The id is the start of the SHA-256 of `leapnext-0.rom`.

**Before you start: the lab does not have this build.** Hardware-IDE `roms/leapnext-0.rom` is still `529648463a2b` (checked
2026-12-24, read only). The new ROM is three files, `leapnext-0.rom`, `leapnext-1.rom` and `leapnext-banks.bin`, from
`~/Projects/LeapNext/out/build/` into Hardware-IDE `roms/`. That is a write to Hardware-IDE and **needs your approval**.
The lab's "your ROM" files cannot be used instead: they leave out the bank file. On the old ROM, sessions 1 to 3 will not work.

Type on the browser simulator (the lab) with a PC keyboard. Sessions are about 10 minutes (times are estimates). The
newest and least tried come first. Not tried on a Pi 400.

**How it was checked.** The items' lines, or the same statements, were run on `e041676ca8f1` headless in the simulator core,
through the editor, and the screen text, sprite records or sound registers were read. **That is not T6.** Nobody looked at a
picture, heard a sound, or used a PC keyboard or the lab's Reset button. Items or parts marked **not run** were not run at all.

## How to type

- A line is **stored** as a program line. A line starting with `:` **runs at once**. `run`, `list`, `new`, `save` and `load`
  are commands, typed without the colon.
- Type `new` before each program. It clears without asking.
- After a program's output, press SPACE to go back. That key is not typed. Where a program waits with `PAUSE 0`, the
  SPACE presses named in the item come first, then one more to go back.
- A key pressed **while** a program runs, and not read by it, also dismisses its last screen as soon as it ends.
- After an error the cursor is on the failing line. Press **Shift+Down** before typing more.
- Lab keys: Backspace = DELETE. Esc = BREAK. Left Ctrl = SYMBOL SHIFT. Shift+6 types `^` (Ctrl+H also does).
- Arrays count from 0. `DIM a(3)` gives `a(0)` to `a(2)`.

## Session 1: windows (step 12). Look at the screen.

- [ ] **1.1 A window stays while the screen scrolls; WINDOW SCROLL and PAN**

  ```
  new
  WINDOW 1, 2, 2, 20, 6 : WINDOW 1 : PAPER 1 : INK 7 : CLS
  FOR i = 1 TO 10 : PRINT "window line "; i : NEXT i
  WINDOW 0 : PAPER 7 : INK 0 : AT 0, 0
  FOR i = 1 TO 30 : PRINT "main "; i : NEXT i
  INPUT a$
  WINDOW 1 : WINDOW SCROLL -2 : WINDOW PAN 3
  INPUT a$
  run
  ```

  See: a blue box with `window line 5` to `window line 10`, while `main` lines up to `main 30` have scrolled past it. In the rows
  above the box only `ma` is left. Press ENTER: the box shows `window line 7` to `10`, three cells further right, two empty
  rows below. Press ENTER, then SPACE.

- [ ] **1.2 Wrapping, moving and closing**

  ```
  new
  PRINT "behind the window"
  WINDOW 1, 4, 4, 12, 5 : WINDOW 1 : PAPER 2 : INK 7 : CLS
  PRINT "abcdefghijklmnop"
  WINDOW 0 : INPUT a$
  PAPER 5 : WINDOW 1, 16, 10, 10, 4
  INPUT a$
  WINDOW
  INPUT a$
  run
  ```

  See: a red box, `abcdefghijkl` and `mnop` wrapped inside it. ENTER: a cyan box appears lower right; the red one's picture
  stays. ENTER: nothing changes (closing leaves the pixels). ENTER, then SPACE.

- [ ] **1.3 Graphics do not draw into a window**

  ```
  new
  WINDOW 1, 10, 8, 12, 6 : WINDOW 1 : PAPER 1 : INK 7 : CLS
  PRINT "keep me"
  WINDOW 0 : BLOCK 0, 0, 255, 175
  INPUT a$
  run
  ```

  See: the screen's top 176 lines go black except the blue window, which still reads `keep me`.

- [ ] **1.4 INPUT in a window**

  ```
  new
  WINDOW 1, 0, 0, 16, 4 : WINDOW 1
  INPUT "name? "; n$
  PRINT "hi "; n$
  INPUT a$
  run
  ```

  Type `bob` and ENTER. See: `name? bob`, then `hi bob`, at the top left.

- [ ] **1.5 Typed window lines and errors**

  ```
  :WINDOW 1, 2, 2, 8, 3 : WINDOW 1 : PRINT "typed"
  :WINDOW 1, 30, 0, 5, 3
  :WINDOW 3
  ```

  See: `typed` indented two columns. Then `RUNTIME ERROR 14` for each of the other two (off the screen; not open). Press SPACE
  after each.

## Session 2: many sprites, COPY from a picture, the small fixes

- [ ] **2.1 Many sprites**

  ```
  new
  DIM s(8,4)
  BLOCK 0,0,15,15 : GRAB 0,0,0 : CLS
  FOR i=0 TO 7
  s(i,0)=i*24 : s(i,1)=i*16 : s(i,2)=2 : s(i,3)=1
  SPRITE i,s(i,0),s(i,1),0
  NEXT i
  a: MOVE s(,) : PAUSE 1 : GOTO a
  run
  ```

  See: eight squares moving together and bouncing off all four edges, none leaving the screen; they turn above the bottom two
  text rows. Smooth, none freezing. Esc ends it.

- [ ] **2.2 Many sprites, mode 5**

  ```
  new
  MODE 5
  DIM s(2,4)
  BLOCK 0,0,15,15 : GRAB 0,0,0 : CLS
  s(0,2)=4 : s(0,3)=4 : s(1,0)=400 : s(1,2)=-4 : s(1,3)=3
  SPRITE 0,0,0,0 : SPRITE 1,400,0,0
  FOR t=1 TO 600 : MOVE s(,) : PAUSE 1 : NEXT t
  run
  ```

  See: two squares bouncing over the whole tall screen, above its bottom 16 lines. About 10 seconds.

- [ ] **2.3 Placing from an array, and a bad array**

  ```
  new
  DIM s(3,2)
  BLOCK 0,0,15,15 : GRAB 0,0,0 : CLS
  FOR i=0 TO 2 : s(i,0)=40+i*60 : s(i,1)=80 : SPRITE i,0,0,0 : NEXT i
  MOVE s(,)
  PRINT "placed"
  INPUT a$
  run
  new
  DIM s(2,3)
  MOVE s(,)
  run
  ```

  See: three squares in a row, and `placed`. The second program: `RUNTIME ERROR 14`, `LINE 2`.

- [ ] **2.4 COPY from the other picture**

  ```
  new
  PICTURE 1,0
  BLOCK 0,0,31,31
  PICTURE 0,0
  COPY 0,0,31,31 TO 100,80,1
  PRINT POINT(110,90); POINT(10,10)
  run
  ```

  See: `10`, and a black square near the middle.

- [ ] **2.5 DIM again after CLEAR; DIM with a computed size**

  ```
  new
  DIM a(3)
  a(1) = 5
  CLEAR
  DIM a(3)
  n = 2.5 * 2
  DIM b(n)
  PRINT a(1); " "; DIMN(b)
  run
  ```

  See: `0 5`.

- [ ] **2.6 EXIT FOR without its FOR**

  ```
  new
  GOTO in
  FOR i = 1 TO 3
  in: EXIT FOR
  NEXT i
  PRINT "no"
  run
  ```

  See: `RUNTIME ERROR 7`, `LINE 4`.

- [ ] **2.7 A computed file name; a keyword as an array name**

  ```
  new
  h = OPEN("t6d.txt", "w")
  FPRINT h, "x"
  CLOSE h
  run
  :FILES "c" + ":"
  :COPY "t6" + "d.txt" TO "t6d2.txt"
  :FILES
  :DELETE "t6d.txt"
  :DELETE "t6d2.txt"
  load "x" array print
  ```

  See: `T6D.TXT`, then `T6D.TXT` and `T6D2.TXT`; the last line says `SYNTAX ERROR`.

- [ ] **2.8 A stored array after BREAK in a PROC**

  ```
  new
  DIM a(3)
  a(1) = 7
  run
  save "t6f" array a
  new
  DIM a(3)
  CALL spin()
  END
  PROC spin(; a())
  DIM a(3)
  a(1) = 99
  REPEAT w
  END REPEAT w
  ENDP
  load "t6f" array a
  run
     (wait, then Esc, SPACE, Shift+Down)
  :PRINT a(1)
  :DELETE "t6f.arr"
  ```

  See: `SAVED`, `LOADED`, `BREAK`, then `7` (not 99).

(Not testable in the lab: `TOUCH` and `HIT` on a machine without sprites.)

## Session 3: after Reset, and SAVE ALL (steps 11a, 11b)

- [ ] **3.1 The program comes back**

  ```
  new
  a = 5
  PRINT "warm "; a
  run
  ```

  Press SPACE, then click the lab's **Reset** button. See: the program is listed and row 23 says `PROGRAM KEPT`. Then `run`:
  `warm 5`.

- [ ] **3.2 Start empty**

  Click **Reset**, then at once press and hold `N` until the picture appears. (Press it **after** the click: Reset lets go of
  all keys.) See: an empty editor with the start text. `list` shows nothing. **Not run with a PC key.**

- [ ] **3.3 SAVE ALL before and after a run**

  ```
  new
  DIM a(3)
  a(1) = 42
  n = 7
  s$ = "kept"
  PRINT "made"
  save "t6a" all
  run
  save "t6a" all
  new
  load "t6a" all
  :PRINT a(1); " "; n; " "; s$
  ```

  See: `SAVED, NO VARIABLES`; after `run`, `SAVED`; then `LOADED` and `42 7 kept`.

- [ ] **3.4 The same after a Reset**

  Reset with `N` held (as 3.2), then

  ```
  load "t6a" all
  :PRINT a(1); " "; n; " "; s$
  :DELETE "t6a.lns"
  ```

  See: `LOADED`, `42 7 kept`.

## Session 4: the PC keyboard

- [ ] **4.1 Shift+6 types ^** (**not run** with a PC key)

  ```
  :PRINT 2^10
  ```

  See: `^` on the line, then `1024`.

- [ ] **4.2 Typing right after a run** (**not run**)

  Run any program from above, press SPACE and at once type `new` quickly, then ENTER. Then type a long line fast.
  See: every letter arrives. Note any that is lost.

- [ ] **4.3 DELETE in INPUT**

  ```
  new
  INPUT a$
  PRINT "<"; a$; ">"
  run
  ```

  Type `ab`, Backspace once, `c`, ENTER. See: `<ac>`.

- [ ] **4.4 KEY(n) on a new key**

  ```
  new
  PRINT "hold F3"
  REPEAT w
  IF KEY(6) THEN EXIT w
  END REPEAT w
  PRINT "got F3"
  PAUSE 100
  PRINT "done"
  REPEAT z
  END REPEAT z
  run
  ```

  Hold F3 briefly. See: `got F3`, 2 seconds later `done`. Esc ends it. (Run with the key set in the key hardware, not by a PC F3.)

## Session 5: sound, function colour (step 10, P12.9). Listen.

- [ ] **5.1 A short tune**

  ```
  :PLAY "T120cdefgabC"
  ```

  See: a rising scale, about 4 seconds. SPACE brings the editor back and the tune goes on.

- [ ] **5.2 Three voices, looped; type and list while it plays**

  ```
  :PLAY "5cegC))", "O3 7c7g))", "O4 9e))"
  PRINT 1
  list
  ```

  SPACE after each. See: three parts repeating in step, not disturbed by typing or `list`. Esc gives silence. Then `new`.

- [ ] **5.3 PLAY(), stop, and a bad string**

  ```
  :PLAY "c))" : PRINT PLAY()
  :PLAY "" : PRINT PLAY()
  :PLAY "x"
  ```

  See: `1` and a repeating note; `0` and silence; `RUNTIME ERROR 15`.

- [ ] **5.4 A tune at the end of a program**

  ```
  new
  PLAY "cdefg"
  PRINT "end"
  run
  new
  PLAY "c))"
  PRINT "end"
  run
  ```

  See: the first plays its five notes to the end; the second is silent at once.

- [ ] **5.5 SOUND stops**

  ```
  new
  SOUND 2,0,250
  SOUND 2,7,62
  SOUND 2,8,15
  PRINT "end"
  run
  ```

  See: `end`, and silence. Then SPACE and `:SOUND 1,0,200 : SOUND 1,7,62 : SOUND 1,8,15`: the tone keeps sounding at the
  prompt. Esc stops it.

- [ ] **5.6 SOUND stops at BREAK**

  ```
  new
  SOUND 2,0,250
  SOUND 2,7,62
  SOUND 2,8,15
  REPEAT w
  END REPEAT w
  run
  ```

  See: a steady tone; Esc gives `BREAK` and silence.

- [ ] **5.7 Function names in dark green**

  ```
  new
  a$ = "hello"
  n = len(a$) + abs(-2)
  PRINT chr$(65); left$(a$, 2); n
  list
  run
  ```

  See: in the listing `LEN(`, `ABS(`, `CHR$(` and `LEFT$(` in capitals, dark green, readable; `PRINT` blue and bold. The line being
  typed stays plain. SPACE, then `run`: `Ahe7`. (The colour was not looked at.)

## Session 6: sprites and pictures (step 3). Look at the screen.

- [ ] **6.1 Sprite**

  ```
  new
  PRINT "##"
  GRAB 0,0,0
  CLS
  SPRITE 0,100,80,0
  PAUSE 0
  MOVE 0,160,80
  PAUSE 0
  HIDE 0
  PAUSE 0
  SHOW 0
  PAUSE 0
  run
  ```

  SPACE four times. See: a small `##` mid screen; it moves right, goes away, comes back.

- [ ] **6.2 Overlap**

  ```
  new
  PRINT "##"
  GRAB 0,0,0
  CLS
  SPRITE 0,100,80,0
  SPRITE 1,104,80,0
  PRINT HIT(0,1)
  MOVE 1,200,80
  PRINT HIT(0,1)
  run
  ```

  See: `1`, then `0`.

- [ ] **6.3 PICTURE and FLIP**

  ```
  new
  PICTURE 0,0
  PRINT "first"
  PICTURE 1,0
  CLS
  PRINT "second"
  PAUSE 0
  FLIP
  PAUSE 0
  FLIP
  run
  ```

  SPACE twice. See: `first`, then `second`, then `first`, no flicker.

- [ ] **6.4 CAMERA and FRAMES**

  ```
  new
  PRINT "camera test"
  PAUSE 0
  CAMERA 32,0
  PAUSE 0
  CAMERA 0,0
  PAUSE 0
  run
  new
  a = FRAMES()
  PAUSE 50
  PRINT FRAMES() - a
  run
  ```

  SPACE three times. See: the text moves 32 pixels left, then back. The second program prints `50`.

## Session 7: files, speed, keys, memory (steps 4 to 6)

- [ ] **7.1 OPEN, FPRINT, FLINE$, FEOF**

  ```
  new
  h = OPEN("c:T6.TXT", "w")
  FPRINT h, "hello"
  CLOSE h
  h = OPEN("c:T6.TXT", "r")
  PRINT FLINE$(h)
  PRINT FEOF(h)
  CLOSE h
  run
  ```

  See: `hello`, then `1`.

- [ ] **7.2 FILES, COPY, DELETE**

  ```
  :FILES
  :COPY "c:T6.TXT" TO "c:T6B.TXT"
  :FILES
  :DELETE "c:T6.TXT"
  :DELETE "c:T6B.TXT"
  :FILES
  ```

  See: `T6.TXT 6`; then `T6.TXT` and `T6B.TXT`; then neither. Each list ends with `BYTES FREE`.

- [ ] **7.3 A picture and a program**

  ```
  new
  PRINT "picture test"
  SAVE "c:T6PIC" PICTURE
  CLS
  PRINT "cleared"
  PAUSE 0
  LOAD "c:T6PIC" PICTURE
  PAUSE 0
  run
     (SPACE after "cleared", SPACE on the loaded screen, and once more if the editor is not back)
  :DELETE "c:T6PIC.TAP"
  new
  PRINT "saved"
  save "c:T6PROG"
  new
  load "c:T6PROG"
  run
  ```

  See: `cleared`, then (SPACE) the old screen with `picture test`. Then `SAVED`, `LOADED`, `saved`.

- [ ] **7.4 SPEED and CBEEP**

  ```
  :PRINT SPEED(); " "; MAXSPEED()
  :SPEED 8 : PRINT SPEED()
  :CBEEP 500,0,2
  :SPEED 1 : PRINT SPEED()
  :CBEEP 500,0,2
  ```

  See: the second line shows the lab's ceiling; then `1`. Both beeps the same pitch and length, with a red border. (The test
  machine's ceiling is 1, so 8x was not run; the beeps were not heard.)

- [ ] **7.5 MEMCOPY**

  ```
  new
  PRINT "text on row 0"
  PAUSE 0
  MEMCOPY 254,170,256,0,6912
  PAUSE 0
  run
  ```

  SPACE twice. See: a pattern overwrites the top of the screen.

- [ ] **7.6 Web load** (only if your host is up and Network is on; `n:` needs two machines, skip it) (**not run**)

  `load "w:..."`: the program loads.

## Session 8: PROC, DEF FN, strings, arrays (steps 9a, 9b)

- [ ] **8.1 Parameters and a local**

  ```
  new
  CALL add(2, 3)
  END
  PROC add(a, b; s)
  s = a + b
  PRINT s
  ENDP
  list
  run
  ```

  See: `list` shows the six lines; SPACE, then `run`: `5`.

- [ ] **8.2 A swap call, a decimal DEF FN, a string function**

  ```
  new
  x = 1
  y = 2
  CALL sw(y, x)
  PRINT x; " "; y
  DEF FN mid(a, b) = (a + b) / 2
  PRINT FN mid(1.5, 4)
  DEF FN pad$(t$) = t$ + "!"
  PRINT FN pad$("hi")
  END
  PROC sw(x, y)
  PRINT x; " "; y
  ENDP
  run
  ```

  See: `2 1`, `1 2`, `2.75`, `hi!`.
- [ ] **8.3 Wrong argument count**

  ```
  new
  CALL add(2)
  END
  PROC add(a, b)
  PRINT a + b
  ENDP
  run
  ```

  See: `SYNTAX ERROR 26`, `LINE 3` (the PROC line).

- [ ] **8.4 A string is copied, an array is shared, a local array is new**

  ```
  new
  s$ = "abc"
  CALL ch(s$)
  PRINT s$
  END
  PROC ch(t$)
  t$ = t$ + "!"
  PRINT t$
  ENDP
  run
  new
  DIM a(3)
  CALL setup(a())
  PRINT a(0) + a(1) + a(2)
  END
  PROC setup(b())
  FOR i = 0 TO 2
  b(i) = i + 1
  NEXT i
  ENDP
  run
  new
  CALL w()
  CALL w()
  END
  PROC w(; t())
  DIM t(5)
  t(4) = t(4) + 7
  PRINT t(4)
  ENDP
  run
  ```

  See: `abc!` `abc`; then `6`; then `7` `7`.

## Session 9: REPEAT, SELECT ON, WHEN ERROR (steps 7, 8)

- [ ] **9.1 REPEAT and SELECT ON**

  ```
  new
  n = 0
  REPEAT top
  n = n + 1
  FOR i = 1 TO 10
  IF n = 4 THEN EXIT top
  NEXT i
  END REPEAT top
  PRINT n
  run
  new
  FOR k = 1 TO 6
  SELECT ON k
  = 1
  PRINT "one"
  = 2, 4 TO 5
  PRINT "mid"
  ELSE
  PRINT "other"
  END SELECT
  NEXT k
  run
  ```

  See: `4`. Then `one`, `mid`, `other`, `mid`, `mid`, `other`.

- [ ] **9.2 WHEN ERROR**

  ```
  new
  WHEN ERROR c, n
  PRINT "ab"; 1 / 0
  ELSE
  PRINT "h"; c; " "; n
  END WHEN
  PRINT "on"
  run
  new
  v = 7
  WHEN ERROR c
  CALL bad(1)
  ELSE
  PRINT c; " "; v
  END WHEN
  END
  PROC bad(v)
  PRINT v / 0
  ENDP
  run
  ```

  See: `abh5 2` and `on`. Then `5 7`.

- [ ] **9.3 BREAK is not caught**

  ```
  new
  WHEN ERROR c
  REPEAT w
  END REPEAT w
  ELSE
  PRINT "caught"
  END WHEN
  run
  ```

  Wait, then Esc. See: `BREAK`, not `caught`.

## Session 10: numbers, IF, names, LIST (steps 2, 7)

- [ ] **10.1 Numbers**

  ```
  :PRINT 65535
  :PRINT 3.5
  :PRINT 2^3
  :PRINT -2^2
  :PRINT INT(-2.5)
  ```

  See: `65535`, `3.5`, `8`, `-4`, `-3`.

- [ ] **10.2 ELSEIF, one-line IF, _ in a name, INPUT into an element**

  ```
  new
  x = 2
  IF x = 1 THEN
  PRINT "one"
  ELSEIF x = 2 THEN
  PRINT "two"
  ELSE
  PRINT "more"
  ENDIF
  run
  new
  my_var = 5
  IF my_var = 5 THEN PRINT my_var + 1
  PRINT "done"
  run
  new
  DIM a(3)
  INPUT a(1)
  PRINT a(1) * 2
  run
  ```

  See: `two`. Then `6`, `done`. Then type `21`: `42`.
- [ ] **10.3 LIST with a long line at a page end**

  ```
  new
  x = 1
     ... x = 2, x = 3 and so on, up to ...
  x = 22
  PRINT "abcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghij"
  x = 24
  list
  ```

  See: page 1 ends at `x = 22`. SPACE: page 2 has the whole long `PRINT` line, wrapped, then `x = 24`. No line split over pages.

## Optional session 11: depth and FILL (about 5 minutes)

- [ ] **11.1 5,000 deep**

  ```
  new
  t = 0
  CALL r(5000)
  PRINT t
  END
  PROC r(n)
  IF n > 0 THEN
  CALL r(n - 1)
  t = t + n
  ENDIF
  ENDP
  run
  ```

  See: `12502500` after about 20 seconds at 1x.

- [ ] **11.2 Runaway recursion**

  ```
  new
  CALL r(1)
  END
  PROC r(n)
  CALL r(n + 1)
  ENDP
  run
  ```

  See: `STACK OVERFLOW LINE 3` after about 13 seconds. The editor works afterwards.

- [ ] **11.3 FILL**

  ```
  new
  CIRCLE 100,100,50
  FILL 100,100
  PRINT POINT(100,100); POINT(10,10)
  run
  ```

  See: a filled disc and `10`.

## Result

Date: ______  Build in the lab: ______  Passed / failed items: ______

Tell the session, so it can record it in `docs/STATUS.md`.
