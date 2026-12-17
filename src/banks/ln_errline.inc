; P4.8 B3_E_ERRLINE (P6.5 e: moved here from bank 3, which keeps a far-call stub): after a run-time error. Out: carry clear, HL = the index of the stored line whose code holds VM_IP - 1;
; carry set = leave the cursor (BREAK, no session, a stale map, or the code is not the stored program's). Destroys AF, BC, DE, HL.
B3_ERRLINE_X:
        ld a,(RAM_VM + $83)       ; VM_ERROR_CODE
        cp 66                    ; BREAK is not an error
        jr z,.none
        ld a,(SESS_VALID)
        or a
        jr z,.none
        ld a,(LM_OK)
        or a
        jr z,.none
        ld hl,(RAM_VM)           ; VM_IP
        dec hl
        ld a,h
        cp $80
        jr c,.none               ; P6.3 (M2): VM_IP-1 below the window (a PROC body at $8000 that overflowed at entry): never read $7FFF
        call CHIP_IDLE           ; slot 4 shows the running bank (WIN_CODE: every borrower puts it back; a hit writes nothing)
        ld a,(WIN_CODE)
        ld e,a
        push hl
        call MAP_S4
        pop hl
        ld a,(CODE_TRAILER + 1)  ; its place in the chain (M6: "never ran" is decided by chain position, not by the bank number)
        ld b,a
        ld a,(SESS_CODE_IDX)
        cp b
        jr c,.none               ; a later bank than the program's end: a session statement that never ran
        jr nz,.prog
        ld de,(SESS_CODE_END)
        dec de                   ; the program's HALT: VM_IP just past it = an immediate statement that never ran (error 64)
        or a
        sbc hl,de
        jr nc,.none
        add hl,de
.prog:
        ld de,V2_CODE_BASE
        or a
        sbc hl,de
        ex de,hl                 ; DE = the failing byte's offset in its bank
        ld hl,CODE_MAP_TOP
        ld bc,(CODE_TRAILER + 2) ; BC = the line (the bank's first line, then one for each map record that does not say "more")
.line:
        ld a,h
        cp $81
        jr c,.found              ; (a safety: the map never reaches the code)
.go:
        dec hl
        ld a,d
        or a
        jr nz,.sub
        ld a,e
        cp (hl)
        jr c,.found              ; the offset is inside this line's bytes
.sub:
        ld a,e
        sub (hl)
        ld e,a
        jr nc,.next
        dec d
.next:
        ld a,(hl)
        inc a
        jr z,.line               ; 255: the same line goes on
        inc bc
        jr .line
.found:
        ld h,b
        ld l,c
        or a
        ret
.none:
        scf
        ret

