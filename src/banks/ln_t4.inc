; LeapNext P2.2: the test routines every placeholder bank carries (T1, T4). BANK_NUMBER and OTHER (the other bank) come from the bank file.
; Code review L3: the entry-table entries carry labels (E_*) and the sites use them, so a reordered table cannot silently change what a site calls.
    INCLUDE "build/v2_crossbank.inc"
    ORG $2010
E_RET: JP T4_RET ; entry 0 ($2010 + 3*0)
E_MIX: JP T4_MIX ; entry 1 ($2010 + 3*1)
E_NEST: JP T4_NEST ; entry 2 ($2010 + 3*2)
E_BREAK: JP T4_BREAK ; entry 3 ($2010 + 3*3)
E_NEAR: JP T4_NEAR ; entry 4 ($2010 + 3*4)
E_HOME: JP T4_HOME ; entry 5 ($2010 + 3*5)
E_NEARERR: JP T4_NEARERR ; entry 6 ($2010 + 3*6)
E_HOMEERR: JP T4_HOMEERR ; entry 7 ($2010 + 3*7)
    DS $2030 - $, $FF           ; the door address $202D (OPEN_ENTRY) lies in this pad, not in an instruction
T4_RET:
    ret
T4_MIX:                         ; changes A, DE/HL, BC and the flags: a lost register or flag shows
    cpl
    ex de,hl
    inc bc
    scf
    ret
T4_NEAR:                        ; far call to this bank's own T4_MIX: the fast path from inside a bank
    CALL FARCALL
    DB BANK_NUMBER
    DW E_MIX
    ret
T4_NEST:                        ; HL = log pointer, B = depth, C = 0 normal / 1 error at the bottom; logs the bank shown on entry and on return
    ld a,(GATE_SHOWN)
    ld (hl),a
    inc hl
    dec b
    jr z,T4_NEST_BOTTOM
    CALL FARCALL
    DB OTHER
    DW E_NEST
    ld a,(GATE_SHOWN)
    ld (hl),a
    inc hl
    ret
T4_NEST_BOTTOM:
    ld a,c
    or a
    ret z
    ld a,90
    jp GATE_ERR
T4_BREAK:                       ; waits for BREAK (the ISR sets VM_HALTED), leaves by the error path with 66
    ld a,(VM_HALTED)
    or a
    jr z,T4_BREAK
    ld a,66
    jp GATE_ERR
T4_HOME:                        ; bank -> $FF -> back: a bank routine far-calls a bare RET in HOME chunk 1
    CALL FARCALL
    DB $FF
    DW CHUNK_REFILL.done
    ret
T4_NEARERR:                     ; E3 from a near-called routine: this bank's T4_NEST at depth 1, error mode
    ld bc,$0101
    CALL FARCALL
    DB BANK_NUMBER
    DW E_NEST
    ret
T4_HOMEERR:                     ; E11 in its P2-P3 form: an error raised inside a $FF callee
    CALL FARCALL
    DB $FF
    DW VM_ERR_ARRAY_SPACE
    ret
