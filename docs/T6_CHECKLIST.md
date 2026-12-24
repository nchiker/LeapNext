# T6 checklist: the owner's typed test, steps 2 to 10 and P12.9

**ROM build:** `529648463a2b` (LeapNext `8b494dd`, `out/build/`, 2026-12-23). The build id is the start of the SHA-256 of `leapnext-0.rom`.
**The lab does not have this build yet.** Hardware-IDE `roms/leapnext-0.rom` is `8d3694378e2e` (step 10; read only, 2026-12-23). Copying the new ROM there is a write to Hardware-IDE and needs your approval. On that older lab ROM the two items marked P12.9 do not work; the rest of sessions 1 to 7 should. That was not tested.
If a later fix changes the build, read the new id from `out/build/build.json`.

Not tried on a Pi 400. `PLAY` is silent on the FPGA board (it has no second sound chip).

**How it was checked.** Unless an item says otherwise, its program was run once on the built ROM in the headless core, with key codes, and the screen text or chip registers were read. Nobody looked at the picture, heard the sound, or used a PC keyboard.

## How to type

- A line is **stored** as a program line. A line starting with `:` **runs at once**. `run`, `list`, `new`, `save` and `load` are commands.
- Type `new` before each program. It clears without asking.
- After output, press a key to go back (SPACE is good). That key is not typed.
- After an error the cursor is on the failing line. Press **Shift+Down** before typing more.
- Lab keys: Backspace = DELETE. Esc = BREAK. Left Ctrl = SYMBOL SHIFT.
- **`^` in the lab: press Ctrl+H.** Typing the `^` character (Shift+6) does nothing: the lab's Leap key table has no `^` (`app/pc-keyboard.js`, `LEAP_SYMBOLS`). On a real 2068 keyboard it is SYMBOL SHIFT + H. PC Shift+6 gets `^` in the lab's next change.
- Arrays count from 0. `DIM a(3)` gives `a(0)` to `a(2)`.

## Session 1: numbers, ^, IF, LIST (about 10 minutes)

- [ ] **SYMBOL SHIFT + H types ^**

  ```
  :PRINT 2^10      (type ^ as Ctrl+H)
  ```

  See: `^` appears on the line, then `1024`. (Checked with the real SYMBOL SHIFT + H key matrix, not a PC key.)

- [ ] **Numbers (step 2)**

  ```
  :PRINT 65535
  :PRINT 3.5
  ```

  See: `65535`, then `3.5`.

- [ ] **Power and INT (step 7)**

  ```
  :PRINT 2^3
  :PRINT -2^2
  :PRINT INT(-2.5)
  ```

  See: `8`, `-4`, `-3`.

- [ ] **Function names in dark green (P12.9). Needs the new ROM.**

  ```
  new
  a$ = "hello"
  n = len(a$) + abs(-2)
  PRINT chr$(65); left$(a$, 2); n
  list
  ```

  See: In the listing `LEN(`, `ABS(`, `CHR$(` and `LEFT$(` are in capitals, dark green, not bold, and readable. `PRINT` is blue and bold. The line you are typing stays plain. Press a key, then `run`: `Ahe7`. (Inks and output checked; the colour was not looked at.)

- [ ] **ELSEIF (step 2)**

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
  ```

  See: `two`. Then type `list`: the nine lines, `PRINT` through `ENDIF`, as typed.

- [ ] **LIST with a wrapped line at a page end (step 2)**

  ```
  new
  x = 1
  x = 2
     ... go on in order to ...
  x = 22
  PRINT "abcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghijabcdefghij"
  x = 24
  list
  ```

  See: Page 1 ends at `x = 22`. Press a key: page 2 has the whole long `PRINT` line, wrapped, then `x = 24`. No line is split over the two pages. Press a key to leave.

- [ ] **_ in a name**

  ```
  new
  my_var = 5
  PRINT my_var + 1
  run
  ```

  See: `6`.

- [ ] **One-line IF**

  ```
  new
  x = 1
  IF x = 1 THEN PRINT "yes"
  PRINT "done"
  run
  ```

  See: `yes`, `done`.

- [ ] **INPUT into an element**

  ```
  new
  DIM a(3)
  INPUT a(1)
  PRINT a(1) * 2
  run
  21
  ```

  See: `42`.

- [ ] **DELETE in INPUT**

  ```
  new
  INPUT a$
  PRINT "<"; a$; ">"
  run
  ab   (then Backspace once, then c and Enter)
  ```

  See: `<ac>`.

## Session 2: REPEAT, SELECT ON, WHEN ERROR (about 10 minutes)

- [ ] **REPEAT and EXIT by name**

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
  ```

  See: `4`.

- [ ] **SELECT ON**

  ```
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

  See: `one`, `mid`, `other`, `mid`, `mid`, `other`, one per row.

- [ ] **WHEN ERROR catches, with code and line**

  ```
  new
  WHEN ERROR c, n
  PRINT "ab"; 1 / 0
  ELSE
  PRINT "h"; c; " "; n
  END WHEN
  PRINT "on"
  run
  ```

  See: `abh5 2`, then `on`. (`ab` stays on the row. 5 is the error, 2 the line.)

- [ ] **WHEN ERROR round a PROC restores the parameter**

  ```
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

  See: `5 7`.

- [ ] **BREAK is not caught**

  ```
  new
  WHEN ERROR c
  REPEAT w
  END REPEAT w
  ELSE
  PRINT "caught"
  END WHEN
  run   (wait, then Esc)
  ```

  See: `BREAK`. Not `caught`. Then press a key and Shift+Down.

## Session 3: PROC, DEF FN, strings, arrays (about 10 minutes)

- [ ] **Two parameters and a local, typed, listed, run (step 9a)**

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

  See: `list` shows the six lines. `run` prints `5`. Press a key after `list` before `run`.

- [ ] **A swap call**

  ```
  new
  x = 1
  y = 2
  CALL sw(y, x)
  PRINT x; " "; y
  END
  PROC sw(x, y)
  PRINT x; " "; y
  ENDP
  run
  ```

  See: `2 1`, then `1 2`.

- [ ] **DEF FN with decimals**

  ```
  new
  DEF FN mid(a, b) = (a + b) / 2
  PRINT FN mid(1.5, 4)
  run
  ```

  See: `2.75`.

- [ ] **Wrong argument count**

  ```
  new
  CALL add(2)
  END
  PROC add(a, b)
  PRINT a + b
  ENDP
  run
  ```

  See: `SYNTAX ERROR 26` with `LINE 3` (the PROC line, not the CALL).

- [ ] **A PROC changes a string (step 9b)**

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
  ```

  See: `abc!`, then `abc` (strings are copied).

- [ ] **A PROC fills an array**

  ```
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
  ```

  See: `6`. (`fill` cannot be a PROC name: `FILL` is a keyword.)

- [ ] **A local array**

  ```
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

  See: `7`, then `7` (new each call).

- [ ] **A string function**

  ```
  new
  DEF FN pad$(t$) = t$ + "!"
  PRINT FN pad$("hi")
  run
  ```

  See: `hi!`.

## Session 4: pictures and sprites (step 3, about 10 minutes). Look at the screen.

- [ ] **Sprite**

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
  run   (then SPACE four times)
  ```

  See: A small `##` shape mid screen. It moves right. It goes away. It comes back. (Runs without error. The pictures were not looked at.)

- [ ] **Sprite overlap**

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

- [ ] **Many sprites**

  ```
  new
  DIM s(8,4)
  BLOCK 0,0,15,15 : GRAB 0,0,0 : CLS
  FOR i=0 TO 7
  s(i,0)=i*24 : s(i,1)=i*16 : s(i,2)=2 : s(i,3)=1
  SPRITE i,s(i,0),s(i,1),0
  NEXT i
  a: MOVE s(,) : PAUSE 1 : GOTO a
  run   (BREAK ends it)
  ```

  See: Eight squares that move together and bounce off all four edges, none leaving the screen. They turn above the bottom two text rows.

- [ ] **Many sprites, modes 5**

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

  See: Two squares that bounce over the whole tall screen, above its bottom 16 lines.

- [ ] **PICTURE and FLIP**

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
  run   (then SPACE twice)
  ```

  See: `first`, then `second`, then `first`, with no flicker. (The shown picture number was checked, not the look.)

- [ ] **CAMERA**

  ```
  new
  PRINT "camera test"
  PAUSE 0
  CAMERA 32,0
  PAUSE 0
  CAMERA 0,0
  PAUSE 0
  run   (then SPACE three times)
  ```

  See: The text moves 32 pixels left, then back. (Runs without error. The movement was not looked at.)

- [ ] **FRAMES()**

  ```
  new
  a = FRAMES()
  PAUSE 50
  PRINT FRAMES() - a
  run
  ```

  See: `50`.

## Session 5: files (steps 4 and 5, about 10 minutes)

- [ ] **OPEN, FPRINT, FLINE$, FEOF**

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

- [ ] **FILES, COPY, DELETE**

  ```
  :FILES
  :COPY "c:T6.TXT" TO "c:T6B.TXT"
  :FILES
  :DELETE "c:T6.TXT"
  :DELETE "c:T6B.TXT"
  :FILES
  ```

  See: First list has `T6.TXT 6`. Second has `T6.TXT` and `T6B.TXT`. The last has neither. Each list ends with `BYTES FREE`. Your disk may have other files. Press a key after each line.

- [ ] **SAVE and LOAD a picture**

  ```
  new
  PRINT "picture test"
  SAVE "c:T6PIC" PICTURE
  CLS
  PRINT "cleared"
  PAUSE 0
  LOAD "c:T6PIC" PICTURE
  PAUSE 0
  run   (then SPACE twice)
  ```

  See: `cleared`, then the old screen with `picture test`. Afterwards type `:DELETE "c:T6PIC.TAP"`.

- [ ] **SAVE and LOAD a program**

  ```
  new
  PRINT "saved"
  save "c:T6PROG"
  new
  load "c:T6PROG"
  run
  ```

  See: `SAVED`, then `LOADED`, then `saved`. Press a key after each.

- [ ] **Web load (only if your host is up; `n:` needs two machines, skip it)**

  ```
  load "w:..."
  ```

  See: The program loads. **Not verified:** no host was used.

## Session 6: sound, speed, keys (step 6, about 10 minutes)

- [ ] **Sound stops at BREAK**

  ```
  new
  SOUND 2,0,250
  SOUND 2,7,62
  SOUND 2,8,15
  REPEAT w
  END REPEAT w
  run   (listen, then Esc)
  ```

  See: A steady tone. Esc gives `BREAK` and silence. (Registers checked, not heard.)

- [ ] **SOUND at the end of a program and at the prompt (P12.9). Needs the new ROM.**

  ```
  new
  SOUND 2,0,250
  SOUND 2,7,62
  SOUND 2,8,15
  PRINT "end"
  run
     (SPACE, then type)
  :SOUND 1,0,200 : SOUND 1,7,62 : SOUND 1,8,15
     (SPACE, listen, then Esc)
  ```

  See: `end`, and silence. The typed `SOUND` line keeps sounding after SPACE, at the prompt. Esc stops it. (Registers checked, not heard.)

- [ ] **SPEED**

  ```
  :PRINT SPEED(); " "; MAXSPEED()
  :SPEED 8 : PRINT SPEED()
  :SPEED 1 : PRINT SPEED()
  ```

  See: Line 2 shows the same number as `MAXSPEED()` (8 or the lab's ceiling). Line 3 shows `1`. **Only partly verified:** the test machine's ceiling is 1, so it showed `1 1`, `1`, `1`.

- [ ] **CBEEP sounds the same at both speeds**

  ```
  :SPEED 1 : CBEEP 500,0,2
  :SPEED 8 : CBEEP 500,0,2
  :SPEED 1
  ```

  See: Two half-second beeps at the same pitch and length. **Not verified:** pitch, length and border. The lines ran without error.

- [ ] **KEY(n) on a new key**

  ```
  new
  PRINT "hold F3"
  REPEAT w
  IF KEY(6) THEN EXIT w
  END REPEAT w
  PRINT "got F3"
  PAUSE 100
  PRINT "done"
  run   (hold F3 briefly)
  ```

  See: `hold F3`, then `got F3`, and 2 seconds later `done`. (Checked by setting key 6 in the key hardware, not with a PC F3.)

- [ ] **MEMCOPY**

  ```
  new
  PRINT "text on row 0"
  PAUSE 0
  MEMCOPY 254,170,256,0,6912
  PAUSE 0
  run   (then SPACE twice)
  ```

  See: A pattern overwrites the top of the screen. **Look not verified:** the run had no error, and a `MEMCOPY` fill did change the top rows.

## Session 7: PLAY (step 10, about 10 minutes). Needs the new ROM.

- [ ] **A short tune**

  ```
  :PLAY "T120cdefgabC"
  ```

  See: A rising scale, about 4 seconds. The screen is blank until you press a key. The tune goes on. (Registers checked, not heard.)

- [ ] **Three voices, looped; type and list while it plays**

  ```
  :PLAY "5cegC))", "O3 7c7g))", "O4 9e))"
     (SPACE, then type)
  PRINT 1
  list
     (SPACE, then Esc)
  ```

  See: Three parts, repeating in step. Typing and `list` do not disturb them. Esc gives silence. Then type `new`.

- [ ] **PLAY() and stop**

  ```
  :PLAY "c))" : PRINT PLAY()
  :PLAY "" : PRINT PLAY()
  ```

  See: `1` and a repeating note. Then `0` and silence.

- [ ] **Bad string**

  ```
  :PLAY "x"
  ```

  See: `RUNTIME ERROR 15`. Then press a key and Shift+Down.

- [ ] **A tune at the end of a program plays on**

  ```
  new
  PLAY "cdefg"
  PRINT "end"
  run
  ```

  See: `end`, and the five notes play to the end.

- [ ] **A looped tune stops at the end of a program**

  ```
  new
  PLAY "c))"
  PRINT "end"
  run
  ```

  See: `end`, and silence.

## Optional session 8: depth and FILL (about 5 minutes)

These are from the phase 6 typed-test list in `STATUS_HISTORY.md`. `STATUS.md` does not count them in "steps 2-9b".

- [ ] **5,000 deep**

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

  See: `12502500`. Allow about 20 seconds at 1x. The old list says about 9; the headless run counted about 18.

- [ ] **Runaway recursion**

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

- [ ] **FILL**

  ```
  new
  CIRCLE 100,100,50
  FILL 100,100
  PRINT POINT(100,100); POINT(10,10)
  run
  ```

  See: A filled disc, and `10` (inside is set, outside is not). Filling can take several seconds.

- [ ] **Windows**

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

  See: A blue box holding `window line 5` to `window line 10` stays in place while `main 1` to `main 30` scroll past it. Above the box only `ma` is left of the lines that went under it. Press ENTER: the box shows `window line 7` to `10`, three cells further right, with two empty rows below.

## Result

Date: ______  Build: ______  Passed / failed items: ______

Tell the session, so it can record it in `docs/STATUS.md`.
