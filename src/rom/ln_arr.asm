; ============================================================================
; rom/ln_arr.asm -- LeapNext P5.2 (docs/parts/P5.2.md): the arrays' HOME chunk 1 half: DIM's front (opcodes 63, 64: operand and checked pops only), the general 1-D
; element address, 2-4 dimensions (106, 107) and FREE()'s stub. In the slot-0 span's holes (rom/exrom_v2_vm_core.asm): the 1-D hit path, the general path's stubs,
; the cache scan, DIMN (108) and the array reset. Bank 0 (banks/ln_arr.inc): DIM's sizes, claim, zero and publish, the cache load and FREE()'s figure.
; Runs in the VM's context or from the shell, never inside a bank. Errors are raised here, after a far call has returned.
; ============================================================================

; ARR_GEN1: B = kind, C = id, DE = index -> HL = the element's window address, mapped; VM_STRARR_WIDTH_TMP = the element bytes. Errors 10. Destroys AF, BC, DE.
ARR_GEN1:
    ld (ARR_LIN),de
    xor a
    ld (ARR_LIN+2),a
    call ACACHE_GET
    inc l
    inc l                       ; +2: dim 0
    ld a,e
    sub (hl)
    inc l
    ld a,d
    sbc a,(hl)
    jp nc,VM_ERR_ARRAY_BOUNDS
    ld a,l
    or 7
    ld l,a
    ld a,(hl)
    ld (VM_STRARR_WIDTH_TMP),a
    ; falls into ARR_ELEMADDR

; ARR_ELEMADDR: HL = a cache entry (any offset 0-7 of it), ARR_LIN = the element -> HL = its window address, the pair mapped. Destroys AF, BC, DE.
ARR_ELEMADDR:
    ld a,l
    or 7
    ld l,a                      ; +7: element bytes
    ld e,(hl)
    push hl
    ld hl,(ARR_LIN)
    ld a,e
    cp 5                        ; 5 B elements (numeric, or strings of width 5): shifts and an add instead of ARR_MUL
    ld a,(ARR_LIN+2)
    jr nz,.width
    ld c,a
    ld d,h
    ld e,l
    add hl,hl
    adc a,a
    add hl,hl
    adc a,a
    add hl,de
    adc a,c
    jr .offset
.width:
    ld d,0
    call ARR_MUL
.offset:                        ; A:HL = the element's offset in the data (< 2^21: DIM checked the whole array)
    ex (sp),hl                  ; HL -> entry+7, the offset's low word on the stack
    push af
    dec l
    dec l
    dec l                       ; +4
    ld c,(hl)                   ; L of the data
    inc l
    ld a,(hl)
    inc l
    ld h,(hl)
    ld l,a
    res 6,h                     ; HL = the data's offset in that bank
    pop af
    pop de
    add hl,de
    adc a,0                     ; A:HL = from the start of bank L
    add a,a
    add a,a
    add a,a
    ld b,a
    ld a,h
    rlca
    rlca
    rlca
    and 7
    or b
    add a,c
    ld e,a                      ; the element's logical bank
    ld a,h
    and $1F
    or $40
    ld h,a
    push hl
    call MAP_DATA
    pop hl
    ret

; ARR_MUL: A:HL (24 bits) x DE -> A:HL, carry = the product does not fit 24 bits. Destroys BC, DE.
ARR_MUL:
    ld (ARR_MA),hl
    ld (ARR_MA+2),a
    ld hl,0
    ld c,0
    ld b,16
    ld a,d
    or a
    jr nz,.bit
    ld d,e                      ; a multiplier under 256: 8 steps
    ld e,a
    ld b,8
.bit:
    add hl,hl
    rl c
    ret c
    sla e
    rl d
    jr nc,.next
    push de
    ld de,(ARR_MA)
    add hl,de
    pop de
    ld a,(ARR_MA+2)
    adc a,c
    ld c,a
    ret c
.next:
    djnz .bit
    ld a,c
    or a
    ret

; ---- opcodes 106 / 107: a(i,j[,k[,l]]), [id][dimensions] ----
ARR_OP_LOADN:
    call ARR_MULTI
    jp ARR_LOAD1.mapped
ARR_OP_STOREN:
    rst $10                     ; the value
    ld (VM_ARR_VALUE_TMP),hl
    or a
    jr z,.int
    cp TAG_FLOAT
    jp nz,VM_ERR_ARRAY_TYPE
    call ARR_MULTI
    jr ARR_STOREF
.int:
    call ARR_MULTI
    jp OP_ARR_STORE.mapped

; ---- P5.3 (note 1.2): float elements. 5 B, the calculator's form; byte 4 keeps the tag of the small-integer form (1 = FLOAT) ----
ARR_STORE_NONINT:               ; OP_ARR_STORE: A = the value's tag, HL = the value
    cp TAG_FLOAT
    jp nz,VM_ERR_ARRAY_TYPE
    ld (VM_ARR_VALUE_TMP),hl
    rst $10
    or a
    jp nz,VM_ERR_ARRAY_TYPE
    ex de,hl
    ARR_OPERAND
    ld b,2
    call ARR_GEN1
ARR_STOREF:                     ; HL = the element (mapped), VM_ARR_VALUE_TMP = the float's table index
    push hl
    ld a,(VM_ARR_VALUE_TMP)
    call VM_FLOAT_ADDR          ; (the run region: outside the windows)
    pop de
    ld a,(hl)
    ld bc,FLOAT_REC_LEN
    ldir
    or a
    jr nz,.done
    dec de
    ld a,1
    ld (de),a
.done:
    jp (iy)

ARR_LOADF_SMALL:                ; HL = element + 4: a FLOAT in the small-integer form
    ld de,-4
    add hl,de
ARR_LOADF:                      ; HL = the element (mapped): into a float temporary (all four live: STACK OVERFLOW)
    push hl
    ld a,(RT_NUM_COUNT)
    ld b,FLOATTAB_TEMP_COUNT
    ld e,TAG_FLOAT
    call VM_TEMP_PICK
    push af
    call VM_FLOAT_ADDR
    ex de,hl                    ; DE = the temp
    pop af
    pop hl                      ; HL = the element
    push af
    push de
    ld bc,FLOAT_REC_LEN
    ldir
    pop hl
    ld a,(hl)
    or a
    jr nz,.push
    ld de,4
    add hl,de
    ld (hl),a                   ; the temporary loses the mark
.push:
    pop af
    ld l,a
    ld h,0
    ld a,TAG_FLOAT
    jp PUSH_INT_CONTINUE.push
; ARR_MULTI: reads the operand, pops the subscripts (last first), HL = the element's window address, mapped.
ARR_MULTI:
    ld hl,(VM_IP)
    ld c,(hl)
    inc hl
    ld a,(hl)
    inc hl
    ld (VM_IP),hl
    ld (ARR_N),a
    ld b,2
    call ACACHE_GET
    ld (ARR_ENT),hl
.go:                   ; P6.2b: (alias ARR_MULTI_GO in the glue) bank 0's wide array access enters here (a FARCALL: it returns through ARR_ELEMADDR's ret) with ARR_ENT = its scratch entry and ARR_N = the subscripts
    ld hl,0
    ld (ARR_LIN),hl
    ld (ARR_STRIDE+1),hl
    xor a
    ld (ARR_LIN+2),a
    inc a
    ld (ARR_STRIDE),a
.sub:
    rst $10
    or a
    jp nz,VM_ERR_ARRAY_TYPE
    ex de,hl                    ; DE = the subscript
    ld hl,ARR_N
    dec (hl)
    ld a,(hl)                   ; A = the dimension, 0-3
    ld c,2
    or a
    jr z,.at
    add a,a
    add a,6                     ; dims 1-3 are at +8
    ld c,a
.at:
    ld hl,(ARR_ENT)
    ld a,l
    add a,c
    ld l,a
    ld c,(hl)
    inc l
    ld b,(hl)                   ; BC = that dimension
    ld a,e
    sub c
    ld a,d
    sbc a,b
    jp nc,VM_ERR_ARRAY_BOUNDS
    push bc
    ld hl,(ARR_STRIDE)
    dec hl
    ld a,h
    or l
    ld hl,ARR_STRIDE+2
    or (hl)
    ex de,hl                    ; HL = the subscript
    call nz,ARR_PROD            ; index * stride (stride 1, as for the last subscript: the index itself, A = 0)
    ld de,(ARR_LIN)
    add hl,de
    ld (ARR_LIN),hl
    ld hl,ARR_LIN+2
    adc a,(hl)
    ld (hl),a
    pop hl                      ; the dimension
    ld a,(ARR_N)
    or a
    jr z,.done
    call ARR_PROD               ; stride * dimension
    ld (ARR_STRIDE),hl
    ld (ARR_STRIDE+2),a
    jr .sub
.done:
    ld hl,(ARR_ENT)
    jp ARR_ELEMADDR

; ARR_PROD: HL x ARR_STRIDE -> A:HL. A small array (the cache entry's flag bit 7) has every product under 8,192: 16 bits.
ARR_PROD:
    ex de,hl
    ld hl,(ARR_ENT)
    inc l
    bit 7,(hl)
    ld hl,(ARR_STRIDE)
    jr z,.big
    call MATH_MULTIPLY16
    xor a
    ret
.big:
    ld a,(ARR_STRIDE+2)
    jp ARR_MUL

; ---- opcodes 63 / 64: DIM a(n[,n...]) [id][dimensions] / DIM a$(n[,w]) [id][width]; the sizes are on the stack ----
ARR_OP_DIM:
    ld c,2
    jr ARR_DIM
ARR_OP_DIM_STR:
    ld c,3
ARR_DIM:
    ld hl,(VM_IP)
    ld a,(hl)
    ld (ARR_ID),a
    inc hl
    ld a,(hl)                   ; dimensions, or the width
    inc hl
    ld (VM_IP),hl
    ld (ARR_N),a
.go:                     ; P6.2b: (alias ARR_DIM_GO) OP_WIDE's DIM enters here (A = the dimensions or the width, C = the kind, ARR_ID, WIDE_H and VM_IP set by bank 0)
    ld b,a
    ld hl,ARR_DESC
    ld (hl),c                   ; the kind
    bit 0,c
    jr z,.pop
    ld b,1                      ; a string has one size on the stack
.pop:                           ; B = dimensions left
    rst $10
    or a
    jr nz,.fsize                ; OD21-g: a FLOAT size (every number of 32,768 or more is one): a whole number 1..65,535 is a size
    ld a,h
    rla
    jp c,VM_ERR_ARRAY_BOUNDS    ; negative
    ld a,h
    or l
    jp z,VM_ERR_ARRAY_BOUNDS    ; 0
.have:
    ex de,hl
    ld a,b
    add a,a
    dec a                       ; ARR_DESC + 1 + 2 (B - 1)
    add a,LOW ARR_DESC
    ld l,a
    ld h,HIGH ARR_DESC
    ld (hl),e
    inc l
    ld (hl),d
    djnz .pop
    rst $30
    DB 0
    DW ARR_E_DIM                ; the rest of DIM: size, claim, zero, publish; carry = refused (nothing changed), A = 64 or 65
    jp c,VM_ERR_COMMON
    jp (iy)
; OD21-g: A = the tag of a size that is not an INT, HL = its value. Not a FLOAT: error 11 (as before). A negative or zero FLOAT: error 10 (as an INT); 65,536 or more: error 64; a fraction: error 11;
; else HL = the size (VM_POP_ADDR.float: 32,768..65,535 as an unsigned number) and on with the dimension. DIM a(FREE()/16) is a size of this kind (a division gives a FLOAT, though a whole one).
.fsize:
    cp TAG_FLOAT
    jp nz,VM_ERR_ARRAY_TYPE
    push bc
    push hl                     ; the FLOAT's index
    ld a,TAG_FLOAT
    call VM_FLOAT_PUSH_FIRST    ; [x]
    call VM_CALC_CLASSIFY
    or a
    jp m,VM_ERR_ARRAY_BOUNDS
    jp z,VM_ERR_ARRAY_BOUNDS
    ld a,(CALC_STACK)
    cp $91
    jp nc,VM_ERR_ARRAY_SPACE    ; 65,536 or more
    ld hl,CALC_STACK
    ld de,CALC_STACK+5
    ld bc,5
    ldir                        ; [1] = x
    ld hl,CALC_STACK
    call FP_TRUNC               ; [0] = trunc x: the five bytes are the same exactly when x is whole
    ld hl,CALC_STACK
    ld de,CALC_STACK+5
    ld b,5
.fwhole:
    ld a,(de)
    cp (hl)
    jp nz,VM_ERR_ARRAY_TYPE     ; a fraction
    inc hl
    inc de
    djnz .fwhole
    pop hl
    call VM_POP_ADDR.float      ; HL = the size
    pop bc
    jr ARR_DIM.have

; ---- FREE() (note 1.8, P5.5): the figure is bank 0's (ARR_B_FREE): HL up to 32,767, else a float (carry) ----
ARR_FREE:
    rst $30
    DB 0
    DW ARR_E_FREE               ; HL = the figure
    jp c,VM_FLOAT_STORE_RESULT  ; P5.5: carry = above 32,767: the float is on the calculator stack
    jp VM_PUSH_INT
    ASSERT RT_ARRPTR_PTR == RAM_SYM + $13 && RT_STRARRPTR_PTR == RAM_SYM + $15
    ASSERT MGR_ST_N == RAM_MGR + 11 && ST_NEXT == RAM_VM + $40 && ARR_NAME == ST_NEXT + 3 && AS_KIND == ARR_NAME + IDENT_MAX_LEN && ST_LIM + 3 <= RAM_VM + $80
    ASSERT SYM_NREC == RAM_SYM + $05 && SYM_END_V == RAM_SYM + $07 && SESS_VALID == RAM_SYM + $2A && SYM_NAME_OFS == 8 && AF_NAME_CMP == B3_E_NAME_CMP_FOLD && SYM_K_ARR == 2 && SYM_K_SARR == 3
    ASSERT ARR_DESC == RAM_VM + $20 && ARR_LIN == RAM_VM + $34 && ARR_STRIDE == RAM_VM + $37 && ARR_MA == RAM_VM + $3A
