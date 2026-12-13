; ============================================================================
; kernel/graphics/ln_scr.asm -- LeapNext P3.5: the slot mapper of FILL's scratch banks (docs/parts/P3.5.md section 4). Slot 0 is the only code that writes a slot register (PLAN 1.8 R3, R4).
; FILL (bank 5) hides slot 2 ($4000-$5FFF: the seed stack and the touched-cell bits) and slot 3 ($6000-$7FFF: the bitmap band) for the statement only, under RAM banks fitted-2 .. fitted-5
; (the copy bank is fitted-1). Nothing in P3 holds a window in slots 2 or 3 (PLAN 1.4 gives them to P4's windows, which then keep a shadow of each and put it back: the mapper takes the previous
; value from its caller, which is $FF now).
; LN_SCRTOP: A = $18 - 2 (the banks fitted, less two) = the stack bank; the band banks are A-1, A-2, A-3. CARRY SET when the subtraction wrapped ($18 below 2): the caller must refuse (P3.5 code review L1). Destroys F.
; LN_SCRMAP: A = the slot register ($12 slot 2, $13 slot 3), E = the bank, $FF = stock again. Destroys AF. Both leave the register select where it was set last (every user selects before it writes).
; ============================================================================
LN_SCRTOP:
    ld   a, $18
    out  ($27), a
    in   a, ($2F)
    sub  2
    ret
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
; WIN_RESHOW: the error path (PLAN 1.8 R6 step 3; BREAK does not pass here: it halts at an opcode boundary where the windows are right), jumped to from CHIP_ERR_RESET AFTER the engine wait (R8: every slot write follows a not-busy poll). The shadows are marked unknown first, then the three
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
; MAP_DATA (P5.1, PLAN 1.6): E = a logical bank L -> slot 2 shows map[L], slot 3 map[L+1] (L = 255 takes map[0] as the second). A borrow of the window pair: MAP_POOL before anything reads the pool or the Array Store,
; and always before the next opcode boundary (BREAK halts there). One not-busy poll first (R8; CHIP_IDLE), hit or miss. Destroys AF, E, HL.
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
    ELSE
    ld   a, $FF
    ld   (WIN_CODE), a               ; 4a: the bytecode area is still stock RAM
    ENDIF
    ld   hl, $5B00
    ld   bc, $A000 - $5B00
    call MEM_FILL_ZERO               ; P4.5: the stock RAM under the windows (PEEK sees it): zero, not power-on noise (the slots are still stock here). Not the stock screen $4000-$5AFF, which the ROM never writes on a supported machine (P3.6)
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
