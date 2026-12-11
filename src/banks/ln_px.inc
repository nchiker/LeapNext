; LeapNext P3.5: the pixel primitives of P3.4 (PX_LIMITS .. PX_PLOT), ONE source assembled into both bank 4 and bank 5 (plan review M2: a bank cannot call another bank, and a second hand copy would drift).
; The including bank defines, before the INCLUDE: the macros SELR, IDLE, HOLD; PXL_CELLADDR (DE = the shadow attribute cell of B row, C col) and PXL_CELL (B row, C col, A attribute: ask the cell, set the shadow
; under the hold, draw the pattern again); PXL_PAD (bytes of pad before PX_SHADOWCH that keep an instruction off the fetch-watched $2AAD/$2AB0 in that bank's layout; t1:p33-banks-watched).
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

; The cell of (PX_X, PX_Y) takes the attribute PX_ATT, its pattern kept: nothing to do when the shadow already holds it (I1), else ask the cell ($81) and draw it again (PXL_CELL).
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
    call PXL_CELLADDR
    ld a,(PX_ATT)
    ld h,a
    ld a,(de)
    cp h
    ret z
    ld a,h
    jp PXL_CELL

; The chip's own rule (TXT_X set), mode 2 or 1: the shadow cell of B row, C col keeps its paper and takes the ink bits and the flags of the drawing (I1: the shadow equals the chip's cell record's
; stock-layout form). Modes 3-6 keep no shadow. Destroys AF, DE, HL.
PX_SHADOWRC:
    ld a,(TXT_MODE)
    cp 3
    ret nc
    ld a,(PX_OV)
    or a
    jr nz,PX_SHADOWCH                       ; OVER: the chip decides whether the pixel ends set, so the record is read back
    call PXL_CELLADDR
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

    DS PXL_PAD,$FF                            ; keeps no instruction start at the fetch-watched $2AAD/$2AB0 (t1:p33-banks-watched); drop it when code moves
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
    call PXL_CELLADDR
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
