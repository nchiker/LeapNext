; LeapNext P3.1: the text driver's cold half, command bank 4 (docs/parts/P3.1.md). Init, CLS, scroll, invert, cell restore, row clear, status bar.
; The hot path (letters, strings) is slot 0 (kernel/graphics/ln_text.asm) and takes no far call. Every routine here is entered by far call from a slot-0 stub.
; Rules kept: registers are selected by constant only (t1:p31-regs); a not-busy poll precedes every command and parameter write (R8); there is no hold (P3.6: $45 = 0 for the
; life of the ROM, the watch is off) and no write of the stock screen: the shadow of the cell records is the attribute copy at ATTR_ADDR (fixed RAM).
    DEVICE NOSLOT64K
    INCLUDE "build/v2_crossbank.inc"        ; TXT_CELL_B, TXT_GLYPH, LN_FONT_TABLE
    INCLUDE "include/hardware.inc"          ; SCREEN_ADDR, ATTR_ADDR
    INCLUDE "include/ln_ram.inc"            ; P4.4-2: the editor needs the RAM cell names (sysvars.inc)
    DEFINE V2_COMPACT_SYSVARS
    DEFINE V2_PRODUCTION
    DEFINE V2_FAST_REDRAW   ; P4.4-2 code review H1: without it the editor redraws the whole screen on every key (t2:p44-editor-farcalls)
    INCLUDE "include/sysvars.inc"
    INCLUDE "include/v2_layout.inc"
    INCLUDE "include/keys.inc"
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

; Mode 2 (256x192, 256 colours), the ROM's register set, window 0, $45 = 0 (the watch off: the chip is the only picture, P3.6).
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
    xor a
    ld (TXT_PALDIRTY),a
    call B4_MOTCLR                          ; P7.1
    call B4_CELLS                           ; TXT_MODE 2, TXT_COLS 32, TXT_ROWS 24 and the colour cells (the caller sets the final mode)
    SELR CR_LINK
    xor a
    out (CH_DAT),a                          ; P3.6: $45 = 0, the watch off, explicitly (reset gives 0, but this runs when the chip was only not started)
    ret

; P3.3: the colour cells and the print path at their defaults: INK 0, PAPER 7 (as V2_RESET_DISPLAY's CURRENT_* cells), the narrow path in TXT_PVEC, and the mode cells at mode 2 / 32 x 24
; (code review L7: the editor return does not trust the RAM cells; P4.7a: B4_MODE or B4_SETMODE's fast path then sets the editor's mode 4 / 64 columns). Destroys AF, HL.
    DS 10, $FF                               ; P12.7: no instruction starts at a fetch-watched address (t1:p33-banks-watched)
B4_CELLS:
    ld a,2
    ld (TXT_MODE),a
    ld a,32
    ld (TXT_COLS),a
    ld (PR_COLS),a                          ; P12.7
    ld a,24
    ld (TXT_ROWS),a
    ld (PR_ROWS),a
    xor a
    ld (UW_CUR),a                           ; P12.7: no window
    ld (UW_OPEN),a
    ld (TXT_INK8),a
    ld (TXT_X),a
    ld a,7
    ld (TXT_PAPER8),a
    ld a,$C3
    ld (TXT_PVEC),a
    ld hl,GFX_PRINT_STRING_ATTR
    ld (TXT_PVEC+1),hl
    ret

; The mode switch (P3.3 1.3; the registers by constant, a not-busy poll first). A = the chip mode 1-6. P3.6: the switch writes $41 only (no $45 write, no redraw: the watch is off).
; The $41 write resets windows, records, scale and the view; it does not clear picture memory or the palette. The caller clears afterwards (OP_MODE; B4_SETMODE). Destroys AF, BC, DE.
B4_MODE:
    ld b,a
    IDLE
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
    ld (PR_COLS),a                          ; P12.7
    ld a,d
    ld (TXT_ROWS),a
    ld (PR_ROWS),a
; falls into B4_MOTCLR: P7.1, a mode write resets the chip's motion state (MOT_USED, MOT_WIDE, the held touch bits). A = 0. Keeps BC, HL.
B4_MOTCLR:
    push bc
    push hl
    ld hl,RAM_MOT
    ld b,RAM_MOT_SIZE
    xor a
.clr:
    ld (hl),a
    inc hl
    djnz .clr
    ld (UW_CUR),a                           ; P12.7: a mode write wipes the windows' records
    ld (UW_OPEN),a
    pop hl
    pop bc
    ret

; GFX_SET_MODE's hook (every return to the editor, P4.7a: the editor runs in mode 4, 64 x 24): the colour cells and the print path back to their defaults; if the chip is in another
; mode than 4 (not started: B4_INIT first) switch to 4 and clear to $38; in mode 4 already (every Enter) no switch and no clear. Every exit leaves TXT_MODE 4, TXT_COLS 64, TXT_ROWS 24.
; Then restore the palette if PALETTE changed it. Keeps BC, DE, HL.
B4_SETMODE:
    push bc
    push de
    push hl
    call B4_CELLS
    SELR CR_LINK
    xor a
    out (CH_DAT),a                          ; P3.6 review L5: $45 = 0 on every return to the editor (a user OUT 47,1 would turn the watch on)
    SELR CR_MODE
    in a,(CH_DAT)
    cp 4
    jr nz,.switch
    ld a,(MOT_USED)                         ; P7.1: a program that ended in mode 4 with motion used: the mode write resets it
    or a
    jr z,.wide
    ld a,4
.switch:
    or a
    call z,B4_INIT
    ld a,4
    call B4_MODE
    ld a,TXT_ATTR_DEFAULT
    call B4_CLS
    jr .pal
.wide:
    ld a,4
    ld (TXT_MODE),a                         ; B4_CELLS set the 32-column values
    ld a,64
    ld (TXT_COLS),a
    ld (PR_COLS),a                          ; P12.7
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
PXL_CELLADDR:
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
    pop af
    ld b,a
    ld a,(TXT_MODE)
    cp 3
    ret nc                                  ; P4.7a (L2b): modes 3-6 keep no shadow (as B4_SCROLL)
    ld a,b
    ; P4.7a: the shadow (I1), unrolled (about 12.6 T a byte against LDIR's 21): pays for the mode switch at RUN
    ASSERT (ATTR_ADDR & $FF) == 0
    ld hl,ATTR_ADDR
    ld c,3
.page:
    ld b,32
.fill:
    REPT 8
    ld (hl),a
    inc l
    ENDR
    djnz .fill
    inc h
    dec c
    jr nz,.page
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
    ld hl,ATTR_ADDR+32
    ld de,ATTR_ADDR
    ld bc,736
    ldir
    ld hl,ATTR_ADDR+23*32
    ld de,ATTR_ADDR+23*32+1
    ld (hl),TXT_ATTR_DEFAULT
    ld bc,31
    ldir
    ret

; INVERT (the editor's cursor): B row, C col. The cell's ink and paper swap, FLASH on; out of range does nothing.
B4_INVERT:
    ld a,(TXT_MODE)
    cp 3
    jp nc,B4_INVERT_W                       ; P4.7a: the 64-column cursor
    ld a,b
    cp 24
    ret nc
    ld a,c
    cp 32
    ret nc
    call PXL_CELLADDR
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
    jr PXL_CELL

; CELL_DEFAULT (the editor's cursor clear): B row, C col: the cell in ATTR_DEFAULT again, its character kept.
B4_CELLDEF:
    ld a,(TXT_MODE)
    cp 3
    jp nc,B4_CELLDEF_W                      ; P4.7a
    ld a,TXT_ATTR_DEFAULT
; B row, C col, A = the new attribute: ask the cell's pattern ($81), set the shadow (the attribute copy), draw the pattern again in that attribute. Out of range does nothing.
PXL_CELL:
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
    call PXL_CELLADDR
    ld a,(TXT_ATTR)
    ld (de),a
    ld hl,TXT_BUF
    xor a                                   ; Z: plain
    jp TXT_CELL_B                           ; the pattern drawn in the shadow's attribute

; CLEAR_ROW: B row. Blank, ATTR_DEFAULT; a row of 24 or more is ignored.
B4_CLEARROW:
    ld a,b
    cp 24
    ret nc
    ld a,(TXT_MODE)
    cp 3
    jp nc,B4_CLEARROW_W                     ; P4.7a
    ld a,TXT_ATTR_DEFAULT
; B row (< 24), A = the colours: a box over the row in window 0's colours (command 4), the shadow row = A (the attribute copy); no stock bitmap row is touched (P3.6: TXT_GFX is gone).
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
    call PXL_CELLADDR
    ld a,(TXT_ATTR)
    ld b,32
.fill:
    ld (de),a
    inc de
    djnz .fill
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
    ld hl,ATTR_ADDR+23*32+29
    ld (hl),TXT_ATTR_RED
    inc hl
    ld (hl),TXT_ATTR_GREEN
    inc hl
    ld (hl),TXT_ATTR_BLUE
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
    ld a,(TXT_ROWS)
    dec a
    ld b,a
    ld c,0
.text:
    ld a,(TXT_COLS)
    sub 3
    cp c
    jr z,.swatch                            ; P4.7c: every cell is written in place, so the row never blanks
    ld a,(hl)
    or a
    jr z,.pad
    inc hl
    jr .draw
.pad:
    ld a,' '
.draw:
    push hl
    push bc
    call TXT_GLYPH
    pop bc
    call B4_STCOL
    call B4_WCELL
    pop hl
    inc c
    jr .text
.swatch:
    call B4_STCOL
    ld hl,LN_FONT_TABLE
    call B4_WCELL                           ; a space in the swatch colours
    inc c
    ld a,(TXT_COLS)
    cp c
    jr nz,.swatch
    ret

; P4.7c: "COL n" at columns 53-60 of the status row (n = the cursor's place in the line, 1-128), not while the version is up. Keeps every register and the flags.
B4_DRAW_COL:
    push af
    ld a,(V2_VER_FLAG)
    or a
    jr nz,.none
    push bc
    push de
    push hl
    ld c,53
    ld a,'C'
    call B4_COL_CHR
    ld a,'O'
    call B4_COL_CHR
    ld a,'L'
    call B4_COL_CHR
    ld a,' '
    call B4_COL_CHR
    ld a,(EDIT_BUF_OFFSET)
    inc a
    ld e,0                                  ; E = 1 once a digit is out
    ld d,100
    call B4_COL_DIGIT
    ld d,10
    call B4_COL_DIGIT
    add a,'0'
    call B4_COL_CHR
.pad:
    ld a,c
    cp 61
    jr nc,.done
    ld a,' '
    call B4_COL_CHR
    jr .pad
.done:
    pop hl
    pop de
    pop bc
.none:
    pop af
    ret
; A = what is left, D = the place value: draws the digit (no leading zero). A = the rest.
B4_COL_DIGIT:
    ld b,'0'-1
.n: inc b
    sub d
    jr nc,.n
    add a,d
    ld d,a
    ld a,b
    cp '0'
    jr nz,.out
    ld a,e
    or a
    ld a,d
    ret z
    ld a,b
.out:
    ld e,1
    call B4_COL_CHR
    ld a,d
    ret
; A = a character, C = the column: drawn on row 23 in the bar's colours; C moves on. Keeps DE.
B4_COL_CHR:
    push de
    push bc
    call TXT_GLYPH
    pop bc
    ld b,23
    call B4_STCOL
    call B4_WCELL
    pop de
    inc c
    ret

; P4.7c: rows 0-22 black on white, the status row kept. Keeps HL.
B4_CLEAR_VIEW:
    push hl
    ld a,TXT_ATTR_DEFAULT
    call B4_WINCOL
    ld b,0
    ld c,23*8
    call B4_BOXH
    pop hl
    ret

; P4.7c: command 5: rows B.. to rows D.., C rows of the whole width, inside window 0 (overlaps come out right; the cell records go along). Keeps BC, DE.
B4_COPY_ROWS:
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    xor a
    out (CH_DAT),a
    out (CH_DAT),a                          ; 0-1: x = 0
    ld a,b
    call B4_PIXELS                          ; 2-3: y
    xor a
    out (CH_DAT),a
    ld a,2
    out (CH_DAT),a                          ; 4-5: width 512
    ld a,c
    call B4_PIXELS                          ; 6-7: height
    xor a
    out (CH_DAT),a
    out (CH_DAT),a                          ; 8-9: to x = 0
    ld a,d
    call B4_PIXELS                          ; 10-11: to y
    SELR CR_PIDX
    ld a,14
    out (CH_DAT),a
    SELR CR_PDAT
    xor a
    out (CH_DAT),a                          ; 14: copy from the drawn picture
    SELR CR_CMD
    ld a,5
    out (CH_DAT),a
    ret
; A = rows (0-24) -> the word A * 8 to the parameter port. Destroys AF, HL.
B4_PIXELS:
    ld l,a
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    ld a,l
    out (CH_DAT),a
    ld a,h
    out (CH_DAT),a
    ret

; B = a row (0-47): a filled box over it across TXT_COLS cells in window 0's paper (command 4). Destroys AF, HL. Polls first.
B4_BOXW:
    ld c,8
; The same, C pixel lines high.
B4_BOXH:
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
    ld a,c
    out (CH_DAT),a
    xor a
    out (CH_DAT),a                          ; 6-7: height
    SELR CR_PIDX
    ld a,15
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,1
    out (CH_DAT),a                          ; 15 bit 0: fill with the paper
    SELR CR_CMD
    ld a,4
    out (CH_DAT),a                          ; command 4: the filled box
    ret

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

; HL = a glyph (8 bytes), B row (0-47), C col (0-63), E ink, D paper: command 10, flags 0 (B4_WCELL), or B4_WCELLP then B4_WCELLT with the flags in A. Keeps BC, DE; HL moves on 8. Polls first.
B4_WCELL:
    call B4_WCELLP
    xor a
B4_WCELLT:
    out (CH_DAT),a                          ; 28 flags
    SELR CR_CMD
    ld a,10
    out (CH_DAT),a
    ret
B4_WCELLP:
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
    ret

; ============================================================================
; P3.4: pixels on the chip (docs/parts/P3.4.md). PLOT and LINE draw with commands 8 and 7, POINT and PIXEL() ask question $80, ATTR() asks $81.
; Rules kept: registers by constant only; a not-busy poll before every command and parameter group (R8); no hold (P3.6): the shadow writes (PXL_CELL, PX_SHADOWRC) go to the attribute copy.
; Two colour sources: the narrow path (TXT_X = 0: the 3-bit attribute, Leap's attribute clash emulated by PX_SYNC / PX_WALK) and the chip's own point rule (TXT_X set: mode 2 with an
; 8-bit INK or PAPER, and every pixel of modes 3-6: TXT_INK8, no recolour of the cell).
; ============================================================================
P36_PAD EQU 53                              ; P7.2: 57 -> 53 (B4_MOTCLR +4 B); P4.9: 53 -> 57; P4.7c: 7 -> 53; P3.6: pad before the pixel code (retuned so no instruction starts at a fetch-watched address; t1:p33-banks-watched)
    IF P36_PAD > 0
    DS P36_PAD, $FF
    ENDIF
PXL_PAD EQU 1
    DS 2,$FF                                  ; P7.1: keeps instruction starts off the fetch-watched addresses (t1:p33-banks-watched)
    INCLUDE "banks/ln_px.inc"

; POINT and PIXEL(): HL = x, DE = y (each to the nearest edge) -> A = 1 if the pixel is not its cell's paper (question $80, answer byte 0), B = its colour number (byte 1).
    DS 27, $FF                               ; P12.7: no instruction starts at a fetch-watched address (t1:p33-banks-watched)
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
    call PXL_CELLADDR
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

; The cell of the line's pseudo bitmap address HL takes attribute D (E bit 4 pending): narrow = the recolour (PXL_CELL), wide with a shadow = PX_SHADOWRC. Keeps BC, DE, HL and the alternate registers.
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
    call PXL_CELL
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
    bit  0, e
    jr   nz, .ym
    bit  1, e
    jr   nz, .xl
    bit  2, e
    jp   nz, .o4
    jp   .o0
.xl: bit 2, e
    jp   nz, .o6
    jp   .o2
.ym: bit 1, e
    jr   nz, .yl
    bit  2, e
    jp   nz, .o5
    jp   .o1
.yl: bit 2, e
    jp   nz, .o7
    jp   .o3
.o0:
    bit  4, e
    call nz, PX_CELL
    dec  b
    ret  z
    rrc  c
    jr   c, .xc0a
.xb0a:
    exx
    ld   a, l
    add  a, e
    jr   c, .m0
    cp   c
    jr   c, .n0
.m0:
    sub  c
    ld   l, a
    exx
    inc  h
    ld   a, h
    and  7
    jr   z, .yc0b
.yb0b:
    jp   .o0
.n0:
    ld   l, a
    exx
    jp   .o0
.xc0a:
    inc  l
    set  4, e
    jp   .xb0a
.yc0b:
    ld   a, l
    add  a, 32
    ld   l, a
    jr   c, .yp0b
    ld   a, h
    sub  8
    ld   h, a
.yp0b:
    set  4, e
    jp   .yb0b
.o1:
    bit  4, e
    call nz, PX_CELL
    dec  b
    ret  z
    inc  h
    ld   a, h
    and  7
    jr   z, .yc1a
.yb1a:
    exx
    ld   a, l
    add  a, e
    jr   c, .m1
    cp   c
    jr   c, .n1
.m1:
    sub  c
    ld   l, a
    exx
    rrc  c
    jr   c, .xc1b
.xb1b:
    jp   .o1
.n1:
    ld   l, a
    exx
    jp   .o1
.yc1a:
    ld   a, l
    add  a, 32
    ld   l, a
    jr   c, .yp1a
    ld   a, h
    sub  8
    ld   h, a
.yp1a:
    set  4, e
    jp   .yb1a
.xc1b:
    inc  l
    set  4, e
    jp   .xb1b
.o2:
    bit  4, e
    call nz, PX_CELL
    dec  b
    ret  z
    rlc  c
    jr   c, .xc2a
.xb2a:
    exx
    ld   a, l
    add  a, e
    jr   c, .m2
    cp   c
    jr   c, .n2
.m2:
    sub  c
    ld   l, a
    exx
    inc  h
    ld   a, h
    and  7
    jr   z, .yc2b
.yb2b:
    jp   .o2
.n2:
    ld   l, a
    exx
    jp   .o2
.xc2a:
    dec  l
    set  4, e
    jp   .xb2a
.yc2b:
    ld   a, l
    add  a, 32
    ld   l, a
    jr   c, .yp2b
    ld   a, h
    sub  8
    ld   h, a
.yp2b:
    set  4, e
    jp   .yb2b
.o3:
    bit  4, e
    call nz, PX_CELL
    dec  b
    ret  z
    inc  h
    ld   a, h
    and  7
    jr   z, .yc3a
.yb3a:
    exx
    ld   a, l
    add  a, e
    jr   c, .m3
    cp   c
    jr   c, .n3
.m3:
    sub  c
    ld   l, a
    exx
    rlc  c
    jr   c, .xc3b
.xb3b:
    jp   .o3
.n3:
    ld   l, a
    exx
    jp   .o3
.yc3a:
    ld   a, l
    add  a, 32
    ld   l, a
    jr   c, .yp3a
    ld   a, h
    sub  8
    ld   h, a
.yp3a:
    set  4, e
    jp   .yb3a
.xc3b:
    dec  l
    set  4, e
    jp   .xb3b
.o4:
    bit  4, e
    call nz, PX_CELL
    dec  b
    ret  z
    rrc  c
    jr   c, .xc4a
.xb4a:
    exx
    ld   a, l
    add  a, e
    jr   c, .m4
    cp   c
    jr   c, .n4
.m4:
    sub  c
    ld   l, a
    exx
    ld   a, h
    dec  h
    and  7
    jr   z, .yc4b
.yb4b:
    jp   .o4
.n4:
    ld   l, a
    exx
    jp   .o4
.xc4a:
    inc  l
    set  4, e
    jp   .xb4a
.yc4b:
    ld   a, l
    sub  32
    ld   l, a
    jr   c, .yp4b
    ld   a, h
    add  a, 8
    ld   h, a
.yp4b:
    set  4, e
    jp   .yb4b
.o5:
    bit  4, e
    call nz, PX_CELL
    dec  b
    ret  z
    ld   a, h
    dec  h
    and  7
    jr   z, .yc5a
.yb5a:
    exx
    ld   a, l
    add  a, e
    jr   c, .m5
    cp   c
    jr   c, .n5
.m5:
    sub  c
    ld   l, a
    exx
    rrc  c
    jr   c, .xc5b
.xb5b:
    jp   .o5
.n5:
    ld   l, a
    exx
    jp   .o5
.yc5a:
    ld   a, l
    sub  32
    ld   l, a
    jr   c, .yp5a
    ld   a, h
    add  a, 8
    ld   h, a
.yp5a:
    set  4, e
    jp   .yb5a
.xc5b:
    inc  l
    set  4, e
    jp   .xb5b
.o6:
    bit  4, e
    call nz, PX_CELL
    dec  b
    ret  z
    rlc  c
    jr   c, .xc6a
.xb6a:
    exx
    ld   a, l
    add  a, e
    jr   c, .m6
    cp   c
    jr   c, .n6
.m6:
    sub  c
    ld   l, a
    exx
    ld   a, h
    dec  h
    and  7
    jr   z, .yc6b
.yb6b:
    jp   .o6
.n6:
    ld   l, a
    exx
    jp   .o6
.xc6a:
    dec  l
    set  4, e
    jp   .xb6a
.yc6b:
    ld   a, l
    sub  32
    ld   l, a
    jr   c, .yp6b
    ld   a, h
    add  a, 8
    ld   h, a
.yp6b:
    set  4, e
    jp   .yb6b
.o7:
    bit  4, e
    call nz, PX_CELL
    dec  b
    ret  z
    ld   a, h
    dec  h
    and  7
    jr   z, .yc7a
.yb7a:
    exx
    ld   a, l
    add  a, e
    jr   c, .m7
    cp   c
    jr   c, .n7
.m7:
    sub  c
    ld   l, a
    exx
    rlc  c
    jr   c, .xc7b
.xb7b:
    jp   .o7
.n7:
    ld   l, a
    exx
    jp   .o7
.yc7a:
    ld   a, l
    sub  32
    ld   l, a
    jr   c, .yp7a
    ld   a, h
    add  a, 8
    ld   h, a
.yp7a:
    set  4, e
    jp   .yb7a
.xc7b:
    dec  l
    set  4, e
    jp   .xb7b

PX_DELTA:
    sub  b
    ret  nc
    neg
    ret
PX_END:
; P4.4-2: the full-screen editor. Its calls out are slot-0 routines, plus the key wait and the two shell hooks, which go through the gate (bank H).
    DEFINE LN_EDITOR_BANK
KTAB_MEM_FILL_ZERO  EQU MEM_FILL_ZERO
KTAB_MEM_SHIFT_UP   EQU MEM_SHIFT_UP
KTAB_MEM_SHIFT_DOWN EQU MEM_SHIFT_DOWN
KTAB_GFX_INVERT_ATTR EQU GFX_INVERT_ATTR
KTAB_GFX_CELL_DEFAULT EQU GFX_CELL_DEFAULT
    ; pad removed (P4.9: 13 -> 0): no editor instruction on a watched address
    INCLUDE "rom/exrom_editor.asm"
    INCLUDE "include/ln_names.inc"          ; BANK_NAMES, NAME_KW_ADDR
    INCLUDE "include/ln_kwcells.inc"
    INCLUDE "banks/ln_kwspans.inc"
    INCLUDE "banks/ln_edkeys.inc"          ; P4.7b
    INCLUDE "banks/ln_edview.inc"          ; P4.7c
    DS 1,$FF                               ; P6.6: keeps the dec (hl) of V2_VER_SCOPE off the fetch-watched $3D00 (t1:p33-banks-watched)
    INCLUDE "rom/v2_version.asm"           ; VER (P6.6: here from HOME, for the 704 B floor of t2:p21-layout)
; The editor's entry slots. A slot is any $2010+3k; these sit at the end of the bank so that the text and pixel code keep their places (B4_INIT stays at $2040, t1:p34-entries).
; P4.7a: one wrapped row of the editor in 64 columns. HL = the row's text (RAM or slot 0, never chunk 1), B = the row, C = its length (0-64), D = its offset in the line, E = nonzero: keywords
; (KW_SPAN_TABLE, by the offset) bold and upper case, function names (P12.9) upper case in ink 44. Ink 0 on paper 7. Spaces are not drawn (every caller clears the row or the screen first). Destroys AF, BC, DE, HL.
B4_INK_FUNC EQU 44                   ; P12.9: dark green (36,109,0) of the reset palette, 4.1 to 1 on paper 7
B4_ED_ROW:
    ld   a, c
    or   a
    ret  z
    ld   a, e
    ld   e, c                        ; E = the characters left
    ld   c, 0                        ; C = the column
    push af                          ; the bold flag
    or   a
    call nz, B4_QUOTE_STATE          ; P4.7c: a wrapped row can begin inside a string
.char:
    ld   a, (hl)
    cp   ' '
    jp   z, .next
    xor  a
    ld   (V2_ED_INK), a              ; P4.7c: ink 0; keywords 1, strings 2, REM text 3
    pop  af
    push af
    or   a                           ; carry clear
    jr   z, .kind
    push hl
    push bc
    ld   a, d
    call V2_KW_OFFSET_BOLD           ; carry = inside a span; A = 0 a keyword, $40 a function name, $80 the text after REM
    pop  bc
    pop  hl
    jr   nc, .code
    or   a
    ld   a, 1
    jr   z, .keyword
    ld   a, B4_INK_FUNC
    jp   p, .red_done                ; a function name: the plain glyph, ink B4_INK_FUNC (flags of the or a)
    ld   a, 3
    ld   (V2_ED_INK), a
    or   a
    jr   .kind
.keyword:
    ld   (V2_ED_INK), a
    scf
    jr   .kind
.code:
    ld   a, (hl)
    cp   '"'
    jr   nz, .state
    ld   a, (V2_ED_QUOTE)            ; the opening and the closing mark are red too
    xor  1
    ld   (V2_ED_QUOTE), a
    ld   a, 1
    jr   .red
.state:
    ld   a, (V2_ED_QUOTE)
.red:
    add  a, a                        ; 0 or 2
.red_done:
    ld   (V2_ED_INK), a
    or   a
.kind:
    ld   a, (hl)
    push hl
    push bc
    push de
    jr   nc, .plain
    and  $DF                         ; keyword span: shown in upper case (the stored source keeps the typed case)
    call TXT_GLYPH
    ld   de, TXT_BUF                 ; bold: the glyph widened, as TXT_CELL_B does
    ld   b, 8
.wide:
    ld   a, (hl)
    ld   c, a
    rrca
    or   c
    ld   (de), a
    inc  hl
    inc  de
    djnz .wide
    ld   hl, TXT_BUF
    jr   .draw
.plain:
    ld   c, a
    ld   a, (V2_ED_INK)
    cp   B4_INK_FUNC
    ld   a, c
    jr   nz, .glyph
    cp   'a'                         ; P12.9: a function name in capitals: letters only ('$' stays)
    jr   c, .glyph
    cp   'z' + 1
    jr   nc, .glyph
    sub  'a' - 'A'
.glyph:
    call TXT_GLYPH
.draw:
    pop  de
    pop  bc
    push de
    ld   a, (V2_ED_INK)
    ld   e, a
    ld   d, 7                        ; paper 7
    call B4_WCELL
    pop  de
    pop  hl
.next:
    inc  hl
    inc  c
    inc  d
    dec  e
    jp   nz, .char
    pop  af
    ret

; P4.7c: V2_ED_QUOTE = the parity of the quote marks before the row (HL = its text, D = its offset in the line). Keeps BC, DE, HL; destroys AF.
B4_QUOTE_STATE:
    push bc
    push hl
    ld   c, 0
    ld   a, d
    or   a
    jr   z, .done
    ld   b, a
.back:
    dec  hl
    ld   a, (hl)
    cp   '"'
    jr   nz, .next
    ld   a, c
    xor  1
    ld   c, a
.next:
    djnz .back
.done:
    ld   a, c
    ld   (V2_ED_QUOTE), a
    pop  hl
    pop  bc
    ret

; A = a character's offset in the line KW_DETECT_SPANS last scanned. Carry set if it is inside a recorded [start, start+len) span. Destroys AF, BC, HL.
V2_KW_OFFSET_BOLD:
    ld   b, a
    ld   a, (KW_SPAN_COUNT)
    or   a
    ret  z
    ld   c, a
    ld   hl, KW_SPAN_TABLE
.loop:
    ld   a, b
    sub  (hl)                        ; offset - start; carry: before it
    jr   c, .miss
    inc  hl
    bit  6, (hl)                     ; P12.9: a function span's length has bit 6
    jr   z, .len
    cp   64
    jr   nc, .miss_after_len
    add  a, 64
.len:
    cp   (hl)                        ; against len
    jr   c, .hit
    jr   .miss_after_len
.miss:
    inc  hl
.miss_after_len:
    inc  hl
    dec  c
    jr   nz, .loop
    or   a
    ret
.hit:
    ld   a, (hl)
    and  $C0                         ; the span's kind: $40 a function name (P12.9), $80 the text after REM (P4.7c)
    scf
    ret

; P4.7a: the cursor cell in 64 columns: ask the cell's pattern (question $81), draw it again inverted and flashing (INVERT) or black on white (CELLDEF). B row, C col.
B4_INVERT_W:
    ld   de, $0007                   ; ink 7, paper 0
    ld   a, 8                        ; FLASH
    jr   B4_CUR_W
B4_CELLDEF_W:
    ld   de, $0700                   ; ink 0, paper 7
    xor  a
B4_CUR_W:
    push af
    ld   a, b
    cp   24
    jr   nc, .out
    ld   a, c
    cp   64
    jr   nc, .out
    push de
    push bc
    IDLE
    SELR CR_PIDX
    xor  a
    out  (CH_DAT), a
    SELR CR_PDAT
    ld   a, c
    out  (CH_DAT), a                 ; 0: x = the column
    xor  a
    out  (CH_DAT), a
    ld   a, b
    out  (CH_DAT), a                 ; 2: y = the row
    xor  a
    out  (CH_DAT), a
    SELR CR_CMD
    ld   a, $81
    out  (CH_DAT), a
    IDLE
    SELR CR_AIDX
    xor  a
    out  (CH_DAT), a
    SELR CR_ADAT
    ld   hl, TXT_BUF
    ld   bc, $0800+CH_DAT
    inir
    pop  bc
    pop  de
    ld   hl, TXT_BUF
    call B4_WCELLP
    pop  af
    jp   B4_WCELLT
.out:
    pop  af
    ret

; P4.7a: CLEAR_ROW in 64 columns. B row (< 24).
B4_CLEARROW_W:
    push bc
    ld   a, TXT_ATTR_DEFAULT
    call B4_WINCOL
    pop  bc
    jp   B4_BOXW

; P4.7a: the editor is left for a program (V2_COMPILE_RUN.go): mode 2, 32 x 24, cleared to black on white.
B4_ED_LEAVE:
    ld   a, 2
    call B4_MODE
    ld   a, TXT_ATTR_DEFAULT
    call B4_CLS                      ; the shown picture first: its old pixels are not left on screen
    IDLE                             ; P7.1 D6: picture 1 is cleared too (R8: not busy first)
    SELR CR_DRAWN
    ld   a, 1
    out  (CH_DAT), a
    ld   a, TXT_ATTR_DEFAULT
    call B4_CLS
    IDLE
    SELR CR_DRAWN
    xor  a
    out  (CH_DAT), a
    ret
; P4.5: the 512K refusal screen (PLAN 1.9; docs/parts/P4.5.md 1.3). In: A = banks fitted (below 64). The chip is still in mode 0 from reset: this draws on the stock display with the slot-0 font, and returns (WIN_HALT halts).
B4_REFUSE:
    push af
    ld   hl, $4000
    ld   de, $4001
    ld   bc, $17FF
    ld   (hl), 0
    ldir                             ; the bitmap
    inc  hl
    inc  de
    ld   (hl), $38                   ; black on white
    ld   bc, $02FF
    ldir
    ld   a, 7
    out  ($FE), a                    ; white border
    ld   hl, B4_REF_TEXT
    ld   de, $4040                   ; row 2
    call B4_REF_LINE                 ; HL moves on to the next string each time
    ld   de, $4080                   ; row 4
    call B4_REF_LINE
    pop  af
    push hl                          ; the next string
    push de                          ; the number's place
    ld   l, a
    ld   h, 0
    add  hl, hl
    add  hl, hl
    add  hl, hl                      ; banks x 8 = K of added RAM (at most 504)
    ld   de, -100
    call B4_REF_DIGIT
    ld   b, a                        ; hundreds
    ld   de, -10
    call B4_REF_DIGIT
    ld   c, a                        ; tens
    ld   a, l
    add  a, "0"
    ld   l, a                        ; ones
    pop  de
    ld   a, b
    cp   "0"
    jr   z, .tens
    call B4_REF_CHAR
    jr   .t2
.tens:
    ld   a, c
    cp   "0"
    jr   z, .ones
.t2: ld  a, c
    call B4_REF_CHAR
.ones:
    ld   a, l
    call B4_REF_CHAR
    pop  hl
    call B4_REF_LINE                 ; "K of"
    ld   de, $40A0                   ; row 5
    call B4_REF_LINE
    ld   de, $40E0                   ; row 7
    jp   B4_REF_LINE
; HL = a number, DE = minus the place value: A = the digit's character, HL = what is left.
B4_REF_DIGIT:
    ld   a, "0" - 1
.n: inc  a
    add  hl, de
    jr   c, .n
    sbc  hl, de                      ; carry is clear here: undo the last step
    ret
; HL = a 0-terminated string, DE = the screen address of its first cell. Out: HL = after the 0, DE = the next cell.
B4_REF_LINE:
    ld   a, (hl)
    inc  hl
    or   a
    ret  z
    call B4_REF_CHAR
    jr   B4_REF_LINE
; A = a character, DE = its cell (first third of the screen). Keeps BC, HL; DE = the next cell.
B4_REF_CHAR:
    push bc
    push hl
    push de
    call GFX_CHAR_TO_FONT_OFFSET     ; HL = its 8 rows
    pop  de
    push de
    ld   b, 8
.r: ld   a, (hl)
    ld   (de), a
    inc  hl
    inc  d
    djnz .r
    pop  de
    inc  e
    pop  hl
    pop  bc
    ret
    DS 1,$FF                               ; night fixes M2: keeps the text's listing line off the fetch-watched $3D00 (B4_KEYPOLL grew by 3 B; t1:p33-banks-watched)
B4_REF_TEXT:
    DB "LeapNext needs 512K of RAM.", 0
    DB "This machine has ", 0
    DB "K of", 0
    DB "added RAM.", 0
    DB "Stopped.", 0
; files-now (docs/parts/files-now.md): ENTER in the editor. On the append line, a line whose first word is FILES gets a ':' before the F, so the shell runs it as :FILES. Every other line leaves as it is.
; The ret is EDITOR_EXIT's: EDITOR_LOOP keeps nothing on the stack, and V2_COMMAND_LOOP reads no register or flag from EDITOR_ENTER.
B4_ED_ENTKEY:
    call V2_POS_IS_APPEND
    ret  nz                            ; an existing or inserted line: stored as typed
    ld   hl, EDIT_LINE_BUF
    ld   a, ' '
.lead:
    cp   (hl)
    jr   nz, .word
    inc  hl
    jr   .lead
.word:
    push hl                            ; the first word's place
    ld   de, B4_KW_FILES
.match:
    ld   a, (de)
    or   a
    jr   z, .after
    ld   a, (hl)
    and  $DF                           ; either case: only the letter and its lower case give the letter
    ex   de, hl
    cp   (hl)
    ex   de, hl
    jr   nz, .no
    inc  hl
    inc  de
    jr   .match
.after:
    ld   a, (hl)                       ; FILES ends the line, or a space or a quote follows
    or   a
    jr   z, .yes
    cp   ' '
    jr   z, .yes
    cp   '"'
    jr   z, .yes
.no:
    pop  hl                            ; not FILES: CAT? (a typed shortcut, not a reserved word)
    ld   d, h
    ld   e, l                          ; DE = the first word's place
    ld   a, (hl)
    and  $DF
    cp   'C'
    ret  nz
    inc  hl
    ld   a, (hl)
    and  $DF
    cp   'A'
    ret  nz
    inc  hl
    ld   a, (hl)
    and  $DF
    cp   'T'
    ret  nz
    inc  hl
    ld   a, (hl)                       ; CAT ends the line, or spaces (or none) and a quote follow
    or   a
    jr   z, .cat
.sp:
    cp   ' '
    jr   nz, .quote
    inc  hl
    ld   a, (hl)
    jr   .sp
.quote:
    cp   '"'
    ret  nz
.cat:                                  ; CAT becomes :FILES, three characters longer
    push de
    call EDITOR_SCAN_LEN               ; B = the line's length
    pop  hl
    ld   a, b
    cp   EDIT_LINE_BUF_LEN - 3
    ret  nc                            ; no room: stored as typed
    push hl
    ld   (hl), 'L'
    inc  hl
    ld   (hl), 'E'
    inc  hl
    ld   (hl), 'S'
    pop  hl
    ld   de, EDIT_LINE_BUF
    or   a
    sbc  hl, de
    ld   (EDIT_BUF_OFFSET), hl
    ld   a, ':'
    call EDITOR_INSERT_CHAR            ; the room is checked above: the three go in
    ld   a, 'F'
    call EDITOR_INSERT_CHAR
    ld   a, 'I'
    jp   EDITOR_INSERT_CHAR
.yes:
    pop  hl
    ld   de, EDIT_LINE_BUF
    or   a
    sbc  hl, de
    ld   (EDIT_BUF_OFFSET), hl
    ld   a, ':'
    jp   EDITOR_INSERT_CHAR            ; a full line refuses it (carry, which nothing reads): stored as typed
B4_KW_FILES:
    DB "FILES", 0
    ASSERT $ <= B4_E_EDSTAT
    ASSERT $ <= B4_E_SETIDX
    DS B4_E_SETIDX - $, $FF
    JP V2_SET_EDIT_FROM_INDEX         ; B4_E_SETIDX (P6.1)
    ASSERT $ == B4_E_LOADEDIT
    JP V2_LOAD_EDIT                   ; B4_E_LOADEDIT (P6.1)
    ASSERT $ == B4_E_ERRVIEW
    JP B4_ERRVIEW                     ; B4_E_ERRVIEW (P4.10)
    ASSERT $ == B4_E_ERRLINE
    JP B4_ERRLINE                     ; B4_E_ERRLINE (P4.10)
    ASSERT $ == B4_E_UNDOSAVE
    JP B4_UNDO_SAVE                   ; B4_E_UNDOSAVE (P4.7d)
    ASSERT $ == B4_E_EDSTAT
    JP V2_DRAW_STATUS                 ; B4_E_EDSTAT (P4.7c)
    ASSERT $ == B4_E_EDLIST
    JP V2_LIST                        ; P4.7c
    ASSERT $ == B4_E_KQINIT
    JP B4_KQ_INIT                     ; B4_E_KQINIT (P4.7b)
    ASSERT $ == B4_E_HIST
    JP B4_HIST_REC                    ; P4.7b
    ASSERT $ == B4_E_KEYPOLL
    JP B4_KEYPOLL                     ; P4.7b
    ASSERT $ == B4_E_ED_INIT
    JP EDITOR_INIT                    ; B4_E_ED_INIT
    ASSERT $ == B4_E_ED_ENTER
    JP EDITOR_ENTER
    ASSERT $ == B4_E_ED_TORC
    JP EDITOR_WRAP_OFFSET_TO_ROWCOL
    ASSERT $ == B4_E_ED_TOOFS
    JP EDITOR_WRAP_ROWCOL_TO_OFFSET
    ASSERT $ == B4_E_ED_CALC
    JP EDITOR_WRAP_CALC
    ASSERT $ == B4_E_ED_CALCLEN
    JP EDITOR_WRAP_CALC_LEN
    ASSERT $ == B4_E_ED_SPANS
    JP V2_KW_DETECT_SPANS
    ASSERT $ == B4_E_REFUSE
    JP B4_REFUSE                      ; P4.5
    ASSERT $ == B4_E_ED_ROW
    JP B4_ED_ROW                      ; P4.7a
    ASSERT $ == B4_E_ED_LEAVE
    JP B4_ED_LEAVE                    ; P4.7a
    ASSERT $ <= $4000
    DS $4000 - $, $FF
    SAVEBIN "bank.bin", $2000, $2000
