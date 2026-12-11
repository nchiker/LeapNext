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
    ASSERT B4_TAB_INIT == B4_E_INIT && B4_TAB_CLS == B4_E_CLS && B4_TAB_SCROLL == B4_E_SCROLL && B4_TAB_INVERT == B4_E_INVERT
    ASSERT B4_TAB_CELLDEF == B4_E_CELLDEF && B4_TAB_CLEARROW == B4_E_CLEARROW && B4_TAB_STATUS == B4_E_STATUS && B4_TAB_SETMODE == B4_E_SETMODE
    ASSERT B4_TAB_MODE == B4_E_MODE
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
    DS $4000 - $, $FF
    SAVEBIN "bank.bin", $2000, $2000
