; LeapNext P6.2b stage B (docs/parts/P6.2b.md 3.1, 3.2, 3.4, 3.5, 3.7): bank 0's wide-id code. Placed after the spill engine and below the entry block (ln_entries.inc).
;   W_CARVE / W_SESSION : the run-table carve and the session move with 16-bit counts (carry = refused: HOME raises error 64)
;   W_WIDE              : the eleven cold wide opcodes 109-119 (OPW_*), reached by OP_WIDE in HOME; carry set on return = HOME finishes the instruction (A = what)
;   W_IN                : INPUT's store into a wide target
; Visibility rule (review H1): while this bank runs, only HOME below $2000 is mapped. HOME routines below $2000 whose every normal path stays there are called directly (VM_POP,
; VM_SYM_ADDR16, ...); everything else is WFAR (a nested far call to HOME, CTX_BANK $FF). An error leaves by GATE_ERR with A = the code.
; The id16 of the opcode in hand is in W_ID [lo][h]; the wide float variable's 5 bytes are FLOATTAB[id16], its SYMTAB record is [TAG_FLOAT][lo][h].
    MACRO WFAR target
    CALL FARCALL
    DB $FF
    DW target
    ENDM

; ---- the carve ----
; W_N16: HL = a count's low-byte cell (the high byte is 5 below) -> DE = the count's slots = h x 256 + lo (also the id16 of the next name), NZ = h is not 0. Destroys AF, BC, HL.
W_N16:
    ld e,(hl)
    ld bc,-5
    add hl,bc
    ld d,(hl)
    ld a,d
    or a
    ret
; W_C252: HL = a count's low-byte cell -> A = 252 if h is not 0 else the low byte (RT_NUM_COUNT / RT_STR_COUNT). Destroys BC, HL.
W_C252:
    ld a,(hl)
    ld bc,-5
    add hl,bc
    ld b,a
    ld a,(hl)
    or a
    ld a,b
    ret z
    ld a,252
    ret
; W_CARVE: -> carry = refused (the tables do not fit above RT_LIMIT + H_MIN). Tables from RUN_TOP down: STRARR, ARR, STR, FLOAT (+8 temporaries when h = 0), SYM. Destroys all but IY.
W_CARVE:
    ld hl,WC_CNT
    call W_C252
    ld (WC_NUMCNT),a
    ld hl,WC_CNT + 1
    call W_C252
    ld (WC_STRCNT),a
    ld hl,RUN_TOP
    ld (RT_BOT),hl
    ld hl,W_CDESC
    ld b,5
.t:
    push bc
    push hl                     ; the descriptor
    ld a,(hl)                   ; the kind
    add a,LOW WC_CNT
    ld l,a
    ld h,HIGH WC_CNT
    call W_N16                  ; DE = slots, NZ = a wide count
    pop hl
    push hl
    inc hl
    ld c,(hl)                   ; C = bytes per slot
    inc hl
    inc hl
    ld a,(hl)                   ; the temporaries
    jr nz,.nt                   ; (the 252..255 of a wide page are slots already)
    add a,e
    ld e,a
    jr nc,.nt
    inc d
.nt:
    ld hl,0
    ld b,c
.m:
    add hl,de
    djnz .m                     ; HL = bytes (at most 20,480)
    ex de,hl
    ld hl,(RT_BOT)
    or a
    sbc hl,de
    jr c,.ref
    ld (RT_BOT),hl
    pop hl
    inc hl
    inc hl
    ld a,(hl)                   ; the pointer cell's low byte
    inc hl
    inc hl
    push hl                     ; the next descriptor
    ld l,a
    ld h,HIGH RAM_SYM
    ld de,(RT_BOT)
    ld (hl),e
    inc hl
    ld (hl),d
    pop hl
    pop bc
    djnz .t
    ld hl,(RT_BOT)
    ld de,(RT_LIMIT)
    or a
    sbc hl,de
    ret c
    ld de,H_MIN
    sbc hl,de
    ret c                       ; H_MIN: every runnable program keeps room for its control stack
    ld hl,(RT_BOT)
    ld (WC_CSP),hl
    or a
    ret
.ref:
    pop hl
    pop bc
    scf
    ret
W_CDESC:                        ; kind, bytes per slot, pointer cell, temporaries (0 = SYM_COUNTS + kind's count cell)
    DB 3, 3, LOW WC_STRARRPTR, 0
    DB 2, 3, LOW WC_ARRPTR, 0
    DB 1, 3, LOW WC_STRTAB, 0
    DB 0, 5, LOW WC_FLOATTAB, 8
    DB 0, 3, LOW WC_SYMTAB, 0

; W_SESSION: VM_INIT_SESSION's tail. The new bases (W_CARVE), then each table's existing slots moved to its new base, lowest table first (every base only moves down: an ascending LDIR),
; the new slots and the temporaries zeroed up to the base of the table above. Old counts and bases are the saved copies (SESS_SAVE_H / SESS_SAVE). Carry = refused.
W_SESSION:
    call W_CARVE
    ret c
    ld hl,W_CDESC + 20          ; the table backwards: SYM (the lowest table) first
    ld b,5
.t:
    push bc
    ld de,-4
    add hl,de
    push hl                     ; the descriptor
    ld a,(hl)                   ; the kind
    add a,LOW WC_SAVE
    ld l,a
    ld h,HIGH WC_SAVE
    call W_N16                  ; DE = the old slots
    pop hl
    push hl
    inc hl
    ld c,(hl)
    ld b,c
    ld hl,0
.m:
    add hl,de
    djnz .m
    ld b,h
    ld c,l                      ; BC = the bytes to keep
    pop hl
    push hl
    inc hl
    inc hl
    ld l,(hl)
    ld h,HIGH RAM_SYM           ; HL = the pointer cell
    ld e,(hl)
    inc hl
    ld d,(hl)                   ; DE = the new base
    ld a,l
    add a,WC_SAVE_OFS - 1
    ld l,a
    ld a,(hl)
    inc hl
    ld h,(hl)
    ld l,a                      ; HL = the old base
    ld a,b
    or c
    jr z,.k1
    ldir                        ; DE = the first byte to zero
.k1:
    pop hl
    push hl
    inc hl
    inc hl
    ld a,(hl)                   ; this table's pointer cell
    ld hl,RUN_TOP
    cp LOW WC_STRARRPTR
    jr z,.top                   ; the highest table ends at the top of the run region
    add a,2
    ld l,a
    ld h,HIGH RAM_SYM
    ld a,(hl)
    inc hl
    ld h,(hl)
    ld l,a                      ; HL = the base of the table above
.top:
    or a
    sbc hl,de
    ld b,h
    ld c,l                      ; BC = the bytes to zero (0 when the table did not grow)
    ex de,hl
    ld a,b
    or c
    call nz,MEM_FILL_ZERO
    pop hl
    pop bc
    dec b
    jp nz,.t
    or a
    ret

; ---- the cold wide opcodes ----
; W_WIDE: opcode (VM_IP - 1) 109..119. Out: carry clear = done (HOME `jp (iy)`); carry set: A = 0 FOR_INIT's skip, 1 FOR_NEXT's branch, 2 DIM, 3 DIM$, 4 INPUT n, 5 INPUT n$ (OP_WIDE in HOME).
W_WIDE:
    ld hl,(VM_IP)
    dec hl
    ld a,(hl)
    sub 109                     ; OPW_LOAD_N (include/ln_compile.inc; asserted in bank 3's compiler.asm); VM_OP_EXT_W bounds the opcode to 109..119
    add a,a
    ld c,a
    ld b,0
    ld hl,W_TAB
    add hl,bc
    ld e,(hl)
    inc hl
    ld d,(hl)
    push de
    ld hl,(VM_IP)
    ret                         ; -> the handler, HL = VM_IP (its first operand)
W_TAB:
    DW W_LOAD_N, W_STORE_N, W_LOAD_S, W_STORE_S, W_FOR_INIT, W_FOR_NEXT, W_PARAM_BIND, W_PARAM_UNBIND, W_INPUT_N, W_INPUT_S, W_ARR

W_FETCH:                        ; HL = VM_IP -> BC = id16 [C = lo, B = h], W_ID set, VM_IP past it
    ld c,(hl)
    inc hl
    ld b,(hl)
    inc hl
    ld (VM_IP),hl
    ld (W_ID),bc
    ret
W_SYM:                          ; -> HL = the wide variable's SYMTAB record
    ld hl,(W_ID)
    jp VM_SYM_ADDR16
W_FLT:                          ; -> HL = its FLOATTAB bytes
    ld hl,(W_ID)
    jp VM_FLOAT_ADDR16
W_SLOC:                         ; -> HL = its STRTAB locator
    ld hl,(W_ID)
    ld d,h
    ld e,l
    add hl,hl
    add hl,de
    ld de,(WC_STRTAB)
    add hl,de
    ret
W_ALLOC:                        ; A = a frame size -> HL = the frame (VM_CSP lowered). One spill and retry when the stack is full (P6.4; D-W4: never through SPILL_FOR/SPILL_PSP); refused: error 6. Keeps BC
    push af
    call VM_CS_ALLOC
    jr nc,.ok
    call SPILL_OUT
    jp c,W_ERR6
    pop af
    call VM_CS_ALLOC
    ret nc
    jp W_ERR6
.ok:
    pop af
    ret
W_ERR6:
    ld a,6
    jp GATE_ERR
W_OK:
    or a
    ret

; 109 WLOAD_N
W_LOAD_N:
    call W_FETCH
    call W_SYM
    ld a,(hl)
    inc hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    cp TAG_FLOAT
    jr z,.f
    ex de,hl
    call VM_PUSH
    jp W_OK
.f:
    call W_FLT
    ld de,CALC_STACK
    ld bc,5
    ldir
    WFAR VM_FLOAT_STORE_RESULT  ; a temporary (VM_TEMP_PICK: error 2 when all are live), its narrow index pushed
    jp W_OK

; 110 WSTORE_N (and the store half of FOR_INIT, PARAM_BIND, INPUT)
W_STORE_N:
    call W_FETCH
W_STORE_N_CORE:                 ; W_ID set: pop a value into the wide variable
    call VM_POP                 ; HL = value, A = tag
    cp TAG_FLOAT
    jr z,.f
    push af
    push hl
    call W_SYM
    pop de
    pop af
    ld (hl),a
    inc hl
    ld (hl),e
    inc hl
    ld (hl),d
    jp W_OK
.f:
    ld a,l
    call VM_FLOAT_ADDR          ; HL = the source's 5 bytes
    call W_FSTORE5
    jp W_OK
W_FSTORE5:                      ; HL = 5 bytes -> the wide variable's float (W_ID): the bytes and the record [TAG_FLOAT][lo][h]
    push hl
    call W_FLT
    ex de,hl
    pop hl
    ld bc,5
    ldir
    call W_SYM
    ld (hl),TAG_FLOAT
    inc hl
    ld de,(W_ID)
    ld (hl),e
    inc hl
    ld (hl),d
    ret

; 111 WLOAD_S: the string into the next temporary
W_LOAD_S:
    call W_FETCH
    WFAR VM_STR_ALLOC_TEMP      ; HL = a temporary's record, A = its index
    push af
    push hl
    call W_SLOC
    WFAR STR_VAR_W              ; HL = its record, its bank in slot 2
    pop de
    ld c,(hl)
    ld b,0
    inc bc
    ldir
    pop af
    ld l,a
    ld h,0
    ld a,TAG_STR
    call VM_PUSH
    jp W_OK

; 112 WSTORE_S (and INPUT n$'s store with A = the source)
W_STORE_S:
    call W_FETCH
    call VM_POP                 ; the source: a string index (a variable's or a temporary's)
    ld a,l
W_STORE_S_A:                    ; A = the source's index, W_ID set. The target keeps its block when the value fits it, else it gets a bigger one (error 64: the old value stays)
    WFAR STR_TO_TEMP            ; a variable source is copied to a temporary (its block would take slot 2), a temporary is itself; A = the temporary, HL = its record
    push hl                     ; the source record
    ld c,(hl)                   ; C = its length
    call W_SLOC                 ; HL = the target's locator
    push hl
    inc hl
    ld a,(hl)
    dec hl
    and $E0
    jr z,.none
    rlca
    rlca
    rlca
    ld b,a                      ; B = the class (1-5)
    ld a,c
    rrca
    rrca
    rrca
    and $1F
.sh:
    srl a
    djnz .sh
    jr z,.copy                  ; it fits
.grow:
    ld a,c
    call B0_STR_GROW            ; HL = the locator: carry = no block
    jr c,.full
.copy:
    pop hl
    WFAR STR_VAR_W              ; HL = the target's record (slot 2)
    ex de,hl
    pop hl
    ld c,(hl)
    ld b,0
    inc bc
    ldir
    jp W_OK
.none:
    ld a,c
    or a
    jr nz,.grow
    pop hl
    pop hl
    jp W_OK                     ; "" into a variable with no block: it stays empty
.full:
    ld a,64
    jp GATE_ERR

; 113 WFOR_INIT [lo][h][skip:3]. A wide loop is a PAIR of ordinary T_FOR frames in one 24-B allocation (size review S2): U = [T_FOR][$FF][limit:5][step:5] on top, L = [T_FOR][$FE][lo][h][8 spare].
; No narrow variable is above 251, so no narrow walker matches $FE / $FF: they skip both frames as they are. Bank 3 emits a second FOR_POP after a wide NEXT.
; W_FIND_FW: BC = id16 -> Z = found (HL = the pair's U frame); NZ = not found. Walks from VM_CSP over T_FOR frames only (a lone T_FOR 12 B, a pair 24 B); any other tag ends it.
W_FIND_FW:
    ld hl,(WC_CSP)
.l:
    ld de,(RT_BOT)
    or a
    sbc hl,de
    jr z,.none
    add hl,de
    ld a,(hl)
    cp T_FOR
    jr z,.for
    cp T_WHEN
    ret nz
    ld de,T_WHEN_LEN            ; P12.3: stepped over
    jr .skip
.for:
    inc hl
    ld a,(hl)
    inc a                       ; Z iff the var byte is $FF
    dec hl
    ld de,12
    jr nz,.skip
    push hl
    ld de,14
    add hl,de
    ld a,(hl)                   ; L's lo
    inc hl
    ld d,(hl)                   ; L's h
    pop hl
    cp c
    jr nz,.s24
    ld a,d
    cp b
    ret z
.s24:
    ld de,12
    add hl,de
.skip:
    add hl,de
    jr .l
.none:
    or $FF                      ; NZ
    ret
W_FOR_INIT:
    call W_FETCH                ; VM_IP at the skip operand
    call W_FIND_FW
    jr nz,.alloc
    ld de,24                    ; re-entered: drop the old pair of this variable and any loop abandoned above it (P12.3: only the pair, if a T_WHEN lies above)
    call W_FOR_DROP
.alloc:
    ld a,24
    call W_ALLOC
    ld (W_P),hl
    ld (hl),T_FOR
    inc hl
    ld (hl),$FF
    ld de,11
    add hl,de
    ld (hl),T_FOR
    inc hl
    ld (hl),$FE
    inc hl
    ld bc,(W_ID)
    ld (hl),c
    inc hl
    ld (hl),b
    ld hl,(W_P)
    ld de,7
    add hl,de
    call VM_FOR_POP5_AT         ; the step
    ld hl,(W_P)
    inc hl
    inc hl
    call VM_FOR_POP5_AT         ; the limit
    call W_STORE_N_CORE         ; v = start
    call W_PAST
    dec a
    jr nz,.run
    xor a
    scf
    ret                         ; already past the limit: HOME jumps to the skip operand
.run:
    ld hl,(VM_IP)
    inc hl
    inc hl
    inc hl
    ld (VM_IP),hl
    jp W_OK

; W_PAST: the loop frame is at VM_CSP, the variable W_ID -> A = 1 past the limit in the direction of the step, else 0 or $FF. Destroys all but IY.
W_PAST:
    call W_SYM
    ld a,(hl)
    inc hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    ld hl,(WC_CSP)
    inc hl
    inc hl                      ; -> limit
    or (hl)                     ; zero iff v is an INT and the limit a 16-bit integer
    jr nz,.calc
    inc hl
    inc hl
    ld a,(hl)
    inc hl
    ld h,(hl)
    ld l,a                      ; HL = limit
    ex de,hl                    ; HL = v, DE = limit
    call MATH_COMPARE16         ; A = $FF v < limit, 0 equal, 1 v > limit
    jr .dir
.calc:
    xor a
    ld (CALC_SP),a
    call W_PUSHV
    ld hl,(WC_CSP)
    inc hl
    inc hl
    WFAR VM_FLOAT_PUSH_RAW      ; the limit
    WFAR VM_CALC_SUB_STUB
    WFAR VM_CALC_CLASSIFY
.dir:
    ld hl,(WC_CSP)
    ld de,8
    add hl,de
    bit 7,(hl)
    ret z
    neg                         ; counting down: "past" means v < limit
    ret
W_PUSHV:                        ; the wide variable (W_ID) onto the calculator stack
    call W_SYM
    ld a,(hl)
    inc hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    or a
    jr nz,.f
    ex de,hl
    WFAR CALC_INT_TO_FP
    ret
.f:
    call W_FLT
    WFAR VM_FLOAT_PUSH_RAW
    ret

; 114 WFOR_NEXT [lo][h][branch:3]: A = 1, carry = taken (HOME branches through OP_FOR_NEXT.branch)
W_FOR_NEXT:
    call W_FETCH
    ld hl,(VM_IP)
    inc hl
    inc hl
    inc hl
    ld (VM_IP),hl               ; past the branch operand (.branch reads it at VM_IP - 3)
    call W_FIND_FW
    jr z,.found
    ld a,7                      ; NEXT without its FOR
    jp GATE_ERR
.found:
    ld (WC_CSP),hl              ; drop loops abandoned above it
    call W_SYM
    ld a,(hl)
    or a
    jr nz,.calc                 ; v is FLOAT
    ld hl,(WC_CSP)
    ld de,7
    add hl,de
    ld a,(hl)
    or a
    jr nz,.calc                 ; a FLOAT step
    inc hl
    inc hl
    ld c,(hl)
    inc hl
    ld b,(hl)                   ; BC = the step
    call W_SYM
    inc hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    ex de,hl                    ; HL = v
    or a
    adc hl,bc
    jp pe,.calc                 ; signed overflow: the FLOAT sum
    push hl                     ; v + step
    call W_SYM
    pop de
    inc hl
    ld (hl),e
    inc hl
    ld (hl),d
    jr .test
.calc:
    xor a
    ld (CALC_SP),a
    call W_PUSHV
    ld hl,(WC_CSP)
    ld de,7
    add hl,de
    WFAR VM_FLOAT_PUSH_RAW      ; the step
    WFAR VM_CALC_ADD_STUB
    ld hl,CALC_STACK
    call W_FSTORE5
.test:
    call W_PAST
    dec a
    jp z,W_OK                   ; past the limit: fall through to FOR_POP
    ld a,1
    scf
    ret

; 115 WPARAM_BIND: the T_PARAM frame (the old record and float bytes), then the argument is stored
W_PARAM_BIND:
    call W_FETCH
    ld a,T_PARAM_LEN
    call W_ALLOC
    ld (hl),T_PARAM
    inc hl
    push hl
    call W_SYM
    pop de
    ld bc,3
    ldir
    push de
    call W_FLT
    pop de
    ld bc,5
    ldir
    ld hl,-8                    ; P12.3: a saved record that is not FLOAT has dead float bytes: the id goes into the first two
    add hl,de
    ld a,(hl)
    cp TAG_FLOAT
    jr z,.s
    inc hl
    inc hl
    inc hl
    ld bc,(W_ID)
    ld (hl),c
    inc hl
    ld (hl),b
.s:
    jp W_STORE_N_CORE

; 116 WPARAM_UNBIND: the nearest T_PARAM frame (FOR frames of both kinds above it are dropped) is restored
W_PARAM_UNBIND:
    call W_FETCH
    ld c,T_PARAM
    call W_TOFRAME
    call W_PREST
    ld (WC_CSP),hl
    jp W_OK
; W_TOFRAME: C = a frame tag -> HL = the nearest such frame's byte after its tag (FOR frames dropped, WHEN stepped over); any other tag: error 7
W_TOFRAME:
    ld hl,(WC_CSP)
.l:
    ld de,(RT_BOT)
    or a
    sbc hl,de
    jr z,.err
    add hl,de
    ld a,(hl)
    cp c
    jr z,.f
    ld de,T_FOR_LEN
    cp T_FOR
    jr z,.over
    ld de,T_WHEN_LEN            ; P12.3: stepped over
    cp T_WHEN
    jr nz,.err
.over:
    add hl,de
    jr .l
.f:
    inc hl
    ret
.err:
    ld a,7
    jp GATE_ERR

; W_PREST: HL = a T_PARAM frame's saved record, W_ID = its variable -> the record and the float bytes back; HL = the frame's end. Destroys AF, BC, DE.
W_PREST:
    push hl
    call W_SYM
    ex de,hl
    pop hl
    ld bc,3
    ldir
    push hl
    call W_FLT
    ex de,hl
    pop hl
    ld bc,5
    ldir
    ret

; 117 / 118 WINPUT_N / WINPUT_S: the target is set up and HOME runs the narrow input routine from after its operand; its store comes back through W_IN
W_INPUT_N:
    call W_FETCH
    ld a,4
    jr W_INPUT
W_INPUT_S:
    call W_FETCH
    ld a,5
W_INPUT:
    ld c,a
    ld a,(W_ID)
    ld (VM_INPUT_TARGET_TMP),a
    ld a,(W_ID + 1)
    ld (WIDE_H),a
    ld a,c
    scf
    ret
; W_IN: INPUT's store (HOME VM_INPUT_STORE_W): A = the target's lo, C = 0 number / 1 string, B = a string's source index
W_IN:
    ld e,a
    ld a,(WIDE_H)
    ld d,a
    xor a
    ld (WIDE_H),a
    ld (W_ID),de
    ld a,c
    or a
    jp z,W_STORE_N_CORE
    ld a,b
    jp W_STORE_S_A

; 119 WARR [sub][lo][h] (+ [dims] for 6, 7; + [dims|width] for 4, 5): the array ops of ids 256 and up. No cache entry: bank 0 builds a scratch descriptor (WARR_ENT) from the locator for each access,
; HOME's ARR_MULTI_GO (far call) pops the subscripts and returns the element's window address, and the element is read or written here.
W_ARR:
    ld a,(hl)                   ; the sub-opcode
    inc hl
    call W_FETCH
    cp 4
    jr c,.one
    cp 6
    jr c,.dimop
    cp 8
    jr c,.n
    jr .dimn
.dimop:                         ; 4 DIM, 5 DIM$
    sub 2
    ld c,a                      ; C = 2 / 3 (the code HOME's .dim wants)
    ld hl,(VM_IP)
    ld a,(hl)
    inc hl
    ld (VM_IP),hl
    ld (ARR_N),a
    ld a,(W_ID)
    ld (ARR_ID),a
    ld a,(W_ID + 1)
    ld (ARR_IDH),a
    ld a,c
    scf
    ret
.dimn:
    xor a
    call W_ENTRY
    ld hl,(WARR_ENT + 2)
    xor a
    call VM_PUSH
    jp W_OK
.one:                           ; subs 0-3: one subscript; the class: 0 load, 1 store, 2 string load, 3 string store = the sub
    ld e,1
    ld d,a
    jr .go
.n:                             ; 6 LOADN, 7 STOREN
    sub 6
    ld d,a
    ld hl,(VM_IP)
    ld e,(hl)
    inc hl
    ld (VM_IP),hl
.go:
    ld a,e
    ld (ARR_N),a
    ld a,d
    ld (W_C),a
    bit 0,d
    jr z,.build                 ; a load
    call VM_POP                 ; a store: the value first, as the narrow handlers (DE is the new SP: the class is in W_C)
    ld c,a
    ld a,(W_C)
    bit 1,a
    ld a,c
    jr nz,.sv
    or a
    jr z,.sn
    cp TAG_FLOAT
    jr z,.sn
    ld a,11                     ; array type
    jp GATE_ERR
.sn:
    ld (W_Q),a
    ld (W_P),hl
    jr .build
.sv:
    ld a,l
    WFAR STR_TO_TEMP            ; the value is a temporary before the element is mapped (a variable's block would take the element's window)
    ld (W_P),a
.build:
    ld a,(W_C)
    call W_ENTRY
    ld hl,WARR_ENT
    ld (ARR_ENT),hl
    WFAR ARR_MULTI_GO           ; HL = the element's window address, the pair mapped
    ld a,(W_C)
    cp 2
    jr nc,.str
    rra
    jr c,.store
; numeric load
    ld a,(hl)
    or a
    jr nz,.lnf
    inc hl
    inc hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    or (hl)
    jr nz,.lnfs
    ex de,hl
    xor a
    call VM_PUSH
    jp W_OK
.lnfs:
    ld de,-4
    add hl,de
.lnf:                           ; HL = the element: into a float temporary (all four live: STACK OVERFLOW)
    ld de,CALC_STACK
    ld bc,5
    ldir
    ld a,(CALC_STACK)
    or a
    jr nz,.fs
    ld (CALC_STACK + 4),a       ; the temporary loses the small-integer mark
.fs:
    WFAR VM_FLOAT_STORE_RESULT
    jp W_OK
.store:                         ; numeric store
    ld a,(W_Q)
    or a
    jr nz,.sf
    ld de,(W_P)
    ld (hl),0
    inc hl
    ld a,d
    rla
    sbc a,a
    ld (hl),a
    inc hl
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    ld (hl),0
    jp W_OK
.sf:
    push hl
    ld a,(W_P)
    call VM_FLOAT_ADDR          ; HL = the source float
    pop de                      ; DE = the element
    ld a,(hl)
    ld bc,5
    ldir
    or a
    jp nz,W_OK
    dec de
    ld a,1
    ld (de),a                   ; byte 4 = 1: a FLOAT in the small-integer form
    jp W_OK
.str:
    bit 0,a
    jr nz,.ss
    push hl                     ; string load: the element's [len][content] into a fresh temporary
    WFAR VM_STR_ALLOC_TEMP
    pop de
    push af
    ld a,(de)
    ld c,a
    ld b,0
    inc bc
    ex de,hl                    ; HL = the element, DE = the temporary
    ldir
    pop af
    ld l,a
    ld h,0
    ld a,TAG_STR
    call VM_PUSH
    jp W_OK
.ss:                            ; string store: the temporary (W_P) cut to the element's width
    ex de,hl                    ; DE = the element
    ld hl,WC_STRCNT
    ld a,(W_P)
    sub (hl)
    add a,HIGH RAM_STRTMP
    ld h,a
    ld l,0
    ld c,(hl)
    inc hl
    ld a,(WARR_ENT + 7)
    dec a                       ; the most content bytes
    cp c
    jr nc,.lenok
    ld c,a
.lenok:
    ld a,c
    ld (de),a
    inc de
    or a
    jp z,W_OK
    ld b,0
    ldir
    jp W_OK
; W_ENTRY: A = the class (bit 1 = a string array), W_ID -> WARR_ENT = the array's cache-entry form, built from its locator; error 10 when it was never DIM'd. Destroys all but IY.
W_ENTRY:
    ld b,2
    bit 1,a
    jr z,.k
    inc b
.k:
    ld a,(W_ID + 1)
    ld (ARR_IDH),a
    ld a,(W_ID)
    ld c,a
    ld hl,WARR_ENT
    call ARR_B_LOAD.hl
    ld a,0
    ld (ARR_IDH),a
    ret nc
    ld a,10                     ; not DIM'd
    jp GATE_ERR
