; ============================================================================
; kernel/graphics/ln_scr.asm -- LeapNext P3.5 / P4.3 / P5.1: the window mappers, MAP_DATA and WIN_BOOT. Slot 0 is the only code that writes a slot register (PLAN 1.8 R3, R4).
; (P3.5's LN_SCRTOP, FILL's fixed banks by arithmetic, went at P5.1: FILL's banks are a claim of the memory manager, src/banks/ln_mgr.inc.)
; ============================================================================
; ---- P4.3 (docs/parts/P4.3.md 1.3): the shadow-checked window mappers; they replace LN_SCRMAP (which had no shadow). Slot 0 is the only code that writes a slot register (R3).
; MAP_S2/S3/S4: E = the bank -> slot 2/3/4 shows E; the shadow is written BEFORE the OUT (R4); a hit (shadow = E) skips both OUTs. Destroys AF. $FE in a shadow = unknown, never equal to a bank number.
MAP_S2:
    ld   a, (WIN_SH)
    cp   e
    ret  z
    ld   a, e
    ld   (WIN_SH), a
    ld   a, $12
    out  ($27), a
    ld   a, e
    out  ($2F), a
    ret
MAP_S3:
    ld   a, (WIN_SH + 1)
    cp   e
    ret  z
    ld   a, e
    ld   (WIN_SH + 1), a
    ld   a, $13
    out  ($27), a
    ld   a, e
    out  ($2F), a
    ret
MAP_S4:
    ld   a, (WIN_SH + 2)
    cp   e
    ret  z
    ld   a, e
    ld   (WIN_SH + 2), a
    ld   a, $14
    out  ($27), a
    ld   a, e
    out  ($2F), a
    ret
; MAP_P2/P3/P4: none -> the slot shows its own fixed bank from the WIN_* cells (WIN_POOL_LO, WIN_POOL_HI, WIN_CODE). Destroys AF, E. MAP_POOL (slots 2 and 3) falls into MAP_P3: it must stay between them.
MAP_P2:
    ld   a, (WIN_POOL_LO)
    ld   e, a
    jr   MAP_S2
MAP_POOL:
    call MAP_P2
MAP_P3:
    ld   a, (WIN_POOL_HI)
    ld   e, a
    jr   MAP_S3
MAP_P4:
    ld   a, (WIN_CODE)
    ld   e, a
    jr   MAP_S4
; WIN_RESHOW: the error path (PLAN 1.8 R6 step 3; BREAK does not pass here: it halts at an opcode boundary, where slots 2-3 may still show a data pair (P5.2) until the VM exit restores them), jumped to from CHIP_ERR_RESET AFTER the engine wait (R8: every slot write follows a not-busy poll). The shadows are marked unknown first, then the three
; windows are put back from the cells. Keeps every register but AF. Does nothing until WIN_BOOT has run (WIN_FIT = 0: a unit that never booted).
WIN_RESHOW:
    ld   a, (WIN_FIT)
    or   a
    ret  z
    push de
    ld   a, $FE
    ld   (WIN_SH), a
    ld   (WIN_SH + 1), a
    ld   (WIN_SH + 2), a
    call MAP_P2
    call MAP_P3
    call MAP_P4
    pop  de
    ret
; MAP_DATA (P5.1, PLAN 1.6): E = a logical bank L -> slot 2 shows map[L], slot 3 map[L+1] (L = 255 takes map[0] as the second). A borrow of the window pair: MAP_POOL before anything reads the pool or the Array Store.
; P5.2 (lazy restore): an array opcode leaves its data pair mapped, across opcode boundaries too (WIN_SH says what is shown); the VM exit does CHIP_IDLE, MAP_POOL. One not-busy poll first (R8; CHIP_IDLE), hit or miss. Destroys AF, E, HL.
MAP_DATA:
    call CHIP_IDLE
    ld   h, HIGH RAM_MAP
    ld   l, e
    ld   e, (hl)
    call MAP_S2
    inc  l
    ld   e, (hl)
    jp   MAP_S3
; WIN_BOOT: cold start, jumped to from the tail of MEM_COLD_INIT (the cells were cleared by its first fill). In: none. Ends by clearing the second range and returning to MEM_COLD_INIT's caller (jp MEM_FILL_ZERO).
; WIN_LIVE = 0 (P4.3a): the cells say stock ($FF), nothing is mapped and nothing halts; the second range is the old one ($8000..PROG_AREA_MAX-1).
; WIN_LIVE = 1 (P4.3b): halt below 64 banks (the 512K floor, OD19; the refusal screen is P4.5's), F-6/F-7/F-8 into the cells, the three windows shown, the three windows (24,576 B from $4000) cleared.
WIN_BOOT:
    ld   a, $18
    out  ($27), a
    in   a, ($2F)                    ; banks fitted
    IF WIN_LIVE
    cp   64
    jr   c, WIN_HALT
    ENDIF
    ld   (WIN_FIT), a
    IF WIN_LIVE
    sub  6
    ld   (WIN_POOL_LO), a            ; F-6
    dec  a
    ld   (WIN_POOL_HI), a            ; F-7
    dec  a
    IF WIN_CODE_LIVE
    ld   (WIN_CODE), a               ; F-8
    ld   (CODE_HEAD), a              ; P6.3: the first code bank
    ELSE
    ld   a, $FF
    ld   (WIN_CODE), a               ; 4a: the bytecode area is still stock RAM
    ENDIF
    ld   hl, $4000
    ld   bc, $A000 - $4000
    call MEM_FILL_ZERO               ; P4.5: the stock RAM under the windows (PEEK sees it): zero, not power-on noise (the slots are still stock here). Owner 2026-12-13: the stock screen $4000-$5AFF too; this is the ROM's only write there (P3.6), and only at cold start
WIN_BOOT_FILLED:                     ; the harness exempts exactly the fill called just above, before the first key wait (tools/machine.mjs bootFill)
    ld   a, $FE
    ld   (WIN_SH), a
    ld   (WIN_SH + 1), a
    ld   (WIN_SH + 2), a
    call MAP_P2
    call MAP_P3
    call MAP_P4
    ld   hl, $4000
    IF WIN_CODE_LIVE
    ld   bc, $6000                   ; the three windows: 24,576 B
    ELSE
    ld   bc, PROG_AREA_MAX - $4000 + (V2_CODE_LIMIT - V2_SOURCE_END)   ; 4a: the pair and the stock bytecode area
    ENDIF
    call MEM_FILL_ZERO
    rst  $30                         ; P5.1: the memory manager, once the window banks are known (bank 0)
    DB   0
    DW   MGR_E_INIT
    ret
    ELSE
    ld   a, $FF
    ld   (WIN_POOL_LO), a
    ld   (WIN_POOL_HI), a
    ld   (WIN_CODE), a
    ld   (WIN_SH), a
    ld   (WIN_SH + 1), a
    ld   (WIN_SH + 2), a
    ld   hl, $8000
    ld   bc, PROG_AREA_MAX - $8000
    jp   MEM_FILL_ZERO
    ENDIF
    IF WIN_LIVE
WIN_HALT:
    di
    rst  $30                         ; fewer than 64 banks fitted: unsupported (OD19). P4.5: bank 4 draws the refusal screen (the gate keeps A = banks fitted; interrupts stay off)
    DB   4
    DW   B4_E_REFUSE
    halt
    jr   $ - 1                   ; stay halted
    ENDIF
