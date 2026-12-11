; LeapNext P3.1: the text driver's constants (docs/parts/P3.1.md). Included by HOME (kernel/graphics/ln_text.asm) and by command bank 4 (banks/bank4-text.asm).
; Design choice [G] unless marked: the chip's registers are [D HW docs/SCLD2_REGISTERS.md at 51796b6].
CH_SEL      EQU $27          ; register select port
CH_DAT      EQU $2F          ; register data port
CR_MODE     EQU $41          ; video mode
CR_LINK     EQU $45          ; link: bit 0 watch, bit 3 hold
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
; RAM cells: inside PLAN 1.4's spare run $F500-$F7FF; the gate's own are $F500-$F504.
TXT_GFX     EQU $F510        ; 1: 1 when the stock bitmap may hold graphics (PLOT family or init); 0 after a CLS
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
B5_E_PALETTE    EQU $2010    ; bank 5 (P3.3): B entry, C red, D green, E blue
B5_E_PRINT      EQU $2013    ; bank 5: HL text, B row, C col, A attribute, D OVER -> B/C (the wide path)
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
