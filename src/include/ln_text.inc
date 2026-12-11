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
; RAM cells: inside PLAN 1.4's spare run $F500-$F7FF; the gate's own are $F500-$F504.
TXT_GFX     EQU $F510        ; 1: 1 when the stock bitmap may hold graphics (PLOT family or init); 0 after a CLS
TXT_ATTR    EQU $F511        ; 1: the attribute of the string run in progress
TXT_OVER    EQU $F512        ; 1: its OVER flag
TXT_BUF     EQU $F513        ; 8: a cell's pattern bytes (INVERT, CELL_DEFAULT)
; The bank-4 entry table (src/banks/bank4-text.asm ASSERTs each of these against its own JP).
B4_E_INIT       EQU $2010
B4_E_CLS        EQU $2013    ; A = the attribute every cell gets
B4_E_SCROLL     EQU $2016
B4_E_INVERT     EQU $2019    ; B row, C col
B4_E_CELLDEF    EQU $201C    ; B row, C col
B4_E_CLEARROW   EQU $201F    ; B row
B4_E_STATUS     EQU $2022    ; HL text
B4_E_SETMODE    EQU $2025
; The status row's colours (the values of graphics.asm's ATTR_STATUS_BAR and ATTR_SWATCH_*; the EXROM no longer writes them).
TXT_ATTR_BAR    EQU $07      ; PAPER 0, INK 7
TXT_ATTR_RED    EQU $10      ; PAPER 2, INK 0
TXT_ATTR_GREEN  EQU $20      ; PAPER 4, INK 0
TXT_ATTR_BLUE   EQU $08      ; PAPER 1, INK 0
TXT_ATTR_DEFAULT EQU $38     ; PAPER 7, INK 0
