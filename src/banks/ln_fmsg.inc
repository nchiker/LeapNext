; LeapNext P6.6b S0 (docs/parts/P6.6.md 4, 5): the typed file commands' messages, moved here from HOME (exrom_files.asm) for the room below the shim. Entry $3FE7 (FMSG_ADDR).
; In: carry clear, A = 0 SAVED, 1 LOADED, 2 VERIFIED, 3 SAVED, NO VARIABLES, 4 NO VARIABLES; carry set, A = a status.
; Out: carry clear, HL = V2_STATUS_BUF = the text; carry set = a status with no text here, A kept (HOME: V2_RUNTIME_MSG). Destroys B, DE.
FMSG_X:
    jr nc,.go
    cp 12
    ret c                                ; a run-time code (FS_TO_BASIC: 21-31 and 66 are above, the rest below)
    cp 17
    ccf
    ret c
    sub 12 - 5                           ; 12..16 -> the rows 5..9
.go:
    ld b,a
    inc b
    ld hl,FMSG_T
    jr .in
.skip:
    ld a,(hl)
    inc hl
    or a
    jr nz,.skip
.in:
    djnz .skip
    ld de,V2_STATUS_BUF
    push de
.cp:
    ld a,(hl)
    ld (de),a
    inc hl
    inc de
    or a
    jr nz,.cp
    pop hl
    ret
; at most 19 characters each (V2_STATUS_BUF holds 20 bytes with the 0); "SYNTAX ERROR " keeps V2_MSG_SYNTAX's trailing space
    MACRO FMSG text
.a: DB text,0
    ASSERT $ - .a <= 20
    ENDM
FMSG_T:
    FMSG "SAVED"                         ; 0
    FMSG "LOADED"                        ; 1
    FMSG "VERIFIED"                      ; 2
    FMSG "SAVED, NO VARIABLES"           ; 3
    FMSG "NO VARIABLES"                  ; 4
    FMSG "BAD FILE"                      ; 5: status 12
    FMSG "VERIFY FAILED"                 ; 6: status 13
    FMSG "SYNTAX ERROR "                 ; 7: status 14
    FMSG "PROGRAM FULL"                  ; 8: status 15
    FMSG "ARRAY NOT DIMD"                ; 9: status 16
