REM RAM disk m: -- only after the next board write (bitstream and STORAGE.BIN)
MODE 4
PAPER 7 : INK 0 : CLS
bad = 0
RAMDISK 64
PRINT "RAMDISK 64 made"
h = OPEN("m:A.TXT", "w")
g = OPEN("m:B.TXT", "w")
FOR i = 1 TO 50
  FPRINT h, "A" + STR$(i)
  FPRINT g, "B" + STR$(i)
NEXT i
CLOSE h : CLOSE g
CALL chk("m:A.TXT", "A")
CALL chk("m:B.TXT", "B")
COPY "m:A.TXT" TO "c:RAMT.TXT"
COPY "c:RAMT.TXT" TO "m:C.TXT"
CALL chk("m:C.TXT", "A")
DELETE "m:B.TXT"
FILES "m:"
DELETE "c:RAMT.TXT"
RAMDISK 0
PRINT "m: removed"
IF bad = 0 THEN PRINT "ALL PASS" ELSE PRINT "FAIL: "; bad
PAUSE 0
END
PROC chk(f$, p$; r, n, e, l$)
  r = OPEN(f$, "r")
  REPEAT rd
    IF FEOF(r) THEN EXIT rd
    n = n + 1
    l$ = FLINE$(r)
    IF l$ <> p$ + STR$(n) THEN e = e + 1
  END REPEAT rd
  CLOSE r
  PRINT f$; ": "; n; " lines, "; e; " wrong";
  IF n = 50 AND e = 0 THEN
    PRINT " ok"
  ELSE
    PRINT " BAD"
    bad = bad + 1
  ENDIF
ENDP
