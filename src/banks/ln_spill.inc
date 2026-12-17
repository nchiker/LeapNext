; LeapNext P6.4 (docs/parts/P6.4.md; plan review D-N1..D-N8): the control stack's spill engine. Bank 0, after all other bank-0 code so that nothing before it moves (the entries are at the fixed SPILL_E_* addresses HOME names).
; A block is one claimed bank shown over slot 3: [prev bank:1][len:2][real return:3] then the frames (the oldest frames of the stack, byte for byte). The cut frame Fk (a T_CALL) stays in RAM with its return rewritten to
; [0][0][SPILL_MAGIC]; its real return is the block's header. Claims come from MGR_CLAIM_CODE (lowest free bank above the floor); blocks are released at the VM exit (SPILL_FREE).
SPILL_CSP           EQU RAM_SYM + $19       ; the control stack pointer: the same cell as HOME's VM_CSP (include/v2_layout.inc; asserted by t1:p64-spill); bank 0 cannot see HOME's name
T_FOR               EQU 1                   ; the frame tags (HOME's, exrom_v2_vm_core.asm)
T_CALL              EQU 2
T_PARAM             EQU 3
; SPILL_OUT: a push did not fit. Keeps BC and the machine stack. Out: carry = refused (nothing changed); carry clear = one block was spilled, the caller retries its push.
; S_max = H / 2 (H = RT_BOT - RT_LIMIT, at most 15,360 B, so it always fits one block), S_min = S_max / 4. The cut is the newest T_CALL whose end leaves S = RT_BOT - end in [S_min, S_max] older bytes.
SPILL_OUT:
    push bc
    ld   a, (SPILL_NB)
    cp   SPILL_MAX
    jr   nc, .no
    ld   hl, (RT_BOT)
    ld   de, (RT_LIMIT)
    or   a
    sbc  hl, de
    srl  h
    rr   l
    ld   b, h
    ld   c, l                       ; BC = S_max
    ld   a, h
    or   a
    jr   nz, .big
    ld   a, l
    cp   64
    jr   c, .no                     ; a tiny region: no spill (error 6 as before)
.big:
    ld   hl, (SPILL_CSP)
.walk:                              ; HL = a frame
    push hl
    ld   a, (hl)
    ld   e, T_FOR_LEN
    cp   T_FOR
    jr   z, .len
    ld   e, T_CALL_LEN
    cp   T_CALL
    jr   z, .len
    ld   e, T_PARAM_LEN
    cp   T_PARAM
    jr   nz, .bad                   ; an unknown tag: fail closed
.len:
    ld   d, 0
    add  hl, de
    ex   de, hl                     ; DE = the frame's end
    ld   hl, (RT_BOT)
    or   a
    sbc  hl, de                     ; HL = S, the bytes older than this frame
    jr   c, .bad                    ; the end is past RT_BOT: fail closed
    push hl
    or   a
    sbc  hl, bc
    jr   z, .rng
    jr   c, .rng
    pop  hl                         ; S > S_max: too new to cut at
    pop  hl
    ex   de, hl                     ; the next (older) frame
    jr   .walk
.rng:
    pop  hl                         ; HL = S
    push bc
    srl  b
    rr   c
    srl  b
    rr   c                          ; BC = S_min
    or   a
    sbc  hl, bc
    pop  bc
    jr   c, .bad                    ; S < S_min: no older frame can qualify
    pop  hl
    ld   a, (hl)
    cp   T_CALL
    jr   z, .cut
    ex   de, hl
    jr   .walk
.bad:
    pop  hl
.no:
    pop  bc
    scf
    ret
.cut:                               ; HL = Fk, DE = its end (Fk + 4)
    push de
    push hl
    call MGR_CLAIM_CODE             ; A = the bank; destroys BC, DE, HL
    jr   c, .nocl
    ld   b, a
    call CHIP_IDLE
    ld   e, b
    call MAP_S3
    ld   a, (SPILL_TOP)
    ld   (SPILL_WIN), a             ; prev
    ld   a, b
    ld   (SPILL_TOP), a
    pop  hl                         ; Fk
    pop  de                         ; its end (HL is that end again after the first ldir)
    inc  hl
    ld   de, SPILL_WIN + 3
    ld   bc, 3
    ldir                            ; the real return into the header; HL = the end e, DE = SPILL_WIN + SPILL_HDR
    ld   bc, (RT_BOT)
    ld   a, c
    sub  l
    ld   c, a
    ld   a, b
    sbc  a, h
    ld   b, a                       ; BC = S
    ld   (SPILL_WIN + 1), bc
    push bc
    ldir                            ; the S oldest bytes into the block; HL = RT_BOT
    pop  bc
    or   a
    sbc  hl, bc                     ; HL = e
    dec  hl
    dec  hl
    dec  hl                         ; Fk + 1
    xor  a
    ld   (hl), a
    inc  hl
    ld   (hl), a
    inc  hl
    ld   (hl), SPILL_MAGIC          ; the stub [0][0][SPILL_MAGIC]; HL = e - 1
    push bc
    push hl
    add  hl, bc
    ex   de, hl                     ; DE = RT_BOT - 1
    ld   bc, (SPILL_CSP)
    pop  hl
    push hl
    or   a
    sbc  hl, bc
    inc  hl
    ld   b, h
    ld   c, l                       ; BC = e - VM_CSP
    pop  hl
    lddr                            ; the kept part [VM_CSP, e) slides up by S to end at RT_BOT
    pop  bc
    ld   hl, (SPILL_CSP)
    add  hl, bc
    ld   (SPILL_CSP), hl
    ld   hl, SPILL_NB
    inc  (hl)
    pop  bc
    or   a
    ret
.nocl:                              ; the floor: carry, nothing changed
    pop  hl
    pop  de
    jr   .no

; SPILL_IN: the oldest RAM frame (a stub) has returned: VM_CSP = RT_BOT. Out: the newest block is back in RAM, VM_IP = its real return address, A = the real return bank, the bank is free again.
; SPILL_NB = 0 or VM_CSP not at RT_BOT is a corrupt state: error 7 (fail closed), never a return to $0000.
SPILL_IN:
    ld   a, (SPILL_NB)
    or   a
    jr   z, .bad
    ld   hl, (SPILL_CSP)
    ld   de, (RT_BOT)
    or   a
    sbc  hl, de
    jr   nz, .bad
    ld   a, (SPILL_TOP)
    ld   e, a
    call CHIP_IDLE
    call MAP_S3
    ld   bc, (SPILL_WIN + 1)
    ld   hl, (RT_BOT)
    or   a
    sbc  hl, bc
    ld   (SPILL_CSP), hl
    ex   de, hl
    ld   hl, SPILL_WIN + SPILL_HDR
    ldir
    ld   de, (SPILL_WIN + 3)
    ld   (VM_IP), de
    ld   a, (SPILL_WIN + 5)
    ld   c, a                       ; C = the real return bank
    ld   a, (SPILL_WIN)
    ld   b, a                       ; B = the next older block
    ld   a, (SPILL_TOP)
    ld   hl, SPILL_NB
    dec  (hl)
    call MGR_GIVE                   ; keeps BC
    ld   a, b
    ld   (SPILL_TOP), a
    ld   a, c
    ret
.bad:
    ld   a, 7
    jp   GATE_ERR

; SPILL_FREE: the VM exit (SPILL_NB is not 0): every block back to the manager, newest first. Slot 3 is left showing the last one: the exit's MAP_POOL puts the pool back.
SPILL_FREE:
    ld   a, (SPILL_NB)
    ld   b, a
    ld   a, (SPILL_TOP)
.l:
    ld   e, a
    call CHIP_IDLE
    call MAP_S3
    ld   a, (SPILL_WIN)             ; prev
    push af
    ld   a, e
    call MGR_GIVE                   ; keeps B
    pop  af
    djnz .l
    xor  a
    ld   (SPILL_NB), a
    ret

; P6.4 review M-3 (P6.2b stage 0): the three entries HOME names are a top-down block at the very top of bank 0 ($3FF6 / $3FF9 / $3FFC, one $FF byte after: t0 wants entry = $2010 + 3k), so code below grows freely and nothing ever moves again. A later HOME-visible entry goes below it ($3FF3, ...), with ASSERT $ <= its address.
    ASSERT $ <= SPILL_E_BASE
    DS SPILL_E_BASE - $, $FF
E_SPILL_OUT:  JP SPILL_OUT
E_SPILL_IN:   JP SPILL_IN
E_SPILL_FREE: JP SPILL_FREE
    ASSERT E_SPILL_OUT == SPILL_E_OUT && E_SPILL_IN == SPILL_E_IN && E_SPILL_FREE == SPILL_E_FREE && $ == $3FFF
