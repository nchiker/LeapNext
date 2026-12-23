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
    push af                   ; P2.4 R6 step 8: keep the error code on the stack (FS_UNWIND loses A, B, C, D)
    ld a,(FS_OWN)
    or a
    jr z,.skip                ; no statement-owned storage handle: the 5 instructions above are the whole cost
    rst $30
    DB 6
    DW FS_E_UNWIND            ; bank 6 FS_UNWIND: DISCARD every owned handle (entry-table address $2022, ln_fs.inc)
.skip:
    pop af
    jp VM_ERR_COMMON
; P3.1 (PLAN 1.8 R6 step 4): called at the head of VM_ERR_COMMON, which every error path reaches (GATE_ERR jumps there, run-time errors). BREAK does not: it halts between instructions (VM_HALTED), where no window can be wrong; since P3.1 BREAK and immediate-command errors also skip the chip reset.
; Waits for the chip's engine to be idle, then puts the ROM's register set back ($4A = 1). Destroys A and the flags only.
CHIP_ERR_RESET:
    call CHIP_IDLE            ; P4.5: the poll, shared with the address view (kernel/graphics/ln_view.asm)
    ld a,$4A
    out ($27),a
    ld a,1
    out ($2F),a
    jp WIN_RESHOW             ; P4.3 (PLAN 1.8 R6 step 3): the windows back, after the engine wait above (R8); keeps all but AF
GATE_END:
    IFDEF V2_PRODUCTION
    INCLUDE "rom/ln_pltail.asm"   ; P12.4
    ENDIF
