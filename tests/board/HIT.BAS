REM HIT(n,m): needs question $84. Without it the "want 1" lines FAIL.
REM black paper while grabbing: only black is see-through
PAPER 0 : CLS
REM shape 0 solid; shape 1 top left dots only; shape 2 bottom right dots only
INK 2 : BLOCK 0, 0, 15, 15 : GRAB 0, 0, 0 : CLS
BLOCK 0, 0, 3, 3 : GRAB 1, 0, 0 : CLS
BLOCK 12, 12, 15, 15 : GRAB 2, 0, 0 : CLS
PAPER 7 : INK 0 : CLS
bad = 0
SPRITE 0, 50, 150, 0
SPRITE 1, 58, 150, 0
w = 1 : g = HIT(0, 1) : PRINT "overlap     want "; w; " got "; g : IF g <> w THEN bad = bad + 1
w = 1 : g = HIT(1, 0) : PRINT "swapped     want "; w; " got "; g : IF g <> w THEN bad = bad + 1
MOVE 1, 65, 165
w = 1 : g = HIT(0, 1) : PRINT "one dot     want "; w; " got "; g : IF g <> w THEN bad = bad + 1
MOVE 1, 66, 150
w = 0 : g = HIT(0, 1) : PRINT "edge to edge want "; w; " got "; g : IF g <> w THEN bad = bad + 1
MOVE 1, 200, 150
w = 0 : g = HIT(0, 1) : PRINT "apart       want "; w; " got "; g : IF g <> w THEN bad = bad + 1
SPRITE 0, 100, 150, 1
SPRITE 1, 108, 158, 2
w = 0 : g = HIT(0, 1) : PRINT "boxes only  want "; w; " got "; g : IF g <> w THEN bad = bad + 1
SPRITE 0, 112, 162, 1
SPRITE 1, 100, 150, 2
w = 1 : g = HIT(0, 1) : PRINT "dots meet   want "; w; " got "; g : IF g <> w THEN bad = bad + 1
SPRITE 0, 112, 162, 1
SPRITE 1, 100, 150, 1, 3
w = 1 : g = HIT(0, 1) : PRINT "flipped     want "; w; " got "; g : IF g <> w THEN bad = bad + 1
SPRITE 0, 50, 150, 0
SPRITE 1, 58, 150, 0
HIDE 1
w = 0 : g = HIT(0, 1) : PRINT "hidden      want "; w; " got "; g : IF g <> w THEN bad = bad + 1
SHOW 1
w = 1 : g = HIT(0, 1) : PRINT "shown again want "; w; " got "; g : IF g <> w THEN bad = bad + 1
HIDE 0 : HIDE 1
IF bad = 0 THEN PRINT "ALL PASS" ELSE PRINT "FAILURES: "; bad
