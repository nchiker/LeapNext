; LeapNext P2.2: the far-call gate, in slot 0 room 1 ($0056-$00FF). CALL FARCALL / DB bank / DW target (6 B a site).
GATE_START:
FARCALL:
    ex (sp),hl                ; HL = &record, caller's HL kept at the stack top
    push af
    ld a,(GATE_SHOWN)
    cp (hl)                   ; Z = target bank already shown
    ld a,(hl)
    ld (GATE_NEW),a
    inc hl
    ld a,(hl)
    ld (GATE_JP+1),a
    inc hl
    ld a,(hl)
    ld (GATE_JP+2),a
    inc hl                    ; HL = the caller's return address (&record + 3)
    jr z,FARCALL_NEAR
FARCALL_FAR:
    pop af
    ex (sp),hl                ; HL = caller's HL; the return slot now holds &record + 3
    push hl
    ld hl,(GATE_SHOWN)        ; L = the bank to come back to
    ex (sp),hl                ; frame: [old bank][caller return]; HL = caller's HL
    push af
    ld a,GATE_REG
    out ($27),a
    ld a,(GATE_NEW)
    ld (GATE_SHOWN),a         ; R4: the shadow before the OUT
    out ($2F),a
    pop af
    call GATE_JP
FARCALL_BACK:
    ex (sp),hl                ; HL = the old bank word; the callee's HL goes on the stack
    push af
    ld a,GATE_REG
    out ($27),a
    ld a,l
    ld (GATE_SHOWN),a
    out ($2F),a
    pop af
    pop hl
    ret                       ; to &record + 3
FARCALL_NEAR:
    pop af
    ex (sp),hl
    jp GATE_JP
GATE_ERR:                     ; jp here from a bank routine with A = error code (R6: SP, CTX_BANK, shadow; then the Leap error path)
    ld sp,(VM_RUN_SP)
    ld b,a
    ld a,GATE_REG
    out ($27),a
    ld a,CTX_BANK
    ld (GATE_SHOWN),a
    out ($2F),a
    ld a,b
    jp VM_ERR_COMMON
GATE_END:
