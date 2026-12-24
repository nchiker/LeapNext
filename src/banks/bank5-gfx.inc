; LeapNext P3.5: bank 5's graphics statements (docs/parts/P3.5.md): CIRCLE FILL BLOCK FRAME INVERT CPLOT COPY. Included by bank5-modes.asm (macros SELR, IDLE; ln_text.inc; the crossbank names).
; P13.D: the drawing is the SCLD 2 chip's own commands. BLOCK FRAME INVERT CPLOT are one command 4 each (parameter 15: the operation, outline, the colour rule); the chip clips, keeps windows and the cells' records.
; Rules kept: registers by constant only; a not-busy poll before every command and parameter group (R8); no hold (P3.6: $45 = 0, the watch is off); no error exit.

; A = the attribute, B = OVER -> PX_ATT, PX_OV (0 or 1). Destroys AF.
B5_IN:
    ld (PX_ATT),a
    ld a,b
    or a
    jr z,.o
    ld a,1
.o: ld (PX_OV),a
    ret

; ---- command 4 ---------------------------------------------------------------------------------------------------------------------------------------------------------------------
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

; Command 4 with the box S5_BX, S5_BY, S5_BW, S5_BH (parameters 0-7) and parameter 15 = A (1: the paper). Polls first. Destroys AF, B, HL.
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
    DS 2, $FF   ; pad (never executed: the routine above ends in ret): no instruction starts at a fetch-watched address ($25C8, $25D4, $263E, $2AAD, $2AB0; t1:p33-banks-watched). P13.D: retuned (2; was 8). Retune when code above moves.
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

; S5_A0..A3 (x0,y0,x1,y1, signed 16-bit; after B5_LEAPXY in the narrow modes) -> S5_X0.. ordered and cut to the screen, S5_FL bits 0-3 = top, bottom, left, right edge on the screen.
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
    ld (S5_FL),a
    or a
    ret
.none:
    pop af
    scf
    ret


; ---- BLOCK, FRAME, INVERT, CPLOT -----------------------------------------------------------------------------------------------------------------------------------------------
; The words. A = the print attribute, B = OVER (INVERT passes 1). S5_OP = the word's part of parameter 15: 0 the box (BLOCK, CPLOT), 16 the outline (FRAME), 8 FLIP (INVERT).
B5_BLOCK:
    call B5_IN
    xor a
    jr B5_BOXWORD
B5_FRAME:
    call B5_IN
    ld a,16
    jr B5_BOXWORD
B5_INVERT:
    call B5_IN
    ld a,8
B5_BOXWORD:
    ld (S5_OP),a
    call PX_LIMITS
    ld a,(TXT_MODE)
    cp 3
    jr nc,.w
    ld b,2
    call B5_LEAPXY
.w: call B5_NORM
    ret c                                   ; nothing on the screen
    jr B5_DRAW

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
    ld (S5_OP),a
    call B5_NORM
    ret c
    ; fall into B5_DRAW

; The box S5_X0.. (B5_NORM done) by command 4. FRAME sends the box uncut, held to one dot outside the screen: a side B5_NORM cut goes one out again, so the chip draws no false edge.
B5_DRAW:
    ld a,(S5_OP)
    cp 16
    jr nz,.cut
    ld a,(S5_FL)                            ; bits 0-3: the top, bottom, left, right side is on the screen
    ld c,a
    ld hl,(S5_Y0)
    bit 0,c
    jr nz,.t
    dec hl
    ld (S5_Y0),hl
.t: ld hl,(S5_Y1)
    bit 1,c
    jr nz,.b
    inc hl
    ld (S5_Y1),hl
.b: ld hl,(S5_X0)
    bit 2,c
    jr nz,.l
    dec hl
    ld (S5_X0),hl
.l: ld hl,(S5_X1)
    bit 3,c
    jr nz,.cut
    inc hl
    ld (S5_X1),hl
.cut:
    ld hl,(S5_X0)
    ld (S5_BX),hl
    ld hl,(S5_Y0)
    ld (S5_BY),hl
    call B5_BW
    call B5_BH
    ld a,(TXT_X)
    or a
    jr nz,.wide
    call PX_INK                             ; the colour rule (modes 1-2, colours 0-7): the window record's bytes 6-8 take the print attribute's ink and paper
    ld a,(S5_OP)
    and $F7                                 ; INVERT here is OVER (PX_OV = 1), not FLIP
    or 2
    jr .over
.wide:
    call B5_WCOL
    ld a,(S5_OP)
    bit 3,a
    jp nz,B5_BOX4A                          ; FLIP (INVERT, modes 3-6; modes 1-2 with a colour above 7 or a loaded picture) takes no OVER and no colours
.over:
    ld c,a
    ld a,(PX_OV)
    add a,a
    add a,a
    or c
    jp B5_BOX4A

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
    DS 45, $FF  ; pad, P13.D stage 3 (2 -> 45), as above (the loop above ends in jr .loop)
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
; the chip cuts what falls outside, and in a whole-cell copy (modes 1-2, everything a multiple of 8) moves the cell records too.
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
.from:
    ld a,c
    ld (S5_FL),a                            ; (a box statement's scratch: free here)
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
    or a                                    ; carry clear: copied
    ret

; ---- FILL ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------
; P13.D stage 1 (docs/parts/P13.D_drawing.md 3): the chip's command 12. Parameters 0-3 the seed, 15: 2 = the colour rule (TXT_X = 0), 32 = by colour number (modes 3-6), 0 = neither (modes 1-2
; with the wide look). While the FILL runs (status bit 7) only the command register $52 is touched, and this routine has one exit, after a poll saw bit 7 clear. BREAK: command 0 once (cells already
; painted stay, in whole cells; before painting nothing changes). Modes 1-2: the attribute copy is then brought up to date over the whole screen (temporary: P13.D stage 2b removes its readers).
B5_FILL:
    ld b,0                                  ; FILL ignores OVER
    call B5_IN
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
    IDLE
    ld a,(TXT_X)
    or a
    jr nz,.wide
    call PX_INK
    ld a,2
    jr .value
.wide:
    call B5_WCOL
    ld a,(TXT_MODE)
    cp 3
    ld a,0
    jr c,.value
    ld a,32
.value:
    push af
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    ld hl,S5_A0
    ld b,4
.seed:
    ld a,(hl)
    out (CH_DAT),a
    inc hl
    djnz .seed
    SELR CR_PIDX
    ld a,15
    out (CH_DAT),a
    SELR CR_PDAT
    pop af
    out (CH_DAT),a
    SELR CR_CMD                             ; stays selected: an interrupt that writes $27 puts it back
    ld a,12
    out (CH_DAT),a
.busy:
    in a,(CH_DAT)
    rlca
    jr nc,.done
    ld a,(VM_HALTED)
    or a
    jr z,.busy
    xor a
    out (CH_DAT),a                          ; command 0: stop
.stop:
    in a,(CH_DAT)
    rlca
    jr c,.stop
.done:
    SELR CR_PIDX                            ; parameter 15 := 0 (every command that reads it writes it first; a value left behind would only meet a program's own REG command)
    ld a,15
    out (CH_DAT),a
    SELR CR_PDAT
    xor a
    out (CH_DAT),a
.out:                                       ; t4:p35-sel-isr, t4:p13d-fill-isr: the end of FILL's own instructions
    ret
