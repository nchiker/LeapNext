; LeapNext P3.3: command bank 5, the colour and the wide-text part of the modes (docs/parts/P3.3.md): PALETTE and the print path of modes 3-6 and of INK/PAPER above 7.
; The mode switch itself and the palette restore are in bank 4 (the editor return, a bank-4 entry, needs them and banks cannot call each other).
; Rules kept as bank 4: registers selected by constant only (t1:p33-regs); a not-busy poll before every command and parameter write (R8); no hold (P3.6).
    DEVICE NOSLOT64K
    INCLUDE "build/v2_crossbank.inc"        ; TXT_GLYPH, GFX_SCROLL_OUTPUT_UP, LN_INVERSE
    INCLUDE "include/hardware.inc"          ; ATTR_ADDR
    INCLUDE "include/ln_text.inc"
    DEFINE V2_COMPACT_SYSVARS
    INCLUDE "include/sysvars.inc"           ; UDG_TABLE (ln_ram.inc checks it)
    INCLUDE "include/ln_ram.inc"            ; P5.1: the statement claim's cells
    MACRO SELR r
        ld a,r
        out (CH_SEL),a
    ENDM
    MACRO IDLE                              ; poll the engine: not busy (R8)
        SELR CR_CMD
.w@:    in a,(CH_DAT)
        rlca
        jr c,.w@
    ENDM

    ORG $2000
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO
    ASSERT BANK_NUMBER == 5
    DS $2010 - $, $FF
B5_TAB_PALETTE:  JP B5_PALETTE               ; $2010
B5_TAB_PRINT:    JP B5_PRINT                 ; $2013
B5_TAB_CIRCLE:   JP B5_CIRCLE                ; $2016
B5_TAB_FILL:     JP B5_FILL                  ; $2019
B5_TAB_BLOCK:    JP B5_BLOCK                 ; $201C
B5_TAB_FRAME:    JP B5_FRAME                 ; $201F
B5_TAB_INVERT:   JP B5_INVERT                ; $2022
B5_TAB_CPLOT:    JP B5_CPLOT                 ; $2025
B5_TAB_COPY:     JP B5_COPY                  ; $2028
B5_TAB_MOTION:   JP B5_MOTION                ; $202B (P7.1)
B5_TAB_HW:       JP B5_HW                    ; $202E (P10.1)
B5_TAB_WIN:      JP B5_WIN                   ; $2031 (P12.7)
    ASSERT B5_TAB_PALETTE == B5_E_PALETTE && B5_TAB_PRINT == B5_E_PRINT
    ASSERT B5_TAB_CIRCLE == B5_E_CIRCLE && B5_TAB_FILL == B5_E_FILL && B5_TAB_BLOCK == B5_E_BLOCK && B5_TAB_FRAME == B5_E_FRAME
    ASSERT B5_TAB_INVERT == B5_E_INVERT && B5_TAB_CPLOT == B5_E_CPLOT && B5_TAB_COPY == B5_E_COPY && B5_TAB_MOTION == B5_E_MOTION && B5_TAB_HW == B5_E_HW && B5_TAB_WIN == B5_E_WIN
    DS $2040 - $, $FF

; PALETTE: B entry, C red, D green, E blue (each 0-255; the caller checked). TXT_PALDIRTY = 1: the editor return restores the reset palette.
B5_PALETTE:
    IDLE
    SELR CR_PAL
    ld a,b
    out (CH_DAT),a
    SELR CR_PCOL
    ld a,c
    out (CH_DAT),a
    ld a,d
    out (CH_DAT),a
    ld a,e
    out (CH_DAT),a
    ld a,1
    ld (TXT_PALDIRTY),a
    ret

; The wide print path: HL text, B row, C col, A attribute (the 3-bit one, with BRIGHT and FLASH), D OVER -> B/C after the text. As GFX_PRINT_STRING_ATTR (a position off the screen draws nothing
; and steps the column; the row full wraps; past the last row it scrolls through the slot-0 stub), with TXT_COLS and TXT_ROWS for the size and the 8-bit TXT_INK8/TXT_PAPER8 for the colours.
    DS 28, $FF                               ; P12.7: no instruction starts at a fetch-watched address (t1:p33-banks-watched)
B5_PRINT:
    ld (TXT_ATTR),a
    ld a,d
    ld (TXT_OVER),a
    ld a,(UW_CUR)
    or a
    jp nz,UW_PRINT                          ; P12.7: a window: the chip's command 3
.top:
    ld a,(hl)
    or a
    ret z
    ld a,(TXT_ROWS)
    dec a
    cp b
    jr c,.off
    ld a,(TXT_COLS)
    dec a
    cp c
    jr c,.off
    push hl
    push bc
    ld a,(hl)
    call TXT_GLYPH
    pop bc
    call B5_CELL
    pop hl
.adv:
    inc hl
    inc c
.chk:
    ld a,(TXT_COLS)
    cp c
    jr c,.wrap
    jr z,.wrap
    jr .top
.off:
    inc hl
    inc c
    jr .chk
.wrap:
    ld c,0
    inc b
    ld a,(TXT_ROWS)
    cp b
    jr c,.scroll
    jr z,.scroll
    jr .top
.scroll:
    push hl
    call GFX_SCROLL_OUTPUT_UP               ; a nested far call (bank 5 -> slot 0 -> bank 4), as any call
    ld de,$00FF
    call UW_BOXES                           ; P12.7: the boxes of the open windows, one row up
    pop hl
    ld a,(TXT_ROWS)
    dec a
    ld b,a
    ld c,0
    jr .top

; HL = a glyph (8 bytes), B row, C col: one letter by command 10 in the 8-bit colours (swapped for INVERSE), flags from TXT_ATTR and TXT_OVER. In modes 1-2 the stock attribute
; shadow gets TXT_ATTR first, in the attribute copy (invariant I1; modes 3-6 keep none), then the letter is drawn (the order of bank 4's B4_CELL).
B5_CELL:
    IDLE
    ld a,(TXT_MODE)
    cp 3
    jr nc,.draw
    push hl
    push bc
    ld a,b
    rrca
    rrca
    rrca
    ld d,a
    and $E0
    or c
    ld e,a
    ld a,d
    and 3
    or HIGH ATTR_ADDR
    ld d,a
    ld a,(TXT_ATTR)
    ld (de),a
    pop bc
    pop hl
.draw:
    SELR CR_PIDX
    ld a,16
    out (CH_DAT),a
    SELR CR_PDAT
    REPT 8
    ld a,(hl)
    out (CH_DAT),a
    inc hl
    ENDR
    ld a,c
    out (CH_DAT),a                          ; 24 column
    ld a,b
    out (CH_DAT),a                          ; 25 row
    ld a,(TXT_INK8)
    ld e,a
    ld a,(TXT_PAPER8)
    ld d,a
    ld a,(LN_INVERSE)
    or a
    jr z,.cols
    ld a,e
    ld e,d
    ld d,a
.cols:
    ld a,e
    out (CH_DAT),a                          ; 26 ink
    ld a,d
    out (CH_DAT),a                          ; 27 paper
    ld a,(TXT_ATTR)
    rrca
    rrca
    rrca
    rrca
    and $0C
    ld e,a
    ld a,(TXT_OVER)
    add a,a
    or e
    out (CH_DAT),a                          ; 28 flags
    SELR CR_CMD
    ld a,10
    out (CH_DAT),a
    ret
P13D_PAD5 EQU 14
    IF P13D_PAD5 > 0
    DS P13D_PAD5,$FF                        ; P13.D 2b: keeps instruction starts off the fetch-watched addresses (t1:p33-banks-watched)
    ENDIF
    INCLUDE "banks/ln_px.inc"
    INCLUDE "banks/bank5-gfx.inc"
    INCLUDE "banks/ln_motion.inc"
    INCLUDE "banks/ln_hw.inc"
    INCLUDE "banks/ln_uwin.inc"             ; P12.7: user windows
    DS $4000 - $, $FF
    SAVEBIN "bank.bin", $2000, $2000
