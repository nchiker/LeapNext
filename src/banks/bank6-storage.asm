; LeapNext P2.4: the storage driver for registers $C0-$CF, command bank 6 (docs/parts/P2.4.md). The only code that touches them. Every loop is marked "LOOP Ln".
; Contract: docs/parts/P2.4.md.
    DEVICE NOSLOT64K
    INCLUDE "build/v2_crossbank.inc"        ; VM_HALTED, LN_FRAMES (= FRAMES), FS_OWN, FS_WR, FS_H, FS_G, FS_T0
    INCLUDE "include/ln_fs.inc"             ; FS_E_UNWIND, FS_E_RESET
    INCLUDE "include/ln_arrf.inc"           ; P5.3: the array cells and bank 0 entries
    INCLUDE "include/ln_names.inc"           ; night fix E: BANK_NAMES, NAME_KW_ADDR
    INCLUDE "include/ln_compile.inc"        ; P6.5 b: BANK_COMPILE, B3_E_SYM_RESET (FP_RESET releases the compile banks)
    INCLUDE "include/ln_srcapi.inc"         ; P6.1: BANK_SRC, the source blocks' entries, SRC_LINES (SAVE, LOAD and VERIFY read and write the program through them)

FS_SEL      EQU $27
FS_DAT      EQU $2F
R_VER       EQU $C0
R_STAT      EQU $C1
R_CMD       EQU $C2
R_ERR       EQU $C3
R_HAND      EQU $C4
R_AVL       EQU $C5
R_AVH       EQU $C6
R_DATA      EQU $C7
R_RES       EQU $C8
R_VOL       EQU $CD
C_CLOSE     EQU 4
C_FLUSH     EQU 5
C_ERASE     EQU 6
C_INFO      EQU 8
C_ABORT     EQU 9
C_DISCARD   EQU 11
E_FAILED    EQU 6
E_TOOMANY   EQU 7
E_STATE     EQU 10
E_TIMEOUT   EQU 11
E_BREAK     EQU 66
FS_DEADLINE EQU 180
FS_NOPROG   EQU 3

    MACRO RDREG r
        ld a,r
        out (FS_SEL),a
        in a,(FS_DAT)
    ENDM

    ORG $2000
    ASSERT BANK_NUMBER == 6                 ; the HOME and EXROM far calls (FS_E_UNWIND, FS_E_RESET) name this bank
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO
    DS $2010 - $, $FF
    JP FS_OPEN                               ; $2010
    JP FS_CLOSE                              ; $2013
    JP FS_DISCARD                            ; $2016
    JP FS_READ                               ; $2019
    JP FS_WRITE                              ; $201C
    JP FS_ERASE                              ; $201F
FS_TAB_UNWIND: JP FS_UNWIND                  ; $2022
FS_TAB_RESET: JP FS_RESET                    ; $2025
    JP FS_TO_BASIC                           ; $2028
    JP FS_PRESENT                            ; $202B
FS_TAB_FILE: JP FS_FILE                      ; $202E  P2.5: SAVE / LOAD / VERIFY
FS_TAB_PARSE: JP FS_PARSE                    ; $2031  P2.5: the name rules, no file access
FS_TAB_WORD: JP FS_WORD                      ; $2034  P8.1: the file words (DELETE, COPY, RAMDISK, FILES), A = the operation
FS_TAB_SF:  JP SF_OPS                        ; $2037  P6.6b: the session file's services for bank 2 (A = which)
    ASSERT FS_TAB_SF == FS_E_SF
    ASSERT FS_TAB_UNWIND == FS_E_UNWIND
    ASSERT FS_TAB_RESET == FS_E_RESET
    ASSERT FS_TAB_FILE == FS_E_FILE
    ASSERT FS_TAB_PARSE == FS_E_PARSE
    ASSERT FS_TAB_WORD == FS_E_WORD
    DS $2040 - $, $FF

FS_START:
; ---- register access ------------------------------------------------------------------------------
FS_RD_STAT: RDREG R_STAT
        ret
FS_RD_ERR: RDREG R_ERR
        ret
FS_WR_CMD: ld a,R_CMD                        ; C = command
        out (FS_SEL),a
        ld a,c
        out (FS_DAT),a
        ret

; FS_SELH: C = handle -> choose it (and remember it in FS_H). Out: NC; or C, A = 7 (FS_H is NOT written then).
FS_SELH: ld a,c
        cp 4
        jr c,.ok
        ld a,E_TOOMANY
        scf
        ret
.ok:    ld (FS_H),a
        ld a,R_HAND
        out (FS_SEL),a
        ld a,c
        out (FS_DAT),a
        or a
        ret

; FS_CLOSED: the chosen handle must not be open (the part would store a name written to an open write handle as file data).
; Out: NC; or C, A = 10. Loses A.
FS_CLOSED: call FS_RD_STAT
        and $20
        ret z
        ld a,E_STATE
        scf
        ret

; FS_DIR: B = 0 (the call reads) or 1 (it writes). The chosen handle must be open that way. Out: NC; or C, A = 10. Loses A, C.
FS_DIR: push bc
        call FS_RD_STAT
        bit 5,a
        ld a,(FS_H)
        jr z,.cl
        call FS_BITOF
        ld c,a
        ld a,(FS_WR)
        and c                                ; Z = a read handle
        pop bc
        ld c,0
        jr z,.w
        inc c
.w:     ld a,c
        xor b
        ret z
        jr .e
.cl:    pop bc
.e:     ld a,E_STATE
        scf
        ret

; FS_WAIT: wait for BUSY = 0 (LOOP L1). Out: NC, A = status; or C, A = E_BREAK / E_TIMEOUT. Loses BC, DE, HL.
FS_WAIT: ld hl,(LN_FRAMES)
        ld (FS_T0),hl
        ex de,hl                             ; DE = last frame count seen
.rearm: ld bc,0                              ; looks since the last frame tick
.look:  call FS_RD_STAT
        rra
        jr nc,.idle
        ld a,(VM_HALTED)
        or a
        jr nz,.brk
        ld hl,(LN_FRAMES)
        or a
        sbc hl,de
        jr nz,.tick
        dec bc
        ld a,b
        or c
        jr nz,.look
.tmo:   ld a,E_TIMEOUT
        scf
        ret
.brk:   ld a,E_BREAK
        scf
        ret
.idle:  rla
        or a
        ret
.tick:  ld de,(LN_FRAMES)
        ld hl,(FS_T0)
        ld a,e
        sub l
        cp FS_DEADLINE
        jr c,.rearm
        jr .tmo

; FS_WAITQ: as FS_WAIT, but no BREAK test and no frame count: 65,536 looks (LOOP L2). Loses A, BC.
FS_WAITQ: ld bc,0
.l:     call FS_RD_STAT
        rra
        jr nc,.i
        dec bc
        ld a,b
        or c
        jr nz,.l
        ld a,E_TIMEOUT
        scf
        ret
.i:     rla
        or a
        ret

; FS_RUN: C = command: wait idle, send, wait, check ERROR. Out: NC, A = status; or C, A = driver status.
FS_RUN: push bc
        call FS_WAIT
        pop bc
        ret c
        call FS_WR_CMD
FS_DONE: call FS_WAIT
        ret c
        bit 1,a
        ret z
        call FS_RD_ERR                        ; ERROR: the part's code 1-10, anything else 6
        or a
        jr z,.u
        cp 11
        jr c,.k
.u:     ld a,E_FAILED
.k:     scf
        ret

; FS_FAIL: A = driver status, carry set. A timeout sends ABORT; an owned handle is unwound; A is returned, carry set.
FS_FAIL: call FS_ABORT_T
        push af
        ld a,(FS_H)
        call FS_BITOF
        ld b,a
        ld a,(FS_OWN)
        and b
        call nz,FS_UNWIND_ONE
        pop af
        scf
        ret

; FS_ABORT_T: A = driver status: after a timeout (11) send ABORT. Out: A kept, carry set.
FS_ABORT_T: cp E_TIMEOUT
        scf
        ret nz
        push af
        ld c,C_ABORT
        call FS_WR_CMD
        pop af
        scf
        ret

; FS_BITOF: A = 0-3 -> A = 1 << A. Loses B.
FS_BITOF: ld b,a
        ld a,1
        inc b
.s:     dec b
        ret z
        add a,a
        jr .s

; FS_UNWIND_ONE: DISCARD the handle in FS_H, quietly (LOOP L3: 2 passes). Always clears its bits.
FS_UNWIND_ONE:
        ld a,(FS_H)
        ld c,a
        call FN_ISNET                         ; P9.1: a net handle is ABORTed and cleared (banks/ln_net.inc)
        jp nz,FN_UNWIND
        call FS_SELH
        ld b,2
.p:     push bc
        call FS_WAITQ
        jr c,.ab
        ld c,C_DISCARD
        call FS_WR_CMD
        call FS_WAITQ
        jr nc,.ok
.ab:    ld c,C_ABORT
        call FS_WR_CMD
        pop bc
        djnz .p
        jr FS_CLEAR
.ok:    pop bc
; FS_CLEAR: clear the handle's bits (owned, write, volume) in FS_OWN and FS_WR. Out: NC. Loses A, B.
FS_CLEAR: ld a,(FS_H)
        call FS_BITOF
        ld b,a
        add a,a
        add a,a
        add a,a
        add a,a
        or b
        cpl
        ld b,a
        ld a,(FS_OWN)
        and b
        ld (FS_OWN),a
        ld a,(FS_WR)
        and b
        ld (FS_WR),a
        ld a,(FS_USER)                        ; P8.3: a user handle's bit and its read-ahead byte too
        and b
        ld (FS_USER),a
        ld a,(FS_PBF)
        and b
        ld (FS_PBF),a
        ld a,(FS_NETU)                        ; P9.1: the net bits (HL and DE are kept: FS_OPEN and FW_DIR need them)
        and b
        ld (FS_NETU),a
        ld a,(FS_NETL)
        and b
        ld (FS_NETL),a
        or a
        ret

; ---- name and volume --------------------------------------------------------------------------------
; FS_NAME: HL = zero-terminated name: at most 13 characters, then a zero (LOOP L4). Loses A, D.
FS_NAME: ld a,R_DATA
        out (FS_SEL),a
        ld d,13
.n:     ld a,(hl)
        or a
        jr z,.z
        out (FS_DAT),a
        inc hl
        dec d
        jr nz,.n
.z:     xor a
        out (FS_DAT),a
        ret

; FS_VOLH: $CD = the volume of the handle in FS_H (bit 4+h of FS_WR); falls into FS_VOL. Loses A, B.
FS_VOLH: ld a,(FS_H)
        call FS_BITOF
        add a,a
        add a,a
        add a,a
        add a,a
        ld b,a
        ld a,(FS_WR)
        and b
        ld b,0
        jr z,FS_VOL
        inc b
FS_VOL: ld a,R_VOL                           ; B bit 0 = volume
        out (FS_SEL),a
        ld a,b
        and 1
        out (FS_DAT),a
        ret

; ---- public entries ---------------------------------------------------------------------------------
; FS_OPEN: A = 1 read / 2 write / 3 append, B = volume (bit 0) | $80 owned, C = handle, HL = name.
; Out: NC, HL = size low, DE = size high; or C, A = status.
; The handle's bits (owned, write, volume) are set BEFORE the OPEN is sent, so that FS_FAIL can unwind an OPEN that is still queued.
FS_OPEN: bit 1,b                        ; P9.1: B bit 1 = a net volume (w:, n:): banks/ln_net.inc
        jp nz,FN_OPEN
        ld (FS_G),a                   ; the mode (FS_G is free here: FS_WAIT loses DE)
        dec a
        cp 3
        ld a,E_STATE                          ; A must be 1-3: anything else would be sent as another command
        jp nc,.bad
        push bc
        call FS_PRESENT
        cp 1
        ld a,1                                ; no storage part: as "no media"
        jp nz,.nf
        call FS_SELH
        jp c,.nf
        push hl                               ; the name (FS_WAIT loses HL)
        call FS_WAIT                          ; idle FIRST: a name written before a failed wait would stay in the part (review H1)
        pop hl
        jp c,.wf
        call FS_CLOSED                        ; an open handle is refused here: the name would go into its file
        jp c,.nf
        call FS_CLEAR                         ; the part says closed: any bits are stale (a failed CLOSE leaves them)
        push hl
        call FS_BARRIER_O                     ; P8.3 (M1): another handle's failed background job must not show as this OPEN's error
        pop hl
        jp c,.wf                              ; P6.6 (P8.1 code review L1): after a timeout, ABORT
        pop bc
        push bc                               ; B = flags
        ld a,(FS_H)
        call FS_BITOF                         ; A = the handle's bit (loses B)
        ld d,a
        pop bc
        push bc
        ld e,0
        ld a,(FS_G)
        cp 1
        jr z,.r
        ld e,d                                ; opened for writing
.r:     bit 0,b
        jr z,.l
        ld a,d
        add a,a
        add a,a
        add a,a
        add a,a
        or e
        ld e,a                                ; its volume bit
.l:     ld a,(FS_WR)
        or e
        ld (FS_WR),a
        bit 7,b
        jr z,.u
        ld a,(FS_OWN)
        or d
        ld (FS_OWN),a
.u:     call FS_VOL
        call FS_NAME
        ld a,(FS_G)
        ld c,a
        call FS_WR_CMD                        ; no wait between the name and its command
        call FS_DONE
        jr c,.pf
        pop bc
        RDREG R_RES
        ld l,a
        RDREG R_RES+1
        ld h,a
        RDREG R_RES+2
        ld e,a
        RDREG R_RES+3
        ld d,a
        or a
        ret
.wf:    pop bc                                ; nothing was written or set: no unwind (after a timeout, ABORT)
        jp FS_ABORT_T
.nf:    pop bc
.bad:   scf
        ret
.pf:    pop bc
        call FS_FAIL                          ; unwinds an owned handle
        push af
        call FS_CLEAR                         ; a user handle that failed to open has no bits either
        pop af
        ret

; FS_CLOSE: C = handle. An owned handle opened for writing first drains the part's queue with INFO (a background piece that
; failed shows as ERROR), then is FLUSHed; a failure at either DISCARDs (the old file stays).
FS_CLOSE: call FN_ISNET                 ; P9.1: a net handle waits at most W1 (NE_W1 frames)
        ld hl,NE_W1
        jp nz,FN_CLOSEU
        call FS_SELH
        ret c
        ld a,(FS_H)
        call FS_BITOF
        ld d,a
        ld a,(FS_OWN)
        ld hl,FS_USER                         ; P8.3: a user handle is flushed like an owned one
        or (hl)
        and d
        jr z,.plain
        ld a,(FS_WR)
        and d
        jr z,.plain
        call FS_BARRIER
        jp c,FS_FAIL
        ld c,C_FLUSH
        call FS_RUN
        jp c,FS_FAIL
.plain: ld c,C_CLOSE
        call FS_RUN
        jp c,FS_FAIL
        jp FS_CLEAR

FS_DISCARD: call FS_SELH
        ret c
        call FS_UNWIND_ONE
        or a
        ret

; FS_INFO: INFO on the volume of the handle in FS_H (the queue is FIFO: INFO ends after every job before it). ERROR that shows is the handle's.
FS_INFO: call FS_WAIT
        ret c
        call FS_VOLH
        ld c,C_INFO
        call FS_WR_CMD
        jp FS_DONE

; FS_AVAIL: wait; Out: NC, BC = AVAIL, A = status; or C, A = status. Keeps DE, HL.
; ERROR showing may be another handle's failed command (it is global): one INFO on this handle's volume clears it (the queue is FIFO), and
; ERROR that INFO leaves is this handle's own (review M1: this holds at the entry and in every pass of a long call).
FS_AVAIL: push de
        push hl
        call FS_WAIT
        jr c,.x
        bit 1,a
        jr z,.ok
        call FS_INFO
        jr c,.x
.ok:    push af
        RDREG R_AVL
        ld c,a
        RDREG R_AVH
        ld b,a
        pop af
        or a
.x:     pop hl
        pop de
        ret

; FS_READ: C = handle, HL = destination, DE = count. Out: NC, HL advanced, DE = bytes NOT read (not 0 = end of file); or C, A = status.
FS_READ: call FN_ISNET
        jp nz,FN_READ
        call FS_SELH
        ret c
        ld b,0
        call FS_DIR
        jp c,FS_FAIL
.next0: ld a,FS_NOPROG
        ld (FS_G),a
.next:  ld a,d                                ; LOOP L5: one piece (1-256 bytes) per pass
        or e
        ret z
        ld a,(VM_HALTED)
        or a
        ld a,E_BREAK
        jp nz,FS_FAIL_C
        call FS_AVAIL
        jp c,FS_FAIL
        push af
        ld a,b
        or c
        jr nz,.have
        pop af
        bit 2,a                               ; AVAIL 0: the end of the file?
        ret nz
        ld a,(FS_G)                           ; no data, not busy, no error, no end: three looks, then give up
        dec a
        ld (FS_G),a
        jr nz,.next
        ld a,E_FAILED
        jp FS_FAIL_C
.have:  pop af
        call FS_MIN                           ; BC = min(AVAIL, DE)
        push bc
        ld a,R_DATA
        out (FS_SEL),a
        ld b,c
        ld c,FS_DAT
        inir
        pop bc
        call FS_SUBDE
        jr .next0                             ; a piece moved: the guard starts again

; FS_MIN: BC = min(BC, DE).  FS_SUBDE: DE = DE - BC.  Keep HL.
FS_MIN: push hl
        ld h,d
        ld l,e
        or a
        sbc hl,bc
        pop hl
        ret nc
        ld b,d
        ld c,e
        ret
FS_SUBDE: ex de,hl
        or a
        sbc hl,bc
        ex de,hl
        ret

FS_FAIL_C: scf
        jp FS_FAIL

; FS_WRITE: C = handle, HL = source, DE = count. Out: NC, HL advanced, DE = 0; or C, A = status.
FS_WRITE: call FN_ISNET
        jp nz,FN_WRITE
        call FS_SELH
        ret c
        ld b,1
        call FS_DIR
        jp c,FS_FAIL
.next0: ld a,FS_NOPROG
        ld (FS_G),a
.next:  ld a,d                                ; LOOP L6: one piece (1-256 bytes) per pass
        or e
        ret z
        ld a,(VM_HALTED)
        or a
        ld a,E_BREAK
        jp nz,FS_FAIL_C
        call FS_AVAIL
        jp c,FS_FAIL
        ld a,b
        or c
        jr nz,.have
        ld a,(FS_G)                           ; no room, not busy, no error: three looks, then give up
        dec a
        ld (FS_G),a
        jr nz,.next
        ld a,E_FAILED
        jp FS_FAIL_C
.have:  call FS_MIN
        push bc
        ld a,R_DATA
        out (FS_SEL),a
        ld b,c
        ld c,FS_DAT
        otir
        pop bc
        call FS_SUBDE
        jr .next0

; FS_ERASE: B = volume (bit 0), C = a closed handle, HL = name. Out: NC; or C, A = status.
FS_ERASE: call FS_SELH
        ret c
        push bc
        push hl
        call FS_WAIT                          ; idle FIRST (review H1)
        pop hl
        pop bc
        jp c,FS_ABORT_T
        call FS_CLOSED
        ret c
        call FS_VOL
        call FS_NAME
        ld c,C_ERASE
        call FS_WR_CMD
        call FS_DONE
        ret nc
        call FS_FAIL
        push af
        call FS_WAITQ                         ; store-wait: the board's part works only while it is looked at: finish the ERASE (BREAK) before the report
        pop af
        ret

; FS_UNWIND: DISCARD every owned handle (the error path, PLAN R6 step 8): LOOP L7 (4 handles). Rewrites FS_H.
FS_UNWIND: ld d,0
.l:     ld a,d
        call FS_BITOF
        ld b,a
        ld a,(FS_OWN)
        and b
        jr z,.nx
        ld a,d
        ld (FS_H),a
        push de
        call FS_UNWIND_ONE
        pop de
.nx:    inc d
        ld a,d
        cp 4
        jr nz,.l
        or a
        ret

; FS_RESET: NEW / MACHINE_RESTORE: ABORT, then CLOSE every open handle (LOOP L8, 4 handles); a CLOSE that times out is ABORTed.
FS_RESET: call FW_CLOSEALL_N                  ; P8.3 (H2): the user handles are closed properly (INFO, FLUSH, CLOSE: a queued write ends) before the ABORT; P9.1: a net CLOSE waits at most 100 frames
        call FN_ABORTALL                      ; P9.1: every net handle ABORTed, the net cells zero
        ld c,C_ABORT
        call FS_WR_CMD
        call FS_WAITQ
        ld d,0
.l:     ld c,d
        call FS_SELH
        call FS_RD_STAT
        bit 5,a
        jr z,.nx
        ld c,C_CLOSE
        call FS_WR_CMD
        call FS_WAITQ
        jr nc,.nx
        ld c,C_ABORT
        call FS_WR_CMD
.nx:    inc d
        ld a,d
        cp 4
        jr nz,.l
        xor a
        ld (FS_OWN),a
        ld (FS_WR),a
        ld (FS_USER),a
        ld (FS_PBF),a
        ret

; P8.3 (M1): the barrier before an OPEN and inside a CLOSE. INFO is FIFO: it ends after every job queued before it. With another handle open a job of THAT handle may have failed in the
; background (ERROR shows, globally), so INFO runs twice (a read handle's refill can queue behind the first) and the errors 1-10 are not this call's; 11 and 66 are.
FS_OTHERS: ld a,(FS_H)                        ; Z = no other handle (user, owned or the ROM's) is open
        call FS_BITOF
        cpl
        ld e,a
        ld a,(FS_OWN)
        ld hl,FS_USER
        or (hl)
        and e
        and $0F
        ret
FS_BARRIER: call FS_OTHERS
        jp z,FS_INFO
        jr FS_BAR2
FS_BARRIER_O: call FS_OTHERS
        ret z
FS_BAR2: call FS_INFO
        call FS_BARF
        ret c
        call FS_INFO
FS_BARF: ret nc
        cp E_TIMEOUT
        jr z,.k
        cp E_BREAK
        jr z,.k
        or a
        ret
.k:     scf
        ret

FS_TO_BASIC: cp 12
        ret nc
        or a
        ret z
        add a,20
        ret
FS_PRESENT: RDREG R_VER
        or a
        ret
    DS 7,$FF                                 ; store-wait: 7 (was 12; FS_ERASE is 5 B longer). P6.6 W3: 12 (the load mark moved the code). P9.1: 15 (was 6; t1:p25-bank6-watched, with the 2 B pad after FP_END). P8.3: moves the code after it so that no instruction starts at $25C8, $25D4, $2AAD or $2AB0 (t1:p25-bank6-watched)
FS_END:
    INCLUDE "banks/ln_files.inc"             ; P2.5: SAVE / LOAD / VERIFY (FP_END)
    INCLUDE "banks/ln_words.inc"             ; P8.1: FS_WORD (FW_END)
    INCLUDE "banks/ln_pic.inc"               ; P8.2: SAVE / LOAD ... PICTURE (FWP_END)
    INCLUDE "banks/ln_hand.inc"              ; P8.3: the user handles (FWH_END)
    INCLUDE "banks/ln_net.inc"               ; P9.1: the network part, web side (FN_END)
    INCLUDE "banks/ln_sfile.inc"             ; P6.6b: the session file, SAVE / LOAD ... ALL (SF_END)
    ASSERT SF_END - FN_END <= 650            ; P6.6b: the note's plan 500 B (docs/parts/P6.6.md 4); the note's stop rules: under 900 B free ask Opus, under 500 B stop
    ASSERT $ <= $4000
    ASSERT FS_END - $2000 <= 1228
    ASSERT FP_END - $2000 <= 2572           ; P6.6 W3: +21 (the load mark and FP_LDONE), -3 (the pad before FS_END); P8.3: +101 = the 6 B pad and the driver (FS_CLEAR, FS_CLOSE, FS_OPEN, FS_RESET, the barrier) and the FW_CLOSEALL call in FP_RESET; old reasons:           ; P2.5: driver + file commands (measured 2,240); P6.1: 255-character lines, the lines through the source blocks (+46, 2,356); code review H1: FP_RANGE refuses $F228-$F4FF (+8) and the pads of P5.3/P6.1 that no longer help are gone (measured 2,357); P6.5 b: FP_RESET releases the data and compile banks (+12, 2,369)
    ASSERT FP_END - FS_END <= 1426          ; P6.6 W3: +21 (the load mark and FP_LDONE, 1,426); P6.5 b: +12 (two far calls in FP_RESET, 1,376); P6.1 code review H1 (+8 FP_RANGE, pads removed: 1,364); P6.1 code review H1: +7 (FP_RANGE); P6.1: 1,363 (+46); P2.5: 1290; the part was 1,286 B at the P4.2 baseline and is 1,297 B now (+6 FP_RANGE, +5 pad); (docs/parts/P4.2.md 13). P5.3: both bounds +17, the array hooks' bytes; 1,314 of 1,317
    ASSERT FW_END - FA_END <= 650           ; P8.1: FILES, DELETE, COPY, RAMDISK (banks/ln_words.inc; measured 586, the note's budget 700; P8.2 and P8.3 renew it; P9.2: 650, +17: COPY refuses n: (23), the NETID entry)
    ASSERT FWP_END - FW_END <= 1060         ; P8.2: the picture files (banks/ln_pic.inc; measured 1,058; the note's estimate was 800: the block framing and the two directions are separate paths)
    ASSERT FWH_END - FWP_END <= 492          ; P8.3: the user handles (banks/ln_hand.inc; the note's estimate 800 B for all of P8.3's bank 6 work; P9.2: 492, +13: no read-ahead of a net handle's FLINE$)
    ASSERT FA_END - FP_END <= 839          ; night fix E: +13, a keyword is refused as an array name (bank 6 has 1,063 B free; was 826); P6.6b: FA_IMG, FA_HEAD and FA_BODY are entries of their own (the session file uses them); P5.3: SAVE / LOAD ... ARRAY (measured 803; over the note's 700, docs/parts/P5.3.md 14)
    ASSERT FN_END - FWH_END <= 943           ; board-1227: +5, FN_ABORTALL touches no net register with no net handle open; review fix pass 2: 938 (measured; +28 over 910: FN_ABORTU, the S2 ABORT in FN_CLOSEU; the I1/S1 change itself costs 0, the stale ld b,4 removed -2); P9.2: 910 with the link (202 B from FN_LINK on, +116 in the P9.1 routines); P9.1: the network part, web side (banks/ln_net.inc; measured 592, the note's estimate 700 B for all P9.1 bank 6 work: this plus the prologues and direct-caller branches in the driver, ln_hand.inc, ln_files.inc and ln_words.inc)
    DS $4000 - $, $FF
    SAVEBIN "bank.bin", $2000, $2000
