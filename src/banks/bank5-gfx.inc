; LeapNext P3.5: bank 5's graphics statements (docs/parts/P3.5.md): CIRCLE FILL BLOCK FRAME INVERT CPLOT COPY. Included by bank5-modes.asm (macros SELR, IDLE; ln_text.inc; the crossbank names).
; Two paths, as P3.4: the narrow path (TXT_X = 0, the 3-bit attribute) keeps Leap's attribute clash cell by cell (ask $81, new pattern, shadow attribute (the attribute copy), TXT_CELL_B); the wide path
; (TXT_X set: modes 3-6, or INK/PAPER above 7) uses the chip's own rules: command 4 boxes in the 8-bit ink, command 10 with the OVER flag for XOR, and (modes 1-2) a shadow refresh by $81 (I1).
; Rules kept: registers by constant only; a not-busy poll before every command and parameter group (R8); no hold (P3.6: $45 = 0, the watch is off); no error exit.

B5_XL:  DB $FF,$7F,$3F,$1F,$0F,$07,$03,$01            ; $FF >> k: the bits of a byte from pixel k to its right edge
B5_XH:  DB $80,$C0,$E0,$F0,$F8,$FC,$FE,$FF            ; the bits from the left edge to pixel k
B5_XB:  DB $80,$40,$20,$10,$08,$04,$02,$01            ; the bit of pixel k

; A = the attribute, B = OVER -> PX_ATT, PX_OV (0 or 1). Destroys AF.
B5_IN:
    ld (PX_ATT),a
    ld a,b
    or a
    jr z,.o
    ld a,1
.o: ld (PX_OV),a
    ret

; ---- cell primitives -------------------------------------------------------------------------------------------------------------------------------------------------------------------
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

; B row, C col: question $81 -> S5_BUF (8 pattern bytes, ink, paper, flags). Keeps BC. Destroys AF, HL.
B5_ASK:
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
    out (CH_DAT),a
    IDLE
    SELR CR_AIDX
    xor a
    out (CH_DAT),a
    SELR CR_ADAT
    ld hl,S5_BUF
    ld bc,$0B00+CH_DAT
    inir
    pop bc
    ret

; B row, C col, HL = 8 pattern bytes, A = the attribute: the shadow cell takes A (the attribute copy), then the pattern is drawn in the shadow's attribute (TXT_CELL_B). Modes 1-2. Destroys AF, DE, HL.
B5_PUT:
    ld (TXT_ATTR),a
    push hl
    push bc
    call PXL_CELLADDR
    ld a,(TXT_ATTR)
    ld (de),a
    pop bc
    pop hl
    xor a                                   ; Z: plain
    jp TXT_CELL_B

; B row, C col, A = the attribute: ask the cell, set the shadow, draw its pattern again in that attribute (B4_CELL's contract; the primitives' PXL_CELL).
PXL_CELL:
    ld (TXT_ATTR),a
    call B5_ASK
    ld hl,S5_BUF
    ld a,(TXT_ATTR)
    jr B5_PUT

; B row, C col (modes 1-2): the shadow cell = the chip's record of the cell, in the stock layout (ink&7, paper&7, BRIGHT, FLASH) (I1). Destroys AF, DE, HL.
B5_SYNCALL:
    call B5_ASK
    ld a,(S5_BUF+8)
    and 7
    ld l,a
    ld a,(S5_BUF+9)
    and 7
    rlca
    rlca
    rlca
    or l
    ld l,a
    ld a,(S5_BUF+10)
    and $0C
    rlca
    rlca
    rlca
    rlca
    or l
    ld l,a
    call PXL_CELLADDR
    ld a,l
    ld (de),a
    ret

; Command 10: HL = 8 pattern bytes, B row, C col, E ink, D paper, A flags (bit 1 OVER, 2 BRIGHT, 3 FLASH). Polls first. Keeps BC. Destroys AF, HL.
B5_CMD10:
    ex af,af'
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
    ex af,af'
    out (CH_DAT),a                          ; 28 flags
    SELR CR_CMD
    ld a,10
    out (CH_DAT),a
    ret

; The colours of command 4 (the clear colours: window record bytes 6-8 in modes 1-2, parameters 29-31 in modes 3-6; both written, as B4_WINCOLW): ink = PX_INKV (TXT_INK8, or TXT_PAPER8 for
; INVERSE), paper = the other one, flags from the attribute (BRIGHT, FLASH). Plan review H1: command 4 does not use the temporary ink (parameter 26). Destroys AF, CDE.
B5_WCOL:
    call PX_INKV
    ld e,a
    ld a,(TXT_PAPER8)
    ld d,a
    ld a,(LN_INVERSE)
    or a
    jr z,.p
    ld a,(TXT_INK8)
    ld d,a
.p: ld a,(PX_ATT)
    rrca
    rrca
    rrca
    rrca
    and $0C
    ld c,a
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

; Command 4 with the box S5_BX, S5_BY, S5_BW, S5_BH (parameters 0-7), parameter 15 = 0 (ink). Polls first. Destroys AF, B, HL.
B5_BOX4:
    xor a
; The same with parameter 15 = A (1: the paper).
B5_BOX4A:
    push af
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    ld hl,S5_BX
    ld b,8
.l: ld a,(hl)
    out (CH_DAT),a
    inc hl
    djnz .l
    SELR CR_PIDX
    ld a,15
    out (CH_DAT),a
    SELR CR_PDAT
    pop af
    out (CH_DAT),a
    SELR CR_CMD
    ld a,4
    out (CH_DAT),a
    ret

; Modes 1-2 (I1) after a wide command 4: every cell the box S5_BX.. touches takes the chip's record. Destroys everything.
B5_SYNCBOX:
    ld a,(TXT_MODE)
    cp 3
    ret nc
    ld hl,(S5_BY)
    srl h
    rr l
    srl h
    rr l
    srl h
    rr l
    ld a,l
    ld (S5_R),a
    ld hl,(S5_BY)
    ld de,(S5_BH)
    add hl,de
    dec hl
    srl h
    rr l
    srl h
    rr l
    srl h
    rr l
    ld a,l
    ld (S5_R1),a
    ld hl,(S5_BX)
    srl h
    rr l
    srl h
    rr l
    srl h
    rr l
    ld a,l
    ld (S5_C0),a
    ld hl,(S5_BX)
    ld de,(S5_BW)
    add hl,de
    dec hl
    srl h
    rr l
    srl h
    rr l
    srl h
    rr l
    ld a,l
    ld (S5_C1),a
.row:
    ld a,(S5_C0)
    ld (S5_C),a
.col:
    ld a,(S5_R)
    ld b,a
    ld a,(S5_C)
    ld c,a
    call B5_SYNCALL
    ld a,(S5_C1)
    ld hl,S5_C
    cp (hl)
    jr z,.nr
    inc (hl)
    jr .col
.nr:
    ld a,(S5_R1)
    ld hl,S5_R
    cp (hl)
    ret z
    inc (hl)
    jr .row

; ---- coordinates --------------------------------------------------------------------------------------------------------------------------------------------------------------------------
; Narrow modes (Leap's rule): B pairs of values from S5_A0: x = its low byte, y = its low byte with 192-255 giving 191; the high bytes become 0. Destroys AF, B, HL.
B5_LEAPXY:
    ld hl,S5_A0
.p: inc hl
    ld (hl),0
    inc hl
    ld a,(hl)
    cp 192
    jr c,.k
    ld a,191
    ld (hl),a
.k: inc hl
    ld (hl),0
    inc hl
    djnz .p
    ret

; HL, DE (signed 16-bit) -> HL the smaller, DE the larger. Destroys AF, B.
B5_SORT:
    ld a,h
    xor $80
    ld b,a
    ld a,d
    xor $80
    cp b
    jr c,.sw
    jr nz,.ok
    ld a,e
    cp l
    jr nc,.ok
.sw:
    ex de,hl
.ok:
    ret

; One axis of a box: HL = the pair's address (lo at HL, hi at HL+4: S5_X0/S5_X1, S5_Y0/S5_Y1), BC = the largest coordinate. Out: carry set = nothing of it is on the screen. Else both ends are cut to 0..BC and A has bit 0
; set if the low end was on the screen, bit 1 if the high end was. Destroys DE, HL.
    DS 8, $FF   ; pad (never executed: the routine above ends in ret): no instruction starts at a fetch-watched address ($25C8, $25D4, $263E, $2AAD, $2AB0; t1:p33-banks-watched). P3.6: retuned for the removed holds (8; was 23). Retune when code above moves.
B5_AXIS:
    push hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    inc hl
    inc hl
    ld a,(hl)
    inc hl
    ld h,(hl)
    ld l,a                                  ; HL = hi, DE = lo
    bit 7,h
    jr nz,.none                             ; hi < 0
    push hl
    bit 7,d
    jr nz,.lo_neg
    ld h,d
    ld l,e
    or a
    sbc hl,bc
    jr z,.lo_in
    jr c,.lo_in
    pop hl
    jr .none                                ; lo > the largest
.lo_in:
    pop hl
    ld a,1
    jr .hi
.lo_neg:
    pop hl
    ld de,0
    xor a
.hi:
    push af
    push hl
    or a
    sbc hl,bc
    pop hl
    jr z,.hi_in
    jr c,.hi_in
    ld h,b
    ld l,c
    pop af
    jr .store
.hi_in:
    pop af
    or 2
.store:
    ex (sp),hl                              ; HL = the pair's address, the clipped hi on the stack
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    inc hl
    inc hl
    pop de
    ld (hl),e
    inc hl
    ld (hl),d
    or a
    ret
.none:
    pop hl
    scf
    ret

; S5_A0..A3 (x0,y0,x1,y1, signed 16-bit; after B5_LEAPXY in the narrow modes) -> S5_X0.. ordered and cut to the screen, S5_FL bits 0-3 = top, bottom, left, right edge on the screen (bit 7 kept).
; PX_LIMITS has run. Out: carry set = nothing on the screen. Destroys everything.
B5_NORM:
    ld hl,(S5_A0)
    ld de,(S5_A0+4)
    call B5_SORT
    ld (S5_X0),hl
    ld (S5_X1),de
    ld hl,(S5_A0+2)
    ld de,(S5_A0+6)
    call B5_SORT
    ld (S5_Y0),hl
    ld (S5_Y1),de
    ld hl,S5_X0
    ld bc,(PX_XMAX)
    call B5_AXIS
    ret c
    rlca
    rlca                                    ; low end -> bit 2 (left), high end -> bit 3 (right)
    push af
    ld hl,S5_Y0
    ld bc,(PX_YMAX)
    call B5_AXIS
    jr c,.none
    ld c,a                                  ; bits 0-1 = top, bottom
    pop af
    or c
    ld c,a
    ld a,(S5_FL)
    and $80
    or c
    ld (S5_FL),a
    or a
    ret
.none:
    pop af
    scf
    ret


; ---- BLOCK, FRAME, INVERT, CPLOT -----------------------------------------------------------------------------------------------------------------------------------------------
; The cell loop. S5_X0.. = the box (cut, ordered), S5_FL its edge flags and the shape (bit 7: outline only). For every cell of the box: S5_MASK = the shape's pixels in that cell, then the path:
; narrow (TXT_X = 0): ask, OR or XOR the mask in, the shadow attribute, TXT_CELL_B; wide with OVER: command 10 with the OVER flag on the mask (chip XOR, plan review H1: parameter 27 = the cell's own paper).
    DS 4, $FF                               ; P12.7: no instruction starts at a fetch-watched address (t1:p33-banks-watched)
B5_CELLS:
    ld hl,(S5_Y0)
    call B5_CELLN
    ld (S5_R0),a
    ld hl,(S5_Y1)
    call B5_CELLN
    ld (S5_R1),a
    ld hl,(S5_X0)
    call B5_CELLN
    ld (S5_C0),a
    ld hl,(S5_X1)
    call B5_CELLN
    ld (S5_C1),a
    ld a,(S5_R0)
    ld (S5_R),a
.row:
    ld a,(S5_C0)
    ld (S5_C),a
.col:
    call B5_INNER
    jr nc,.edge
    ld a,(S5_FL)
    and $80
    jr z,.full
    ld a,(S5_C1)                            ; outline: nothing inside, go on at the right edge
    ld (S5_C),a
    jr .col
.full:
    ld a,(TXT_X)
    ld hl,PX_OV
    or (hl)
    jr nz,.ones
    ld a,(S5_R)
    ld b,a
    ld a,(S5_C)
    ld c,a
    ld hl,B5_ONES
    ld a,(PX_ATT)
    call B5_PUT                             ; narrow, OVER 0: every pixel set, nothing to ask
    jr .next
.ones:
    ld hl,B5_ONES
    ld de,S5_MASK
    ld bc,8
    ldir
    jr .draw
.edge:
    call B5_MASK
    ld hl,S5_MASK
    xor a
    DUP 8,n
    or (hl)
    inc hl
    EDUP
    jr z,.next                              ; no pixel of the shape in this cell: the cell is not touched (Leap writes pixels only)
.draw:
    ld a,(S5_R)
    ld b,a
    ld a,(S5_C)
    ld c,a
    ld a,(TXT_X)
    or a
    jr nz,.wide
    call B5_NCELL
    jp .next
.wide:
    call B5_WXOR
.next:
    ld a,(S5_C1)
    ld hl,S5_C
    cp (hl)
    jr z,.nr
    inc (hl)
    jp .col
.nr:
    ld a,(S5_R1)
    ld hl,S5_R
    cp (hl)
    ret z
    inc (hl)
    jp .row

; carry = the cell (S5_R, S5_C) lies strictly inside the box's cell rectangle, so the box covers all of it. Destroys AF, HL.
    DS 6, $FF                               ; P12.7: no instruction starts at a fetch-watched address (t1:p33-banks-watched)
B5_INNER:
    ld hl,S5_C
    ld a,(S5_C0)
    cp (hl)
    ret nc
    ld a,(S5_C1)
    ld l,(hl)
    cp l
    jr z,.no
    ld hl,S5_R
    ld a,(S5_R0)
    cp (hl)
    ret nc
    ld a,(hl)
    ld hl,S5_R1
    cp (hl)
    ret
.no:
    or a
    ret
B5_ONES: DS 8,$FF

; HL >> 3 -> A (a pixel coordinate to its cell row or column). Destroys HL.
B5_CELLN:
    srl h
    rr l
    srl h
    rr l
    srl h
    rr l
    ld a,l
    ret

; S5_MASK (8 bytes) = the shape's pixels in the cell (S5_R, S5_C). Destroys everything.
B5_MASK:
    ld a,(S5_C0)
    ld b,a
    ld a,(S5_C)
    cp b
    ld a,0
    jr nz,.l
    ld a,(S5_X0)
    and 7
.l: ld e,a
    ld d,0
    ld hl,B5_XL
    add hl,de
    ld b,(hl)                               ; B = the bits from the box's left edge on
    ld a,(S5_C1)
    ld c,a
    ld a,(S5_C)
    cp c
    ld a,7
    jr nz,.h
    ld a,(S5_X1)
    and 7
.h: ld e,a
    ld hl,B5_XH
    add hl,de
    ld a,(hl)
    and b
    ld (S5_XM),a                            ; the box's pixels of a scanline in this cell
    ; edge bits (FRAME): the left and right edge columns, if on the screen and in this cell
    ld c,0
    ld a,(S5_FL)
    bit 2,a
    jr z,.nl
    ld a,(S5_C0)
    ld b,a
    ld a,(S5_C)
    cp b
    jr nz,.nl
    ld a,(S5_X0)
    and 7
    ld e,a
    ld hl,B5_XB
    add hl,de
    ld c,(hl)
.nl:
    ld a,(S5_FL)
    bit 3,a
    jr z,.nr
    ld a,(S5_C1)
    ld b,a
    ld a,(S5_C)
    cp b
    jr nz,.nr
    ld a,(S5_X1)
    and 7
    ld e,a
    ld hl,B5_XB
    add hl,de
    ld a,(hl)
    or c
    ld c,a
.nr:
    ld a,c
    ld (S5_EB),a
    ; the scanlines of this cell row: first (YL), last (YH), the top edge row (TR) and the bottom edge row (BR) of the box in it (8 = none)
    ld a,(S5_R0)
    ld b,a
    ld a,(S5_R)
    cp b
    ld d,0                                  ; D = YL
    ld e,8                                  ; E = TR
    jr nz,.r1
    ld a,(S5_Y0)
    and 7
    ld d,a
    ld a,(S5_FL)
    bit 0,a
    jr z,.r1
    ld e,d
.r1:
    ld a,(S5_R1)
    ld b,a
    ld a,(S5_R)
    cp b
    ld b,7                                  ; B = YH
    ld c,8                                  ; C = BR
    jr nz,.r2
    ld a,(S5_Y1)
    and 7
    ld b,a
    ld a,(S5_FL)
    bit 1,a
    jr z,.r2
    ld c,b
.r2:
    ld a,d
    ld (S5_YL),a
    ld a,b
    ld (S5_YH),a
    ld a,e
    ld (S5_TR),a
    ld a,c
    ld (S5_BR),a
    ld hl,S5_MASK
    xor a
    ld (S5_K),a
.sl:
    ld a,(S5_K)
    ld c,a
    ld a,(S5_YL)
    ld b,a
    ld a,c
    cp b
    jr c,.zero                              ; above the box
    ld a,(S5_YH)
    cp c
    jr c,.zero                              ; below it
    ld a,(S5_FL)
    and $80
    ld a,(S5_XM)
    jr z,.put                               ; BLOCK: the whole span
    ld a,(S5_TR)
    cp c
    ld a,(S5_XM)
    jr z,.put                               ; the top or bottom edge row of an outline: the whole span
    ld a,(S5_BR)
    cp c
    ld a,(S5_XM)
    jr z,.put
    ld a,(S5_EB)                            ; between: the edge columns only
    jr .put
.zero:
    xor a
.put:
    ld (hl),a
    inc hl
    ld a,c
    inc a
    ld (S5_K),a
    cp 8
    jr c,.sl
    ret

; The narrow cell: B row, C col, S5_MASK, PX_ATT, PX_OV. Ask the pattern, OR (OVER 0) or XOR (OVER 1) the mask in, the shadow takes the print attribute (Leap's clash: every touched cell does), redraw.
; Destroys everything.
B5_NCELL:
    call B5_ASK
    push bc
    ld hl,S5_BUF
    ld de,S5_MASK
    ld a,(PX_OV)
    ld c,a
    ld b,8
.l: ld a,(de)
    bit 0,c
    jr nz,.x
    or (hl)
    jr .s
.x: xor (hl)
.s: ld (hl),a
    inc hl
    inc de
    djnz .l
    pop bc
    ld hl,S5_BUF
    ld a,(PX_ATT)
    jp B5_PUT

; The wide XOR cell (plan review H1): B row, C col, S5_MASK. Command 10 with the OVER flag: the chip turns each mask pixel over (the cell's own paper is parameter 27, so the record keeps it and
; two INVERTs give the picture back on a two-colour cell); the flags never carry INVERSE (the ink is swapped by PX_INKV). Modes 1-2: the shadow follows (I1). Destroys everything.
B5_WXOR:
    call B5_ASK
    call PX_INKV
    ld e,a
    ld a,(S5_BUF+9)
    ld d,a
    ld a,(PX_ATT)
    rrca
    rrca
    rrca
    rrca
    and $0C
    or 2
    ld hl,S5_MASK
    call B5_CMD10
    ld a,(TXT_MODE)
    cp 3
    ret nc
    jp B5_SYNCALL

; The words. A = the print attribute, B = OVER (INVERT passes 1).
B5_BLOCK:
    call B5_IN
    xor a
    jr B5_BOXWORD
B5_FRAME:
    call B5_IN
    ld a,$80
    jr B5_BOXWORD
B5_INVERT:
    call B5_IN
    xor a
B5_BOXWORD:
    ld (S5_FL),a
    call PX_LIMITS
    ld a,(TXT_MODE)
    cp 3
    jr nc,.w
    ld b,2
    call B5_LEAPXY
.w: call B5_NORM
    ret c                                   ; nothing on the screen
    jp B5_DRAW

; CPLOT x,y: a 4x4 block of the grid (columns * 2) x (rows * 2): 64 x 48 in the 256 x 192 modes (Leap's), the box of BLOCK, in the print OVER.
B5_CPLOT:
    call B5_IN
    call PX_LIMITS
    ld a,(TXT_MODE)
    cp 3
    jr nc,.w
    xor a
    ld (S5_A0+1),a                          ; Leap: the low byte
    ld (S5_A0+3),a
.w: ld a,(TXT_COLS)
    add a,a
    dec a
    ld c,a
    ld b,0                                  ; BC = the largest grid column
    ld hl,(S5_A0)
    call PX_FIT
    add hl,hl
    add hl,hl
    ld (S5_A0),hl                           ; the block's x
    ld de,3
    add hl,de
    ld (S5_A0+4),hl
    ld a,(TXT_ROWS)
    add a,a
    dec a
    ld c,a
    ld hl,(S5_A0+2)
    call PX_FIT
    add hl,hl
    add hl,hl
    ld (S5_A0+2),hl
    ld de,3
    add hl,de
    ld (S5_A0+6),hl
    xor a
    ld (S5_FL),a
    call B5_NORM
    ret c
    jp B5_DRAW

; The box S5_X0.. is drawn (B5_NORM done). Narrow path, or wide XOR: the cell loop. Wide with OVER 0: command 4 (BLOCK and CPLOT: the box; FRAME: up to four boxes).
B5_DRAW:
    ld a,(TXT_X)
    or a
    jp z,B5_CELLS
    ld a,(PX_OV)
    or a
    jp nz,B5_CELLS
    call B5_WCOL
    ld a,(S5_FL)
    bit 7,a
    jr nz,B5_FRAME4
    ld hl,(S5_X0)                           ; one box
    ld (S5_BX),hl
    ld hl,(S5_Y0)
    ld (S5_BY),hl
    call B5_BW
    call B5_BH
    call B5_BOX4
    jp B5_SYNCBOX

; width = x1 - x0 + 1, height = y1 - y0 + 1
B5_BW:
    ld hl,(S5_X1)
    ld de,(S5_X0)
    or a
    sbc hl,de
    inc hl
    ld (S5_BW),hl
    ret
B5_BH:
    ld hl,(S5_Y1)
    ld de,(S5_Y0)
    or a
    sbc hl,de
    inc hl
    ld (S5_BH),hl
    ret

; FRAME with command 4: the top row (bit 0), the bottom row (bit 1, not when it is the top row), then the left column (bit 2) and the right column (bit 3, not when it is the left one) between them.
B5_FRAME4:
    ld a,(S5_FL)
    bit 0,a
    jr z,.nt
    ld hl,(S5_Y0)
    call B5_ROW1
.nt:
    xor a
    ld (S5_XM),a                            ; 1 = the bottom row was drawn
    ld a,(S5_FL)
    bit 1,a
    jr z,.nb
    bit 0,a
    jr z,.bd
    ld hl,(S5_Y0)
    ld de,(S5_Y1)
    or a
    sbc hl,de
    jr z,.nb                                ; the same row as the top
.bd:
    ld a,1
    ld (S5_XM),a
    ld hl,(S5_Y1)
    call B5_ROW1
.nb:
    ld hl,(S5_Y0)                           ; the columns: from y0 (+1 if the top row was drawn) to y1 (-1 if the bottom row was)
    ld a,(S5_FL)
    bit 0,a
    jr z,.c1
    inc hl
.c1:
    ld (S5_BY),hl
    ld hl,(S5_Y1)
    ld a,(S5_XM)
    or a
    jr z,.c2
    dec hl
.c2:
    ld de,(S5_BY)
    or a
    sbc hl,de
    ret c                                   ; no rows between
    inc hl
    ld (S5_BH),hl
    ld hl,1
    ld (S5_BW),hl
    ld a,(S5_FL)
    bit 2,a
    jr z,.nl
    ld hl,(S5_X0)
    ld (S5_BX),hl
    call B5_BOX4
    call B5_SYNCBOX
.nl:
    ld a,(S5_FL)
    bit 3,a
    ret z
    bit 2,a
    jr z,.rd
    ld hl,(S5_X0)
    ld de,(S5_X1)
    or a
    sbc hl,de
    ret z                                   ; the same column
.rd:
    ld hl,(S5_X1)
    ld (S5_BX),hl
    call B5_BOX4
    jp B5_SYNCBOX

; A row of the frame: HL = y, the box x0 .. x1, one high.
B5_ROW1:
    ld (S5_BY),hl
    ld hl,(S5_X0)
    ld (S5_BX),hl
    call B5_BW
    ld hl,1
    ld (S5_BH),hl
    call B5_BOX4
    jp B5_SYNCBOX


; ---- CIRCLE --------------------------------------------------------------------------------------------------------------------------------------------------------------------------
; Leap's midpoint loop (ext_v2_shapes_module.asm): d = 1 - r, the four poles, then x up, d < 0: d += 2x + 1, else y down, d += 2(x - y) + 1; stop when y < x; the eight points (four when x = y), each clipped.
; Narrow modes: the centre and radius are the low bytes (y clamped to 191). Wide modes: signed 16-bit, the centre kept to -2048 .. 2559 / 2431 and r to 0 .. 2047, which cannot change the part on the screen.
; The points are drawn here (PX_PLOT with the clip), never by a far call each. The loop's x, y, d live in the FILL cells (F5_XL, F5_Y, F5_XR): the two words never run together.
C5_X EQU F5_XL
C5_Y EQU F5_Y
C5_D EQU F5_XR
    MACRO NEGHL
    xor a
    sub l
    ld l,a
    sbc a,a
    sub h
    ld h,a
    ENDM
    MACRO NEGDE
    xor a
    sub e
    ld e,a
    sbc a,a
    sub d
    ld d,a
    ENDM
B5_CIRCLE:
    call B5_IN
    call PX_LIMITS
    ld a,(TXT_MODE)
    cp 3
    jr nc,.wide
    ld b,1
    call B5_LEAPXY
    xor a
    ld (S5_A0+5),a                          ; r: the low byte
    jr .go
.wide:
    ld hl,(S5_A0)
    ld de,-2048
    call B5_CLAMPS
    ld de,2559
    call B5_CLAMPH
    ld (S5_A0),hl
    ld hl,(S5_A0+2)
    ld de,-2048
    call B5_CLAMPS
    ld de,2431
    call B5_CLAMPH
    ld (S5_A0+2),hl
    ld hl,(S5_A0+4)
    bit 7,h
    jr z,.rp
    ld hl,0
.rp:
    ld de,2047
    call B5_CLAMPH
    ld (S5_A0+4),hl
.go:
    ld hl,(S5_A0+4)
    ld (C5_Y),hl                            ; y starts at r, x at 0
    ld de,0
    ld (C5_X),de
    ld a,h
    or l
    jr nz,.nz
    ld hl,0
    jp B5_CPT                               ; r = 0: the centre only (DE = 0)
.nz:
    ex de,hl                                ; DE = r, HL = 0
    ld hl,1
    or a
    sbc hl,de
    ld (C5_D),hl                            ; d = 1 - r
    ld hl,0
    ld de,(C5_Y)
    call B5_CPT                             ; (0, +r)
    ld hl,(C5_Y)
    ld de,0
    call B5_CPT                             ; (+r, 0)
    ld hl,(C5_Y)
    NEGHL
    ld de,0
    call B5_CPT                             ; (-r, 0)
    ld hl,0
    ld de,(C5_Y)
    NEGDE
    call B5_CPT                             ; (0, -r)
.loop:
    ld hl,(C5_X)
    inc hl
    ld (C5_X),hl
    ld hl,(C5_D)
    bit 7,h
    jr z,.dpos
    ld de,(C5_X)
    add hl,de
    add hl,de
    inc hl
    ld (C5_D),hl
    jr .step
.dpos:
    ld hl,(C5_Y)
    dec hl
    ld (C5_Y),hl
    ld de,hl
    ld hl,(C5_X)
    or a
    sbc hl,de
    add hl,hl
    inc hl
    ld de,(C5_D)
    add hl,de
    ld (C5_D),hl
.step:
    ld hl,(C5_Y)
    ld de,(C5_X)
    or a
    sbc hl,de
    ret c                                   ; y < x: done
    call B5_CGEN
    jr .loop

; the eight points of (x, y)
    DS 2, $FF   ; pad, P4.9 (1 -> 2), as above (the loop above ends in jr .loop)
B5_CGEN:
    ld hl,(C5_X)
    ld de,(C5_Y)
    call B5_CPT
    ld hl,(C5_X)
    NEGHL
    ld de,(C5_Y)
    call B5_CPT
    ld hl,(C5_X)
    ld de,(C5_Y)
    NEGDE
    call B5_CPT
    ld hl,(C5_X)
    NEGHL
    ld de,(C5_Y)
    NEGDE
    call B5_CPT
    ld hl,(C5_X)
    ld de,(C5_Y)
    or a
    sbc hl,de
    ret z                                   ; x = y: the four are all
    ld hl,(C5_Y)
    ld de,(C5_X)
    call B5_CPT
    ld hl,(C5_Y)
    ld de,(C5_X)
    NEGDE
    call B5_CPT
    ld hl,(C5_Y)
    NEGHL
    ld de,(C5_X)
    call B5_CPT
    ld hl,(C5_Y)
    NEGHL
    ld de,(C5_X)
    NEGDE
; HL = dx, DE = dy: the point (xc + dx, yc + dy), drawn with the print attribute and OVER; a point off the screen draws nothing.
B5_CPT:
    push de
    ld de,(S5_A0)
    add hl,de
    pop de
    push hl
    ld hl,(S5_A0+2)
    add hl,de
    ex de,hl
    pop hl
    ld a,(PX_OV)
    ld b,a
    ld a,(PX_ATT)
    jp B4_PLOT

; HL = max(HL, DE) and min(HL, DE), signed. Destroys AF, B, DE.
B5_CLAMPS:
    call B5_SORT
    ex de,hl
    ret
B5_CLAMPH:
    jp B5_SORT

; ---- COPY ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------
; COPY x0,y0,x1,y1 TO tx,ty: the chip's command 5. The source corners are ordered and each moved to the nearest edge (as the PLOT family); w = x1 - x0 + 1, h = y1 - y0 + 1; the destination is signed 16-bit and
; the chip cuts what falls outside. Modes 1-2: when the copy is a whole-cell one (everything a multiple of 8) the chip moves the cell records too, so every destination cell's shadow is read back (I1).
; Night fix H: B5_COPY answers carry = the picture number of COPY's seventh value is not 0 or 1 (nothing drawn). Chip parameter 14: bit 7 = take the source from picture bit 0 (HW core scld2.js copy), 0 = the drawn one.
B5_COPY:
    ld hl,(VM_IP)
    dec hl
    ld a,(hl)
    cp 127                                  ; OPC_COPY_PIC (the compiler)
    ld c,0
    jr nz,.from
    ld hl,(S5_A0+12)                        ; the picture (read before S5_X0, the same cell, is written)
    ld a,l
    and $FE
    or h
    scf
    ret nz
    ld a,l
    or $80
    ld c,a
    jr .from
.ok:                                        ; every return of the copy below comes here: carry clear
    or a
    ret
.from:
    ld a,c
    ld (S5_FL),a                            ; (a box statement's scratch: free here)
    ld hl,.ok
    push hl
    call PX_LIMITS
    ld hl,(S5_A0)
    ld de,(S5_A0+4)
    call B5_SORT
    ld bc,(PX_XMAX)
    call PX_FIT
    ld (S5_X0),hl
    ex de,hl
    call PX_FIT
    ld (S5_X1),hl
    ld hl,(S5_A0+2)
    ld de,(S5_A0+6)
    call B5_SORT
    ld bc,(PX_YMAX)
    call PX_FIT
    ld (S5_Y0),hl
    ex de,hl
    call PX_FIT
    ld (S5_Y1),hl
    call B5_BW
    call B5_BH
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,(S5_X0)
    out (CH_DAT),a
    ld a,(S5_X0+1)
    out (CH_DAT),a
    ld a,(S5_Y0)
    out (CH_DAT),a
    ld a,(S5_Y0+1)
    out (CH_DAT),a
    ld a,(S5_BW)
    out (CH_DAT),a
    ld a,(S5_BW+1)
    out (CH_DAT),a
    ld a,(S5_BH)
    out (CH_DAT),a
    ld a,(S5_BH+1)
    out (CH_DAT),a
    ld a,(S5_A0+8)
    out (CH_DAT),a
    ld a,(S5_A0+9)
    out (CH_DAT),a
    ld a,(S5_A0+10)
    out (CH_DAT),a
    ld a,(S5_A0+11)
    out (CH_DAT),a
    xor a
    out (CH_DAT),a                          ; 12-13: no key colour; 14: the source picture
    out (CH_DAT),a
    ld a,(S5_FL)
    out (CH_DAT),a
    SELR CR_CMD
    ld a,5
    out (CH_DAT),a
    ld a,(TXT_MODE)
    cp 3
    ret nc
    ld a,(S5_X0)
    ld hl,S5_Y0
    or (hl)
    ld hl,S5_BW
    or (hl)
    ld hl,S5_BH
    or (hl)
    ld hl,S5_A0+8
    or (hl)
    ld hl,S5_A0+10
    or (hl)
    and 7
    ret nz                                  ; not a whole-cell copy: the chip moved no record
    ld hl,(S5_BW)                           ; the destination box as an axis pair (lo, hi): tx .. tx + w - 1, ty .. ty + h - 1
    ld de,(S5_A0+8)
    ld (S5_X0),de
    add hl,de
    dec hl
    ld (S5_X1),hl
    ld hl,(S5_BH)
    ld de,(S5_A0+10)
    ld (S5_Y0),de
    add hl,de
    dec hl
    ld (S5_Y1),hl
    ld hl,S5_X0
    ld bc,(PX_XMAX)
    call B5_AXIS
    ret c
    ld hl,S5_Y0
    ld bc,(PX_YMAX)
    call B5_AXIS
    ret c
    ld hl,(S5_X0)
    ld (S5_BX),hl
    ld hl,(S5_Y0)
    ld (S5_BY),hl
    call B5_BW
    call B5_BH
    jp B5_SYNCBOX

; ---- FILL ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------
; Leap's span fill (ext_v2_shapes_module.asm) on a scratch copy W of the screen's pattern (one bit a pixel; question $81 per cell), kept in fixed high banks mapped over slots 2 and 3 for the statement only
; (owner decision O1; the note's section 4): slot 2 = the seed stack (bank fitted-2, 4-byte seeds, 2,048), slot 3 = the bitmap bands (banks fitted-3 .. -5, 8 KB each: 1 band narrow, 2 in modes 3-4, 3 in 5-6).
; The display watch is off ($45 = 0, P3.6), so the scratch writes into the bank mapped over slot 2 are not marked (a user OUT 47,1 can turn it on: P3.6 note, owner items); both slots return to the stock RAM ($FF) before any shadow write.
; A painted pixel is flipped in W (W == T is fillable; a painted pixel is !T): the original is asked again (S) to find them (V = (W ^ T) & ~(S ^ T)): the sweep seeds from them, the write-back draws them.
; Out: carry set = refused (fewer than 8 fitted banks; the VM raises error 64); BREAK: the painted part is written back, no carry.
F5_MAP:                                     ; A = the slot register ($12, $13), E = the bank: the slot-0 MAP_S2/MAP_S3 (P4.3, shadow-checked) after a not-busy poll (R8: a register write while the engine runs).
    push af
    IDLE
    pop af
    cp $12
    jp z,MAP_S2
    jp MAP_S3

F5_BI:                                      ; DE = x -> A = x >> 3 (0..63). Keeps DE. Destroys F.
    push de
    ld a,e
    rrca
    rrca
    rrca
    and $1F
    ld e,a
    ld a,d
    rrca
    rrca
    rrca
    and $20
    or e
    pop de
    ret

F5_ROWADDR:                                 ; HL = y -> HL = the address of that row of W in slot 3 (the band mapped). Destroys AF, B, DE.
    ld a,(TXT_COLS)
    cp 33
    jr c,.nar
    ld a,l
    rlca
    and 1
    ld d,a
    ld a,h
    add a,a
    or d
    ld d,a                                  ; D = the band (y >> 7)
    ld a,l
    and $7F
    ld l,a
    ld h,0
    ld b,6
    jr .sh
.nar:
    ld d,0
    ld b,5
.sh:
    add hl,hl
    djnz .sh
    ld a,h
    or $60
    ld h,a
    ld a,(F5_BAND)
    cp d
    ret z
    ld a,d
    ld (F5_BAND),a
    add a,LOW (MGR_STMT + 1)
    ld e,a
    ld d,HIGH MGR_STMT
    ld a,(de)
    ld e,a                                  ; the band's bank: statement cell 1 + band (P5.1)
    ld a,$13
    jp F5_MAP

F5_TEST:                                    ; DE = x (F5_RB = the row): Z = the pixel is fillable (W == T). Destroys AF, BC, HL.
    ld hl,(F5_RB)
    call F5_BI
    ld c,a
    ld b,0
    add hl,bc
    ld a,(F5_TX)
    xor (hl)
    ld c,a
    ld a,e
    and 7
    ld b,a
    ld a,$80
    jr z,.m
.l: rrca
    djnz .l
.m: and c
    ret

F5_PUSH:                                    ; DE = x, HL = y: a seed; a full stack drops it and sets OVF. Keeps DE. Destroys AF, BC, HL.
    push hl
    ld hl,(F5_SP)
    ld bc,(F5_LIM)
    or a
    sbc hl,bc
    jr c,.room
    ld a,1
    ld (F5_OVF),a
    pop hl
    ret
.room:
    ld hl,(F5_SP)
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    pop bc
    ld (hl),c
    inc hl
    ld (hl),b
    inc hl
    ld (F5_SP),hl
    ret

F5_POP:                                     ; -> DE = x, HL = y; carry set = the stack is empty. Destroys AF, BC.
    ld hl,(F5_SP)
    ld de,F5_STK
    or a
    sbc hl,de
    jr nz,.have
    scf
    ret
.have:
    ld hl,(F5_SP)
    dec hl
    ld b,(hl)
    dec hl
    ld c,(hl)
    dec hl
    ld d,(hl)
    dec hl
    ld e,(hl)
    ld (F5_SP),hl
    ld h,b
    ld l,c
    or a
    ret

F5_MARK:                                    ; B = a cell column: the cell (row base F5_IDX + B) is touched. Keeps B, HL. Destroys AF, DE.
    push hl
    ld hl,(F5_IDX)
    ld e,b
    ld d,0
    add hl,de
    ld a,l
    and 7
    push af
    srl h
    rr l
    srl h
    rr l
    srl h
    rr l
    ld de,F5_TCH
    add hl,de
    pop af
    ld e,a
    ld d,0
    push hl
    ld hl,B5_XB
    add hl,de
    ld a,(hl)
    pop hl
    or (hl)
    ld (hl),a
    pop hl
    ret

F5_IDXOF:                                   ; B row, C col -> HL = row * columns + col. Destroys AF, DE.
    ld l,b
    ld h,0
    ld a,(TXT_COLS)
    cp 33
    ld a,5
    jr c,.s
    inc a
.s: ld e,a
.l: add hl,hl
    dec e
    jr nz,.l
    ld e,c
    ld d,0
    add hl,de
    ret

F5_TOUCHED:                                 ; B row, C col -> Z = not touched. Destroys AF, DE, HL.
    call F5_IDXOF
    ld a,l
    and 7
    push af
    srl h
    rr l
    srl h
    rr l
    srl h
    rr l
    ld de,F5_TCH
    add hl,de
    pop af
    ld e,a
    ld d,0
    ld a,(hl)
    ld hl,B5_XB
    add hl,de
    and (hl)
    ret

; Paint the span F5_XL .. F5_XR of row F5_Y (F5_RB = its address): flip W, mark the cells. Destroys everything.
F5_PAINT:
    ld hl,(F5_Y)
    srl h
    rr l
    srl h
    rr l
    srl h
    rr l
    ld h,0
    ld b,5
    ld a,(TXT_COLS)
    cp 33
    jr c,.s
    inc b
.s: add hl,hl
    djnz .s
    ld (F5_IDX),hl                          ; the row's first cell index
    ld de,(F5_XL)
    call F5_BI
    ld (S5_C0),a
    ld de,(F5_XR)
    call F5_BI
    ld (S5_C1),a
    ld a,(F5_XL)
    and 7
    ld e,a
    ld d,0
    ld hl,B5_XL
    add hl,de
    ld a,(hl)
    ld (S5_XM),a                            ; the first byte's bits
    ld a,(F5_XR)
    and 7
    ld e,a
    ld hl,B5_XH
    add hl,de
    ld a,(hl)
    ld (S5_EB),a                            ; the last byte's bits
    ld a,(S5_C0)
    ld b,a
    ld e,a
    ld hl,(F5_RB)
    add hl,de
.byte:
    ld c,$FF
    ld a,(S5_C0)
    cp b
    jr nz,.nl
    ld a,(S5_XM)
    ld c,a
.nl:
    ld a,(S5_C1)
    cp b
    jr nz,.nr
    ld a,(S5_EB)
    and c
    ld c,a
.nr:
    ld a,(hl)
    xor c
    ld (hl),a
    call F5_MARK
    ld a,(S5_C1)
    cp b
    ret z
    inc b
    inc hl
    jr .byte

F5_FROW:                                    ; HL = y: a seed at the start of each run of fillable pixels of F5_XL .. F5_XR on that row.
    ld (F5_YR),hl
    call F5_ROWADDR
    ld (F5_RB),hl
    xor a
    ld (F5_PREV),a
    ld de,(F5_XL)
.x: call F5_TEST
    jr nz,.not
    ld a,(F5_PREV)
    or a
    jr nz,.next
    inc a
    ld (F5_PREV),a
    ld hl,(F5_YR)
    call F5_PUSH
    jr .next
.not:
    xor a
    ld (F5_PREV),a
.next:
    ld hl,(F5_XR)
    or a
    sbc hl,de
    ret z
    inc de
    jr .x

F5_SEED:                                    ; DE = x, HL = y: a neighbour: seed it when fillable.
    push hl
    push de
    call F5_ROWADDR
    ld (F5_RB),hl
    pop de
    call F5_TEST
    pop hl
    ret nz
    ld a,1
    ld (F5_PUSHED),a
    jp F5_PUSH

F5_NEIGH:                                   ; (F5_SX, F5_SY) is a painted pixel: seed its fillable 4-neighbours.
    ld de,(F5_SX)
    ld a,d
    or e
    jr z,.nl
    dec de
    ld hl,(F5_SY)
    call F5_SEED
.nl:
    ld de,(F5_SX)
    ld hl,(PX_XMAX)
    or a
    sbc hl,de
    jr z,.nr
    inc de
    ld hl,(F5_SY)
    call F5_SEED
.nr:
    ld hl,(F5_SY)
    ld a,h
    or l
    jr z,.nu
    dec hl
    ld de,(F5_SX)
    call F5_SEED
.nu:
    ld hl,(F5_SY)
    ld de,(PX_YMAX)
    or a
    sbc hl,de
    ret nc
    ld hl,(F5_SY)
    inc hl
    ld de,(F5_SX)
    jp F5_SEED

; B row, C col: F5_V = the painted pixels of the cell (V = (W ^ T) & ~(S ^ T), S asked again from the chip). Destroys everything.
F5_CELLV:
    push bc
    call B5_ASK
    pop bc
    push bc
    ld l,b
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    call F5_ROWADDR
    pop bc
    ld e,c
    ld d,0
    add hl,de
    ld a,(TXT_COLS)
    ld e,a
    ld a,(F5_TX)
    ld b,a
    DUP 8,n
    ld a,(hl)
    xor b
    ld c,a
    ld a,(S5_BUF+n)
    xor b
    cpl
    and c
    ld (F5_V+n),a
    add hl,de
    EDUP
    ret

; The sweep (Leap's .sweep): every painted pixel seeds its fillable neighbours, from the cursor (RR row, RC col, RSL scanline, RBIT bit). Out: A = 0 complete, 1 a seed did not fit (cursor at that pixel), 2 BREAK.
F5_SWEEP:
.cell:
    ld a,(F5_RR)
    ld b,a
    ld a,(F5_RC)
    ld c,a
    call F5_TOUCHED
    jr z,.nextcell
    ld a,(F5_RR)
    ld b,a
    ld a,(F5_RC)
    ld c,a
    call F5_CELLV
.sl:
    ld a,(F5_RSL)
    cp 8
    jr nc,.nextcell
    ld e,a
    ld d,0
    ld hl,F5_V
    add hl,de
    ld a,(hl)
    ld (S5_XM),a
.bt:
    ld a,(F5_RBIT)
    cp 8
    jr nc,.nextsl
    ld e,a
    ld d,0
    ld hl,B5_XB
    add hl,de
    ld a,(S5_XM)
    and (hl)
    jr z,.adv
    ld a,(F5_RC)
    ld l,a
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    add hl,de
    ld (F5_SX),hl
    ld a,(F5_RR)
    ld l,a
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    ld a,(F5_RSL)
    ld e,a
    ld d,0
    add hl,de
    ld (F5_SY),hl
    call F5_NEIGH
    ld a,(F5_OVF)
    or a
    jr z,.adv
    xor a
    ld (F5_OVF),a
    inc a
    ret
.adv:
    ld hl,F5_RBIT
    inc (hl)
    jr .bt
.nextsl:
    xor a
    ld (F5_RBIT),a
    ld hl,F5_RSL
    inc (hl)
    jr .sl
.nextcell:                                 ; BREAK is polled at every cell (a cell is 64 pixels; Leap polls once a pixel row of 256)
    ld a,(VM_HALTED)
    or a
    jr z,.nr
    ld a,2
    ret
.nr:
    xor a
    ld (F5_RSL),a
    ld (F5_RBIT),a
    ld hl,F5_RC
    inc (hl)
    ld a,(hl)
    ld hl,TXT_COLS
    cp (hl)
    jp c,.cell
    xor a
    ld (F5_RC),a
    ld hl,F5_RR
    inc (hl)
    ld a,(hl)
    ld hl,TXT_ROWS
    cp (hl)
    jp c,.cell
    xor a
    ret

; The snapshot: question $81 for every cell into W. Carry set = BREAK (nothing drawn yet).
F5_SNAP:
    xor a
    ld (S5_R),a
.row:
    ld a,(VM_HALTED)
    or a
    jr z,.go
    scf
    ret
.go:
    ld a,(S5_R)
    ld l,a
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    call F5_ROWADDR
    ld (F5_RB),hl
    xor a
    ld (S5_C),a
.col:
    ld a,(S5_R)
    ld b,a
    ld a,(S5_C)
    ld c,a
    call B5_ASK
    ld hl,(F5_RB)
    ld a,(S5_C)
    ld e,a
    ld d,0
    add hl,de
    ld a,(TXT_COLS)
    ld e,a
    DUP 8,n
    ld a,(S5_BUF+n)
    ld (hl),a
    add hl,de
    EDUP
    ld hl,S5_C
    inc (hl)
    ld a,(hl)
    ld hl,TXT_COLS
    cp (hl)
    jr c,.col
    ld hl,S5_R
    inc (hl)
    ld a,(hl)
    ld hl,TXT_ROWS
    cp (hl)
    jr c,.row
    or a
    ret

F5_UNMAP2:                                  ; slot 2 back to the pool's low bank (P4.3: MAP_P2, shadow-checked; the cells say stock until P4.3b) after the not-busy poll; the shadow writes follow.
    IDLE
    jp MAP_P2
F5_UNMAP3:
    IDLE
    call MAP_P3
    ld a,$FF
    ld (F5_BAND),a
    ret

; The write-back of one touched cell, B row, C col. Narrow: T = 0 the cell's W pattern drawn in the print attribute, T = 1 the cell's own pattern again in it (Leap's clash). Wide: command 4 boxes of the painted pixels.
F5_WCELL:
    ld a,(TXT_X)
    or a
    jr nz,.wide
    ld a,(F5_TX)
    or a
    jr nz,.t1
    push bc
    ld l,b
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    call F5_ROWADDR
    pop bc
    ld e,c
    ld d,0
    add hl,de
    ld a,(TXT_COLS)
    ld e,a
    DUP 8,n
    ld a,(hl)
    ld (S5_BUF+n),a
    add hl,de
    EDUP
    ld hl,S5_BUF
    ld a,(PX_ATT)
    jp B5_PUT
.t1:
    ld a,(PX_ATT)
    jp PXL_CELL
.wide:
    call F5_CELLV
    ld hl,F5_V
    xor a
    DUP 8,n
    or (hl)
    inc hl
    EDUP
    ret z
    xor a
    ld (S5_K),a
.k: ld a,(S5_K)
    cp 8
    jp nc,.fin
    ld e,a
    ld d,0
    ld hl,F5_V
    add hl,de
    ld a,(hl)
    or a
    jr nz,.have
    ld hl,S5_K
    inc (hl)
    jr .k
.have:
    ld (S5_XM),a
    ld b,1                                  ; h: the scanlines that repeat it
.eq:
    inc hl
    ld a,(S5_K)
    add a,b
    cp 8
    jr nc,.eqd
    ld a,(S5_XM)
    cp (hl)
    jr nz,.eqd
    inc b
    jr .eq
.eqd:
    ld a,b
    ld (S5_YL),a
    ld c,0
.p: ld a,c
    cp 8
    jr nc,.pd
    ld e,a
    ld d,0
    ld hl,B5_XB
    add hl,de
    ld a,(S5_XM)
    and (hl)
    jr nz,.run
    inc c
    jr .p
.run:
    ld b,c
.rl:
    inc c
    ld a,c
    cp 8
    jr nc,.re
    ld e,a
    ld hl,B5_XB
    add hl,de
    ld a,(S5_XM)
    and (hl)
    jr nz,.rl
.re:
    push bc
    ld a,(S5_C)
    ld l,a
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    ld e,b
    ld d,0
    add hl,de
    ld (S5_BX),hl
    ld a,(S5_R)
    ld l,a
    ld h,0
    add hl,hl
    add hl,hl
    add hl,hl
    ld a,(S5_K)
    ld e,a
    add hl,de
    ld (S5_BY),hl
    pop bc
    ld a,c
    sub b
    ld l,a
    ld h,0
    ld (S5_BW),hl
    ld a,(S5_YL)
    ld l,a
    ld h,0
    ld (S5_BH),hl
    push bc
    call B5_BOX4
    pop bc
    jr .p
.pd:
    ld a,(S5_K)
    ld hl,S5_YL
    add a,(hl)
    ld (S5_K),a
    jp .k
.fin:
    ld a,(TXT_MODE)
    cp 3
    ret nc
    ld a,(S5_R)
    ld b,a
    ld a,(S5_C)
    ld c,a
    jp B5_SYNCALL

F5_WRITEBACK:
    ld a,(TXT_X)
    or a
    call nz,B5_WCOL
    xor a
    ld (S5_R),a
.row:
    xor a
    ld (S5_C),a
.col:
    ld a,(S5_R)
    ld b,a
    ld a,(S5_C)
    ld c,a
    call F5_TOUCHED
    jr z,.next
    ld a,(S5_R)
    ld b,a
    ld a,(S5_C)
    ld c,a
    call F5_WCELL
.next:
    ld hl,S5_C
    inc (hl)
    ld a,(hl)
    ld hl,TXT_COLS
    cp (hl)
    jr c,.col
    ld hl,S5_R
    inc (hl)
    ld a,(hl)
    ld hl,TXT_ROWS
    cp (hl)
    jr c,.row
    ret

B5_FILL:
    ld b,0                                  ; Leap's FILL ignores OVER
    call B5_IN
    ld a,(MGR_STMT_N)
    or a
    scf
    ret z                                   ; no statement claim held (P5.1: MGR_E_FILL makes it): refused, nothing mapped
    ld d,a                                  ; and a claim smaller than the mode needs is refused too (chip modes 1-2: 2 banks, 3-4: 3, 5-6: 4)
    ld a,(TXT_MODE)
    inc a
    srl a                                   ; the count less 1
    cp d
    ccf
    ret c
    ld a,(MGR_STMT)
    ld (F5_TOP),a                           ; the stack bank
    call PX_LIMITS
    ld a,(TXT_MODE)
    cp 3
    jr nc,.cw
    ld b,1
    call B5_LEAPXY
    jr .cd
.cw:
    ld hl,(S5_A0)
    ld bc,(PX_XMAX)
    call PX_FIT
    ld (S5_A0),hl
    ld hl,(S5_A0+2)
    ld bc,(PX_YMAX)
    call PX_FIT
    ld (S5_A0+2),hl
.cd:
    xor a
    ld (F5_OVF),a
    ld (F5_DIRTY),a
    ld (F5_SCAN),a
    ld (F5_PUSHED),a
    ld a,$FF
    ld (F5_BAND),a
    ld hl,F5_TCH
    ld de,F5_TCH+1
    ld bc,383
    ld (hl),0
    ldir
    ld hl,F5_STK
    ld (F5_SP),hl
    ld hl,(F5_CAP)                          ; a test's seed limit: 1-2048 only (anything else = the whole bank), so a stray value cannot move the stack past $6000
    ld de,$6000
    ld a,h
    cp 9
    jr nc,.lim                              ; 2304 and up
    or l
    jr z,.lim
    ld a,h
    cp 8
    jr c,.capok
    ld a,l
    or a
    jr nz,.lim                              ; 2049-2303
.capok:
    add hl,hl
    add hl,hl
    ld de,F5_STK
    add hl,de
    ex de,hl
.lim:
    ld (F5_LIM),de
    ld a,(F5_TOP)
    ld e,a
    ld a,$12
    call F5_MAP                          ; slot 2: the seed stack bank
    call F5_SNAP
    jr nc,.snapped
    call F5_UNMAP2                          ; BREAK before anything was drawn
    call F5_UNMAP3
    or a
    ret
.snapped:
    ld hl,(S5_A0+2)
    call F5_ROWADDR
    ld (F5_RB),hl
    xor a
    ld (F5_TX),a
    ld de,(S5_A0)
    call F5_TEST
    ld a,0
    jr z,.t0
    ld a,$FF
.t0:
    ld (F5_TX),a                            ; T = the seed pixel's value (0 or $FF)
    ld de,(S5_A0)
    ld hl,(S5_A0+2)
    call F5_PUSH
.loop:
    ld a,(VM_HALTED)
    or a
    jp nz,.done
    call F5_POP
    jr c,.dry
    ld (F5_SX),de
    ld (F5_Y),hl
    call F5_ROWADDR
    ld (F5_RB),hl
    ld de,(F5_SX)
    call F5_TEST
    jr nz,.loop
.left:
    ld a,d
    or e
    jr z,.ldone
    dec de
    call F5_TEST
    jr z,.left
    inc de
.ldone:
    ld (F5_XL),de
    ld de,(F5_SX)
.right:
    ld hl,(PX_XMAX)
    or a
    sbc hl,de
    jr z,.rdone
    inc de
    call F5_TEST
    jr z,.right
    dec de
.rdone:
    ld (F5_XR),de
    call F5_PAINT
    ld hl,(F5_Y)
    ld a,h
    or l
    jr z,.noup
    dec hl
    call F5_FROW
.noup:
    ld hl,(F5_Y)
    ld de,(PX_YMAX)
    or a
    sbc hl,de
    jr nc,.loop
    ld hl,(F5_Y)
    inc hl
    call F5_FROW
    jr .loop
.dry:
    ld a,(F5_OVF)
    or a
    jr z,.dc
    xor a
    ld (F5_OVF),a
    inc a
    ld (F5_DIRTY),a
.dc:
    ld a,(F5_SCAN)
    or a
    jr nz,.sweep
    ld a,(F5_DIRTY)
    or a
    jr z,.done
    xor a
    ld (F5_DIRTY),a
    ld (F5_RR),a
    ld (F5_RC),a
    ld (F5_RSL),a
    ld (F5_RBIT),a
    inc a
    ld (F5_SCAN),a
.sweep:
    xor a
    ld (F5_PUSHED),a
    call F5_SWEEP
    cp 2
    jr z,.done
    cp 1
    jp z,.loop
    xor a
    ld (F5_SCAN),a
    ld a,(F5_PUSHED)
    or a
    jp nz,.loop
    jr .dc
.done:
    call F5_UNMAP2
    call F5_WRITEBACK
    call F5_UNMAP3
    or a
    ret
