; ============================================================================
; rom/ln_codebank.asm -- LeapNext P6.3 (docs/parts/P6.3.md, plan review P6.3_plan_review.md section 2): the VM's code-bank bodies.
; HOME chunk 1, after the last HOME code (D-N8). A code address is [lo][hi][bank] (lo/hi = a slot-4 address). WIN_CODE is the bank the VM is
; running in while a program runs (H1), so every borrower of slot 4 (MAP_P4) puts the running bank back. A transfer to the bank shown
; (WIN_SH+2 = the shadow of slot 4) is a plain VM_IP load; any other bank goes the far path: WIN_CODE first, then the chip poll (R8), then MAP_S4
; (R4: the shadow is written before the OUT). A taken transfer ends at VM_RUN.loop, which polls BREAK: a far jump polls it like any other.
; ============================================================================

; VM_JMP3: OP_JMP's body (table slots 6, 47, 52; OP_JMP at $1904 is a jp stub for JMPZ, CMP_JMPZ, CMP_VAR_JMPZ, AND_SC, OR_SC, FOR_INIT's fall-ins).
VM_JMP3:
    ld   hl, (VM_IP)
    ld   e, (hl)
    inc  hl
    ld   d, (hl)
    inc  hl                          ; HL -> the target's bank byte
    ld   a, (WIN_SH + 2)
    cp   (hl)
    jr   nz, VM_FAR_JMP
    ld   (VM_IP), de
    jp   VM_RUN.loop
VM_FAR_JMP:                          ; DE = the target address, HL -> its bank
    ld   a, (hl)
    ld   (VM_IP), de
VM_FAR_GO:                           ; A = the bank, VM_IP set
    call VM_FAR_C
    jp   VM_RUN.loop
; VM_FAR_C: A = a bank -> WIN_CODE := A, slot 4 shows it. Keeps BC and the stack; destroys AF, E.
VM_FAR_C:
    ld   (WIN_CODE), a
    call CHIP_IDLE                   ; destroys A
    ld   a, (WIN_CODE)
    ld   e, a
    jp   MAP_S4

; VM_FN_NEAR / VM_FN_FAR: OP_FOR_NEXT's taken branch (the check is in place at OP_FOR_NEXT.branch). HL -> the operand's bank byte.
VM_FN_NEAR:
    dec  hl
    ld   d, (hl)
    dec  hl
    ld   e, (hl)
    ld   (VM_IP), de
    jp   VM_RUN.loop
VM_FN_FAR:
    ld   hl, (VM_IP)
    dec  hl
    ld   a, (hl)
    dec  hl
    ld   d, (hl)
    dec  hl
    ld   e, (hl)
    ld   (VM_IP), de
    jr   VM_FAR_GO

; VM_CALL3: CALL, CALL_UDF (slots 15, 53). The frame is T_CALL [2][return lo][return hi][return bank]; the return bank is WIN_CODE.
; The order is today's (plan review M2): VM_IP = the target first, the far switch next, the overflow check last, so error 6 is raised with VM_IP and the shown bank at the target.
VM_CALL3:
    ld   hl, (VM_IP)
    ld   e, (hl)
    inc  hl
    ld   d, (hl)
    inc  hl
    ld   c, (hl)                     ; C = the target's bank
    inc  hl                          ; HL = the return address
    ld   a, (WIN_CODE)
    ld   b, a                        ; B = the return bank
    ld   (VM_IP), de
    push hl
    cp   c
    ld   a, c
    call nz, VM_FAR_C
.alloc:                          ; P6.4: SPILL_CALL retries here (B = the return bank, the pushed return address, VM_IP and the shown bank as they are)
    ld   hl, (VM_CSP)
    ld   de, -4
    add  hl, de
    ld   de, (RT_LIMIT)
    or   a
    sbc  hl, de
    jp   c, SPILL_CALL
    add  hl, de                      ; HL = the new frame
    ld   (VM_CSP), hl
    ld   (hl), T_CALL
    inc  hl
    pop  de                          ; DE = the return address
    ld   (hl), e
    inc  hl
    ld   (hl), d
    inc  hl
    ld   (hl), b
    jp   VM_RUN.loop

; VM_RET3: RET, RET_DEFFN (slots 16, 54). FOR frames above the CALL frame are skipped (a GOTO out of a loop leaks them); any other tag is the underflow.
VM_RET3:
    ld   hl, (VM_CSP)
.u: ld   de, (RT_BOT)
    or   a
    sbc  hl, de
    jp   z, VM_ERR_CALL_STACK_UNDERFLOW
    add  hl, de
    ld   a, (hl)
    cp   T_CALL
    jr   nz, .other
    inc  hl
    ld   e, (hl)
    inc  hl
    ld   d, (hl)
    inc  hl
    ld   a, (hl)                     ; the return bank
    inc  hl
    ld   (VM_CSP), hl
    ld   (VM_IP), de
    ld   hl, WIN_CODE
    cp   (hl)
    jp   nz, .far
    jp   (iy)
.far:
    jp   SPILL_FAR                   ; P6.4: a return to bank $FE is a refill (the magic test comes before VM_FAR_C); the jp (iy) below is not reached
    jp   (iy)
.other:
    ld   de, VM_FOR_FRAME_LEN
    cp   T_FOR
    jr   z, .skip
    ld   de, T_WHEN_LEN              ; P12.3: RET steps over (and so discards) a block's frame
    cp   T_WHEN
    jp   nz, VM_ERR_CALL_STACK_UNDERFLOW
.skip:
    add  hl, de
    jr   .u

; V2_CODE_HOME: a VM exit (end, error, BREAK) puts the first code bank back: WIN_CODE := CODE_HEAD, slot 4 shows it. After the editor's cursor
; has been placed (it reads the running bank) and before the editor draws. Destroys AF, E.
V2_CODE_HOME:
    ld   a, (CODE_HEAD)
    ld   (WIN_CODE), a
    call CHIP_IDLE
    jp   MAP_P4

; P6.4 (docs/parts/P6.4.md, plan review D-N2): the spill's HOME side, after V2_CODE_HOME so that no existing chunk-1 instruction moves. Bank 0 holds the engine (banks/ln_spill.inc);
; the three entries are fixed (SPILL_E_*). SPILL_OUT keeps BC and the machine stack; carry = refused (nothing changed) -> error 6 as before; carry clear = a block was spilled -> the push is retried.
SPILL_CALL:                          ; VM_CALL3's full-stack branch
    rst  $30
    DB   0
    DW   SPILL_E_OUT
    jp   c, VM_ERR_CALL_STACK_OVERFLOW
    jp   VM_CALL3.alloc
SPILL_FOR:                           ; OP_FOR_INIT's full-stack branch (C = the loop variable)
    rst  $30
    DB   0
    DW   SPILL_E_OUT
    jp   c, VM_ERR_CALL_STACK_OVERFLOW
    jp   OP_FOR_INIT.fresh
SPILL_PSP:                           ; VM_PARAM_SAVE_PUSH's full-stack branch (HL and DE are on the machine stack)
    rst  $30
    DB   0
    DW   SPILL_E_OUT
    jr   c, .err
    jp   VM_PARAM_SAVE_PUSH.retry
.err:
    pop  hl
    pop  de
    jp   VM_ERR_CALL_STACK_OVERFLOW
SPILL_FAR:                           ; VM_RET3.far: A = the return bank, VM_IP set. Magic first: WIN_CODE must never hold $FE
    cp   SPILL_MAGIC
    jr   z, SPILL_RET
    call VM_FAR_C
    jp   (iy)
SPILL_RET:                           ; the oldest RAM frame returned: refill from the newest block; A = the real return bank, VM_IP the real return
    rst  $30
    DB   0
    DW   SPILL_E_IN
    jp   SPILL_FAR
; V2_SPILL_EXIT: the shell's VM exit (replaces the call CHIP_IDLE after KTAB_VM_RUN): the spill banks go back (end, error and BREAK all pass here)
V2_SPILL_EXIT:
    xor  a
    ld   (WH_LIVE), a            ; P12.3: no error outside a run jumps into a finished run's block
    ; P10.1: DMA STOP, AY 2 silent, $08 back (bank 5, B5_E_HW): on every exit, so USR code, REG and a CBEEP that was cut short are covered too.
    ; P12.4: the hard exit (0: the tune stops) after an error or BREAK, and after a RUN whose tune loops; else the soft one (8: a tune goes on).
    ld   a, (VM_ERROR_CODE)
    or   a
    jr   nz, .hard
    ld   a, (V2_RUN_IS_STORED)
    dec  a
    jr   nz, .soft
    ld   a, (PL_LOOP)
    dec  a
    jr   z, .hard
.soft:
    ld   a, 8
    jr   .hw
.hard:
    xor  a
.hw:
    rst  $30
    DB   5
    DW   B5_E_HW
    ld   a, (MOT_USED)           ; P7.1: a program that used a motion word: the chip's drawn picture and "with flip" go back
    or   a
    call nz, MOT_EXIT
    ld   a, (SPILL_NB)
    or   a
    jp   z, CHIP_IDLE
    rst  $30
    DB   0
    DW   SPILL_E_FREE
    jp   CHIP_IDLE
