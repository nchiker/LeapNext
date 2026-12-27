REM Three files open for writing at once on c:, interleaved
MODE 4
PAPER 7 : INK 0 : CLS
bad = 0
h = OPEN("TWOA.TXT", "w")
PRINT "first writer open"
g = OPEN("TWOB.TXT", "w")
PRINT "second writer open"
k = OPEN("TWOC.TXT", "w")
PRINT "third writer open"
FOR i = 1 TO 100
  FPRINT h, "A" + STR$(i) + " abcdefghijklmnopqrstuvwxyz"
  FPRINT g, "B" + STR$(i) + " 0123456789"
  IF MOD(i, 5) = 0 THEN FPRINT k, "C" + STR$(i)
NEXT i
CLOSE g : CLOSE h : CLOSE k
PRINT "written and closed"
CALL chk("TWOA.TXT", "A", " abcdefghijklmnopqrstuvwxyz", 1, 100)
CALL chk("TWOB.TXT", "B", " 0123456789", 1, 100)
CALL chk("TWOC.TXT", "C", "", 5, 20)
h = OPEN("TWOA.TXT", "a")
g = OPEN("TWOB.TXT", "a")
FOR i = 101 TO 120
  FPRINT h, "A" + STR$(i) + " abcdefghijklmnopqrstuvwxyz"
  FPRINT g, "B" + STR$(i) + " 0123456789"
NEXT i
CLOSE h : CLOSE g
PRINT "two appends closed"
CALL chk("TWOA.TXT", "A", " abcdefghijklmnopqrstuvwxyz", 1, 120)
CALL chk("TWOB.TXT", "B", " 0123456789", 1, 120)
IF bad = 0 THEN PRINT "ALL PASS" ELSE PRINT "FAIL: "; bad
PAUSE 0
END
PROC chk(f$, p$, t$, gap, count; r, n, e, l$)
  r = OPEN(f$, "r")
  REPEAT rd
    IF FEOF(r) THEN EXIT rd
    n = n + 1
    l$ = FLINE$(r)
    IF l$ <> p$ + STR$(n * gap) + t$ THEN e = e + 1
  END REPEAT rd
  CLOSE r
  PRINT f$; ": "; n; " lines, "; e; " wrong";
  IF n = count AND e = 0 THEN
    PRINT " ok"
  ELSE
    PRINT " BAD"
    bad = bad + 1
  ENDIF
ENDP
