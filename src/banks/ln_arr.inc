; LeapNext P5.2 (docs/parts/P5.2.md 1.3, 1.5): bank 0's half of the arrays: DIM's claim, zero and publish, and the descriptor cache load. Entered through the
; table at ln_mgr.inc (ARR_E_DIM, ARR_E_LOAD). MAP_DATA and MEM_FILL_ZERO are slot 0. Neither leaves a pool pair shown: the VM's exit restores it (note 1.4).

; ARR_B_LOCATOR: B = kind, C = id -> HL = its 3-byte locator. Destroys AF, DE.
ARR_B_LOCATOR:
    ld hl,(RAM_SYM + $13)       ; RT_ARRPTR_PTR (include/v2_layout.inc, which bank 0 does not include; rom/ln_arr.asm ASSERTs both)
    bit 0,b
    jr z,.tab
    ld hl,(RAM_SYM + $15)       ; RT_STRARRPTR_PTR
.tab:
    ld e,c
    ld d,0
    add hl,de
    add hl,de
    add hl,de
    ret

; ARR_B_BANK: A:HL = a data address -> E = its logical bank, HL = its window address. Destroys AF.
ARR_B_BANK:
    add a,a
    add a,a
    add a,a
    ld e,a
    ld a,h
    rlca
    rlca
    rlca
    and 7
    or e
    ld e,a
    ld a,h
    and $1F
    or $40
    ld h,a
    ret

; ARR_B_SHOW: A:HL = a data address -> its bank mapped, HL = its window address. Destroys AF, DE.
ARR_B_SHOW:
    call ARR_B_BANK
    push hl
    call MAP_DATA
    pop hl
    ret

; ARR_B_MUL16: A:HL (24 bits) x DE -> A:HL, carry = the product does not fit 24 bits. Destroys BC, DE. (HOME's ARR_MUL, for DIM.)
ARR_B_MUL16:
    ld (ARR_MA),hl
    ld (ARR_MA+2),a
    ld hl,0
    ld c,0
    ld b,16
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

; ARR_B_MUL: HL -> a count (3 bytes), A = element bytes -> A:HL = their product (low 24 bits; a DIM'd array's is under 2^21). Destroys BC, DE.
ARR_B_MUL:
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld c,(hl)
    ex de,hl
    ld e,a
    ld d,0
    ld a,c
    jp ARR_B_MUL16

; ARR_B_DIM: ARR_DESC+0 = the kind, the sizes HOME popped at ARR_DESC+1.., ARR_N = the operand (dimensions, or a string's width), ARR_ID.
; Out: carry set = refused (error 64), nothing claimed or written. Destroys AF, BC, DE, HL.
ARR_B_DIM:
    ld a,(ARR_N)
    ld e,2                      ; element bytes
    ld hl,ARR_DESC
    bit 0,(hl)
    jr z,.kind
    ld e,a                      ; a string: the operand is the width, one dimension
    ld a,1
.kind:
    ld d,a                      ; D = dimensions
    ld a,e
    ld (ARR_DESC+9),a
    ld a,d
    add a,a
    add a,LOW (ARR_DESC+1)
    ld l,a                      ; -> the first size not given
    ld a,4
    sub d
    jr z,.sized
    ld b,a
.ones:
    ld (hl),1
    inc l
    ld (hl),0
    inc l
    djnz .ones
.sized:
    ld a,d
    dec a
    add a,a
    add a,a
    add a,a
    add a,a
    ld hl,ARR_DESC
    or (hl)
    ld (hl),a
    xor a                       ; count = the product, under 2^24
    ld hl,(ARR_DESC+1)
    ld de,(ARR_DESC+3)
    call ARR_B_MUL16
    ret c
    ld de,(ARR_DESC+5)
    call ARR_B_MUL16
    ret c
    ld de,(ARR_DESC+7)
    call ARR_B_MUL16
    ret c
    ld (ARR_DESC+13),hl
    ld (ARR_DESC+15),a
    ld de,(ARR_DESC+9)
    ld d,0
    call ARR_B_MUL16            ; bytes
    ret c
    cp $20                      ; 2^21 or more: more than any machine holds, and nothing after this can overflow 24 bits
    ccf
    ret c
    ld (ARR_BYTES),hl
    ld (ARR_BYTES+2),a
    ld a,(ARR_DESC)
    and 3
    ld b,a
    ld a,(ARR_ID)
    ld c,a
    call ARR_B_LOCATOR
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld a,(hl)                   ; A:DE = the old descriptor, 0 = none
    ld h,a
    or d
    or e
    jr z,.new
    ld a,h
    ex de,hl                    ; A:HL
    push af
    push hl
    call ARR_B_SHOW
    ld de,9
    add hl,de
    ld a,(hl)                   ; old element bytes
    ld de,13 - 9
    add hl,de                   ; -> old count
    call ARR_B_MUL              ; A:HL = old data bytes
    ld de,(ARR_BYTES)
    or a
    sbc hl,de
    ld hl,ARR_BYTES + 2
    sbc a,(hl)
    pop hl
    pop de                      ; D = the descriptor's high byte (pushed AF)
    ld a,d
    jr nc,.commit               ; the new data is no larger: the block is reused
.new:
    ld hl,(ARR_BYTES)           ; next = DS_NEXT + 16 + bytes rounded up to 16
    ld a,(ARR_BYTES+2)
    ld de,15 + 16
    add hl,de
    adc a,0
    ld b,a
    ld a,l
    and $F0
    ld l,a
    ld de,(DS_NEXT)
    add hl,de
    ld a,(DS_NEXT+2)
    adc a,b                     ; A:HL = the new DS_NEXT
    push af
    push hl
    ld de,$1FFF
    add hl,de
    adc a,0                     ; banks = ceil(A:HL / 8192)
    ld c,a
    and $E0
    jp nz,.full                 ; 256 banks or more
    ld a,c
    add a,a
    add a,a
    add a,a
    ld c,a
    ld a,h
    rlca
    rlca
    rlca
    and 7
    or c
    ld hl,MGR_DATA_N
    sub (hl)                    ; the banks still needed
    jr z,.have
    ld b,a
    call MGR_CLAIM_DATA         ; counts first, never takes the floor
    jp c,.full
.have:
    pop de                      ; the new DS_NEXT's low word
    pop af
    ld hl,(DS_NEXT)             ; the block starts at the old DS_NEXT
    ld (DS_NEXT),de
    ld d,a
    ld a,(DS_NEXT+2)
    ld e,a
    ld a,d
    ld (DS_NEXT+2),a
    ld a,e                      ; A:HL = the descriptor
.commit:                        ; A:HL = the descriptor's address
    ld b,a
    push bc
    push hl
    ld de,16
    add hl,de
    adc a,0
    ld (ARR_DESC+10),hl
    ld (ARR_DESC+12),a
    pop hl
    pop af                      ; A = B pushed = the high byte
    push af
    push hl
    call ARR_B_SHOW
    ex de,hl
    ld hl,ARR_DESC
    ld bc,16
    ldir
    ; zero the data, only the array's own bytes, in runs through the pair
    ld hl,(ARR_BYTES)
    ld (ARR_LIN),hl
    ld a,(ARR_BYTES+2)
    ld (ARR_LIN+2),a            ; ARR_LIN = bytes left
    ld hl,(ARR_DESC+10)
    ld a,(ARR_DESC+12)
.run:
    push af
    push hl
    call ARR_B_SHOW             ; HL = window address ($4000-$5FFF)
    ex de,hl
    ld hl,$8000                 ; the pair ends at $8000
    or a
    sbc hl,de                   ; HL = room in it
    ld b,h
    ld c,l
    ld a,(ARR_LIN+2)
    or a
    jr nz,.fill                 ; more than the room is left
    ld hl,(ARR_LIN)
    sbc hl,bc
    jr nc,.fill
    ld bc,(ARR_LIN)
.fill:
    ex de,hl                    ; HL = window address
    push bc
    call MEM_FILL_ZERO
    pop bc
    ld hl,(ARR_LIN)
    or a
    sbc hl,bc
    ld (ARR_LIN),hl
    ld a,(ARR_LIN+2)
    sbc a,0
    ld (ARR_LIN+2),a
    or h
    or l
    pop hl
    pop de                      ; D = the address's high byte
    jr z,.zeroed
    add hl,bc
    ld a,d
    adc a,0
    jr .run
.zeroed:
    ; publish: the locator, then drop this array's own cache entry
    ld a,(ARR_DESC)
    and 3
    ld b,a
    ld a,(ARR_ID)
    ld c,a
    call ARR_B_LOCATOR
    pop de
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    pop af
    ld (hl),a
    ld hl,RAM_ACACHE
    ld d,8
.drop:
    ld a,(hl)
    cp c
    jr nz,.keep
    inc l
    ld a,(hl)
    and 3
    cp b
    jr nz,.kept
    ld (hl),0
.kept:
    dec l
.keep:
    ld a,l
    add a,16
    ld l,a
    dec d
    jr nz,.drop
    or a
    ret
.full:
    pop hl
    pop hl
    scf
    ret

; ARR_B_FREE: HL = FREE() (note 1.8): min(32767, free banks above the floor x 8192 + the rest of the last data bank). Destroys AF, DE.
ARR_B_FREE:
    ld a,(MGR_FREE_CNT)
    ld hl,MGR_FLOOR
    sub (hl)
    jr nc,.banks
    xor a
.banks:
    ld hl,32767
    cp 4
    ret nc
    rrca
    rrca
    rrca                        ; x 32: banks x 8192 in the high byte
    ld h,a
    ld l,0
    ld a,(MGR_DATA_N)
    or a
    ret z
    ld de,(DS_NEXT)
    xor a
    sub e
    ld e,a
    sbc a,a
    sub d
    and $1F
    ld d,a                      ; DE = (-DS_NEXT) & $1FFF
    add hl,de
    ret

; ARR_B_LOAD: C = id, B = kind, L = the entry's low byte (HOME has moved it to the front). Out: carry set = not DIM'd (the entry stays empty). Keeps BC.
; The entry is built from a copy of the descriptor in ARR_DESC (DIM's scratch).
ARR_B_LOAD:
    ld h,HIGH RAM_ACACHE
    push hl                     ; the entry
    ld (hl),c
    inc l
    ld (hl),0
    call ARR_B_LOCATOR
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld a,(hl)
    ex de,hl                    ; A:HL = the descriptor
    ld d,a
    or h
    or l
    jr z,.none
    ld a,d
    push bc
    call ARR_B_SHOW
    ld de,ARR_DESC
    ld bc,16
    ldir
    ld a,(ARR_DESC+9)
    ld hl,ARR_DESC+13
    call ARR_B_MUL              ; A:HL = data bytes
    ld c,0
    or a
    jr nz,.large
    ld de,8193
    sbc hl,de
    jr nc,.large
    ld c,$80                    ; at most 8,192 B: inside the pair from any 16-aligned start
.large:
    ld a,(ARR_DESC)
    and $33
    or c
    push af                     ; A = the flags
    ld hl,(ARR_DESC+10)
    ld a,(ARR_DESC+12)
    call ARR_B_BANK             ; E = L, HL = the data's window address
    pop af
    pop bc
    ex (sp),hl                  ; HL = the entry, the window address on the stack
    inc l
    ld (hl),a                   ; +1
    inc l
    ld a,(ARR_DESC+1)
    ld (hl),a
    inc l
    ld a,(ARR_DESC+2)
    ld (hl),a                   ; +2: dim 0
    inc l
    ld (hl),e                   ; +4: L
    pop de
    inc l
    ld (hl),e
    inc l
    ld (hl),d                   ; +5: the data
    inc l
    ld a,(ARR_DESC+9)
    ld (hl),a                   ; +7: element bytes
    inc l
    ex de,hl
    ld hl,ARR_DESC+3
    push bc
    ld bc,6
    ldir                        ; +8: dims 1-3
    pop bc
    or a
    ret
.none:
    pop hl
    scf
    ret
