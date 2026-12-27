REM New keys, registers $20-$23: KEY(n) and INKEY$ codes. SPACE skips a key.
MODE 4
PAPER 7 : INK 0 : CLS
bad = 0
PRINT "PART 1: hold the key named, then let go. SPACE skips."
CALL ask(0, "Left arrow")
CALL ask(1, "Right arrow")
CALL ask(2, "Up arrow")
CALL ask(3, "Down arrow")
CALL ask(4, "F1")
CALL ask(5, "F2")
CALL ask(6, "F3")
CALL ask(7, "F4")
CALL ask(8, "F5")
CALL ask(9, "EDIT")
CALL ask(10, "Delete (Backspace)")
CALL ask(11, "Caps Lock")
CALL ask(12, "Page Up")
CALL ask(13, "Page Down")
CALL ask(14, "GRAPH (Windows key)")
CALL ask(15, "left Alt")
CALL ask(16, "right Alt")
CALL ask(17, "right Ctrl")
CALL ask(18, "minus -")
CALL ask(19, "equals =")
CALL ask(20, "[")
CALL ask(21, "]")
CALL ask(22, "backslash")
CALL ask(23, "semicolon ;")
CALL ask(24, "quote")
CALL ask(25, "comma ,")
CALL ask(26, "full stop .")
CALL ask(27, "slash /")
IF bad = 0 THEN PRINT "PART 1 PASS" ELSE PRINT "PART 1 FAIL: "; bad
PRINT "press SPACE for part 2"
REPEAT w
  IF INKEY$() = " " THEN EXIT w
END REPEAT w
CLS
bad = 0
PRINT "PART 2: press the key named once. SPACE skips."
CALL want(1, "Left arrow")
CALL want(2, "Down arrow")
CALL want(3, "Up arrow")
CALL want(4, "Right arrow")
CALL want(17, "F1")
CALL want(18, "F2")
CALL want(19, "F3")
CALL want(20, "F4")
CALL want(21, "F5")
CALL want(22, "EDIT")
CALL want(23, "Shift + Left")
CALL want(24, "Shift + Right")
CALL want(25, "Shift + Up")
CALL want(26, "Shift + Down")
CALL want(27, "Shift + Backspace")
CALL want(28, "Shift + EDIT")
CALL want(29, "Shift + F1")
IF bad = 0 THEN PRINT "PART 2 PASS" ELSE PRINT "PART 2 FAIL: "; bad
PAUSE 0
END
PROC ask(n, t$; i, c)
  PRINT n; " "; t$; ": ";
  REPEAT w
    IF KEY(n) THEN EXIT w
    IF INKEY$() = " " THEN EXIT w
  END REPEAT w
  IF KEY(n) = 0 THEN
    PRINT "SKIPPED"
    bad = bad + 1
  ELSE
    c = 0
    FOR i = 0 TO 30 : c = c + KEY(i) : NEXT i
    IF c = 1 THEN
      PRINT "ok"
    ELSE
      PRINT "BAD, keys held = "; c
      bad = bad + 1
    ENDIF
  ENDIF
  REPEAT r
    IF KEY(n) = 0 THEN EXIT r
  END REPEAT r
  PAUSE 6
ENDP
PROC want(cd, t$; k$, got)
  PAUSE 15
  REPEAT f
    IF INKEY$() = "" THEN EXIT f
  END REPEAT f
  PRINT t$; " (code "; cd; "): ";
  REPEAT w
    k$ = INKEY$()
    IF k$ <> "" THEN EXIT w
  END REPEAT w
  got = CODE(k$)
  IF got = cd THEN
    PRINT "ok"
  ELSE
    PRINT "BAD, got "; got
    bad = bad + 1
  ENDIF
ENDP
