; ============================================================================
; kernel/graphics/ln_text.asm -- LeapNext P3.1: the text driver's slot-0 half (docs/parts/P3.1.md).
; Letters are drawn by the SCLD 2 chip's command 10 (parameters 16-28: pattern, column, row, ink, paper, flags), not by writing the stock bitmap.
; The hot path (the string loop, the glyph lookup, the one-cell drawer, the entries) lives here and takes no far call (P2.2 rule G9, PLAN 1.8);
; the cold operations (init, CLS, scroll, invert, clear row, cell restore, status bar) are in command bank 4 behind 7-byte far-call stubs.
; Chip state ownership: this code owns the ROM's register set ($4A = 1) and window 0's colours (record bytes 6-8, rewritten by bank 4 before every
; command 1, 2 and 4). Registers are selected by constant only (t1:p31-regs); R8: a not-busy poll precedes every command write and every parameter write.
; The shadow: stock attribute memory ($5800-$5AFF) equals the chip's cell records at every driver exit (invariant I1); it is written only under hold ($45 = 9).
; In and out as Leap's routines of the same names (kernel_api.inc); the alternate registers and AF' are destroyed by the entries (no caller uses them).
; ============================================================================
; ---- GFX_PRINT_STRING_ATTR: HL string, B row, C col, A attribute, D OVER -> B/C after the text ----
; Wraps at column 32, scrolls past row 23, a position off the screen draws nothing and steps the column (Leap's contract).
GFX_PRINT_STRING_ATTR:
    ld   (TXT_ATTR), a
    ld   a, d
    ld   (TXT_OVER), a
.top:
    ld   a, (hl)
    or   a
    ret  z
    ld   a, b
    cp   24
    jr   nc, .off
    ld   a, c
    cp   32
    jr   nc, .off
    call TXT_RUN
    ld   a, c
    cp   32
    ret  c                          ; stopped at the NUL
.wrap:
    ld   c, 0
    inc  b
    ld   a, b
    cp   24
    jr   c, .top
    push hl
    call GFX_SCROLL_OUTPUT_UP
    pop  hl
    ld   b, 23
    ld   c, 0
    jr   .top
.off:
    inc  hl
    inc  c
    ld   a, c
    cp   32
    jr   c, .top
    jr   .wrap

; ---- GFX_PUTCHAR_BOLD / GFX_PUTCHAR: A code, B row, C col; the cell keeps its attribute (read from the shadow) ----
GFX_PUTCHAR_BOLD:
    push bc
    ld   d, a
    ld   a, b
    cp   24
    jr   nc, .out
    ld   a, c
    cp   32
    jr   nc, .out
    ld   a, d
    call TXT_GLYPH
    pop  bc
    ld   a, 1
    or   a                          ; NZ: bold
    jr   TXT_CELL_B
.out:
    pop  bc
    ret

GFX_PUTCHAR:
    ld   d, a
    ld   a, b
    cp   24
    ret  nc
    ld   a, c
    cp   32
    ret  nc
    ld   a, d
    push bc
    call TXT_GLYPH
    pop  bc
    xor  a                          ; Z: plain
    jr   TXT_CELL_B

; ---- GFX_PRINT_STRING: HL string, B row, C col; each cell keeps its attribute ----
GFX_PRINT_STRING:
.l: ld   a, (hl)
    or   a
    ret  z
    push hl
    push bc
    call GFX_PUTCHAR
    pop  bc
    pop  hl
    inc  hl
    inc  c
    jr   .l

; ---- TXT_CELL_B: Z = plain, NZ = bold (the same glyph, widened on the way to the port) ----
; ---- TXT_CELL: HL glyph (8 bytes), B row (<24), C col (<32): drawn in the cell's own attribute, read from the shadow. Destroys AF, BC, DE, HL, AF' ----
TXT_CELL_B:
    ex   af, af'
TXT_CELL:
    ld   a, b
    rrca
    rrca
    rrca
    ld   d, a
    and  $E0
    or   c
    ld   e, a
    ld   a, d
    and  3
    or   HIGH ATTR_ADDR
    ld   d, a
    ld   a, (de)
    ld   e, a                       ; E = the attribute
    ld   d, c                       ; D = the column
    ld   a, CR_CMD
    out  (CH_SEL), a
.w: in   a, (CH_DAT)
    rlca
    jr   c, .w                      ; LOOP T3
    ld   a, CR_PIDX
    out  (CH_SEL), a
    ld   a, 16
    out  (CH_DAT), a
    ld   a, CR_PDAT
    out  (CH_SEL), a
    ex   af, af'
    jr   nz, .bold
    ld   c, CH_DAT
    outi
    outi
    outi
    outi
    outi
    outi
    outi
    outi
    ld   a, b
    add  a, 8
    ld   b, a                       ; B = the row again (eight OUTIs counted it down)
.rest:
    ld   a, d
    out  (CH_DAT), a                ; 24 column
    ld   a, b
    out  (CH_DAT), a                ; 25 row
    ld   a, e
    and  7
    out  (CH_DAT), a                ; 26 ink
    ld   a, e
    rrca
    rrca
    rrca
    and  7
    out  (CH_DAT), a                ; 27 paper
    ld   a, e
    rrca
    rrca
    rrca
    rrca
    and  $0C
    out  (CH_DAT), a                ; 28 flags (OVER 0)
    ld   a, CR_CMD
    out  (CH_SEL), a
    ld   a, 10
    out  (CH_DAT), a
    ret
.bold:                              ; C is free here (the port is written as a constant); B (the row) is untouched
    REPT 8
    ld   a, (hl)
    ld   c, a
    rrca
    or   c
    out  (CH_DAT), a
    inc  hl
    ENDR
    jr   .rest

; ---- TXT_GLYPH: A = code -> HL = its 8 bytes (no glyph: the space). Destroys AF, BC. Keeps DE ----
TXT_GLYPH:
    cp   65
    jr   c, .low
    cp   127
    jr   nc, .other
    sub  54                         ; 'A'-'`' 11-42, 'a'-'~' 43-72 (the same offset)
.idx:
    ld   l, a
    ld   h, 0
    add  hl, hl
    add  hl, hl
    add  hl, hl
    ld   bc, FONT_TABLE
    add  hl, bc
    ret
.low:
    sub  32
    jr   c, .space
    add  a, a
    add  a, LOW LOW_FONT
    ld   l, a
    ld   h, HIGH LOW_FONT
    ld   a, (hl)
    inc  l
    ld   h, (hl)
    ld   l, a
    ret
.other:                             ; 127-255: block graphics, UDGs (the old routine), the rest the space
    push de
    call GFX_CHAR_TO_FONT_OFFSET
    pop  de
    ret  nc
.space:
    ld   hl, FONT_TABLE
    ret

; ---- TXT_RUN: HL text, B row (0-23), C col (0-31); (TXT_ATTR), (TXT_OVER). Out: HL text at the stop, B row (kept), C col (32: row full) ----
; Main set: DE = text, HL = the row's shadow attribute cell, C = the attribute. Alternate set: the chip's (HL glyph, B/C the OUTI count and port, E the column).
TXT_RUN:
    ld   a, (TXT_ATTR)
    ld   e, a
    ld   a, CR_CMD
    out  (CH_SEL), a
.w0:in   a, (CH_DAT)
    rlca
    jr   c, .w0                     ; LOOP T1
    ld   a, CR_PIDX
    out  (CH_SEL), a
    ld   a, 25
    out  (CH_DAT), a
    ld   a, CR_PDAT
    out  (CH_SEL), a
    ld   a, b
    out  (CH_DAT), a                ; 25 row
    ld   a, e
    and  7
    out  (CH_DAT), a                ; 26 ink
    ld   a, e
    rrca
    rrca
    rrca
    and  7
    out  (CH_DAT), a                ; 27 paper
    ld   a, e
    rrca
    rrca
    rrca
    rrca
    and  $0C
    ld   d, a
    ld   a, (TXT_OVER)
    add  a, a
    or   d
    out  (CH_DAT), a                ; 28 flags
    ld   a, CR_LINK
    out  (CH_SEL), a
    ld   a, 9
    out  (CH_DAT), a                ; hold on: the shadow writes below are not drawn
    ld   a, b
    rrca
    rrca
    rrca
    ld   d, a
    and  $E0
    or   c
    ld   e, a
    ld   a, d
    and  3
    or   HIGH ATTR_ADDR
    ld   d, a                       ; DE = the row's attribute cell
    ld   a, CR_CMD
    out  (CH_SEL), a                ; $27 = $52 for the polls and the commands
    ld   a, c
    ex   de, hl                     ; HL = attribute cell, DE = text
    exx                             ; the chip set: E = column
    ld   e, a
    exx
    ld   a, (TXT_ATTR)
    ld   c, a                       ; C = the attribute (B, the row, is kept)
    exx
.char:
    exx
    ld   a, (de)
    or   a
    jr   z, .nul
    inc  de
    ld   (hl), c
    inc  hl
    exx
    cp   65
    jr   c, .lowc
    cp   127
    jr   nc, .slow
    sub  54
.idx2:
    ld   l, a
    ld   h, 0
    add  hl, hl
    add  hl, hl
    add  hl, hl
    ld   bc, FONT_TABLE
    add  hl, bc
.w: in   a, (CH_DAT)
    rlca
    jr   c, .w                      ; LOOP T2
    ld   a, CR_PIDX
    out  (CH_SEL), a
    ld   a, 16
    out  (CH_DAT), a
    ld   a, CR_PDAT
    out  (CH_SEL), a
    ld   c, CH_DAT
    outi
    outi
    outi
    outi
    outi
    outi
    outi
    outi
    ld   a, e
    out  (CH_DAT), a                ; 24 column
    ld   a, CR_CMD
    out  (CH_SEL), a
    ld   a, 10
    out  (CH_DAT), a
    inc  e
    bit  5, e
    jr   z, .char
    exx
    push de
    exx
    jr   .tail
.lowc:                              ; 32-64 (space, digits, punctuation) inline from LOW_FONT: no call, no x8 (H1)
    cp   32
    jr   c, .slow
    add  a, a
    add  a, LOW (LOW_FONT - 64)
    ld   l, a
    ld   h, HIGH LOW_FONT
    ld   a, (hl)
    inc  l
    ld   h, (hl)
    ld   l, a
    jr   .w
.slow:
    call TXT_GLYPH
    jr   .w
.nul:
    push de
    exx
.tail:
    ld   a, CR_LINK
    out  (CH_SEL), a
    ld   a, 1
    out  (CH_DAT), a                ; hold off
    ld   a, e
    exx
    pop  hl
    ld   c, a
    ret

; ---- far-call stubs into bank 4 (7 bytes each: CALL FARCALL / DB bank / DW entry / RET) ----
GFX_SCROLL_OUTPUT_UP:
    call FARCALL
    DB 4
    DW B4_E_SCROLL
    ret
GFX_CLS:                            ; the editor's clear: every cell ATTR_DEFAULT
    ld   a, ATTR_DEFAULT
GFX_CLS_ATTR:                       ; A = the attribute every cell gets (OP_CLS: the print attribute)
    call FARCALL
    DB 4
    DW B4_E_CLS
    ret
GFX_INVERT_ATTR:                    ; B row, C col: the cursor cell, ink and paper swapped and FLASH on
    call FARCALL
    DB 4
    DW B4_E_INVERT
    ret
GFX_CELL_DEFAULT:                   ; B row, C col: the cell redrawn in ATTR_DEFAULT (the editor's cursor clear)
    call FARCALL
    DB 4
    DW B4_E_CELLDEF
    ret
GFX_CLEAR_ROW:                      ; B row: blank, ATTR_DEFAULT
    call FARCALL
    DB 4
    DW B4_E_CLEARROW
    ret
GFX_STATUS_BAR:                     ; HL text: row 23 in the bar colours, the last three cells in the swatch colours
    call FARCALL
    DB 4
    DW B4_E_STATUS
    ret

; ---- LOW_FONT: the glyph address of each code 32-64 (FONT_TABLE + 8 * LOW_CHAR_TABLE[code - 32]); one page, never crosses (t1:p31-letter checks it against LOW_CHAR_TABLE) ----
    IF HIGH $ != HIGH ($ + 66)
    DS   256 - LOW $, 0
    ENDIF
LOW_FONT:
    DW   FONT_TABLE + 8*0,  FONT_TABLE + 8*74, FONT_TABLE + 8*73, FONT_TABLE + 8*76, FONT_TABLE + 8*77, FONT_TABLE + 8*78, FONT_TABLE + 8*79, FONT_TABLE + 8*80
    DW   FONT_TABLE + 8*81, FONT_TABLE + 8*82, FONT_TABLE + 8*91, FONT_TABLE + 8*87, FONT_TABLE + 8*85, FONT_TABLE + 8*88, FONT_TABLE + 8*84, FONT_TABLE + 8*90
    DW   FONT_TABLE + 8*1,  FONT_TABLE + 8*2,  FONT_TABLE + 8*3,  FONT_TABLE + 8*4,  FONT_TABLE + 8*5,  FONT_TABLE + 8*6,  FONT_TABLE + 8*7,  FONT_TABLE + 8*8
    DW   FONT_TABLE + 8*9,  FONT_TABLE + 8*10, FONT_TABLE + 8*83, FONT_TABLE + 8*89, FONT_TABLE + 8*92, FONT_TABLE + 8*86, FONT_TABLE + 8*93, FONT_TABLE + 8*94
    DW   FONT_TABLE + 8*75
