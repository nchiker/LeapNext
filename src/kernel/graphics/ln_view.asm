; ============================================================================
; kernel/graphics/ln_view.asm -- LeapNext P4.5: the address view (PLAN 1.7; docs/parts/P4.5.md 1.1). PEEK, POKE, USR and ... CODE see stock RAM at $4000-$9FFF, under the windows.
; Every slot write goes through MAP_Sn (ln_scr.asm, R3/R4) after a not-busy poll (R8; code that only restores after VIEW_IN issues no chip command in between).
; ============================================================================
; CHIP_IDLE: waits for the chip's engine. Destroys A and the flags; leaves register $52 selected.
CHIP_IDLE:
    ld   a, $52
    out  ($27), a
.w: in   a, ($2F)
    rlca
    jr   c, .w                   ; LOOP CI1 (the engine is never busy for more than one command)
    ret
; VIEW_IN: HL = address. In $4000-$9FFF, that slot shows stock RAM; else nothing. Destroys AF.
VIEW_IN:
    ld   a, h
    sub  $40
    cp   $60
    ret  nc
    call CHIP_IDLE
    push de
    ld   e, $FF
    ld   a, h
    sub  $40
    cp   $20
    jr   c, .s2
    cp   $40
    jr   c, .s3
    call MAP_S4
    pop  de
    ret
.s2: call MAP_S2
    pop  de
    ret
.s3: call MAP_S3
    pop  de
    ret
; VIEW_OUT: HL = the address VIEW_IN was given: the slot shows its window bank again. Destroys AF.
VIEW_OUT:
    ld   a, h
    sub  $40
    cp   $60
    ret  nc
    push de
    cp   $20
    jr   c, .p2
    cp   $40
    jr   c, .p3
    call MAP_P4
    pop  de
    ret
.p2: call MAP_P2
    pop  de
    ret
.p3: call MAP_P3
    pop  de
    ret
; MAP_STOCK3: slots 2, 3, 4 show stock RAM (PLAN's MAP_STOCK n). Keeps BC, DE, HL; returns NC (FP_RANGE's success exits jump here). Destroys A.
MAP_STOCK3:
    call CHIP_IDLE
    push de
    ld   e, $FF
    call MAP_S2
    call MAP_S3
    call MAP_S4
    pop  de
    or   a
    ret
; VIEW_RESHOW: the windows back after USR code (which may have left a command running and any slot changed) and at the end of a file command (FS_FILE .fin, which also runs when no view was opened). Keeps every register but AF.
VIEW_RESHOW:
    call CHIP_IDLE
    jp   WIN_RESHOW
; OP_POKE's second half (OP_POKE is pinned: 10 B). HL = address, E = value.
OP_POKE_V:
    call VIEW_IN
    ld   (hl), e
    call VIEW_OUT
    jp   (iy)
; PEEK(address) and USR(address), moved whole from HOME chunk 1 (BUILTIN_FN_JUMP_TABLE reaches them by name).
BUILTIN_FN_PEEK:
    call VM_POP_ADDR             ; HL = address (QUAL Q-32)
    call VIEW_IN
    ld   e, (hl)
    call VIEW_OUT
    ld   l, e
    ld   h, 0
    jp   VM_PUSH_INT             ; RC shrink: TAG_INT + VM_PUSH
; USR(addr): the user's code runs with slots 2-4 stock, whatever its address; its closing RET returns here with the result in HL (the Sinclair convention).
BUILTIN_FN_USR:
    call VM_POP_ADDR             ; HL = address (QUAL Q-32)
    call MAP_STOCK3
    call VM_CALL_USR_TRAMPOLINE
    call VIEW_RESHOW
    bit  7, h
    jp   nz, VM_PUSH_U16         ; QUAL (L-C): unsigned, 0..65535
    jp   VM_PUSH_INT             ; RC shrink: TAG_INT + VM_PUSH
