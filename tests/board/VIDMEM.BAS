REM MEMCOPY to and from video memory (banks 256-319)
MODE 2
PAPER 7 : INK 0 : CLS
PRINT "MEMCOPY video test"
bad = 0
REM s changes each run, so bytes left in the banks by an earlier run do not pass
s = MOD(FRAMES(), 256)
FOR i = 0 TO 255 : POKE 30720 + i, MOD(i * 7 + 3 + s, 256) : NEXT i
MEMCOPY 255, 30720, 300, 100, 256
MEMCOPY 254, 0, 255, 30720, 256
MEMCOPY 300, 100, 255, 30720, 256
n = 0
FOR i = 0 TO 255
  IF PEEK(30720 + i) <> MOD(i * 7 + 3 + s, 256) THEN n = n + 1
NEXT i
CALL res("1 RAM-video-RAM", n)
f = MOD(171 + s, 256)
MEMCOPY 254, f, 317, 0, 64
MEMCOPY 317, 0, 255, 30720, 64
n = 0
FOR i = 0 TO 63
  IF PEEK(30720 + i) <> f THEN n = n + 1
NEXT i
CALL res("2 fill video", n)
FOR i = 0 TO 7 : POKE 30720 + i, MOD(10 + i + s, 256) : NEXT i
MEMCOPY 255, 30720, 300, 8188, 8
MEMCOPY 301, 0, 255, 30800, 4
n = 0
FOR i = 0 TO 3
  IF PEEK(30800 + i) <> MOD(14 + i + s, 256) THEN n = n + 1
NEXT i
CALL res("3 over a bank end", n)
REM picture 0 is banks 256 on: 256 bytes a line, 32 lines a bank
MEMCOPY 254, 2, 259, 1024, 2560
CALL band(1024)
CALL res("4 red band drawn", n)
MEMCOPY 259, 1024, 259, 6144, 2560
CALL band(6144)
CALL res("5 band copied down", n)
IF bad = 0 THEN PRINT "ALL PASS" ELSE PRINT "FAIL: "; bad
PAUSE 0
END
PROC res(t$, n)
  PRINT t$; ": ";
  IF n = 0 THEN
    PRINT "ok"
  ELSE
    PRINT "BAD "; n
    bad = bad + 1
  ENDIF
ENDP
REM wrong bytes (not 2) in the 2560 of a band at offset o from bank 259
PROC band(o; i, j, b, a)
  n = 0
  FOR j = 0 TO 9
    a = o + j * 256
    b = 259
    IF a >= 8192 THEN
      a = a - 8192
      b = 260
    ENDIF
    MEMCOPY 254, 0, 255, 30720, 256
    MEMCOPY b, a, 255, 30720, 256
    FOR i = 0 TO 255
      IF PEEK(30720 + i) <> 2 THEN n = n + 1
    NEXT i
  NEXT j
ENDP
