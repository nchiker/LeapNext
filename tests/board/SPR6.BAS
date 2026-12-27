REM Sprites in mode 6 (512 x 384). PAUSE 0 screens: press a key to go on.
MODE 6
PAPER 0 : CLS
REM shape 0: red L with a blue dot bottom right, on see-through black
INK 2 : BLOCK 0, 0, 15, 3 : BLOCK 0, 0, 3, 15
INK 1 : BLOCK 12, 12, 15, 15 : GRAB 0, 0, 0 : CLS
INK 2 : BLOCK 0, 0, 15, 15 : GRAB 1, 0, 0
INK 1 : BLOCK 0, 0, 15, 15 : GRAB 2, 0, 0
PAPER 7 : INK 0 : CLS
AT 0, 0 : PRINT "MODE 6 SPRITES"
AT 9, 5 : PRINT "flip 0    flip 1    flip 2    flip 3"
FOR i = 0 TO 3 : SPRITE i, 48 + i * 80, 96, 0, i : NEXT i
INK 4 : BLOCK 360, 88, 423, 119 : INK 0
AT 15, 44 : PRINT "on green"
SPRITE 4, 384, 96, 0
AT 22, 5 : PRINT "red over blue"
SPRITE 5, 64, 196, 1
SPRITE 6, 72, 204, 2
AT 22, 45 : PRINT "half at right edge"
SPRITE 7, 504, 196, 1
AT 28, 3 : PRINT "half at left edge"
SPRITE 8, -8, 236, 1
AT 36, 2 : PRINT "17 red squares asked for, 16 must show:"
FOR i = 0 TO 16 : SPRITE 10 + i, 16 + i * 24, 300, 1 : NEXT i
AT 43, 20 : PRINT "below: half a blue square, then none"
SPRITE 30, 160, 360, 2
SPRITE 31, 200, 368, 2
PAUSE 4
a = TOUCH(5) : b = TOUCH(0)
AT 2, 0 : PRINT "TOUCH(5)="; a; " TOUCH(0)="; b
PAUSE 0
FOR i = 0 TO 63 : HIDE i : NEXT i
CLS
AT 0, 0 : PRINT "MOVE: one red L crosses, 4 squares bounce"
SPRITE 0, 0, 150, 0
FOR x = 0 TO 496 STEP 4 : MOVE 0, x, 150 : PAUSE 1 : NEXT x
AT 2, 0 : PRINT "crossed"
DIM s(4, 4)
FOR i = 0 TO 3
  s(i, 0) = 40 + i * 100 : s(i, 1) = 40 + i * 70 : s(i, 2) = 5 : s(i, 3) = 3
  SPRITE 40 + i, s(i, 0), s(i, 1), 1
NEXT i
ok = 1
FOR f = 1 TO 400
  MOVE s(,), 40
  FOR i = 0 TO 3
    IF s(i, 0) < 0 OR s(i, 0) > 511 OR s(i, 1) < 0 OR s(i, 1) > 383 THEN ok = 0
  NEXT i
NEXT f
IF ok THEN PRINT "BOUNCE OK" ELSE PRINT "BOUNCE FAIL"
PAUSE 0
HIDE 0
AT 5, 0 : PRINT "red L hidden: press a key to end"
PAUSE 0
