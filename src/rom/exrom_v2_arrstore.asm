; ============================================================================
; rom/exrom_v2_arrstore.asm -- R10.9 Phase 2C: the persistent Array Store
; (architecture C: an EXROM-owned service with eager bind; see
; docs/R10_9_PHASE2B_REPORT.md and docs/R10_9_PHASE2C_REPORT.md).
;
; Store (segment 2, ARR2_BASE .. PAS_END):
;   entry = [len:2][kind:1 (2 numeric | 3 string)][namelen:1][name][descriptor]
;   descriptor = the tape body verbatim: [1][count:2]([width:1])[data]
; PAS_END is the absolute end of the store (ARR2_BASE when empty); it is set
; once at cold start (V2_EXROM_ENTRY) and by NEW -- never by MEM_INIT_V2.
; Scratch cells ASV_* and PAS_END live in include/v2_layout.inc.
;
; Contents: ARR_RUN_INIT (bind + validate, called by the shell between VM_INIT and
; VM_RUN and by CLEAR), ARR_OP_DIM / ARR_OP_DIM_STR (opcodes 63/64, reached through
; the two fixed jp slots below) and ARR_FIND (P2.1: the tape loader and saver are gone).
;
; Invariants: the store never moves or changes size during a RUN; ARR2_END >= PAS_END
; at all times; every mutation (LOAD ... ARRAY, NEW) is prompt-time and first discards
; the live arrays and symbol table (V2_CLEAR_ARRAYS).
; ============================================================================

; Fixed-address slots called/jumped to from HOME (the opcode table).
ARRSVC_TABLE:
    jp ARR_OP_DIM
    jp ARR_OP_DIM_STR

; ---- store iteration -------------------------------------------------------
; ARR_NEXT: HL = entry -> HL = the following entry; then ARR_AT_END.
; ARR_AT_END: CF set when HL is at/after the end of the store (HL preserved).
ARR_NEXT:
    ld e,(hl)
    inc hl
    ld d,(hl)
    dec hl
    add hl,de
ARR_AT_END:
    ld de,(PAS_END)
    push hl
    or a
    sbc hl,de
    pop hl
    ccf
    ret

; ARR_SLOT -- A = array index, C = kind (2/3) -> HL = &pointer slot.  Clobbers DE.
ARR_SLOT:
    ld hl,(RT_ARRPTR_PTR)
    bit 0,c
    jr z,.num
    ld hl,(RT_STRARRPTR_PTR)
.num:
    ld e,a
    ld d,0
    add hl,de
    add hl,de
    ret

; ARR_RUN_INIT -- the shell calls this between VM_INIT and VM_RUN.
; Overflow arrays start above the store.  Then the program's ARRAY symbols are
; walked once (cost O(symbols + arrays x entries), not O(entries x symbols)) and
; each one that has a (kind, name) entry in the store is published in its pointer
; slot.  A declared size or width that differs from the stored one fails the run
; before it starts (error 65) with the store untouched.
ARR_RUN_INIT:
    call V2_VERIFY_KTAB         ; the opcode table reaches ARR_DIM without a trampoline
    ld a,(VM_HALTED)
    or a
    ret nz                      ; VM_INIT refused the run
    ld hl,(PAS_END)
    ld (ARR2_END),hl
ARR_RUN_BIND:                   ; RC (session): bind the store without resetting segment 2
    xor a
    db $01                      ; ld bc,nn: swallows the 2-byte ld a,1 below (BC is free here)
ARR_RUN_CHECK:                  ; RC (session): only compare; CF = a declared size differs from the
    ld a,1                      ; stored one. Nothing is bound (the tables may not be carved yet)
    ld (ASV_CHECK),a
    ld hl,(PAS_END)
    ld a,h
    sub ARR2_BASE >> 8
    or l
    ret z                       ; PAS_END == ARR2_BASE: empty store, nothing to bind
    ld hl,(SYM_BASE_V)
.rec:
    ld a,(hl)
    or a
    ret z                       ; end of the compile symbol table
    push hl                     ; record
    inc hl
    ld c,(hl)                   ; kind
    ld a,c
    sub SYM_K_ARR
    cp 2
    jr nc,.next                 ; only numeric / string array symbols
    inc hl
    ld b,(hl)                   ; name length
    inc hl
    ld a,(hl)
    ld (ASV_IDX),a              ; array index
    inc hl                      ; -> name
    call ARR_FIND               ; NC: HL = store entry (keeps B, C)
    jr c,.next
    ld e,b
    ld d,0
    add hl,de
    ld de,4
    add hl,de                   ; HL = descriptor
    ld (ASV_DESC),hl
    inc hl                      ; -> stored count (+ width)
    pop de
    push de                     ; DE = symbol record
    ld a,b
    add a,4
    add a,e
    ld e,a
    jr nc,.nc
    inc d
.nc:                            ; DE -> declared size (+ width)
    ld b,c                      ; compare 2 bytes (numeric) / 3 (string)
.cmp:
    ld a,(de)
    cp (hl)
    jr nz,.mismatch
    inc hl
    inc de
    djnz .cmp
    ld a,(ASV_CHECK)
    or a
    jr nz,.next
    ld a,(ASV_IDX)
    call ARR_SLOT               ; C = kind -> HL = &slot
    ld de,(ASV_DESC)
    ld (hl),e
    inc hl
    ld (hl),d
.next:
    pop hl
    ld e,(hl)
    ld d,0
    add hl,de
    jr .rec
.mismatch:
    pop hl
    ld a,(ASV_CHECK)
    or a
    scf
    ret nz                      ; check only: CF
    ld a,65
    jp VM_ERR_COMMON            ; error 65 (ARRAY SIZE MISMATCH), VM halted

; ---- opcodes 63 / 64: DIM a(n) / DIM a$(n,w) -------------------------------
ARR_OP_DIM:
    ld c,SYM_K_ARR
    jr ARR_DIM
ARR_OP_DIM_STR:
    ld c,SYM_K_SARR
ARR_DIM:                        ; C = kind
    ld hl,(VM_IP)
    ld a,(hl)
    inc hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    bit 0,c
    jr z,.nw
    ld b,(hl)                   ; width
    inc hl
.nw:
    ld (VM_IP),hl
    ld (ASV_IDX),a
    push bc
    push de
    call ARR_SLOT               ; (A = index, C = kind)
    ld e,(hl)
    inc hl
    ld d,(hl)                   ; DE = current slot
    ld a,d
    cp ARR2_BASE >> 8
    jr c,.alloc                 ; 0 or a main-pool array: allocate
    ex de,hl
    call ARR_AT_END
    jr c,.alloc                 ; at/after PAS_END: an overflow array, allocate
    pop de                      ; slot points into the store: adopted
    pop bc
    jp (iy)                     ; RC: VM_RUN.loop (IY, set by VM_RUN)
.alloc:
    pop de
    pop bc
    ld a,d                      ; QUAL (Q-04): more than 16383 elements can never fit (and would
    cp $40                      ; overflow count*2 / count*width): OUT OF MEMORY, nothing allocated
    jp nc,VM_ERR_ARRAY_SPACE
    ld a,c
    ld (ASV_KIND),a
    ld a,(ASV_IDX)
    bit 0,c
    jr nz,.str
    call ARENA_ALLOC_NUMERIC    ; HOME core, unchanged
    ld bc,(VM_DIM_COUNT_TMP)
    sla c
    rl b                        ; BC = count*2
    ld de,3
    jr .fill
.str:
    ld c,b
    call ARENA_ALLOC_STRING
    ld bc,(VM_STRARR_ADDR_TMP)  ; count*width, cached by the allocator
    ld de,4
.fill:
    ld a,(VM_HALTED)
    or a
    jp nz,VM_RUN_LOOP           ; allocation failed: error already raised
    push bc
    push de
    ld a,(ASV_KIND)
    ld c,a
    ld a,(ASV_IDX)
    call ARR_SLOT
    ld c,(hl)
    inc hl
    ld b,(hl)                   ; BC = descriptor
    pop hl
    add hl,bc                   ; HL = first data byte
    pop bc                      ; BC = data length
    call KTAB_MEM_FILL_ZERO     ; D12: DIM zero-fills
    jp (iy)                     ; RC: VM_RUN.loop (IY, set by VM_RUN)

; ---- lookup (P2.1: the tape-side validator, loader and saver, V2_LOAD_ARRAY / ARR_VALIDATE / ARR_SAVE_STORE / V2_PAD_NAME, are gone; P5.3 gives the store files) ----

; ARR_FIND -- HL = name, B = name length, C = kind (2/3).
; NC: HL = the entry; CF: not in the store.
ARR_FIND:
    push hl
    pop ix
    ld hl,ARR2_BASE
    call ARR_AT_END
.l:
    ret c
    push hl
    inc hl
    inc hl
    ld a,c
    cp (hl)
    jr nz,.n
    inc hl
    ld a,b
    cp (hl)
    jr nz,.n
    inc hl
    push ix
    pop de
    push bc
    call NAME_CMP_FOLD
    pop bc
    jr nz,.n
    pop hl
    or a
    ret
.n:
    pop hl
    call ARR_NEXT
    jr .l

    ASSERT ((ARR2_LIMIT - 4) & $FF) >= IDENT_MAX_LEN
