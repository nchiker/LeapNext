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
LN_SCRMAP:
    out  ($27), a
    ld   a, e
    out  ($2F), a
    ret
