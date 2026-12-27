REM Windows with scrolling. Press a key at each stop.
MODE 4
PAPER 7 : INK 0 : CLS
AT 0, 0 : PRINT "WINDOWS 1: text outside stays"
AT 12, 0 : PRINT "row 12 outside both windows"
WINDOW 1, 2, 3, 20, 6
WINDOW 2, 30, 3, 20, 6
WINDOW 1 : PAPER 1 : INK 7 : CLS
FOR i = 1 TO 10 : PRINT "line "; i : NEXT i
WINDOW 2 : PAPER 2 : INK 7 : CLS
AT 0, 0 : PRINT "abcdefgh"
AT 1, 0 : PRINT "ABCDEFGH"
AT 5, 0 : PRINT "bottom";
WINDOW 0
PAUSE 0
WINDOW 1 : WINDOW SCROLL 2
WINDOW 2 : WINDOW PAN 3
WINDOW 0
AT 0, 0 : PRINT "WINDOWS 2: scrolled and panned "
PAUSE 0
WINDOW 1 : WINDOW SCROLL -3
WINDOW 2 : WINDOW PAN -5
WINDOW 0
AT 0, 0 : PRINT "WINDOWS 3: back up and left    "
PAUSE 0
REM whole screen scrolls 30 times with window 2 open
AT 23, 0
t = FRAMES()
FOR i = 1 TO 30 : PRINT "scroll "; i : NEXT i
t = FRAMES() - t
PRINT "WINDOWS 4: 30 scrolls, frames = "; t
PAUSE 0
WINDOW
MODE 6
PAPER 7 : INK 0 : CLS
AT 0, 0 : PRINT "WINDOWS 5: mode 6"
WINDOW 1, 10, 30, 30, 5
WINDOW 1 : PAPER 4 : INK 0 : CLS
FOR i = 1 TO 8 : PRINT "row "; i : NEXT i
WINDOW SCROLL 1
WINDOW 0
AT 47, 0 : PRINT "row 47";
PAUSE 0
