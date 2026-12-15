; P5.5: EXP LN ASN ACS ATN in bank 1 (docs/parts/P5.5.md). The calculator is HOME chunk 1, so each operation is a far call to the existing VM_CALC_*_STUB (no new HOME code);
; the operands are written to CALC_STACK directly (RAM). In: CALC_STACK[0] = the argument, CALC_SP = 1, A = the fn index (34-38). Out: CALC_STACK[0] = the result. Errors: GATE_ERR
; (15 argument out of range, 67 float overflow). A zero result is five zero bytes. ASN, ACS and ATN give DEGREES (like SIN, COS, TAN).
; The model is tools/p55-model.mjs and follows this code step by step (tests/lib/p55.mjs (accuracyUnit) checks the Z80 equals it in all five bytes); tables: tools/p55-fit.mjs.
; Scratch cells are the SIN cells and CALC_SPARE_18 (SIN, COS and TAN do not run while one of these does; t1:p41-census sees the aliases).
NS_X    EQU SIN_X_RAD           ; 5: the argument / z / t
NS_V    EQU SIN_X2              ; 5: the polynomial's variable
NS_U    EQU SIN_POWER           ; 5: a saved operand
NS_F    EQU CALC_SPARE_18       ; 1: the sign / the exponent part
NS_G    EQU CALC_SPARE_18 + 1   ; 1: flags (bit 0 inverted, bit 1 offset)
NS_Y    EQU CALC_SPARE_18 + 2   ; 5: ASN's argument across the square root
NS_S    EQU CALC_SPARE_18 + 7   ; 1: ASN's sign across ACS's path

B1_NUM:                         ; A = 34 EXP, 35 LN, 36 ASN, 37 ACS, 38 ATN
    sub 34
    add a,a
    ld e,a
    ld d,0
    ld hl,.tab
    add hl,de
    ld e,(hl)
    inc hl
    ld d,(hl)
    ex de,hl
    jp (hl)
.tab: DW B1_EXP, B1_LN, B1_ASN, B1_ACS, B1_ATN

B1_MUL: CALL FARCALL
    DB $FF
    DW VM_CALC_MUL_STUB
    ret
B1_ADD: CALL FARCALL
    DB $FF
    DW VM_CALC_ADD_STUB
    ret
B1_SUB: CALL FARCALL
    DB $FF
    DW VM_CALC_SUB_STUB
    ret
B1_DIV: CALL FARCALL
    DB $FF
    DW VM_CALC_DIV_STUB
    ret

B1_BAD:                         ; error 15
    ld a,15
    jp GATE_ERR
B1_OVF:                         ; error 67
    ld a,67
    jp GATE_ERR

; B1_PUSH: HL -> 5 bytes; pushed on the calculator stack. Out: HL = source + 5. Destroys AF, BC, DE.
B1_PUSH:
    ld a,(CALC_SP)
    ld c,a
    add a,a
    add a,a
    add a,c
    add a,LOW CALC_STACK
    ld e,a
    ld d,HIGH CALC_STACK
    ld bc,5
    ldir
    ld a,(CALC_SP)
    inc a
    ld (CALC_SP),a
    ret

; B1_TOPP: HL -> the top slot. Destroys AF, C.
B1_TOPP:
    ld a,(CALC_SP)
    dec a
    ld c,a
    add a,a
    add a,a
    add a,c
    add a,LOW CALC_STACK
    ld l,a
    ld h,HIGH CALC_STACK
    ret

; B1_POPTO: the top slot copied to (DE) and popped. Destroys AF, BC, DE, HL.
B1_POPTO:
    call B1_TOPP
    ld bc,5
    ldir
    ld hl,CALC_SP
    dec (hl)
    ret

; B1_PUSHK: HL = a signed 16-bit integer; pushed in the calculator's small-integer form. Destroys AF, BC, DE, HL.
B1_PUSHK:
    ld de,NS_U
    xor a
    ld (de),a
    inc de
    ld a,h
    add a,a
    sbc a,a
    ld (de),a
    inc de
    ld a,l
    ld (de),a
    inc de
    ld a,h
    ld (de),a
    inc de
    xor a
    ld (de),a
    ld hl,NS_U
    jp B1_PUSH

; B1_NORM: CALC_STACK[0] in the small-integer form (exponent byte 0) and not zero becomes the general form.
B1_NORM:
    ld hl,CALC_STACK
    ld a,(hl)
    or a
    ret nz
    inc hl
    ld a,(hl)                   ; sign byte
    inc hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    or a
    jr z,.mag
    xor a                       ; negative: magnitude = 0 - DE
    sub e
    ld e,a
    sbc a,a
    sub d
    ld d,a
    ld a,$80
.mag:
    ld c,a                      ; C = $80 negative / 0
    ld a,d
    or e
    ret z
    ld b,16
.n:
    bit 7,d
    jr nz,.done
    sla e
    rl d
    djnz .n
.done:                          ; B = 16 - shifts
    ld a,b
    add a,128
    ld hl,CALC_STACK
    ld (hl),a                   ; exponent byte = 128 + 16 - shifts... (value = 0.1xxx * 2^bits)
    inc hl
    ld a,d
    and $7F
    or c
    ld (hl),a
    inc hl
    ld (hl),e
    inc hl
    xor a
    ld (hl),a
    inc hl
    ld (hl),a
    ret

; B1_ROUND: pops the top (a float of magnitude below 256): HL = its nearest integer. Destroys AF, BC, DE.
B1_ROUND:
    call B1_TOPP
    ld a,(CALC_SP)
    dec a
    ld (CALC_SP),a
    ld a,(hl)
    or a
    jr z,.zero
    sub 128                     ; e: |y| = 0.1xxx * 2^e
    jr c,.zero                  ; below 0.5
    ld b,a
    inc hl
    ld a,(hl)
    ld c,a                      ; sign in bit 7
    or $80
    ld d,a
    inc hl
    ld e,(hl)
    ex de,hl                    ; HL = the top 16 bits of the mantissa
    ld d,0                      ; D = the integer part
    inc b
    jr .go
.sh:
    add hl,hl
    rl d
.go:
    djnz .sh
    add hl,hl                   ; bit 15 = the half
    ld a,d
    adc a,0
    ld l,a
    ld h,0
    bit 7,c
    ret z
    xor a
    sub l
    ld l,a
    sbc a,a
    ld h,a
    ret
.zero:
    ld hl,0
    ret

; B1_POLY: HL -> coefficients (highest degree first, 5 bytes each), B = degree; the variable is in NS_V. Result on the calculator stack.
B1_POLY:
    push bc
    call B1_PUSH
    pop bc
.s:
    push bc
    push hl
    ld hl,NS_V
    call B1_PUSH
    call B1_MUL
    pop hl
    call B1_PUSH
    push hl
    call B1_ADD
    pop hl
    pop bc
    djnz .s
    ret

; B1_RECIP: the top becomes 1/top.
B1_RECIP:
    ld de,NS_U
    call B1_POPTO
    ld hl,NK_ONE
    call B1_PUSH
    ld hl,NS_U
    call B1_PUSH
    jp B1_DIV

B1_ZERO:                        ; CALC_STACK[0] = 0
    ld hl,CALC_STACK
    ld b,5
    xor a
.z:
    ld (hl),a
    inc hl
    djnz .z
    ret

; ---- EXP ----
B1_EXP:
    call B1_NORM
    ld a,(CALC_STACK)
    or a
    jr nz,.nz
    ld hl,NK_ONE                ; EXP(0) = 1
    ld de,CALC_STACK
    ld bc,5
    ldir
    ret
.nz:
    cp 136
    jr c,.ok                    ; |x| < 128
    ld a,(CALC_STACK+1)
    add a,a
    jp c,B1_ZERO                ; a large negative: below the smallest number, 0
    jp B1_OVF
.ok:
    ld hl,CALC_STACK
    ld de,NS_X
    ld bc,5
    ldir
    ld hl,NK_INVLN2
    call B1_PUSH
    call B1_MUL
    call B1_ROUND               ; HL = k
    push hl
    ld hl,NS_X
    call B1_PUSH
    pop hl
    push hl
    call B1_PUSHK
    ld hl,NK_LN2HI
    call B1_PUSH
    call B1_MUL
    call B1_SUB                 ; x - k ln2hi
    pop hl
    push hl
    call B1_PUSHK
    ld hl,NK_LN2LO
    call B1_PUSH
    call B1_MUL
    call B1_SUB                 ; r
    ld de,NS_V
    call B1_POPTO
    ld hl,NK_EXPQ
    ld b,5
    call B1_POLY                ; q(r)
    ld hl,NS_V
    call B1_PUSH
    call B1_MUL
    ld hl,NS_V
    call B1_PUSH
    call B1_MUL                 ; q r r
    ld hl,NS_V
    call B1_PUSH
    call B1_ADD
    ld hl,NK_ONE
    call B1_PUSH
    call B1_ADD                 ; e^r
    pop hl                      ; k
    ld a,(CALC_STACK)
    ld e,a
    ld d,0
    add hl,de                   ; the new exponent byte
    ld a,h
    or a
    jr z,.inr
    bit 7,h
    jp nz,B1_ZERO
    jp B1_OVF
.inr:
    ld a,l
    or a
    jp z,B1_ZERO
    ld (CALC_STACK),a
    ret

; ---- LN ----
B1_LN:
    call B1_NORM
    ld hl,CALC_STACK
    ld a,(hl)
    or a
    jp z,B1_BAD
    inc hl
    bit 7,(hl)
    jp nz,B1_BAD
    ld a,(hl)
    cp $35
    ld hl,CALC_STACK
    ld a,(hl)
    jr nc,.hi
    ld (hl),129                 ; M < 0.707: m' = 2M
    sub 129
    jr .have
.hi:
    ld (hl),128
    sub 128
.have:
    ld (NS_F),a                 ; e', signed
    ld hl,CALC_STACK
    ld de,NS_X
    ld bc,5
    ldir
    ld hl,NK_ONE
    call B1_PUSH
    call B1_SUB                 ; m' - 1
    ld hl,NS_X
    call B1_PUSH
    ld hl,NK_ONE
    call B1_PUSH
    call B1_ADD
    call B1_DIV                 ; z
    ld de,NS_X
    call B1_POPTO
    ld hl,NS_X
    call B1_PUSH
    ld hl,NS_X
    call B1_PUSH
    call B1_MUL                 ; w
    ld de,NS_V
    call B1_POPTO
    ld hl,NK_LNS
    ld b,4
    call B1_POLY                ; S(w)
    ld hl,NS_X
    call B1_PUSH
    call B1_MUL                 ; z S
    ld a,(CALC_STACK)
    or a
    jr z,.z0
    inc a
    ld (CALC_STACK),a           ; x 2
.z0:
    ld a,(NS_F)
    or a
    ret z
    ld l,a
    add a,a
    sbc a,a
    ld h,a
    push hl
    call B1_PUSHK
    ld hl,NK_LN2LO
    call B1_PUSH
    call B1_MUL
    call B1_ADD
    pop hl
    call B1_PUSHK
    ld hl,NK_LN2HI
    call B1_PUSH
    call B1_MUL
    jp B1_ADD

; ---- ATN ---- (the argument in CALC_STACK[0], CALC_SP = 1)
B1_ATN:
    call B1_NORM
    ld hl,CALC_STACK
    ld a,(hl)
    or a
    ret z
    inc hl
    ld a,(hl)
    and $80
    ld (NS_F),a
    res 7,(hl)
    xor a
    ld (NS_G),a
    ld a,(CALC_STACK)
    cp 129
    jr c,.noinv
    ld hl,NS_G
    set 0,(hl)
    call B1_RECIP
.noinv:
    ld a,(CALC_STACK)
    cp 128
    jr nc,.off
    cp 127
    jr c,.no
    ld a,(CALC_STACK+1)
    cp $54
    jr c,.no
.off:
    ld hl,NS_G
    set 1,(hl)
    ld hl,CALC_STACK
    ld de,NS_X
    ld bc,5
    ldir
    ld hl,NK_ONE
    call B1_PUSH
    call B1_SUB
    ld hl,NS_X
    call B1_PUSH
    ld hl,NK_ONE
    call B1_PUSH
    call B1_ADD
    call B1_DIV                 ; t = (a-1)/(a+1)
.no:
    ld de,NS_X
    call B1_POPTO               ; NS_X = t
    ld hl,NS_X
    call B1_PUSH
    ld hl,NS_X
    call B1_PUSH
    call B1_MUL
    ld de,NS_V
    call B1_POPTO               ; w
    ld hl,NK_ATNP
    ld b,6
    call B1_POLY
    ld hl,NS_X
    call B1_PUSH
    call B1_MUL                 ; atn(t)
    ld a,(NS_G)
    bit 1,a
    jr z,.noff
    ld hl,NK_45
    call B1_PUSH
    call B1_ADD
.noff:
    ld a,(NS_G)
    rrca
    jr nc,.noinv2
    ld de,NS_X
    call B1_POPTO
    ld hl,NK_90
    call B1_PUSH
    ld hl,NS_X
    call B1_PUSH
    call B1_SUB
.noinv2:
    ld a,(NS_F)
    or a
    ret z
    ld hl,CALC_STACK+1
    ld a,(hl)
    xor $80
    ld (hl),a
    ret

; ---- SQRT: the top n >= 0 becomes its square root ----
B1_SQRT:
    ld a,(CALC_STACK)
    or a
    ret z
    sub 126
    sra a
    add a,128
    ld hl,CALC_STACK
    ld de,NS_X
    ld bc,5
    ldir                        ; NS_X = n
    ld hl,CALC_STACK
    ld (hl),a                   ; y0 = 2^((e+2)/2 - 1)
    inc hl
    xor a
    ld (hl),a
    inc hl
    ld (hl),a
    inc hl
    ld (hl),a
    inc hl
    ld (hl),a
    ld b,4
.it:
    push bc
    ld de,NS_U
    call B1_POPTO
    ld hl,NS_X
    call B1_PUSH
    ld hl,NS_U
    call B1_PUSH
    call B1_DIV
    ld hl,NS_U
    call B1_PUSH
    call B1_ADD
    ld hl,CALC_STACK
    dec (hl)                    ; / 2
    pop bc
    djnz .it
    ret

; ---- the head of ASN and ACS: NORM; Z = zero (the stack holds it); error 15 above 1 in magnitude; else NZ, CALC_STACK[0] = NS_X = x (general form) ----
B1_UNIT:
    call B1_NORM
    ld a,(CALC_STACK)
    or a
    ret z
    cp 130
    jp nc,B1_BAD
    cp 129
    jr nz,.in
    ld hl,CALC_STACK+1
    ld a,(hl)
    and $7F
    inc hl
    or (hl)
    inc hl
    or (hl)
    inc hl
    or (hl)
    jp nz,B1_BAD                ; above 1 in magnitude
.in:
    ld hl,CALC_STACK
    ld de,NS_X
    ld bc,5
    ldir
    or 1                        ; NZ
    ret

; ---- ASN: below 2^-18: ATN (the cube term is under 1e-10); from NS_TH/256 + 0.5 (about 0.61): sign(x) (90 - ACS |x|); else 2 ATN(x / (1 + sqrt((1-x)(1+x)))) ----
B1_ASN:
    call B1_UNIT
    ret z
    ld a,(NS_X)
    cp 110
    jp c,B1_ATN                 ; |x| < 2^-18 (also keeps x / (1 + s) from underflowing)
    cp 129
    jr nc,.big                  ; |x| = 1
    cp 128
    jr c,.small                 ; |x| < 0.5
    ld a,(NS_X+1)
    and $7F
    cp NS_TH
    jr c,.small
.big:
    ld hl,NS_X+1
    ld a,(hl)
    and $80
    ld (NS_S),a                 ; the sign
    xor (hl)
    ld (hl),a                   ; NS_X = |x|
    call B1_ACOS
    ld de,NS_U
    call B1_POPTO
    ld hl,NK_90
    call B1_PUSH
    ld hl,NS_U
    call B1_PUSH
    call B1_SUB                 ; 90 - ACS |x|
    ld a,(NS_S)
    or a
    ret z
    ld hl,CALC_STACK+1
    xor (hl)
    ld (hl),a                   ; the sign back
    ret
.small:
    ld hl,NS_X
    ld de,NS_Y
    ld bc,5
    ldir
    xor a
    ld (CALC_SP),a              ; x is saved: build (1-x)(1+x) on a clean stack
    ld hl,NK_ONE
    call B1_PUSH
    ld hl,NS_Y
    call B1_PUSH
    call B1_SUB                 ; 1 - x
    ld hl,NK_ONE
    call B1_PUSH
    ld hl,NS_Y
    call B1_PUSH
    call B1_ADD
    call B1_MUL                 ; n
    call B1_SQRT
    ld hl,NK_ONE
    call B1_PUSH
    call B1_ADD                 ; 1 + s
    ld de,NS_U
    call B1_POPTO
    ld hl,NS_Y
    call B1_PUSH
    ld hl,NS_U
    call B1_PUSH
    call B1_DIV                 ; x / (1+s)
    call B1_ATN
    ld hl,CALC_STACK
    inc (hl)                    ; x 2 (ATN of a nonzero is not zero)
    ret

; ---- ACS: 0 gives 90, -1 gives 180, else 2 ATN(sqrt((1-x)/(1+x))) ----
B1_ACS:
    call B1_UNIT
    jr nz,.go
    ld hl,NK_90
.cp:
    ld de,CALC_STACK
    ld bc,5
    ldir
    ret
.go:
    ld a,(CALC_STACK)
    cp 129
    jp nz,B1_ACOS
    ld a,(CALC_STACK+1)
    add a,a
    jp nc,B1_ACOS               ; +1
    ld hl,NK_180
    jr .cp

; B1_ACOS: NS_X = x in [-1, 1) or 1; CALC_STACK[0] = 2 ATN(sqrt((1-x)/(1+x))), 0 for x = 1. Not for x = -1 (a division by zero).
B1_ACOS:
    xor a
    ld (CALC_SP),a
    ld hl,NK_ONE
    call B1_PUSH
    ld hl,NS_X
    call B1_PUSH
    call B1_SUB                 ; 1 - x
    ld hl,NK_ONE
    call B1_PUSH
    ld hl,NS_X
    call B1_PUSH
    call B1_ADD
    call B1_DIV                 ; (1-x)/(1+x)
    call B1_SQRT
    call B1_ATN
    ld hl,CALC_STACK
    ld a,(hl)
    or a
    ret z
    inc (hl)                    ; x 2
    ret

    INCLUDE "banks/ln_num_const.inc"
