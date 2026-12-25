; LeapNext P3.5: the pixel primitives of P3.4 (PX_LIMITS .. PX_PLOT), ONE source assembled into both bank 4 and bank 5 (plan review M2: a bank cannot call another bank, and a second hand copy would drift). P13.D stage 4: bank 5 takes only the limits, the fit, the colours and the rule.
; The including bank defines, before the INCLUDE: the macros SELR, IDLE.
; P13.D 2b: the chip applies the colour rule itself (parameter 15 bit 1), so nothing here reads or writes the attribute copy. Every command 7 and 8 writes parameter 15 first (PX_RULE).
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

    IF BANK_NUMBER == 4                     ; P13.D stage 4: bank 5's CIRCLE is command 14, so the point routines are bank 4's alone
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

    ENDIF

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
; Both are always written (modes 1-2 ignore the parameters, modes 3-6 the record). The record's paper is a point's paper under the colour rule (PX_RULE); B4_WINCOL rewrites it before every clear.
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
    out (CH_DAT),a                          ; 27 paper (a point's paper under the colour rule)
    ld a,c
    out (CH_DAT),a                          ; 28 flags
    ret

; Parameter 15 for commands 7 and 8: 2 (the colour rule: a cell that takes a new ink or paper is rewritten whole) when TXT_X = 0 (modes 1-2, INK and PAPER 0-7, no loaded picture), else 0. Destroys F.
PX_RULE:
    ld a,(TXT_X)
    cp 1
    sbc a,a
    and 2
    ret

    IF BANK_NUMBER == 4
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
    SELR CR_PIDX
    ld a,15
    out (CH_DAT),a
    SELR CR_PDAT
    call PX_RULE
    out (CH_DAT),a                          ; 15
    SELR CR_CMD
    ld a,8
    out (CH_DAT),a
    ret

; PLOT, the point at PX_X, PX_Y: the drawing colours, then command 8.
PX_DRAW:
    call PX_INK
    jp PX_POINT

; PLOT: HL = x, DE = y (signed 16-bit), A = the attribute, B = over (0: set, else XOR). B4_PLOT drops a point outside the mode's screen (the contract of the deleted GFX_PLOT_CLIPPED, CIRCLE's contract); B4_PLOTS (the statement) moves it to the nearest edge.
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
    ENDIF
