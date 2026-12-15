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
    cp 2                        ; numeric: a shift instead of ARR_MUL
    ld a,(ARR_LIN+2)
    jr nz,.width
    add hl,hl
    adc a,a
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
    or a
    jp nz,VM_ERR_ARRAY_TYPE
    ld (VM_ARR_VALUE_TMP),hl
    call ARR_MULTI
    jp OP_ARR_STORE.mapped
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
    ld a,(ARR_STRIDE+2)
    call ARR_MUL                ; index * stride
    ld de,(ARR_LIN)
    add hl,de
    ld (ARR_LIN),hl
    ld hl,ARR_LIN+2
    adc a,(hl)
    ld (hl),a
    pop de
    ld a,(ARR_N)
    or a
    jr z,.done
    ld hl,(ARR_STRIDE)
    ld a,(ARR_STRIDE+2)
    call ARR_MUL                ; stride * dimension
    ld (ARR_STRIDE),hl
    ld (ARR_STRIDE+2),a
    jr .sub
.done:
    ld hl,(ARR_ENT)
    jp ARR_ELEMADDR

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
    ld b,a
    ld hl,ARR_DESC
    ld (hl),c                   ; the kind
    bit 0,c
    jr z,.pop
    ld b,1                      ; a string has one size on the stack
.pop:                           ; B = dimensions left
    rst $10
    or a
    jp nz,VM_ERR_ARRAY_TYPE     ; (a size of 32,768 or more is a float: error 11)
    ld a,h
    rla
    jp c,VM_ERR_ARRAY_BOUNDS    ; negative
    ld a,h
    or l
    jp z,VM_ERR_ARRAY_BOUNDS    ; 0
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
    DW ARR_E_DIM                ; the rest of DIM: size, claim, zero, publish; carry = refused (nothing changed)
    jp c,VM_ERR_ARRAY_SPACE
    jp (iy)

; ---- FREE() (note 1.8): the figure is bank 0's (ARR_B_FREE) ----
ARR_FREE:
    rst $30
    DB 0
    DW ARR_E_FREE               ; HL = the figure
    jp VM_PUSH_INT
    ASSERT RT_ARRPTR_PTR == RAM_SYM + $13 && RT_STRARRPTR_PTR == RAM_SYM + $15
