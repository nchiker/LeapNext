; LeapNext P3.1: the text driver's constants (docs/parts/P3.1.md). Included by HOME (kernel/graphics/ln_text.asm) and by command bank 4 (banks/bank4-text.asm).
; Design choice [G] unless marked: the chip's registers are [D HW docs/SCLD2_REGISTERS.md at 51796b6].
CH_SEL      EQU $27          ; register select port
CH_DAT      EQU $2F          ; register data port
CR_MODE     EQU $41          ; video mode
CR_LINK     EQU $45          ; link: bit 0 watch, bit 3 hold (P3.6: always written 0)
CR_SET      EQU $4A          ; register set: 1 = the ROM's
CR_PIDX     EQU $50          ; parameter index
CR_PDAT     EQU $51          ; parameter data
CR_CMD      EQU $52          ; command (write) / status (read, bit 7 busy)
CR_WIN      EQU $53          ; selected window
CR_WRI      EQU $54          ; window record index
CR_WRD      EQU $55          ; window record data
CR_AIDX     EQU $56          ; answer index
CR_ADAT     EQU $57          ; answer data
CR_PAL      EQU $42          ; P3.3: palette entry
CR_PCOL     EQU $43          ; P3.3: palette data (red, green, blue, then the next entry)
; P7.1 (docs/parts/P7.1.md): the motion registers [D HW docs/SCLD2_REGISTERS.md]
CR_SHOWN    EQU $46          ; picture shown (latched at line 39)
CR_DRAWN    EQU $47          ; picture drawn
CR_SPRSEL   EQU $60          ; P7.2: sprite record select (n)
CR_SPRDAT   EQU $61          ; record bytes: x, y (16 bit), shape, flags; reads and writes step
CR_BG       EQU $63          ; the background colour of the touch pass
CR_MOTCTL   EQU $64          ; bit 0 sprites shown, bit 1 go, bit 2 "with flip"
CR_FRAME    EQU $65          ; frame counter
CR_LINELO   EQU $66          ; line, low byte (reading it holds $67)
CR_LINEHI   EQU $67
LATCH_LINE  EQU 39           ; [D SCLD2_REGISTERS.md:458] a $46 write before this line counts in its frame; at or after it, in the next
CR_CAMXL    EQU $68          ; camera x lo, hi, y lo, hi ($68-$6B)
CR_CAMXH    EQU $69
CR_CAMYL    EQU $6A
CR_CAMYH    EQU $6B
; RAM cells: inside PLAN 1.4's spare run $F500-$F7FF; the gate's own are $F500-$F504.
TXT_ATTR    EQU $F511        ; 1: the attribute of the string run in progress
TXT_OVER    EQU $F512        ; 1: its OVER flag
TXT_BUF     EQU $F513        ; 8: a cell's pattern bytes (INVERT, CELL_DEFAULT)
; P3.3 (docs/parts/P3.3.md): the mode and colour cells, after the native keys' $F520-$F526. Not cleared by cold start: B4_INIT and B4_SETMODE set every one.
TXT_MODE    EQU $F527        ; 1: the chip's mode as the driver set it (2 for MODE 0); the chip's $41 decides whether init or a switch is needed, never this cell
TXT_COLS    EQU $F528        ; 1: 32 (modes 1-2) or 64 (modes 3-6)
TXT_ROWS    EQU $F529        ; 1: 24 (modes 1-4) or 48 (modes 5-6)
TXT_X       EQU $F52A        ; 1: nonzero = the wide print path (mode 3-6, or INK/PAPER above 7); set by VM_SETX, read by B4_CLS
TXT_INK8    EQU $F52B        ; 1: INK as the program gave it (the low 8 bits)
TXT_PAPER8  EQU $F52C        ; 1: PAPER as the program gave it
TXT_PALDIRTY EQU $F52D       ; 1: nonzero = PALETTE changed an entry; the editor return restores all 256
TXT_PVEC    EQU $F52E        ; 3: JP GFX_PRINT_STRING_ATTR (the narrow path) or JP VM_PRINT_WIDE; the three PRINT sites of the VM call it
; The bank-4 entry table (src/banks/bank4-text.asm ASSERTs each of these against its own JP).
B4_E_INIT       EQU $2010
B4_E_CLS        EQU $2013    ; A = the attribute every cell gets
B4_E_SCROLL     EQU $2016
B4_E_INVERT     EQU $2019    ; B row, C col
B4_E_CELLDEF    EQU $201C    ; B row, C col
B4_E_CLEARROW   EQU $201F    ; B row
B4_E_STATUS     EQU $2022    ; HL text
B4_E_SETMODE    EQU $2025
B4_E_MODE       EQU $2028    ; A = the chip mode 1-6 (P3.3)
; P3.4 (docs/parts/P3.4.md): the pixel entries, appended after P3.3's; B4_INIT follows the table at $2040.
B4_E_PLOT       EQU $202B    ; HL x, DE y (signed 16-bit), A attribute, B over (0 set, else XOR): a point outside the mode's screen draws nothing (GFX_PLOT_CLIPPED's contract)
B4_E_PLOTS      EQU $202E    ; the same, for the PLOT statement: a value outside the screen goes to the nearest edge (VM_CLAMP_COORD's rule, 16 bits)
B4_E_LINE       EQU $2031    ; GFX_LINE's contract: GFX_LINE_X0/Y0/X1/Y1/ATTR/OVER (bytes, on the screen)
B4_E_LINES      EQU $2034    ; the LINE statement: PX_X0/Y0/X1/Y1 (raw signed 16-bit), A attribute, B over; each end goes to the nearest edge
B4_E_POINT      EQU $2037    ; HL x, DE y (clamped) -> A = 1 if the pixel is not its cell's paper, else 0; B = its colour number (POINT and PIXEL())
B4_E_ATTR       EQU $203A    ; B row, C col -> A = the stock-layout attribute of the cell (0 outside TXT_ROWS x TXT_COLS)
; P4.7b: the key poll (keeps AF BC DE HL), the command recorder (keeps all) and the cold-start init of the ring and the history.
B4_E_KQINIT     EQU $3FD8
; P4.10: a compile error's view and line number (banks/ln_edview.inc).
B4_E_ERRVIEW    EQU $3FC9
; P6.1 (bank-2 ruling): the cursor routines that moved from the shell (banks/ln_edview.inc): the entries grow down from B4_E_ERRVIEW.
B4_E_SETIDX     EQU $3FC3    ; V2_SET_EDIT_FROM_INDEX: the cursor to line CUR_EDIT_INDEX (clamped), its text into EDIT_LINE_BUF
B4_E_LOADEDIT   EQU $3FC6    ; V2_LOAD_EDIT
B4_E_ERRLINE    EQU $3FCC
; P4.7c: the status row and LIST (banks/ln_edview.inc).
B4_E_UNDOSAVE   EQU $3FCF
B4_E_EDSTAT     EQU $3FD2
B4_E_EDLIST       EQU $3FD5
B4_E_HIST       EQU $3FDB
B4_E_KEYPOLL    EQU $3FDE
; P4.4-2: the editor's entries (rom/exrom_editor.asm in bank 4), far-called by the shell.
B4_E_ED_INIT    EQU $3FE1
B4_E_ED_ENTER   EQU $3FE4
B4_E_ED_TORC    EQU $3FE7    ; EDITOR_WRAP_OFFSET_TO_ROWCOL
B4_E_ED_TOOFS   EQU $3FEA    ; EDITOR_WRAP_ROWCOL_TO_OFFSET
B4_E_ED_CALC    EQU $3FED    ; EDITOR_WRAP_CALC
B4_E_ED_CALCLEN EQU $3FF0    ; EDITOR_WRAP_CALC_LEN
B4_E_ED_SPANS   EQU $3FF3    ; V2_KW_DETECT_SPANS (the keyword highlighter's scan, banks/ln_kwspans.inc)
B4_E_REFUSE     EQU $3FF6    ; P4.5: A = banks fitted: the 512K refusal screen on the stock display (mode 0); returns
B4_E_ED_ROW     EQU $3FF9    ; P4.7a: HL text, B row, C length (0-64), D offset in the line, E bold keywords: one row of the 64-column editor
B4_E_ED_LEAVE   EQU $3FFC    ; P4.7a: mode 2, 32 x 24, cleared (the program's screen)
B5_E_PALETTE    EQU $2010    ; bank 5 (P3.3): B entry, C red, D green, E blue
B5_E_PRINT      EQU $2013    ; bank 5: HL text, B row, C col, A attribute, D OVER -> B/C (the wide path)
B5_E_WIN        EQU $2031    ; bank 5 (P12.7, banks/ln_uwin.inc): A = 0 close all, 1 select, 2 SCROLL, 3 PAN, 5 open (values in S5_A0..), 6 CLS, 7 line end in a full window, 8 the boxes after a one-row main scroll; carry = out of range
; P3.5 (docs/parts/P3.5.md): the graphics statements, bank 5. Every entry: the values in S5_A0.. (raw 16-bit, as VM_POP_ADDR gave them, the first value in S5_A0), A = the print attribute, B = OVER (0/1;
; INVERT passes 1). B5_E_FILL returns carry set when no statement claim is held (P5.1: MGR_E_FILL in bank 0 claims the scratch banks, then calls it; refused claim = the VM's run-time error 64).
B5_E_CIRCLE     EQU $2016    ; S5_A0 x, S5_A1 y, S5_A2 r
B5_E_FILL       EQU $2019    ; S5_A0 x, S5_A1 y; ignores B (Leap passes OVER 0)
B5_E_BLOCK      EQU $201C    ; S5_A0..A3 x0,y0,x1,y1
B5_E_FRAME      EQU $201F
B5_E_INVERT     EQU $2022
B5_E_CPLOT      EQU $2025    ; S5_A0 x, S5_A1 y
B5_E_MOTION     EQU $202B    ; P7.1: A = 0 exit (B = VM_ERROR_CODE), 1 PICTURE (S5_A0 d, S5_A1 s), 2 FLIP, 3 CAMERA (S5_A0 x, S5_A1 y), 4-10 sprites (banks/ln_motion.inc); carry = range error
B5_E_HW         EQU $202E    ; P10.1: A = 0 hard exit (PL_ON = 0, both sound chips silent, DMA STOP, $08 back to CB_SAVED), 8 the same with the sound untouched, 9 a stored run's end: the end rule (P12.9), 1 SOUND chip,r,v (S5_A0..A2; carry = out of range), 2 reset (cold start, NEW), 3 SPEED n (S5_A0; carry = not 1 2 4 8), 4 CBEEP ms,semitones,border (S5_A0..A2; carry = error 15), 5 clear sprite shapes 0-255 (cold start only; KEY() is in HOME), 6 REG r,v (S5_A0, S5_A0+2), 7 MEMCOPY sb,sa,tb,ta,n (S5_A0..S5_A0+8; carry = error, A = 14 or 15); banks/ln_hw.inc
B5_E_COPY       EQU $2028    ; S5_A0..A3 x0,y0,x1,y1, S5_A4 tx, S5_A5 ty
; The status row's colours (the values of graphics.asm's ATTR_STATUS_BAR and ATTR_SWATCH_*; the EXROM no longer writes them).
TXT_ATTR_BAR    EQU $07      ; PAPER 0, INK 7
TXT_ATTR_RED    EQU $10      ; PAPER 2, INK 0
TXT_ATTR_GREEN  EQU $20      ; PAPER 4, INK 0
TXT_ATTR_BLUE   EQU $08      ; PAPER 1, INK 0
TXT_ATTR_DEFAULT EQU $38     ; PAPER 7, INK 0
; P3.4: the pixel cells (scratch, set before each use; the spare run $F500-$F7FF of PLAN 1.4). The LINE statement's raw 16-bit ends are written by OP_LINE.
PX_X0       EQU $F540        ; 2: LINE x0 (signed 16-bit, as the program gave it)
PX_Y0       EQU $F542        ; 2: y0
PX_X1       EQU $F544        ; 2: x1
PX_Y1       EQU $F546        ; 2: y1
PX_X        EQU $F548        ; 2: the point (after the clamp)
PX_Y        EQU $F54A        ; 2
PX_ATT      EQU $F54C        ; 1: the attribute (3-bit INK/PAPER, BRIGHT, FLASH) the plot or line draws with
PX_OV       EQU $F54D        ; 1: OVER, 0 or 1
PX_CL       EQU $F54E        ; 1: nonzero = clamp (a statement), 0 = clip (a point outside draws nothing)
PX_XMAX     EQU $F54F        ; 2: the mode's largest x (255 or 511)
PX_YMAX     EQU $F551        ; 2: the mode's largest y (191 or 383)
PX_BOX      EQU $F553        ; 4: the line's cell box: column low, column high, row low, row high
; P3.5: the statement cells (the spare run $F557-$F7FF, after the pixel cells), and FILL's state. Scratch: set before each use; nothing keeps them between statements.
S5_A0       EQU $F557        ; 12: the statement's values (6 words), the first in S5_A0 (COPY ... ,picture: a 7th word lies in S5_X0, read before S5_X0 is written)
S5_X0       EQU $F563        ; 2: the box after clipping (signed 16-bit, ordered): x0 y0 x1 y1
S5_Y0       EQU $F565        ; 2
S5_X1       EQU $F567        ; 2
S5_Y1       EQU $F569        ; 2
S5_FL       EQU $F56B        ; 1: the box's edge flags (bit 0 top, 1 bottom, 2 left, 3 right visible); bit 7: draw the outline only (FRAME)
S5_BUF      EQU $F56C        ; 11: a cell's question answer: 8 pattern bytes, ink, paper, flags
S5_MASK     EQU $F577        ; 8: the cell's mask of the shape
S5_R0       EQU $F57F        ; 1: first cell row, last cell row, first cell column, last cell column of the box
S5_R1       EQU $F580        ; 1
S5_C0       EQU $F581        ; 1
S5_C1       EQU $F582        ; 1
S5_R        EQU $F583        ; 1: the cell in hand
S5_C        EQU $F584        ; 1
S5_XM       EQU $F585        ; 1: the cell's x mask (bits of the box inside the cell); 1: its edge bits
S5_EB       EQU $F586        ; 1
S5_BX       EQU $F587        ; 2: command 4's box: x, y, w, h
S5_BY       EQU $F589        ; 2
S5_BW       EQU $F58B        ; 2
S5_BH       EQU $F58D        ; 2
F5_SP       EQU $F58F        ; 2: the seed stack's next free address (slot 2)
F5_LIM      EQU $F591        ; 2: the address one past the last seed that fits (the unit tests lower it to overflow)
F5_T        EQU $F593        ; 1: the target value 0/1
F5_TX       EQU $F594        ; 1: $FF when the target is 1, else 0 (W xor TX: a 0 bit is a fillable pixel)
F5_OVF      EQU $F595        ; 1
F5_DIRTY    EQU $F596        ; 1
F5_SCAN     EQU $F597        ; 1
F5_PUSHED   EQU $F598        ; 1
F5_XL       EQU $F599        ; 2
F5_XR       EQU $F59B        ; 2
F5_Y        EQU $F59D        ; 2
F5_PREV     EQU $F59F        ; 1
F5_BAND     EQU $F5A0        ; 1: the band shown in slot 3 ($FF none)
F5_TOP      EQU $F5A1        ; 1: the stack bank (statement cell 0, P5.1); the band banks are cells 1-3
F5_RB       EQU $F5A2        ; 2: the base address of the row in hand (slot 3)
F5_SX       EQU $F5A4        ; 2: the seed popped / pushed: x
F5_SY       EQU $F5A6        ; 2: y
F5_RR       EQU $F5A8        ; 1: the sweep cursor: cell row, cell column, scanline, bit
F5_RC       EQU $F5A9        ; 1
F5_RSL      EQU $F5AA        ; 1
F5_RBIT     EQU $F5AB        ; 1
F5_V        EQU $F5AC        ; 8: the visited bits of the cell in hand
F5_IDX      EQU $F5B4        ; 2: a touched cell's index (row * columns + column)
F5_CAP      EQU $F5B6        ; 2: a test's seed limit (0 = the whole bank: 2,048 seeds); FILL reads it at its start
F5_YR       EQU $F5BD        ; 2: the row FILL seeds
S5_YL       EQU $F5B8        ; 1: the cell row's first and last scanline of the box, its top and bottom edge scanline (8 = none), the scanline in hand
S5_YH       EQU $F5B9
S5_TR       EQU $F5BA
S5_BR       EQU $F5BB
S5_K        EQU $F5BC
F5_STK      EQU $4000        ; slot 2 (the stack bank): the seed stack grows up from here to $6000 (4 bytes a seed)
F5_TCH      EQU $F5C0        ; fixed RAM: the touched-cell bits, one per cell (up to 3,072 cells = 384 bytes, to $F73F)
; P4.7d: while the editor is up FILL is not running, so its bitmap holds the undo copy of the last deleted line and the
; definition search's cells. FILL clears all 384 bytes before use; UNDO_OK is zeroed after every command and at cold start.
UNDO_OK     EQU F5_TCH + 0   ; UNDO_ON = a copy is held
UNDO_INDEX  EQU F5_TCH + 1   ; its line index
UNDO_REC    EQU F5_TCH + 3   ; the record: [length:2][text][CR]
UNDO_MAX    EQU 258          ; P6.1: a 255-character line is a 258 B record (2 + 255 + CR)
UNDO_ON     EQU $A5
DEF_INDEX   EQU F5_TCH + 264   ; P6.1: were +136/+138/+140, moved up past the 258 B record
DEF_NAME    EQU F5_TCH + 266
DEF_LEN     EQU F5_TCH + 268
    ASSERT F5_TCH >= $E000   ; fixed RAM: chunk 1 and bank 4 both use these cells
    ASSERT UNDO_REC + UNDO_MAX <= DEF_INDEX && DEF_LEN < F5_TCH + 384
EDIR_UNDO   EQU 12
