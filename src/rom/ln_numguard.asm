; LeapNext P4.4: NUM_PARSE_GUARD, in HOME chunk 1 (bank H). The compiler (bank 3) calls it through the gate for a literal above 65535 or with a '.' (the only compile-time use
; of the calculator, and the only compile-time path that unwinds with ld sp,(VM_RUN_SP): the unwind stays inside bank H, so no jp VM_ERR_* can land in bank 3).
; In: HL = the literal, B = 255. Out: carry clear: CALC_STACK[0] = the value, HL = the first character not used. Carry set: the value is beyond the float range.
NUM_PARSE_GUARD:
        ld de,.ovf
        push de
        ld (VM_RUN_SP),sp        ; a literal beyond the float range (VM_CALC_CHECK) unwinds to .ovf
        call NUM_PARSE_CALC
        pop de
        or a
        ret
.ovf:
        scf
        ret

; A bare RET in HOME chunk 1: the near/far control target of the gate tests and T5 (it was CHUNK_REFILL.done, which left HOME with the compiler).
HOME_RET:
        ret
