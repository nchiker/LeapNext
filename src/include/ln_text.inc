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
B5_E_PALETTE    EQU $2010    ; bank 5 (P3.3): B entry, C red, D green, E blue
B5_E_PRINT      EQU $2013    ; bank 5: HL text, B row, C col, A attribute, D OVER -> B/C (the wide path)
; The status row's colours (the values of graphics.asm's ATTR_STATUS_BAR and ATTR_SWATCH_*; the EXROM no longer writes them).
TXT_ATTR_BAR    EQU $07      ; PAPER 0, INK 7
TXT_ATTR_RED    EQU $10      ; PAPER 2, INK 0
TXT_ATTR_GREEN  EQU $20      ; PAPER 4, INK 0
TXT_ATTR_BLUE   EQU $08      ; PAPER 1, INK 0
TXT_ATTR_DEFAULT EQU $38     ; PAPER 7, INK 0
