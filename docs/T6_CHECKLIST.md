# T6 checklist, short: the owner's typed test (approved by the owner 2026-12-24)

**ROM build:** `e041676ca8f1`. Reload the lab page and choose LeapNext. 19 items, about 20 minutes (an estimate). Only what needs a person: look, listen, keys and buttons. Not tried on a Pi 400.

**Already passed** (owner, 2026-12-24): old items 1.1 to 2.6, windows and many sprites (2.1 to 2.3 with `INK 2`). Do not repeat them.

## How to use it

1. **Before each paste, press Shift+Down once.** It clears a result screen or a bottom-row message (the key that does that is not typed). In the editor it does no harm. Without it the next `new` arrives as `ew`.
2. Copy one block, paste with Ctrl+V, and press no key while it types (a key stops the paste). If the last line has not run, press ENTER.
3. Then press the keys named under the block.

## Look

- [ ] **1 Sprite**

  ```
  new
  INK 2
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

  See a small red `##` mid screen. SPACE: it moves right. SPACE: it goes away. SPACE: it comes back. SPACE ends.

- [ ] **2 PICTURE and FLIP**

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

  See `first`. SPACE: `second`. SPACE: `first` again. No flicker.

- [ ] **3 CAMERA**

  ```
  new
  PRINT "camera test"
  PAUSE 0
  CAMERA 32,0
  PAUSE 0
  CAMERA 0,0
  PAUSE 0
  run
  ```

  See `camera test`. SPACE: the text moves left (its first letters wrap to the right edge). SPACE: it moves back. SPACE ends.

- [ ] **4 A picture saved and loaded**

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
  ```

  See `cleared`. SPACE: the earlier screen with `picture test` comes back. SPACE ends.

- [ ] **5 FILL**

  ```
  new
  CIRCLE 100,100,50
  FILL 100,100
  PRINT POINT(100,100); POINT(10,10)
  run
  ```

  After a few seconds, see a filled black disc and `10`.

- [ ] **6 MEMCOPY to the screen**

  ```
  new
  PRINT "text on row 0"
  PAUSE 0
  MEMCOPY 254,170,256,0,6912
  PAUSE 0
  run
  ```

  See the text. SPACE: a purple band covers the top of the screen, over the text. SPACE ends.

- [ ] **7 Colour of function names**

  ```
  new
  a$ = "hello"
  n = len(a$) + abs(-2)
  PRINT chr$(65); left$(a$, 2); n
  run
  ```

  See `Ahe7`. SPACE: in the program, `LEN(`, `ABS(`, `CHR$(` and `LEFT$(` are capitals in dark green and readable; `PRINT` is blue and bold.

### FONT (branch `font`, on `drawing`; not in the build named above)

- [ ] **F1 Your own letters**

  Three pastes; press Shift+Down before each.

  ```
  new
  :FOR i = 0 TO 767 : POKE 30000 + i, 85 : NEXT i
  ```

  ```
  :FONT 30000 : PRINT "hello"
  ```

  See five striped blocks (the bottom row keeps the normal letters).

  ```
  :FONT 0 : PRINT "hello"
  ```

  See `hello`. Press Shift+Down: the editor is in the normal letters.

## Listen (sound on)

- [ ] **8 A scale**

  ```
  :PLAY "T120cdefgabC"
  ```

  Hear a rising scale, about 4 seconds. SPACE at once: the editor is back and the scale goes on.

- [ ] **9 Three voices while you type**

  ```
  :PLAY "5cegC))", "O3 7c7g))", "O4 9e))"
  ```

  Press SPACE, then type `print 1`, ENTER, `list`, ENTER, SPACE. Three parts repeat in step, not disturbed. Esc: silence.

- [ ] **10 A tune when the program ends**

  a.

  ```
  new
  PLAY "cdefg"
  PRINT "end"
  run
  ```

  All five notes play, though `end` is already shown. Then press Shift+Down.

  b.

  ```
  new
  PLAY "c))"
  PRINT "end"
  run
  ```

  `end`, and the repeating note is silent at once.

- [ ] **11 SOUND at the end of a program, and typed**

  a.

  ```
  new
  SOUND 2,0,250
  SOUND 2,7,62
  SOUND 2,8,15
  PRINT "end"
  run
  ```

  `end`, and silence. Then press Shift+Down.

  b.

  ```
  :SOUND 1,0,200 : SOUND 1,7,62 : SOUND 1,8,15
  ```

  A tone starts. SPACE: it keeps sounding at the editor. Esc: silence.

- [ ] **12 Esc stops a program and its sound**

  ```
  new
  SOUND 2,0,250
  SOUND 2,7,62
  SOUND 2,8,15
  REPEAT w
  END REPEAT w
  run
  ```

  A steady tone. Esc: `BREAK` and silence. SPACE.

- [ ] **13 Beep at two speeds**

  ```
  new
  SPEED 1
  CBEEP 500,0,2
  PAUSE 30
  SPEED 8
  CBEEP 500,0,2
  PRINT SPEED()
  SPEED 1
  run
  ```

  Two beeps of the same pitch and length, with a red border. The number is the speed the lab allowed (up to 8).

## Keys and buttons

- [ ] **14 Shift+6**

  Type by hand (do not paste): `:print 2`, Shift+6, `10`, ENTER.

  See `^` on the line, then `1024`. SPACE.

- [ ] **15 Typing right after a run**

  ```
  new
  PRINT "go"
  run
  ```

  Press SPACE and at once type `new` ENTER quickly by hand, then a long line fast. Every letter arrives. Note any lost.

- [ ] **16 Backspace in INPUT**

  ```
  new
  INPUT a$
  PRINT "<"; a$; ">"
  run
  ```

  Type `ab`, Backspace, `c`, ENTER. See `<ac>`.

- [ ] **17 KEY(n) with F3**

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

  Hold F3 briefly. See `got F3`, about 2 seconds later `done`. Esc ends. SPACE.

- [ ] **18 Reset keeps the program**

  ```
  new
  a = 5
  PRINT "warm "; a
  run
  ```

  See `warm 5`. SPACE, then click the lab's **Reset** button. See the program listed and `PROGRAM KEPT` on the bottom row. Type `run` ENTER: `warm 5`.

- [ ] **19 Reset holding N**

  With the program of item 18 still there: click **Reset**, then at once press and hold `N` until the picture appears (after the click, not before: Reset lets go of all keys).

  See an empty editor with the start text on the bottom row.

## Result

Date: ______  Passed / failed items: ______  Tell the session, so it can record it in `docs/STATUS.md`.

## Optional: checked headless only, not the owner's test

These were run in the simulator core without a browser (screen text or records read). Skip them unless you want to. Their full lines and expected results are in the long list: `git show 45bc3b5:docs/T6_CHECKLIST.md` (its item numbers below). Its instructions miss the Shift+Down of step 1 above (after a `RUNTIME ERROR`: SPACE, then Shift+Down).

| Old item | What |
|---|---|
| 2.7 | A computed file name. It works: `run` prints nothing, so press SPACE before the first `:` line, and SPACE after every `:` line; Shift+Down after `SYNTAX ERROR` |
| 2.8, 3.3, 3.4, 7.1, 7.2, second half of 7.3 | Arrays and `SAVE ... ALL` in files; `OPEN`, `FILES`, `COPY`, `DELETE`; saving a program |
| 5.3, 6.2, second half of 6.4 | `PLAY()` and a bad string; `HIT`; `FRAMES()` |
| 8.1 to 8.4 | `PROC`, `DEF FN`, strings and arrays |
| 9.1 to 9.3 | `REPEAT`, `SELECT ON`, `WHEN ERROR`, BREAK not caught |
| 10.1 to 10.3 | Numbers, `IF`, names, `LIST` paging |
| 11.1, 11.2 | Deep recursion (about 20 s) and runaway recursion |
| 7.6 | Web load: **not run at all** (needs your host and Network on) |

Not testable in the lab: `TOUCH` and `HIT` on a machine without sprites.
