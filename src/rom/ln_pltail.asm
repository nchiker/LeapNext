; LeapNext P12.4 (docs/parts/P12.4.md 4.4): the music's slot-0 code, in the gap after the gate. It runs from the interrupt, so it must be in slot 0.
; Cold start: PL_ON = 0 before the first EI (RAM holds noise), then the keys' cold start.
PL_BOOT:
    xor a
    ld (PL_ON),a
    jp NK_INIT
; The interrupt's end (KBD_ISR_TICK jumps here with AF BC DE HL pushed). With a tune on: bank 1 over slot 1 for one tick, and $27, $32 and GATE_SHOWN put back. The gate is not used (GATE_NEW and GATE_JP are single cells).
PL_TAIL:
    ld a,(PL_ON)
    or a
    jr z,.out
    in a,($27)                ; the register the interrupted code had selected
    ld b,a
    ld a,(GATE_SHOWN)
    ld c,a
    push bc
    ld a,GATE_REG
    out ($27),a
    ld a,1
    ld (GATE_SHOWN),a         ; R4: the shadow before the OUT
    out ($2F),a
    call B1_E_PL
    pop bc
    ld a,GATE_REG
    out ($27),a
    ld a,c
    ld (GATE_SHOWN),a
    out ($2F),a
    ld a,b
    out ($27),a
.out:
    pop hl
    pop de
    pop bc
    pop af
    ret
PL_END:
