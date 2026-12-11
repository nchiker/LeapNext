; LeapNext P3.1: the text driver's cold half, command bank 4 (docs/parts/P3.1.md). Init, CLS, scroll, invert, cell restore, row clear, status bar.
; The hot path (letters, strings) is slot 0 (kernel/graphics/ln_text.asm) and takes no far call. Every routine here is entered by far call from a slot-0 stub.
; Rules kept: registers are selected by constant only (t1:p31-regs); a not-busy poll precedes every command and parameter write (R8); the hold ($45 = 9) wraps
; only the writes of stock memory (the shadow of the cell records, the stock bitmap) and nothing that can raise an error or leave the bank lies inside it.
    DEVICE NOSLOT64K
    INCLUDE "build/v2_crossbank.inc"        ; TXT_CELL_B, TXT_GLYPH, LN_FONT_TABLE
    INCLUDE "include/hardware.inc"          ; SCREEN_ADDR, ATTR_ADDR
    INCLUDE "include/ln_text.inc"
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
    MACRO HOLD v                            ; $45 = v (9 hold on, 1 hold off)
        SELR CR_LINK
        ld a,v
        out (CH_DAT),a
    ENDM

    ORG $2000
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO
    ASSERT BANK_NUMBER == 4
    DS $2010 - $, $FF
B4_TAB_INIT:     JP B4_INIT                  ; $2010
B4_TAB_CLS:      JP B4_CLS                   ; $2013
B4_TAB_SCROLL:   JP B4_SCROLL                ; $2016
B4_TAB_INVERT:   JP B4_INVERT                ; $2019
B4_TAB_CELLDEF:  JP B4_CELLDEF               ; $201C
B4_TAB_CLEARROW: JP B4_CLEARROW              ; $201F
B4_TAB_STATUS:   JP B4_STATUS                ; $2022
B4_TAB_SETMODE:  JP B4_SETMODE               ; $2025
B4_TAB_MODE:     JP B4_MODE                  ; $2028 (P3.3)
B4_TAB_PLOT:     JP B4_PLOT                  ; $202B (P3.4: the pixel entries)
B4_TAB_PLOTS:    JP B4_PLOTS                 ; $202E
B4_TAB_LINE:     JP B4_LINE                  ; $2031
B4_TAB_LINES:    JP B4_LINES                 ; $2034
B4_TAB_POINT:    JP B4_POINT                 ; $2037
B4_TAB_ATTR:     JP B4_ATTR                  ; $203A
    ASSERT B4_TAB_INIT == B4_E_INIT && B4_TAB_CLS == B4_E_CLS && B4_TAB_SCROLL == B4_E_SCROLL && B4_TAB_INVERT == B4_E_INVERT
    ASSERT B4_TAB_CELLDEF == B4_E_CELLDEF && B4_TAB_CLEARROW == B4_E_CLEARROW && B4_TAB_STATUS == B4_E_STATUS && B4_TAB_SETMODE == B4_E_SETMODE
    ASSERT B4_TAB_MODE == B4_E_MODE
    ASSERT B4_TAB_PLOT == B4_E_PLOT && B4_TAB_PLOTS == B4_E_PLOTS && B4_TAB_LINE == B4_E_LINE && B4_TAB_LINES == B4_E_LINES && B4_TAB_POINT == B4_E_POINT && B4_TAB_ATTR == B4_E_ATTR
    DS $2040 - $, $FF

; Mode 2 (256x192, 256 colours), the ROM's register set, window 0, the watch on. The stock bitmap is not known: TXT_GFX = 1, so the first CLS clears it.
B4_INIT:
    SELR CR_SET
    ld a,1
    out (CH_DAT),a
    SELR CR_MODE
    ld a,2
    out (CH_DAT),a
    SELR CR_WIN
    xor a
    out (CH_DAT),a
    ld a,1
    ld (TXT_GFX),a
    xor a
    ld (TXT_PALDIRTY),a
    call B4_CELLS                           ; TXT_MODE 2, TXT_COLS 32, TXT_ROWS 24 and the colour cells
    SELR CR_LINK
    ld a,1
    out (CH_DAT),a                          ; last: turning the watch on redraws the stock view
    ret

; P3.3: the colour cells and the print path at their defaults: INK 0, PAPER 7 (as V2_RESET_DISPLAY's CURRENT_* cells), the narrow path in TXT_PVEC, and the mode cells at mode 2 / 32 x 24
; (code review L7: the editor return does not trust the RAM cells at $41 = 2; a switch to another mode sets them again). Destroys AF, HL.
B4_CELLS:
    ld a,2
    ld (TXT_MODE),a
    ld a,32
    ld (TXT_COLS),a
    ld a,24
    ld (TXT_ROWS),a
    xor a
    ld (TXT_INK8),a
    ld (TXT_X),a
    ld a,7
    ld (TXT_PAPER8),a
    ld a,$C3
    ld (TXT_PVEC),a
    ld hl,GFX_PRINT_STRING_ATTR
    ld (TXT_PVEC+1),hl
    ret

; The mode switch (P3.3 1.3; the registers by constant, a not-busy poll first). A = the chip mode 1-6. The watch goes off first so that the stock view is redrawn once, at the end.
; The $41 write resets windows, records, scale and the view; it does not clear picture memory or the palette. The caller clears afterwards (OP_MODE; B4_SETMODE). Destroys AF, BC, DE.
B4_MODE:
    ld b,a
    IDLE
    HOLD 0
    SELR CR_SET
    ld a,1
    out (CH_DAT),a
    SELR CR_MODE
    ld a,b
    out (CH_DAT),a
    SELR CR_WIN
    xor a
    out (CH_DAT),a
    ld a,b
    ld (TXT_MODE),a
    ld c,32
    ld d,24
    cp 3
    jr c,.cells
    ld c,64
    cp 5
    jr c,.cells
    ld d,48
.cells:
    ld a,c
    ld (TXT_COLS),a
    ld a,d
    ld (TXT_ROWS),a
    HOLD 1                                  ; watch on: the one redraw
    ret

; GFX_SET_MODE's hook (every return to the editor): the colour cells and the print path back to their defaults; if the chip is not initialised ($41 = 0) init it; if it is in
; another mode than 2 switch back and clear to $38 (the stock view redraw of the switch is wiped); then restore the palette if PALETTE changed it. Keeps BC, DE, HL.
B4_SETMODE:
    push bc
    push de
    push hl
    call B4_CELLS
    SELR CR_MODE
    in a,(CH_DAT)
    cp 2
    jr z,.pal
    or a
    jr nz,.back
    call B4_INIT
    jr .pal
.back:
    ld a,2
    call B4_MODE
    ld a,TXT_ATTR_DEFAULT
    call B4_CLS
.pal:
    ld a,(TXT_PALDIRTY)
    or a
    call nz,B4_PALRESET
    pop hl
    pop de
    pop bc
    ret

; All 256 palette entries back to the chip's reset colours: 0-15 the stock colours (255 for 8-15 else 205; red bit 1, green bit 2, blue bit 0), 16-255 RRRGGGBB [D HW scld2.js defaultColour]. TXT_PALDIRTY = 0.
B4_PALRESET:
    IDLE
    SELR CR_PAL
    xor a
    out (CH_DAT),a                          ; entry 0; the data port then steps red, green, blue, the next entry
    SELR CR_PCOL
    ld c,0
.entry:
    ld a,c
    cp 16
    jr nc,.rgb
    ld d,205
    bit 3,c
    jr z,.v
    ld d,255
.v: xor a
    bit 1,c
    jr z,.r
    ld a,d
.r: out (CH_DAT),a
    xor a
    bit 2,c
    jr z,.g
    ld a,d
.g: out (CH_DAT),a
    xor a
    bit 0,c
    jr z,.b
    ld a,d
.b: out (CH_DAT),a
    jr .next
.rgb:
    rlca
    rlca
    rlca
    and 7
    call .look
    out (CH_DAT),a                          ; red: n >> 5
    ld a,c
    rrca
    rrca
    and 7
    call .look
    out (CH_DAT),a                          ; green: (n >> 2) & 7
    ld a,c
    and 3
    add a,8
    call .look
    out (CH_DAT),a                          ; blue: (n & 3) * 85
.next:
    inc c
    jr nz,.entry
    xor a
    ld (TXT_PALDIRTY),a
    ret
.look:
    ld e,a
    ld d,0
    ld hl,B4_PAL8
    add hl,de
    ld a,(hl)
    ret
B4_PAL8: DB 0,36,73,109,146,182,219,255     ; round(k * 255 / 7)
         DB 0,85,170,255                    ; blue: (n & 3) * 85

; Window 0's colours from the attribute in A: record bytes 6-8 (ink, paper, flags) AND the ROM-set parameters 29-31, always both, no mode test (modes 1-2 read the record,
; modes 3-6 the parameters). Polls first. Destroys AF, CDE. B4_WINCOLW takes E ink, D paper, C flags ($00/$04/$08/$0C) instead.
B4_WINCOL:
    ld c,a
    and 7
    ld e,a
    ld a,c
    rrca
    rrca
    rrca
    and 7
    ld d,a
    ld a,c
    rrca
    rrca
    rrca
    rrca
    and $0C
    ld c,a
B4_WINCOLW:
    IDLE
    SELR CR_WRI
    ld a,6
    out (CH_DAT),a
    SELR CR_WRD
    ld a,e
    out (CH_DAT),a
    ld a,d
    out (CH_DAT),a
    ld a,c
    out (CH_DAT),a
    SELR CR_PIDX
    ld a,29
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,e
    out (CH_DAT),a
    ld a,d
    out (CH_DAT),a
    ld a,c
    out (CH_DAT),a
    ret

; The same for CLS: with TXT_X set the colours are the 8-bit INK and PAPER (swapped for INVERSE) and the flags come from the attribute in A. Destroys AF, CDE.
B4_WINCOLX:
    ld c,a
    ld a,(TXT_X)
    or a
    ld a,c
    jr z,B4_WINCOL
    rrca
    rrca
    rrca
    rrca
    and $0C
    ld c,a
    ld a,(TXT_INK8)
    ld e,a
    ld a,(TXT_PAPER8)
    ld d,a
    ld a,(LN_INVERSE)
    or a
    jr z,B4_WINCOLW
    ld a,e
    ld e,d
    ld d,a
    jr B4_WINCOLW

; DE = the shadow attribute cell of B row (< 24), C col (< 32). Destroys AF.
B4_CELLADDR:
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
    ret

; CLS: A = the attribute every cell gets (the editor's CLS: $38; OP_CLS: the print attribute).
B4_CLS:
    push af
    SELR CR_MODE
    in a,(CH_DAT)
    or a
    call z,B4_INIT                          ; P3.3 (plan review H1): only a chip that is not started ($41 = 0) is initialised; another mode is the program's own
    pop af
    push af
    call B4_WINCOLX
    IDLE
    ld a,1
    out (CH_DAT),a                          ; command 1: clear the window to its paper, every cell's record to its colours
    HOLD 9
    pop af
    ld hl,ATTR_ADDR
    ld de,ATTR_ADDR+1
    ld bc,767
    ld (hl),a
    ldir                                    ; the shadow (I1)
    ld a,(TXT_GFX)
    or a
    jr z,.nogfx
    ld hl,SCREEN_ADDR
    ld de,SCREEN_ADDR+1
    ld bc,6143
    ld (hl),0
    ldir                                    ; the stock bitmap (I2): no ghost can come back
    xor a
    ld (TXT_GFX),a
.nogfx:
    HOLD 1
    ret

; Scroll the 24 rows up one; the new bottom row is ATTR_DEFAULT. The command goes first and the shadow copy runs while the engine works.
B4_SCROLL:
    ld a,TXT_ATTR_DEFAULT
    call B4_WINCOL
    IDLE
    SELR CR_PIDX
    ld a,13
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,1
    out (CH_DAT),a                          ; 13: rows to scroll
    SELR CR_CMD
    ld a,2
    out (CH_DAT),a
    ld a,(TXT_MODE)
    cp 3
    ret nc                                  ; P3.3: modes 3-6 keep no shadow and no stock-bitmap scroll
    HOLD 9
    ld hl,ATTR_ADDR+32
    ld de,ATTR_ADDR
    ld bc,736
    ldir
    ld hl,ATTR_ADDR+23*32
    ld de,ATTR_ADDR+23*32+1
    ld (hl),TXT_ATTR_DEFAULT
    ld bc,31
    ldir
    ld a,(TXT_GFX)
    or a
    jr z,.nogfx
    call B4_BITMAP_UP                       ; the graphics layer scrolls with the text rows (Leap's own body)
    ld b,23
    call B4_BITMAP_ROW
.nogfx:
    HOLD 1
    ret

; The stock bitmap's 24 rows up one text row, through the three thirds (Leap's GFX_SCROLL_OUTPUT_UP body, the attribute part left out).
B4_BITMAP_UP:
    ld hl,SCREEN_ADDR+32
    ld de,SCREEN_ADDR
.third:
    ld a,7*32/16
    call .ldi16
    ld a,h
    cp HIGH (SCREEN_ADDR+$1100)
    jr nc,.scanline_done
    add a,7
    ld h,a
    ld a,32/16
    call .ldi16
    ld a,d
    add a,7
    ld d,a
    jr .third
.scanline_done:
    sub $10
    ld h,a
    ld l,32
    ld a,d
    sub $0F
    ld d,a
    ld e,0
    cp HIGH (SCREEN_ADDR+$0800)
    jr c,.third
    ret
.ldi16:
    REPT 16
    ldi
    ENDR
    dec a
    jr nz,.ldi16
    ret

; The stock bitmap of text row B (< 24) zeroed. Keeps B. Destroys AF, CDE, HL.
B4_BITMAP_ROW:
    ld a,b
    and 7
    rrca
    rrca
    rrca
    ld c,a
    ld l,a
    ld a,b
    and $18
    or HIGH SCREEN_ADDR
    ld h,a
    ld e,8
.line:
    ld d,32
.byte:
    ld (hl),0
    inc l
    dec d
    jr nz,.byte
    ld l,c
    inc h
    dec e
    jr nz,.line
    ret

; INVERT (the editor's cursor): B row, C col. The cell's ink and paper swap, FLASH on; out of range does nothing.
B4_INVERT:
    ld a,b
    cp 24
    ret nc
    ld a,c
    cp 32
    ret nc
    call B4_CELLADDR
    ld a,(de)
    ld l,a
    and 7
    add a,a
    add a,a
    add a,a
    ld h,a
    ld a,l
    rrca
    rrca
    rrca
    and 7
    or h
    ld h,a
    ld a,l
    and $40
    or h
    or $80
    jr B4_CELL

; CELL_DEFAULT (the editor's cursor clear): B row, C col: the cell in ATTR_DEFAULT again, its character kept.
B4_CELLDEF:
    ld a,TXT_ATTR_DEFAULT
; B row, C col, A = the new attribute: ask the cell's pattern ($81), set the shadow (hold), draw the pattern again in that attribute. Out of range does nothing.
B4_CELL:
    ld (TXT_ATTR),a
    ld a,b
    cp 24
    ret nc
    ld a,c
    cp 32
    ret nc
    push bc
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,c
    out (CH_DAT),a                          ; 0: x = the column
    xor a
    out (CH_DAT),a
    ld a,b
    out (CH_DAT),a                          ; 2: y = the row
    xor a
    out (CH_DAT),a
    SELR CR_CMD
    ld a,$81
    out (CH_DAT),a                          ; question: the cell (8 pattern bytes, then ink, paper, flags)
    IDLE
    SELR CR_AIDX
    xor a
    out (CH_DAT),a
    SELR CR_ADAT
    ld hl,TXT_BUF
    ld bc,$0800+CH_DAT
    inir
    pop bc
    call B4_CELLADDR
    HOLD 9
    ld a,(TXT_ATTR)
    ld (de),a
    HOLD 1
    ld hl,TXT_BUF
    xor a                                   ; Z: plain
    jp TXT_CELL_B                           ; the pattern drawn in the shadow's attribute

; CLEAR_ROW: B row. Blank, ATTR_DEFAULT; a row of 24 or more is ignored.
B4_CLEARROW:
    ld a,b
    cp 24
    ret nc
    ld a,TXT_ATTR_DEFAULT
; B row (< 24), A = the colours: a box over the row in window 0's colours (command 4), the shadow row = A (hold), the stock bitmap row zeroed if TXT_GFX.
B4_ROWFILL:
    push bc
    push af
    call B4_WINCOL
    pop af
    pop bc
    push af
    push bc
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    xor a
    out (CH_DAT),a
    out (CH_DAT),a                          ; 0-1: x = 0
    ld a,b
    add a,a
    add a,a
    add a,a
    out (CH_DAT),a                          ; 2: y = row * 8
    xor a
    out (CH_DAT),a                          ; 3
    xor a
    out (CH_DAT),a
    ld a,1
    out (CH_DAT),a                          ; 4-5: width 256
    ld a,8
    out (CH_DAT),a
    xor a
    out (CH_DAT),a                          ; 6-7: height 8
    SELR CR_PIDX
    ld a,15
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,1
    out (CH_DAT),a                          ; 15 bit 0: fill with the paper
    SELR CR_CMD
    ld a,4
    out (CH_DAT),a                          ; command 4: the filled box
    pop bc
    pop af
    ld (TXT_ATTR),a
    push bc
    ld c,0
    call B4_CELLADDR
    HOLD 9
    ld a,(TXT_ATTR)
    ld b,32
.fill:
    ld (de),a
    inc de
    djnz .fill
    ld a,(TXT_GFX)
    or a
    jr z,.nogfx
    pop bc
    push bc
    call B4_BITMAP_ROW
.nogfx:
    HOLD 1
    pop bc
    ret

; STATUS_BAR: HL text. Row 23 in the bar colours, the last three cells in the swatch colours (the text's letters in them keep those colours), no wrap.
B4_STATUS:
    ld a,(TXT_MODE)
    cp 3
    jp nc,B4_STATUS_W
    push hl
    ld b,23
    ld a,TXT_ATTR_BAR
    call B4_ROWFILL
    HOLD 9
    ld hl,ATTR_ADDR+23*32+29
    ld (hl),TXT_ATTR_RED
    inc hl
    ld (hl),TXT_ATTR_GREEN
    inc hl
    ld (hl),TXT_ATTR_BLUE
    HOLD 1
    ld b,23
    ld c,29
.swatch:
    push bc
    ld hl,LN_FONT_TABLE
    xor a
    call TXT_CELL_B                         ; a space in the cell's swatch attribute
    pop bc
    inc c
    ld a,c
    cp 32
    jr c,.swatch
    pop hl
    ld c,0
.text:
    ld a,(hl)
    or a
    ret z
    ld a,c
    cp 32
    ret nc
    push hl
    push bc
    ld a,(hl)
    call TXT_GLYPH
    pop bc
    push bc
    xor a
    call TXT_CELL_B
    pop bc
    pop hl
    inc hl
    inc c
    jr .text

; STATUS_BAR in modes 3-6 (P3.3, plan review finding 8): the last row (TXT_ROWS-1) across TXT_COLS cells, the last three cells in the swatch colours, drawn by command 10 with explicit
; colours (these modes keep no shadow). HL text. In modes 1-2 B4_STATUS is unchanged.
B4_STATUS_W:
    push hl
    ld a,TXT_ATTR_BAR
    call B4_WINCOL
    ld a,(TXT_ROWS)
    dec a
    ld b,a
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    xor a
    out (CH_DAT),a
    out (CH_DAT),a                          ; 0-1: x = 0
    ld l,b
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    ld a,l
    out (CH_DAT),a
    ld a,h
    out (CH_DAT),a                          ; 2-3: y = row * 8
    ld a,(TXT_COLS)
    ld l,a
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    ld a,l
    out (CH_DAT),a
    ld a,h
    out (CH_DAT),a                          ; 4-5: width = cols * 8
    ld a,8
    out (CH_DAT),a
    xor a
    out (CH_DAT),a                          ; 6-7: height 8
    SELR CR_PIDX
    ld a,15
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,1
    out (CH_DAT),a                          ; 15 bit 0: fill with the paper
    SELR CR_CMD
    ld a,4
    out (CH_DAT),a                          ; command 4: the filled box (the bar)
    ld a,(TXT_COLS)
    sub 3
    ld c,a
.swatch:
    call B4_STCOL
    ld hl,LN_FONT_TABLE
    call B4_WCELL                           ; a space in the swatch colours
    inc c
    ld a,(TXT_COLS)
    cp c
    jr nz,.swatch
    pop hl
    ld c,0
.text:
    ld a,(TXT_COLS)
    cp c
    ret z
    ld a,(hl)
    or a
    ret z
    push hl
    push bc
    call TXT_GLYPH
    pop bc
    call B4_STCOL
    call B4_WCELL
    pop hl
    inc hl
    inc c
    jr .text

; C = a column -> E ink, D paper: the bar ($07: ink 7 on 0) or, in the last three columns, the swatches (ink 0 on red 2, green 4, blue 1). Destroys A.
B4_STCOL:
    ld a,(TXT_COLS)
    sub c
    ld e,7
    ld d,0
    cp 4
    ret nc
    ld e,0
    ld d,2
    cp 3
    ret z
    ld d,4
    cp 2
    ret z
    ld d,1
    ret

; HL = a glyph (8 bytes), B row (0-47), C col (0-63), E ink, D paper: command 10, flags 0. Keeps BC, DE; HL moves on 8. Polls first.
B4_WCELL:
    IDLE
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
    ld a,e
    out (CH_DAT),a                          ; 26 ink
    ld a,d
    out (CH_DAT),a                          ; 27 paper
    xor a
    out (CH_DAT),a                          ; 28 flags
    SELR CR_CMD
    ld a,10
    out (CH_DAT),a
    ret

; ============================================================================
; P3.4: pixels on the chip (docs/parts/P3.4.md). PLOT and LINE draw with commands 8 and 7, POINT and PIXEL() ask question $80, ATTR() asks $81.
; Rules kept: registers by constant only; a not-busy poll before every command and parameter group (R8); the hold ($45 = 9) wraps only one shadow write (B4_CELL, PX_SHADOWRC).
; Two colour sources: the narrow path (TXT_X = 0: the 3-bit attribute, Leap's attribute clash emulated by PX_SYNC / PX_WALK) and the chip's own point rule (TXT_X set: mode 2 with an
; 8-bit INK or PAPER, and every pixel of modes 3-6: TXT_INK8, no recolour of the cell).
; ============================================================================
PX_START:
; PX_XMAX = TXT_COLS * 8 - 1, PX_YMAX = TXT_ROWS * 8 - 1 (255/191, 511/191, 511/383). Destroys AF, HL.
PX_LIMITS:
    ld a,(TXT_COLS)
    ld l,a
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    dec hl
    ld (PX_XMAX),hl
    ld a,(TXT_ROWS)
    ld l,a
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    dec hl
    ld (PX_YMAX),hl
    ret

; HL = a signed 16-bit value, BC = the largest allowed -> HL in 0..BC; carry set = it was outside (VM_CLAMP_COORD's rule: negative gives 0, too large gives the largest). Destroys AF.
PX_FIT:
    bit 7,h
    jr z,.pos
    ld hl,0
    scf
    ret
.pos:
    or a
    sbc hl,bc
    jr c,.in
    jr z,.in
    ld h,b
    ld l,c
    scf
    ret
.in:
    add hl,bc
    or a
    ret

; PX_FIT, but the carry stays set only when the point must be dropped (outside, in clip mode PX_CL = 0). Destroys AF.
PX_FITC:
    call PX_FIT
    ret nc
    ld a,(PX_CL)
    or a
    ret nz
    scf
    ret

; PX_FIT on the 16-bit cell at HL, in place. BC = the largest. Destroys AF, DE, HL.
PX_FITM:
    push hl
    ld a,(hl)
    inc hl
    ld h,(hl)
    ld l,a
    call PX_FIT
    ex de,hl
    pop hl
    ld (hl),e
    inc hl
    ld (hl),d
    ret

; The ink the chip draws with: narrow = the attribute's INK (INVERSE is folded into it); wide (TXT_X) = TXT_INK8, or TXT_PAPER8 for INVERSE (the pair swapped as P3.3's CLS does). Out A. Destroys F.
PX_INKV:
    ld a,(TXT_X)
    or a
    ld a,(PX_ATT)
    jr z,.n
    ld a,(LN_INVERSE)
    or a
    ld a,(TXT_INK8)
    ret z
    ld a,(TXT_PAPER8)
    ret
.n: and 7
    ret

; Window 0's record (ink, paper, flags|OVER, bytes 6-8: modes 1-2) and parameters 26 and 28 (ink, flags: modes 3-6) from PX_ATT, PX_OV, TXT_X: what commands 8 and 7 draw with. Polls first.
; Both are always written (modes 1-2 ignore the parameters, modes 3-6 the record). The record's paper is not used by a point; B4_WINCOL rewrites it before every clear.
PX_INK:
    call PX_INKV
    ld e,a
    ld a,(PX_ATT)
    ld d,a
    rrca
    rrca
    rrca
    rrca
    and $0C
    ld c,a
    ld a,(PX_OV)
    add a,a
    or c
    ld c,a                                  ; C = flags: BRIGHT 4, FLASH 8, OVER 2
    ld a,d
    rrca
    rrca
    rrca
    and 7
    ld d,a
    IDLE
    SELR CR_WRI
    ld a,6
    out (CH_DAT),a
    SELR CR_WRD
    ld a,e
    out (CH_DAT),a
    ld a,d
    out (CH_DAT),a
    ld a,c
    out (CH_DAT),a
    SELR CR_PIDX
    ld a,26
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,e
    out (CH_DAT),a                          ; 26 ink
    ld a,d
    out (CH_DAT),a                          ; 27 paper (unused by a point)
    ld a,c
    out (CH_DAT),a                          ; 28 flags
    ret

; Command 8 at (PX_X, PX_Y) (16 bits each). Polls first.
PX_POINT:
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,(PX_X)
    out (CH_DAT),a
    ld a,(PX_X+1)
    out (CH_DAT),a
    ld a,(PX_Y)
    out (CH_DAT),a
    ld a,(PX_Y+1)
    out (CH_DAT),a
    SELR CR_CMD
    ld a,8
    out (CH_DAT),a
    ret

; The cell of (PX_X, PX_Y) takes the attribute PX_ATT, its pattern kept: nothing to do when the shadow already holds it (I1), else ask the cell ($81) and draw it again (B4_CELL).
PX_SYNC:
    ld a,(PX_Y)
    rrca
    rrca
    rrca
    and $1F
    ld b,a
    ld a,(PX_X)
    rrca
    rrca
    rrca
    and $1F
    ld c,a
    call B4_CELLADDR
    ld a,(PX_ATT)
    ld h,a
    ld a,(de)
    cp h
    ret z
    ld a,h
    jp B4_CELL

; The chip's own rule (TXT_X set), mode 2 or 1: the shadow cell of B row, C col keeps its paper and takes the ink bits and the flags of the drawing (I1: the shadow equals the chip's cell record's
; stock-layout form). Modes 3-6 keep no shadow. Destroys AF, DE, HL.
PX_SHADOWRC:
    ld a,(TXT_MODE)
    cp 3
    ret nc
    ld a,(PX_OV)
    or a
    jr nz,PX_SHADOWCH                       ; OVER: the chip decides whether the pixel ends set, so the record is read back
    call B4_CELLADDR
    call PX_INKV
    and 7
    ld l,a
    ld a,(PX_ATT)
    and $C0
    or l
    ld l,a
    ld a,(de)
    and $38
    or l
    ld l,a
    HOLD 9
    ld a,l
    ld (de),a
    HOLD 1
    ret

    DS 3,$FF                               ; keeps no instruction start at the fetch-watched $2AAD/$2AB0 (t1:p33-banks-watched); drop it when code moves
; PX_SHADOWRC with OVER (review M1): a set pixel turned off leaves the record's old ink, so the shadow cell of B row, C col takes the chip's record ($81: ink bits, flags; paper kept). Call it after drawing.
; Destroys AF, DE, HL.
PX_SHADOWCH:
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,c
    out (CH_DAT),a
    xor a
    out (CH_DAT),a
    ld a,b
    out (CH_DAT),a
    xor a
    out (CH_DAT),a
    SELR CR_CMD
    ld a,$81
    out (CH_DAT),a
    IDLE
    SELR CR_AIDX
    ld a,8
    out (CH_DAT),a
    SELR CR_ADAT
    in a,(CH_DAT)
    and 7
    ld l,a                                  ; ink bits
    in a,(CH_DAT)                           ; paper: the shadow keeps its own
    in a,(CH_DAT)
    and $0C
    rlca
    rlca
    rlca
    rlca
    or l
    ld l,a
    call B4_CELLADDR
    ld a,(de)
    and $38
    or l
    ld l,a
    HOLD 9
    ld a,l
    ld (de),a
    HOLD 1
    ret

; PLOT, the point at PX_X, PX_Y: the cell's colours first, then the drawing colours and command 8.
PX_DRAW:
    ld a,(TXT_X)
    or a
    jr nz,.wide
    call PX_SYNC
    jr .ink
.wide:
    ld a,(PX_Y)
    rrca
    rrca
    rrca
    and $1F
    ld b,a
    ld a,(PX_X)
    rrca
    rrca
    rrca
    and $1F
    ld c,a
    push bc
    call PX_SHADOWRC
    call PX_INK
    call PX_POINT
    pop bc
    ld a,(PX_OV)
    or a
    ret z
    jp PX_SHADOWRC                          ; OVER: read the record back after the draw (review M1)
.ink:
    call PX_INK
    jp PX_POINT

; PLOT: HL = x, DE = y (signed 16-bit), A = the attribute, B = over (0: set, else XOR). B4_PLOT drops a point outside the mode's screen (GFX_PLOT_CLIPPED, CIRCLE's contract); B4_PLOTS (the statement) moves it to the nearest edge.
B4_PLOT:
    ld c,0
    jr PX_PLOT
B4_PLOTS:
    ld c,1
PX_PLOT:
    ld (PX_ATT),a
    ld a,c
    ld (PX_CL),a
    ld a,b
    or a
    jr z,.o
    ld a,1
.o: ld (PX_OV),a
    push de
    push hl
    call PX_LIMITS
    pop hl
    ld bc,(PX_XMAX)
    call PX_FITC
    jr c,.drop
    ld (PX_X),hl
    pop hl
    ld bc,(PX_YMAX)
    call PX_FITC
    ret c
    ld (PX_Y),hl
    jr PX_DRAW
.drop:
    pop de
    ret

; POINT and PIXEL(): HL = x, DE = y (each to the nearest edge) -> A = 1 if the pixel is not its cell's paper (question $80, answer byte 0), B = its colour number (byte 1).
B4_POINT:
    push de
    push hl
    call PX_LIMITS
    pop hl
    ld bc,(PX_XMAX)
    call PX_FIT
    ld (PX_X),hl
    pop hl
    ld bc,(PX_YMAX)
    call PX_FIT
    ld (PX_Y),hl
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,(PX_X)
    out (CH_DAT),a
    ld a,(PX_X+1)
    out (CH_DAT),a
    ld a,(PX_Y)
    out (CH_DAT),a
    ld a,(PX_Y+1)
    out (CH_DAT),a
    SELR CR_CMD
    ld a,$80
    out (CH_DAT),a
    IDLE
    SELR CR_AIDX
    xor a
    out (CH_DAT),a
    SELR CR_ADAT
    in a,(CH_DAT)
    ld c,a
    in a,(CH_DAT)
    ld b,a
    ld a,c
    ret

; ATTR: B = row, C = col -> A = the stock-layout attribute of the cell (question $81: ink, paper, flags packed to Leap's byte), 0 outside TXT_ROWS x TXT_COLS (24 x 32, or the wide modes' 24/48 x 64).
B4_ATTR:
    ld hl,TXT_ROWS
    ld a,b
    cp (hl)
    jr nc,.zero
    ld hl,TXT_COLS
    ld a,c
    cp (hl)
    jr nc,.zero
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,c
    out (CH_DAT),a
    xor a
    out (CH_DAT),a
    ld a,b
    out (CH_DAT),a
    xor a
    out (CH_DAT),a
    SELR CR_CMD
    ld a,$81
    out (CH_DAT),a
    IDLE
    SELR CR_AIDX
    ld a,8
    out (CH_DAT),a
    SELR CR_ADAT
    in a,(CH_DAT)
    and 7
    ld b,a
    in a,(CH_DAT)
    and 7
    add a,a
    add a,a
    add a,a
    or b
    ld b,a
    in a,(CH_DAT)
    and $0C
    rlca
    rlca
    rlca
    rlca
    or b
    ret
.zero:
    xor a
    ret

; LINE with GFX_LINE's contract (the package services): the four byte cells of HOME are zero-extended into PX_X0..PX_Y1, then the statement's body.
B4_LINE:
    ld a,(LN_LINE_X0)
    ld (PX_X0),a
    ld a,(LN_LINE_Y0)
    ld (PX_Y0),a
    ld a,(LN_LINE_X1)
    ld (PX_X1),a
    ld a,(LN_LINE_Y1)
    ld (PX_Y1),a
    xor a
    ld (PX_X0+1),a
    ld (PX_Y0+1),a
    ld (PX_X1+1),a
    ld (PX_Y1+1),a
    ld a,(LN_LINE_OVER)
    ld b,a
    ld a,(LN_LINE_ATTR)
; LINE, the statement: PX_X0/Y0/X1/Y1 raw signed 16-bit, A = the attribute, B = over. Each end goes to the nearest edge. Both ends are drawn: command 8 at the start, then command 7 to the end
; (7 draws the last point, not the first; the Bresenham of command 7 is Leap's, x the major axis on a tie, the error starting at half the long side). Cells the line crosses take the
; attribute first (narrow path: only looked for when a cell of the line's box differs; wide path with a shadow: the ink bits).
B4_LINES:
    ld (PX_ATT),a
    ld a,b
    or a
    jr z,.o
    ld a,1
.o: ld (PX_OV),a
    call PX_LIMITS
    ld bc,(PX_XMAX)
    ld hl,PX_X0
    call PX_FITM
    ld hl,PX_X1
    call PX_FITM
    ld bc,(PX_YMAX)
    ld hl,PX_Y0
    call PX_FITM
    ld hl,PX_Y1
    call PX_FITM
    ld a,(TXT_X)
    or a
    jr nz,.wide
    call PX_BOXCHK
    call nz,PX_WALK
    jr .ink
.wide:
    ld a,(PX_OV)
    or a
    jr nz,.ink                              ; OVER: the walk comes after command 7 (review M1)
    ld a,(TXT_MODE)
    cp 3
    call c,PX_WALK                          ; mode 1-2 with an 8-bit colour: the shadow's ink bits of every crossed cell (I1)
.ink:
    call PX_INK
    ld hl,(PX_X0)
    ld (PX_X),hl
    ld hl,(PX_Y0)
    ld (PX_Y),hl
    call PX_POINT                           ; the first point
    IDLE
    SELR CR_PIDX
    ld a,8
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,(PX_X1)
    out (CH_DAT),a
    ld a,(PX_X1+1)
    out (CH_DAT),a
    ld a,(PX_Y1)
    out (CH_DAT),a
    ld a,(PX_Y1+1)
    out (CH_DAT),a                          ; 8-11: to-x, to-y
    xor a
    out (CH_DAT),a
    out (CH_DAT),a
    out (CH_DAT),a                          ; 12-14: no area (the window's height), stock's rule off
    SELR CR_CMD                             ; parameters 0-3 still hold the start point: command 8 does not change them (review L2, scld2.js point())
    ld a,7
    out (CH_DAT),a
    ld a,(TXT_X)
    or a
    ret z
    ld a,(PX_OV)
    or a
    ret z
    ld a,(TXT_MODE)
    cp 3
    ret nc
    jp PX_WALK                              ; wide OVER line in mode 1-2: the shadow from the chip's records, after the draw (review M1)

; Z = every shadow cell in the line's cell box holds PX_ATT; NZ = one does not. Narrow path only (the ends are bytes, 0-255 / 0-191).
PX_BOXCHK:
    ld a,(PX_X0)
    rrca
    rrca
    rrca
    and $1F
    ld b,a
    ld a,(PX_X1)
    rrca
    rrca
    rrca
    and $1F
    ld c,a
    cp b
    jr nc,.xs
    ld a,b
    ld b,c
    ld c,a
.xs:
    ld a,b
    ld (PX_BOX),a
    ld a,c
    ld (PX_BOX+1),a
    ld a,(PX_Y0)
    rrca
    rrca
    rrca
    and $1F
    ld d,a
    ld a,(PX_Y1)
    rrca
    rrca
    rrca
    and $1F
    ld e,a
    cp d
    jr nc,.ys
    ld a,d
    ld d,e
    ld e,a
.ys:
    ld a,d
    ld (PX_BOX+2),a
    ld a,e
    ld (PX_BOX+3),a
.row:
    ld a,(PX_BOX+2)
    ld b,a
    ld a,(PX_BOX)
    ld c,a
    call B4_CELLADDR
    ld a,(PX_BOX+1)
    sub c
    inc a
    ld b,a
    ld a,(PX_ATT)
    ld h,a
.col:
    ld a,(de)
    cp h
    ret nz
    inc de
    djnz .col
    ld a,(PX_BOX+2)
    inc a
    ld (PX_BOX+2),a
    ld hl,PX_BOX+3
    cp (hl)
    jr c,.row
    jr z,.row
    xor a
    ret

; The cell of the line's pseudo bitmap address HL takes attribute D (E bit 4 pending): narrow = the recolour (B4_CELL), wide with a shadow = PX_SHADOWRC. Keeps BC, DE, HL and the alternate registers.
PX_CELL:
    res 4,e
    ld a,(TXT_X)
    or a
    jr nz,.x
    push hl
    ld a,h
    rrca
    rrca
    rrca
    and 3
    or HIGH ATTR_ADDR
    ld h,a
    ld a,(hl)
    cp d
    pop hl
    ret z
.x:
    push bc
    push de
    push hl
    ld a,h
    rrca
    rrca
    rrca
    and 3
    add a,a
    add a,a
    add a,a
    ld b,a
    ld a,l
    rlca
    rlca
    rlca
    and 7
    or b
    ld b,a                                  ; B = row
    ld a,l
    and $1F
    ld c,a                                  ; C = col
    ld a,(TXT_X)
    or a
    jr nz,.shadow
    ld a,d
    call B4_CELL
    jr .done
.shadow:
    call PX_SHADOWRC
.done:
    pop hl
    pop de
    pop bc
    ret

; GFX_PIXEL_AT (Leap's): C = x, B = y -> HL the stock-layout bitmap address (a pseudo address here: nothing is read or written), A = mask. Keeps BC, DE.
PX_PIXEL_AT:
    ld   a, b
    and  7
    ld   h, a
    ld   a, b
    rra
    rra
    rra
    and  $18
    or   h
    or   HIGH SCREEN_ADDR
    ld   h, a
    ld   a, b
    rla
    rla
    and  $E0
    ld   l, a
    ld   a, c
    rrca
    rrca
    rrca
    and  $1F
    or   l
    ld   l, a
    ld   a, c
    and  7
    push bc
    ld   b, a
    inc  b
    ld   a, 1
.mask:
    rrca
    djnz .mask
    pop  bc
    ret

; Leap's GFX_LINE with the pixel writes removed: it only walks the cells the line crosses (the same Bresenham the chip's command 7 draws) and hands each new cell to PX_CELL.
PX_WALK:
    ld   c, 0
    ld   a, (PX_Y0)
    ld   b, a
    ld   a, (PX_Y1)
    call PX_DELTA
    rl   c
    ld   d, a
    ld   a, (PX_X0)
    ld   b, a
    ld   a, (PX_X1)
    call PX_DELTA
    rl   c
    ld   e, a
    cp   d
    rl   c
    bit  0, c
    jr   z, .xmaj
    ld   e, d
    ld   d, a
.xmaj:
    ld   b, e
    push de
    exx
    pop  bc
    ld   e, b
    xor  a
    ld   d, a
    ld   b, a
    ld   a, c
    srl  a
    ld   l, a
    ld   h, d
    exx
    ld   a, c
    or   $10
    ld   e, a
    ld   a, (PX_ATT)
    ld   d, a
    inc  b
    push bc
    ld   a, (PX_X0)
    ld   c, a
    ld   a, (PX_Y0)
    ld   b, a
    call PX_PIXEL_AT
    pop  bc
    ld   c, a
.draw:
    bit  4, e
    call nz, PX_CELL
    dec  b
    ret  z
    bit  0, e
    call z, PX_XSTEP
    bit  0, e
    call nz, PX_YSTEP
    exx
    add  hl, de
    sbc  hl, bc
    jr   nc, .minor
    add  hl, bc
    exx
    jr   .draw
.minor:
    exx
    bit  0, e
    call nz, PX_XSTEP
    bit  0, e
    call z, PX_YSTEP
    jr   .draw

PX_YSTEP:
    bit  2, e
    jr   nz, .up
    inc  h
    ld   a, h
    and  7
    ret  nz
    ld   a, l
    add  a, 32
    ld   l, a
    jr   c, PX_PEND
    ld   a, h
    sub  8
    ld   h, a
    jr   PX_PEND
.up:
    ld   a, h
    dec  h
    and  7
    ret  nz
    ld   a, l
    sub  32
    ld   l, a
    jr   c, PX_PEND
    ld   a, h
    add  a, 8
    ld   h, a
    jr   PX_PEND
PX_XSTEP:
    bit  1, e
    jr   nz, .left
    rrc  c
    ret  nc
    inc  l
    jr   PX_PEND
.left:
    rlc  c
    ret  nc
    dec  l
PX_PEND:
    set  4, e
    ret
PX_DELTA:
    sub  b
    ret  nc
    neg
    ret
PX_END:
    DS $4000 - $, $FF
    SAVEBIN "bank.bin", $2000, $2000
