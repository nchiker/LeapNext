ARR_PADA EQU 0                  ; P6.2 pads (retuned against t1:p33-banks-watched): before the DIM commit routine, and after the compile-space walker
CSW_PAD EQU 16
ARR_PADB EQU 13                 ; P12.5b S1: bank 0 moved: no instruction at $2AAD (t1:p33-banks-watched)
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
    ld a,(ARR_IDH)              ; P6.2b: the id's high byte (0 for every narrow id; a wide DIM / bind / load sets it around the call)
    ld d,a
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

; ARR_B_DIMW: the DIM entry. Carry set = refused, A = the run-time error: 64, or 65 (P5.3: the stored array has another shape).
ARR_B_DIMW:
    xor a
    ld (AS_BAD),a
    call ARR_B_DIM
    push af
    xor a
    ld (ARR_IDH),a              ; P6.2b: a wide DIM's id high byte (set by OP_WIDE) is done with
    pop af
    ret nc
    ld a,(AS_BAD)
    add a,64
    scf
    ret

; ARR_B_DIM: ARR_DESC+0 = the kind, the sizes HOME popped at ARR_DESC+1.., ARR_N = the operand (dimensions, or a string's width), ARR_ID.
; Out: carry set = refused (error 64), nothing claimed or written. Destroys AF, BC, DE, HL.
ARR_B_DIM:
    ld a,(ARR_N)
    ld e,5                      ; element bytes (P5.3: full numbers)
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
    ; P5.3 (note 1.4): a locator below the store's banks was bound: the same shape adopts it (nothing zeroed), another is error 65; before the size limits
    call ARR_B_OWN              ; A:HL = the old descriptor, Z = none
    jr z,.limits
    push af
    push hl
    call ARR_B_BANK             ; E = L
    ld a,(MGR_ST_N)
    ld d,a
    ld a,e
    cp d
    pop hl
    pop de                      ; D = the address's high byte
    jr nc,.limits
    ld a,d
    call ARR_B_SHOW
    ld de,ARR_DESC
    ld b,10
.same:
    ld a,(de)
    cp (hl)
    jr nz,.differ
    inc de
    inc hl
    djnz .same
    or a
    ret
.differ:
    ld a,1
    ld (AS_BAD),a
    scf
    ret
.limits:
    call ARR_B_COUNT
    ret c
    call ARR_B_OWN              ; A:HL = the old descriptor, Z = none
    jr z,.new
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
    call ARR_B_BANKS            ; A = ceil(A:HL / 8192)
    jp c,.full                  ; 256 banks or more
    ld hl,MGR_DATA_BASE
    sub (hl)                    ; P5.3: the run arrays start above the store
    ld hl,MGR_DATA_N
    sub (hl)                    ; the banks still needed
    jr z,.have
    jr c,.have                  ; P12.5b: a released local array leaves claimed banks above DS_NEXT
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
    ; publish: the locator, then empty the cache (P12.5b: one array can have two names)
    ld a,(ARR_DESC)
    and 3
    ld b,a
    ld a,(ARR_ID)
    ld c,a
    call ARR_B_LOCATOR
    pop de
    ld c,(hl)
    ld (hl),e
    inc hl
    ld b,(hl)                   ; BC = the old locator's low bytes
    ld (hl),d
    inc hl
    pop af
    ld (hl),a
    ld a,(ARR_IDH)
    or a
    jp z,ARR_B_UNCACHE
    ex de,hl                    ; a wide name has no entry: the others are stale only when its block was taken again in place (another name of it)
    or a
    sbc hl,bc
    jp z,ARR_B_UNCACHE
    or a
    ret
.full:
    pop hl
    pop hl
    scf
    ret

; ARR_B_OWN: the old descriptor of the array ARR_DESC / ARR_ID name -> A:HL, Z = none. Destroys F, BC, DE.
ARR_B_OWN:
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
    ld a,(hl)
    ex de,hl
    ld e,a
    or h
    or l
    ld a,e
    ret

; ARR_B_COUNT: ARR_DESC+1..8 = the sizes, +9 = the element bytes -> +13..15 = the count, ARR_BYTES = the data bytes. Carry: 2^24 elements or 2^21 bytes and over. Destroys AF, BC, DE, HL.
ARR_B_COUNT:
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
    ret

; ARR_B_BANKS: A:HL -> A = ceil(A:HL / 8192); carry = 256 or more. Destroys C, HL.
ARR_B_BANKS:
    push de
    ld de,$1FFF
    add hl,de
    pop de
    adc a,0
    ld c,a
    and $E0
    scf
    ret nz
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
    ret

; ARR_B_FREE (P5.5): FREE() = the largest array a DIM could still take, in bytes, to a multiple of 16: (free banks above the floor + the claimed ones) x 8192 - DS_NEXT - 16 (the next descriptor).
; Out: carry clear, HL = it (up to 32,767); carry set = more: the float is in CALC_STACK[0] (HOME stores it). Destroys AF, BC, DE, HL.
ARR_B_FREE:
    ld a,(MGR_FREE_CNT)
    ld hl,MGR_FLOOR
    sub (hl)
    jr nc,.f
    xor a
.f:
    ld hl,MGR_DATA_BASE
    add a,(hl)
    ld hl,MGR_DATA_N
    add a,(hl)                  ; banks, at most 224
    ld b,a
    rrca
    rrca
    rrca
    and $1F
    ld c,a                      ; C:HL = banks x 8192
    ld a,b
    and 7
    rrca
    rrca
    rrca
    ld h,a
    ld l,0
    ld de,(DS_NEXT)
    or a
    sbc hl,de
    ld a,(DS_NEXT+2)
    ld b,a
    ld a,c
    sbc a,b
    ld c,a
    jr c,.zero
    ld de,16
    or a
    sbc hl,de
    ld a,c
    sbc a,0
    ld c,a
    jr c,.zero
    ld a,l
    and $F0
    ld l,a
    ld a,c
    or a
    jr nz,.big
    bit 7,h
    jr nz,.big
    or a
    ret
.zero:
    ld hl,0
    or a
    ret
.big:
    ld a,152                    ; the exponent byte if bit 23 is the top bit
.norm:
    bit 7,c
    jr nz,.done
    add hl,hl
    rl c
    dec a
    jr .norm
.done:
    ld de,CALC_STACK
    ld (de),a
    inc de
    ld a,c
    and $7F
    ld (de),a
    inc de
    ld a,h
    ld (de),a
    inc de
    ld a,l
    ld (de),a
    inc de
    xor a
    ld (de),a
    scf
    ret
    DS 13,0                      ; P12.5b pad: never run; no instruction starts at a watched address (t1:p33-banks-watched)

; ARR_B_LOAD: C = id, B = kind, L = the entry's low byte (HOME has moved it to the front). Out: carry set = not DIM'd (the entry stays empty). Keeps BC.
; The entry is built from a copy of the descriptor in ARR_DESC (DIM's scratch).
ARR_B_LOAD:
    ld h,HIGH RAM_ACACHE
.hl:                  ; P6.2b: (alias ARR_B_LOAD_HL) bank 0's wide access builds its scratch entry (WARR_ENT) here: HL = the entry, ARR_IDH = the id's high byte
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
    DS 13,0                     ; P6.2b stage B: NOPs in ARR_B_LOAD (the narrow descriptor load HOME's ACACHE_GET calls on a cache MISS, so it runs on narrow paths: +52 T a miss, +40 T net of ARR_PADA 3 -> 0; ARR_B_LOCATOR also gained +10 T a call for `ld a,(ARR_IDH)`), so that no instruction starts at the watched $25C8 / $25D4 (t1:p33-banks-watched; the stage-B code before this routine moved it)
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
    IF ARR_PADA > 0
    DS ARR_PADA, 0              ; P6.2/P6.3: NOPs (a pad inside this array routine; the routine is entered on a narrow cache miss as well), before the `inc l`, so that no instruction starts at the watched $25C8 (the code chain entries moved this routine 6 B)
    ENDIF
    inc l
    ld a,(ARR_DESC+9)
    ld (hl),a                   ; +7: element bytes
    inc l
    ex de,hl
    ld hl,ARR_DESC+3
    DS 3,0                      ; P6.1 (bank-2 ruling): a pad so that no instruction starts at the watched $25C8 (CAT_WORD; a found fault that predates P6.1: DIM only, 3 NOPs)
    DS 6,0                      ; P6.1 (code review M1 retune, the manager's $FFFF cursor store moved this routine 6 B): 6 more NOPs so that no instruction starts at the watched $25D4 (a second DS line: the listing shows 3 bytes of a pad at a watched address)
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
    DS 1,0                      ; P12.5b pad: never run; no instruction starts at a watched address (t1:p33-banks-watched)

; ---- P5.3 (docs/parts/P5.3.md 1.3-1.5): the Array Store. Logical banks 0 .. MGR_ST_N-1, data addresses from 16; an entry is 16-aligned: the descriptor (16 B, data address = entry + 48),
; the name's length, 31 B of name, the data padded to 16. MGR_DATA_BASE = MGR_ST_N, so the run arrays lie above. The store changes only while the run arrays are released.

; ARR_B_RESET: the array reset: the data banks released, the data space starts above the store, the cache empty. Destroys AF, BC, DE, HL.
ARR_B_RESET:
    ld hl,(RAM_GEN)             ; P12.5b: a new generation of strings and arrays (a T_SAVE frame's saved block is then gone)
    inc hl
    ld (RAM_GEN),hl
    ld a,MGR_H_DATA
    call MGR_RELEASE            ; (a count of 0 does nothing)
    ld hl,RAM_HEAP              ; P5.4: the string heap's pages went with the data banks: no page, empty lists
    ld de,RAM_HEAP + 1
    ld bc,RAM_HEAP_SIZE - 1
    ld (hl),0
    ldir
    ld a,(MGR_ST_N)
    ld (MGR_DATA_BASE),a
    ld e,a
    rrca
    rrca
    rrca
    and $E0
    ld h,a
    ld l,16
    ld (DS_NEXT),hl             ; DS_NEXT = MGR_ST_N x 8192 + 16
    ld a,e
    rrca
    rrca
    rrca
    and $1F
    ld (DS_NEXT+2),a
    call ARR_B_NOHOLE           ; P12.5b
    xor a
    ld hl,ACACHE_ORDER
    ld b,8
.order:
    ld (hl),a
    inc hl
    add a,16
    djnz .order
ARR_B_RESET_END:                ; falls into ARR_B_UNCACHE
    ASSERT ARR_B_RESET_END == ARR_B_UNCACHE
; ARR_B_UNCACHE: all eight descriptor cache entries emptied (every change of an array locator by DIM, a bind or a restore, P12.5b). Out: carry clear. Destroys AF, B, DE, HL.
ARR_B_UNCACHE:
    ld hl,RAM_ACACHE + 1
    ld de,16
    ld b,8
.empty:
    ld (hl),d
    add hl,de
    djnz .empty
    or a
    ret

; ARR_B_RELEASE (P12.5b): HL -> a local array's locator (the frame's restore, same generation): its block, [descriptor, descriptor + 16 + data to 16), goes back. The last block lowers DS_NEXT, and with
; it the hole below if that ends there; another joins the hole (one, at RAM_GEN + 2: [start 3][end 3]) when it touches it, else becomes the hole. Nothing: not DIM'd, or a block of the store. Destroys AF, BC, DE, HL.
ARR_B_RELEASE:
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld a,(hl)
    ex de,hl                    ; A:HL = the descriptor
    ld d,a
    or h
    or l
    ret z
    ld a,d
    ld (ARR_LIN),hl             ; ARR_LIN = the start
    ld (ARR_LIN+2),a
    call ARR_B_BANK             ; E = its logical bank
    ld a,(MGR_ST_N)
    ld d,a
    ld a,e
    cp d
    ret c
    ld hl,(ARR_LIN)
    ld a,(ARR_LIN+2)
    call ARR_B_SHOW
    ld de,9
    add hl,de
    ld a,(hl)                   ; element bytes
    ld de,13 - 9
    add hl,de
    call ARR_B_MUL              ; A:HL = data bytes
    ld de,15 + 16
    add hl,de
    adc a,0
    ld c,a
    ld a,l
    and $F0
    ld l,a                      ; C:HL = the block's size
    ld de,(ARR_LIN)
    add hl,de
    ld a,(ARR_LIN+2)
    adc a,c
    ld (ARR_BYTES),hl           ; ARR_BYTES = the end
    ld (ARR_BYTES+2),a
    ld hl,ARR_BYTES
    ld de,DS_NEXT
    call ARR_B_EQ3
    jr nz,.inner
    ld hl,ARR_LIN               ; the last block
    ld de,DS_NEXT
    call ARR_B_CP3
    ld hl,RAM_GEN + 5
    ld de,DS_NEXT
    call ARR_B_EQ3
    ret nz
    ld hl,RAM_GEN + 2           ; the hole was below it
    ld de,DS_NEXT
    call ARR_B_CP3
    jr ARR_B_NOHOLE
.inner:
    ld hl,ARR_BYTES
    ld de,RAM_GEN + 2
    call ARR_B_EQ3
    ld hl,ARR_LIN
    ld de,RAM_GEN + 2
    jr z,ARR_B_CP3              ; it ends where the hole starts
    ld de,RAM_GEN + 5
    call ARR_B_EQ3
    ld hl,ARR_BYTES
    ld de,RAM_GEN + 5
    jr z,ARR_B_CP3              ; it starts where the hole ends
    ld de,RAM_GEN + 5           ; apart: it is the hole now
    call ARR_B_CP3
    ld hl,ARR_LIN
    ld de,RAM_GEN + 2
ARR_B_RELEASE_END:              ; falls into ARR_B_CP3
    ASSERT ARR_B_RELEASE_END == ARR_B_CP3
ARR_B_CP3:                      ; 3 bytes (HL) -> (DE). Destroys BC
    ld bc,3
    ldir
    ret
ARR_B_EQ3:                      ; Z = the 3 bytes at HL and DE are equal. Destroys AF, B, DE, HL
    ld b,3
.l:
    ld a,(de)
    cp (hl)
    ret nz
    inc de
    inc hl
    djnz .l
    ret
ARR_B_NOHOLE:                   ; the hole emptied. Destroys AF, B, HL
    ld hl,RAM_GEN + 2
    ld b,6
    xor a
.z:
    ld (hl),a
    inc hl
    djnz .z
    ret

; ARR_B_CLEAR: CLEAR in a program: the reset, then the stored arrays bound again (the store cannot have changed inside a session, so no error path).
ARR_B_CLEAR:
    call ARR_B_RESET
    ld a,(MGR_ST_N)
    or a
    ret z                       ; an empty store: no symbol walk
    jp ARR_B_BIND

; ARR_B_NEW: NEW releases the store (the run arrays first, at the old base).
ARR_B_NEW:
    ld a,MGR_H_DATA
    call MGR_RELEASE
    ld a,(MGR_ST_N)
    ld (MGR_DATA_N),a
    xor a
    ld (MGR_DATA_BASE),a
    ld (MGR_ST_N),a
    jp ARR_B_RESET              ; releases banks 0 .. N-1, then base 0

; ---- P6.2 (plan review H1): the walker over the compile space's records, for ARR_B_BIND, its check and ARR_B_FIND. A cursor is HL = a record in slot 2 and D = its L (the map index of its bank); a record is valid only
; while slot 2 shows its bank, so the callers keep the cursor on the stack across the Array Store's maps and CSW_NEXT shows it again. Records: [rec_len][kind][namelen][index:2][next:3][name][extra] (P6.2b: index 2 bytes, name at +8).
CSW_SHOW:                       ; D = L: slot 2 shows its bank (R8: a poll first). Keeps DE, HL; carry clear. Destroys A
    push hl
    push de
    ld h,HIGH RAM_MAP
    ld l,d
    ld e,(hl)
    ld a,(WIN_SH)               ; CR-2: slot 2 already shows it (the shadow agrees with the register): no poll, no write
    cp e
    jr z,.hit
    call CHIP_IDLE
    call MAP_S2
.hit:
    pop de
    pop hl
    or a
    ret
CSW_FIRST:                      ; -> carry = no record; else HL = the first record (shown), D = CS_L0
    ld hl,(RAM_SYM + $05)
    ld a,h
    or l
    scf
    ret z
    ld hl,CS_LOG0
    ld d,CS_L0
    jr CSW_SHOW
CSW_NEXT:                       ; the cursor's bank is shown again, then -> the next record (shown); carry = past the last. H1: bounded by SYM_END_V (outside a compile the 0 there is not guaranteed after an undo)
    call CSW_SHOW
    ld a,(hl)
    add a,l
    ld l,a
    jr nc,.at
    inc h
.at:                            ; HL = the next place in bank D (shown)
    ld a,(RAM_SYM + $09)
    cp d
    jr nz,.in
    ld a,(RAM_SYM + $07)
    cp l
    jr nz,.in
    ld a,(RAM_SYM + $08)
    cp h
    scf
    ret z                       ; SYM_END_V: past the last record (an undone statement's bytes may lie beyond it)
.in:
    ld a,(hl)
    or a
    jr nz,CSW_SHOW
    dec d
    ld hl,CS_LOWIN
    call CSW_SHOW
    jr .at
    IF CSW_PAD > 0
    DS CSW_PAD, 0
    ENDIF
    ;              ; P6.2: a pad (never executed) so that no instruction starts at a watched fetch address in $2000-$3FFF (t1:p33-banks-watched; retuned like P6.1's)

; ARR_B_BIND: every array symbol of the compiled program that the store holds (kind and name) gets the entry's address as its locator. Out: carry = a stored array's dimension count or string
; width differs from the program's DIM (its locator is not written). Does nothing after a failed VM_INIT. Destroys AF, BC, DE, HL.
ARR_B_BIND:
    ld a,(VM_HALTED)
    or a
    jr z,.go
    xor a
    ret
; ARR_B_CHECK: the same walk, writing no locator: asked before VM_INIT_SESSION moves the run tables (no VM_HALTED test: it is still the last statement's).
.check:
    DS 1,0                      ; P6.1 (bank-2 ruling): a pad so that no instruction starts at the watched $263E (VIDEO_IN); once a RUN
    ld a,(MGR_ST_N)
    or a
    ret z
    ld a,1
    jr .walk
.go:
    xor a
.walk:
    ld (AS_CHECK),a
    xor a
    ld (AS_BAD),a
    call CSW_FIRST              ; P6.2 (plan review H1): the records are in compile banks; the cursor (HL, D) is kept on the stack across the store's maps
    jp c,.end
.sym:
    push hl
    push de
    inc hl
    ld a,(hl)                   ; the symbol's kind (2 numeric array, 3 string array, as the descriptor's)
    cp 2
    jr c,.next
    cp 4
    jr nc,.next
    ld (AS_KIND),a
    inc hl
    ld a,(hl)
    ld (AS_NLEN),a
    ld c,a
    ld b,0
    inc hl
    ld a,(hl)
    ld (AS_IDX),a
    inc hl
    ld a,(hl)                   ; P6.2b: the index is 2 bytes; its h is ARR_IDH while this record is bound (ARR_B_LOCATOR adds it; cleared at .next)
    ld (ARR_IDH),a
    inc hl
    inc hl
    inc hl
    inc hl                      ; the name is at +8
    ld de,ARR_NAME              ; R4: the name leaves the compile bank before the store is mapped
    ldir
    ld a,(hl)                   ; extra: dimensions (numeric) or 1 (string)
    ld (AS_DIMS),a
    inc hl
    bit 0,(hl)                  ; P12.5b: no DIM in the text (a head's name only): it takes no stored array
    jr z,.next
    inc hl
    ld a,(hl)                   ; a string: the width
    ld (AS_WIDTH),a
    call ARR_LIM_ALL
    call ARR_ST_FIND
    jr c,.unmap
    ld a,(hl)
    rrca
    rrca
    rrca
    rrca
    and 3
    inc a
    ld c,a
    ld a,(AS_DIMS)
    cp c
    jr nz,.bad
    ld a,(AS_KIND)
    cp 3
    jr nz,.put
    ld de,9
    add hl,de
    ld a,(AS_WIDTH)
    cp (hl)
    jr nz,.bad
.put:
    ld a,(AS_CHECK)
    or a
    jr nz,.unmap
    ld a,(AS_KIND)
    ld b,a
    ld a,(AS_IDX)
    ld c,a
    call ARR_B_LOCATOR
    ld de,(ST_CUR)
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    ld a,(ST_CUR+2)
    ld (hl),a
    jr .unmap
.bad:
    ld a,1
    ld (AS_BAD),a
.unmap:
.next:
    xor a
    ld (ARR_IDH),a
    pop de
    pop hl
    call CSW_NEXT
    jp nc,.sym
.end:
    call CHIP_IDLE
    call MAP_POOL
    call ARR_B_UNCACHE          ; the locators may have moved: after a stop in a PROC the cache still held the PROC's array (night fix F)
    ld a,(AS_BAD)
    or a
    ret z
    scf
    ret

; ARR_B_FIND (SAVE): AS_KIND / AS_NLEN / ARR_NAME -> ARR_DESC = the descriptor of the live array of a valid session, else of the stored one. Out: carry = neither.
ARR_B_FIND:
    ld a,(RAM_SYM + $2A)
    or a
    jr z,.store
    call CSW_FIRST
    jr c,.store
.sym:
    push hl
    push de
    inc hl
    ld a,(AS_KIND)
    cp (hl)
    jr nz,.other
    inc hl
    ld a,(AS_NLEN)
    cp (hl)
    jr nz,.other
    ld b,a
    inc hl
    ld a,(hl)                   ; the index lo
    push af
    inc hl
    ld a,(hl)                   ; P6.2b: its h (ARR_IDH for the locator below)
    ld (ARR_IDH),a
    inc hl
    inc hl
    inc hl
    inc hl                      ; the name is at +8
    ld de,ARR_NAME
    CALL FARCALL
    DB 3
    DW AF_NAME_CMP
    pop de                      ; D = the index
    jr nz,.other
    pop af
    pop af
    ld c,d
    ld a,(AS_KIND)
    ld b,a
    call ARR_B_LOCATOR
    xor a
    ld (ARR_IDH),a
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld a,(hl)
    ex de,hl
    ld d,a
    or h
    or l
    jr z,.store                 ; not DIM'd in the session
    ld a,d
    jr .copy
.other:
    pop de
    pop hl
    call CSW_NEXT
    jp nc,.sym
.store:
    xor a
    ld (ARR_IDH),a
    call CHIP_IDLE
    call MAP_POOL
    call ARR_LIM_ALL
    call ARR_ST_FIND
    jr c,.out
    ld hl,(ST_CUR)
    ld a,(ST_CUR+2)
.copy:
    call ARR_B_SHOW
    ld de,ARR_DESC
    ld bc,16
    ldir
    or a
.out:
    push af
    call CHIP_IDLE
    call MAP_POOL
    pop af
    ret

; ARR_B_STAGE (LOAD): ARR_DESC (bytes 0-9, 13-15) and the name cells -> the run arrays released, a new entry at the store's end. Out: ARR_DESC+10 = its data address, ST_NEW = the entry;
; carry = no room (nothing of the store changed). The new banks are the data holder's until ARR_B_COMMIT, so any reset frees them.
ARR_B_STAGE:
    call ARR_B_RESET
    call ARR_LIM_ALL
    ld hl,(ST_LIM)
    ld (ST_NEW),hl
    ld a,(ST_LIM+2)
    ld (ST_NEW+2),a
    ld hl,ARR_DESC
    call ARR_ENT_SIZE
    ld de,(ST_NEW)
    add hl,de
    ld b,a
    ld a,(ST_NEW+2)
    adc a,b
    call ARR_B_BANKS
    ret c
    ld hl,MGR_ST_N
    sub (hl)
    jr c,.have
    ld b,a
    call MGR_CLAIM_DATA         ; (0 banks: nothing)
    ret c
.have:
    ld hl,(ST_NEW)
    ld a,(ST_NEW+2)
    ld de,ST_HDR
    add hl,de
    adc a,0
    ld (ARR_DESC+10),hl
    ld (ARR_DESC+12),a
    ld hl,(ST_NEW)
    ld a,(ST_NEW+2)
    call ARR_B_SHOW
    ex de,hl
    ld hl,ARR_DESC
    ld bc,16
    ldir
    ld a,(AS_NLEN)
    ld (de),a
    inc de
    ld hl,ARR_NAME
    ld bc,31
    ldir
    call CHIP_IDLE
    call MAP_POOL
    or a
    ret

; ARR_B_COMMIT (LOAD): the staged entry joins the store; an older entry of the same kind and name goes (same size: the new one is copied over it; else the later ones move down), the banks are
; trimmed and every data address is set again. No BREAK poll and no I/O.
ARR_B_COMMIT:
    ld hl,MGR_DATA_N
    ld a,(MGR_ST_N)
    add a,(hl)
    ld (MGR_ST_N),a
    ld (MGR_DATA_BASE),a
    ld (hl),0
    ld hl,(ST_NEW)
    ld a,(ST_NEW+2)
    call ARR_B_SHOW
    call ARR_ENT_SIZE           ; A:HL = the new size
    ld (ARR_BYTES),hl
    ld (ARR_BYTES+2),a
    ld de,(ST_NEW)
    add hl,de
    ld b,a
    ld a,(ST_NEW+2)
    adc a,b
    ld (ST_NEXT),hl
    ld (ST_NEXT+2),a
    ld hl,(ST_NEW)
    ld (ST_LIM),hl
    ld a,(ST_NEW+2)
    ld (ST_LIM+2),a
    call ARR_ST_FIND            ; an older one below the new one
    jp c,.trim
    call ARR_ENT_SIZE           ; A:HL = the old size
    ld de,(ARR_BYTES)
    ld b,a
    or a
    sbc hl,de
    jr nz,.shift
    ld a,(ARR_BYTES+2)
    cp b
    jr nz,.shift2
    ld hl,(ST_NEW)              ; the same size: over the old one, the later entries stay
    ld (ARR_MA),hl
    ld a,(ST_NEW+2)
    ld (ARR_MA+2),a
    ld hl,(ST_CUR)
    ld (ARR_LIN),hl
    ld a,(ST_CUR+2)
    ld (ARR_LIN+2),a
    ld hl,(ST_NEW)
    ld (ST_NEXT),hl
    ld a,(ST_NEW+2)
    ld (ST_NEXT+2),a
    call ARR_ST_MOVE
    jr .trim
.shift:
    add hl,de                   ; (flags lost; B kept)
    jr .shifts
.shift2:
    add hl,de
.shifts:                        ; B:HL = the old size; DST = the old entry, SRC = DST + old size, LEN = end - SRC; end -= old size
    ld de,(ST_CUR)
    ld (ARR_LIN),de
    ld a,(ST_CUR+2)
    ld (ARR_LIN+2),a
    ld c,a
    add hl,de
    ld a,b
    adc a,c
    ld (ARR_MA),hl
    ld (ARR_MA+2),a
    ex de,hl                    ; A:DE = SRC
    ld c,a
    ld hl,(ST_NEXT)
    or a
    sbc hl,de
    ld (ARR_BYTES),hl
    ld a,(ST_NEXT+2)
    sbc a,c
    ld (ARR_BYTES+2),a
    ld hl,(ARR_LIN)
    ld de,(ARR_BYTES)
    add hl,de
    ld (ST_NEXT),hl
    ld a,(ARR_BYTES+2)
    ld c,a
    ld a,(ARR_LIN+2)
    adc a,c
    ld (ST_NEXT+2),a
    call ARR_ST_MOVE
.trim:
    ld hl,(ST_NEXT)
    ld a,(ST_NEXT+2)
    call ARR_B_BANKS            ; A = the banks wanted
    ld c,a
    ld a,(MGR_ST_N)
    sub c
    jr z,.fix
    ld (MGR_DATA_N),a
    ld a,c
    ld (MGR_DATA_BASE),a
    ld (MGR_ST_N),a
    ld a,MGR_H_DATA
    call MGR_RELEASE
.fix:
    ld a,(MGR_ST_N)
    ld (MGR_DATA_BASE),a
    call ARR_LIM_ALL
    call ARR_ST_START
.one:
    call ARR_ST_IN
    jr nc,.done
    call ARR_ST_SHOW
    push hl
    ld de,10
    add hl,de
    ex de,hl
    ld hl,(ST_CUR)
    ld bc,ST_HDR
    add hl,bc
    ex de,hl
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    ld a,(ST_CUR+2)
    adc a,0
    ld (hl),a
    pop hl
    call ARR_ST_ADV
    jr .one
.done:
    call CHIP_IDLE
    jp MAP_POOL

; ARR_ST_MOVE: ARR_BYTES bytes from data address ARR_MA to ARR_LIN (below it, so a forward copy), 256 at a time through CHUNK_BUF.
ARR_ST_MOVE:
    ld bc,256
    ld hl,(ARR_BYTES)
    ld a,(ARR_BYTES+2)
    or a
    jr nz,.n
    ld a,h
    or a
    jr nz,.n
    ld b,h
    ld c,l
    or l
    ret z
.n:
    push bc
    ld hl,(ARR_MA)
    ld a,(ARR_MA+2)
    call ARR_B_SHOW
    ld de,LN_CHUNK_BUF
    ldir
    pop bc
    push bc
    ld hl,(ARR_LIN)
    ld a,(ARR_LIN+2)
    call ARR_B_SHOW
    ex de,hl
    ld hl,LN_CHUNK_BUF
    ldir
    pop bc
    ld hl,(ARR_MA)
    add hl,bc
    ld (ARR_MA),hl
    ld hl,ARR_MA+2
    ld a,(hl)
    adc a,0
    ld (hl),a
    ld hl,(ARR_LIN)
    add hl,bc
    ld (ARR_LIN),hl
    ld hl,ARR_LIN+2
    ld a,(hl)
    adc a,0
    ld (hl),a
    ld hl,(ARR_BYTES)
    or a
    sbc hl,bc
    ld (ARR_BYTES),hl
    ld hl,ARR_BYTES+2
    ld a,(hl)
    sbc a,0
    ld (hl),a
    jr ARR_ST_MOVE

; ARR_LIM_ALL: ST_LIM = the store's end (16 when empty: no entry). Destroys AF, HL.
ARR_LIM_ALL:
    ld a,(MGR_ST_N)
    or a
    ld hl,16
    jr z,.set
    ld hl,(ST_NEXT)
    ld a,(ST_NEXT+2)
.set:
    ld (ST_LIM),hl
    ld (ST_LIM+2),a
    ret

ARR_ST_START:                   ; ST_CUR = the first entry
    ld hl,16
    ld (ST_CUR),hl
    xor a
    ld (ST_CUR+2),a
    ret
ARR_ST_IN:                      ; carry = ST_CUR < ST_LIM. Destroys AF, HL.
    ld hl,ST_LIM
    ld a,(ST_CUR)
    sub (hl)
    inc hl
    ld a,(ST_CUR+1)
    sbc a,(hl)
    inc hl
    ld a,(ST_CUR+2)
    sbc a,(hl)
    ret
ARR_ST_SHOW:                    ; HL = ST_CUR's window address, mapped
    ld hl,(ST_CUR)
    ld a,(ST_CUR+2)
    jp ARR_B_SHOW
ARR_ST_ADV:                     ; HL = the entry's window address: ST_CUR += its size
    call ARR_ENT_SIZE
    ld de,(ST_CUR)
    add hl,de
    ld (ST_CUR),hl
    ld hl,ST_CUR+2
    adc a,(hl)
    ld (hl),a
    ret
; ARR_ENT_SIZE: HL -> a descriptor -> A:HL = its entry's size (48 + the data, to 16). Destroys BC, DE.
ARR_ENT_SIZE:
    ld de,9
    add hl,de
    ld a,(hl)
    ld de,13 - 9
    add hl,de
    call ARR_B_MUL
    ld de,ST_HDR + 15
    add hl,de
    adc a,0
    ld e,a
    ld a,l
    and $F0
    ld l,a
    ld a,e
    ret
; ARR_ST_FIND: the entry of (AS_KIND, AS_NLEN, ARR_NAME) below ST_LIM. Out: carry = none; else ST_CUR = it, HL = its window address (mapped). Destroys AF, BC, DE.
ARR_ST_FIND:
    call ARR_ST_START
.l:
    call ARR_ST_IN
    ccf
    ret c
    call ARR_ST_SHOW
    ld a,(hl)
    and 3
    ld c,a
    ld a,(AS_KIND)
    cp c
    jr nz,.next
    push hl
    ld de,16
    add hl,de
    ld a,(AS_NLEN)
    cp (hl)
    jr nz,.np
    ld b,a
    inc hl
    ld de,ARR_NAME
    CALL FARCALL
    DB 3
    DW AF_NAME_CMP
.np:
    pop hl
    jr nz,.next
    or a
    ret
.next:
    call ARR_ST_ADV
    jr .l
    DS ARR_PADB, 0              ; NOPs, never run
