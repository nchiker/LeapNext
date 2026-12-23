; LeapNext P12.3 (docs/parts/P12.3.md): WHEN ERROR, bank 0's side: the block frames, the FOR and CLEAR removals and the error trap's search and unwind.
; Frames (tag first, lowest address = top): T_FOR 12 (a wide loop: two), T_CALL 4, T_PARAM 9, T_WHEN [4][handler lo][hi][bank] 4. The stack is SPILL_CSP .. RT_BOT.

; W_CUT: HL = a frame, DE = its length: it is removed, the frames above it slide down to its place (VM_CSP += DE). Destroys AF, BC, DE, HL.
W_CUT:
    push hl
    ld bc,(SPILL_CSP)
    or a
    sbc hl,bc
    ld b,h
    ld c,l                      ; BC = the bytes above the frame
    pop hl
    ld a,b
    or c
    jr z,.adv
    dec hl                      ; the source's last byte
    push hl
    add hl,de                   ; the destination's
    ex de,hl                    ; HL = the length
    ex (sp),hl                  ; HL = the source
    lddr
    pop de
.adv:
    ld hl,(SPILL_CSP)
    add hl,de
    ld (SPILL_CSP),hl
    ret

; FOR's re-entry after a WHEN_ON: HL = the loop's old frame, DE = its length. A T_WHEN above it: only that frame goes; else everything above goes with it. Destroys AF, BC, DE, HL.
W_FOR_DROP:
    ld b,h
    ld c,l
    ld hl,(SPILL_CSP)
.l:
    ld a,h
    cp b
    jr nz,.c
    ld a,l
    cp c
    jr z,.trunc
.c:
    ld a,(hl)
    cp T_WHEN
    jr z,.cut
    push de                     ; only T_FOR frames lie between (the search passed nothing else)
    ld de,T_FOR_LEN
    add hl,de
    pop de
    jr .l
.cut:
    ld h,b
    ld l,c
    jr W_CUT
.trunc:
    add hl,de
    ld (SPILL_CSP),hl
    ret

; FOR_POP with T_WHEN frames on top: the first frame below them must be the loop's; it alone goes.
W_FOR_POP:
    ld hl,(SPILL_CSP)
.l:
    ld de,(RT_BOT)              ; the bottom: the byte there is a variable's record, whose tag FLOAT reads as T_FOR
    or a
    sbc hl,de
    add hl,de
    jr z,.err
    ld a,(hl)
    cp T_WHEN
    jr nz,.f
    ld de,T_WHEN_LEN
    add hl,de
    jr .l
.f:
    cp T_FOR
    ld de,T_FOR_LEN
    jr z,W_CUT
.err:
    ld a,7
    jp GATE_ERR

; CLEAR: every T_FOR frame above the innermost T_CALL / T_PARAM goes; the T_WHEN frames stay.
W_CLEAR:
    ld hl,(SPILL_CSP)
.l:
    ld de,(RT_BOT)
    or a
    sbc hl,de
    add hl,de
    ret z
    ld a,(hl)
    cp T_WHEN
    ld de,T_WHEN_LEN
    jr z,.next
    cp T_FOR
    ret nz
    push hl
    ld de,T_FOR_LEN
    call W_CUT                  ; the frames below do not move: the next one is still at HL + 12
    pop hl
    ld de,T_FOR_LEN
.next:
    add hl,de
    jr .l

; ---- WHEN_ON / WHEN_OFF (A = 3 / 4): [handler lo][hi][bank] at VM_IP ----
W_WHEN:
    cp 5
    jp z,W_SAVEOP               ; P12.5b: opcode 125 (banks/ln_frames.inc)
    ld hl,(VM_IP)
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld c,(hl)                   ; DE = the handler, C = its bank
    inc hl
    ld (VM_IP),hl
    cp 4
    jr z,.off
    call W_FIND_WHEN            ; a re-entry (a loop round a block left by GOTO): the old frame goes, alone
    jr nz,.push
    push de
    push bc
    ld de,T_WHEN_LEN
    call W_CUT
    pop bc
    pop de
.push:
    push de
    ld a,T_WHEN_LEN
    call W_ALLOC                ; spills and retries; error 6 (keeps BC)
    pop de
    ld (hl),T_WHEN
    inc hl
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    ld (hl),c
    ld a,1
    ld (WH_LIVE),a
    ret
.off:
    call W_FIND_WHEN            ; this block's frame and everything above it go; absent (GOTO into the block): nothing
    ret nz
    ld de,T_WHEN_LEN
    add hl,de
    ld (SPILL_CSP),hl
    ret
; W_FIND_WHEN: DE = a handler's address, C = its bank -> Z: HL = that T_WHEN among the T_FOR and T_WHEN frames on top; NZ = none (never past another tag). Keeps BC, DE.
W_FIND_WHEN:
    ld hl,(SPILL_CSP)
.l:
    push de
    ld de,(RT_BOT)
    or a
    sbc hl,de
    add hl,de
    pop de
    jr z,.no
    ld a,(hl)
    cp T_FOR
    jr z,.for
    cp T_WHEN
    jr nz,.no
    push hl
    inc hl
    ld a,(hl)
    cp e
    jr nz,.n
    inc hl
    ld a,(hl)
    cp d
    jr nz,.n
    inc hl
    ld a,(hl)
    cp c
    jr nz,.n
    pop hl
    ret
.n:
    pop hl
    push de
    ld de,T_WHEN_LEN
    add hl,de
    pop de
    jr .l
.for:
    push de
    ld de,T_FOR_LEN
    add hl,de
    pop de
    jr .l
.no:
    or $FF
    ret

; ---- the error trap. Out: carry = no handler anywhere (nothing changed); else the stack is unwound to below the innermost T_WHEN, HL = its handler, A = the handler's bank ----
W_TRAP:
    ld hl,(SPILL_CSP)           ; first a search that changes nothing: the RAM frames, then each spill block's
    ld de,(RT_BOT)
    call W_SCAN
    jr z,.found
    ld a,(SPILL_NB)
    or a
    jr z,.none
    ld b,a
    ld a,(SPILL_TOP)
.blk:
    push bc
    ld b,a
    call CHIP_IDLE
    ld e,b
    call MAP_S3
    ld hl,(SPILL_WIN + 1)
    ld de,SPILL_WIN + SPILL_HDR
    add hl,de
    ex de,hl                    ; DE = the block's end
    ld hl,SPILL_WIN + SPILL_HDR
    call W_SCAN
    pop bc
    jr z,.found
    ld a,(SPILL_WIN)            ; the next older block
    djnz .blk
.none:
    scf
    ret
.found:
    ld hl,(SPILL_CSP)
    ld de,(RT_BOT)
    or a
    sbc hl,de
    add hl,de
    jr z,.bad
    ld a,(hl)
    cp T_WHEN
    jr z,.hit
    cp T_PARAM
    jr z,.param
    cp T_SAVE
    jr z,.save
    cp T_CALL
    jr z,.call
    cp T_FOR
    jr nz,.bad
    ld de,T_FOR_LEN
    add hl,de
    ld (SPILL_CSP),hl
    jr .found
.call:
    ld de,3
    add hl,de
    ld a,(hl)                   ; the return bank
    inc hl
    ld (SPILL_CSP),hl
    cp SPILL_MAGIC
    call z,SPILL_IN             ; the oldest RAM frame: the newest block comes back
    jr .found
.save:
    inc hl
    call W_SREST                ; HL = the frame's end
    ld (SPILL_CSP),hl
    jr .found
.param:
    inc hl                      ; the saved record [tag][lo][h]
    push hl
    ld a,(hl)
    inc hl
    ld c,(hl)
    inc hl
    ld b,(hl)                   ; a FLOAT record: its own id
    cp TAG_FLOAT
    jr z,.id
    inc hl
    ld c,(hl)
    inc hl
    ld b,(hl)                   ; else BIND put the id in the float bytes
.id:
    ld (W_ID),bc
    pop hl
    call W_PREST                ; HL = the frame's end
    ld (SPILL_CSP),hl
    jr .found
.hit:
    inc hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld a,(hl)
    inc hl
    ld (SPILL_CSP),hl
    ex de,hl
    or a
    ret
.bad:
    ld a,7
    jp GATE_ERR
; W_SCAN: HL = the first frame, DE = the end -> Z = there is a T_WHEN; NZ = none (or an unknown tag). Destroys AF, BC, HL.
W_SCAN:
    or a
    sbc hl,de
    add hl,de
    jr z,.no
    ld a,(hl)
    cp T_WHEN
    ret z
    ld bc,T_FOR_LEN
    cp T_FOR
    jr z,.len
    ld bc,T_CALL_LEN
    cp T_CALL
    jr z,.len
    ld bc,T_PARAM_LEN
    cp T_PARAM
    jr z,.len
    cp T_SAVE                   ; (the same length: asserted in ln_spill.inc)
    jr nz,.no
.len:
    add hl,bc
    jr W_SCAN
.no:
    or $FF
    ret
