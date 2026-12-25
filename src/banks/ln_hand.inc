; LeapNext P8.3: the user handles 0-2 in bank 6 (docs/parts/P8.1.md 2): OPEN(s$, m$), CLOSE h, FPRINT h, a$, FLINE$(h), FEOF(h), and the close of every user handle.
; Included after ln_pic.inc; the operations FW_O_OPEN to FW_O_CLOSEALL of FS_WORD. A user handle is opened OWNED (an error or BREAK during the OPEN discards it, R6 step 8) and
; handed over on success: its FS_OWN bit off, its FS_USER bit on. FS_USER survives an error and BREAK; NEW (FS_RESET), the start of RUN, the end of a program and LOAD of a program close it.
; A handle number over 2 is status 7 (27); a handle that is not an open user handle, or the wrong direction, is status 10 (30). Text files: FPRINT writes the string and CR; FLINE$ ends a
; line at CR, LF or CRLF (a byte after a CR that is not LF is kept: FS_PB, FS_PBF), a line over 255 characters is cut there (the rest is the next line); FEOF is true when no byte is held
; back, nothing is available and the part says end of file.
FWH_MODE    EQU LN_DETOK_BUF + 80
FWH_LEN     EQU LN_DETOK_BUF + 81
FWH_H       EQU LN_DETOK_BUF + 82
FWH_B       EQU LN_DETOK_BUF + 83

; FWH_CHECK: C = the handle. Out: NC, B = its bit (an open user handle); or carry, A = 7 / 10. Keeps C.
FWH_CHECK:
        ld a,c
        cp 3
        jr nc,.big
        call FS_BITOF
        ld b,a
        ld a,(FS_USER)
        and b
        ret nz
        ld a,E_STATE
        scf
        ret
.big:   ld a,E_TOOMANY
        scf
        ret

; OPEN: B = 1 (r), 2 (w), 3 (a); the quoted name at FW_NAMEA. Out: C = the handle
FW_OPEN:
        ld a,b
        ld (FWH_MODE),a
        ld hl,FW_NAMEA
        call FW_PARSE
        ret c
        call FW_FREEH
        ret c
        ld (FS_DH),a
        ld c,a
        ld a,(FS_VOLN)
        or $80
        ld b,a
        ld a,(FWH_MODE)
        ld hl,LN_DETOK_BUF
        call FS_OPEN
        ret c
        ld a,(FS_DH)
        ld c,a
        call FS_BITOF
        ld b,a
        cpl
        ld d,a
        ld a,(FS_OWN)
        and d
        ld (FS_OWN),a
        ld a,(FS_USER)
        or b
        ld (FS_USER),a
        or a
        ret

; CLOSE: C = the handle. A failure DISCARDs it (the old file stays). BREAK: the handle counts as closed only when the part shows it closing or closed (the CLOSE went out and stays queued);
; while the part still shows it open (BREAK in the barrier or the FLUSH wait, before CLOSE was sent) it stays the user's (FS_USER kept; code review H1).
FW_CLOSE:
        call FWH_CHECK
        ret c
        ld a,(FS_NETU)                        ; P9.1: a net handle: the failure keeps FS_USER and the link (a second CLOSE closes); BREAK and 31 too
        and b
        jr z,.st
        ld hl,NE_W1
        jp FN_CLOSEU
.st:    call FS_CLOSE
        ret nc
        push af
        cp E_BREAK
        jr z,.brk
        call FS_UNWIND_ONE
        jr .d
.brk:   call FS_WAITQ                         ; store-wait: the CLOSE, FLUSH or INFO still runs: wait for its end. The handle is still selected (FS_CLOSE) and A = its status
        call FS_RD_STAT                       ; read again, also when no end was seen: a handle the part closed is not kept
        and $21                               ; BUSY too: the board reads OPEN = 0 while a CLOSE still runs
        jr nz,.d
        call FS_CLEAR
.d:     pop af
        scf
        ret

; FPRINT: C = the handle, DE = the length (0-255), the text in LN_CHUNK_BUF: the text and CR are written
FW_FPRINT:
        call FWH_CHECK
        ret c
        ld hl,LN_CHUNK_BUF
        add hl,de
        ld (hl),13
        inc de
        ld hl,LN_CHUNK_BUF
        jp FS_WRITE

; FWH_GETB: the handle is FWH_H. Out: NC, E = 0 and A = the byte; NC, E = 1 at the end of the file; or carry, A = status.
FWH_GETB:
        ld a,(FWH_H)
        call FS_BITOF
        ld b,a
        ld a,(FS_PBF)
        and b
        jr z,.read
        ld a,b
        cpl
        ld c,a
        ld a,(FS_PBF)
        and c
        ld (FS_PBF),a
        ld a,(FWH_H)
        ld e,a
        ld d,0
        ld hl,FS_PB
        add hl,de
        ld a,(hl)
        ld e,0
        or a
        ret
.read:  ld hl,FWH_B
        ld de,1
        ld a,(FWH_H)
        ld c,a
        call FS_READ
        ret c
        ld a,d
        or e
        jr nz,.eof
        ld a,(FWH_B)
        ld e,0
        or a
        ret
.eof:   ld e,1
        or a
        ret
; FWH_PUSH: A = a byte to hand out first at the next read of the handle FWH_H
FWH_PUSH:
        ld c,a
        ld a,(FWH_H)
        ld e,a
        ld d,0
        ld hl,FS_PB
        add hl,de
        ld (hl),c
        ld a,e
        call FS_BITOF
        ld hl,FS_PBF
        or (hl)
        ld (hl),a
        ret

; FLINE$: C = the handle. Out: B = the length (0-255), the text in LN_CHUNK_BUF.
FW_FLINE:
        call FWH_CHECK
        ret c
        ld a,c
        ld (FWH_H),a
        xor a
        ld (FWH_LEN),a
.next:  call FWH_GETB
        ret c
        ld c,a
        ld a,e
        or a
        jr nz,.end
        ld a,c
        cp 10
        jr z,.end
        cp 13
        jr z,.cr
        ld a,(FWH_LEN)
        cp 255
        jr z,.long
        ld e,a
        ld d,0
        ld hl,LN_CHUNK_BUF
        add hl,de
        ld (hl),c
        inc a
        ld (FWH_LEN),a
        jr .next
.long:  ld a,c
        call FWH_PUSH
        jr .end
.cr:    ld a,(FWH_H)                          ; P9.2: a net handle's text has only CR line ends (the part folds LF and CRLF): no read ahead (it would wait for the next line)
        call FS_BITOF
        ld b,a
        ld a,(FS_NETU)
        and b
        jr nz,.end
        call FWH_GETB
        ret c
        ld c,a
        ld a,e
        or a
        jr nz,.end
        ld a,c
        cp 10
        jr z,.end
        call FWH_PUSH
.end:   ld a,(FWH_LEN)
        ld b,a
        or a
        ret

; FEOF: C = the handle. Out: C = 1 at the end of the file, else 0
FW_FEOF:
        call FWH_CHECK
        ret c
        ld a,(FS_PBF)
        and b
        jr nz,.no
        ld a,(FS_NETU)                        ; P9.1: a net handle (B = its bit)
        and b
        jp nz,FN_EOF
        ld a,FS_NOPROG
        ld (FS_G),a
        call FS_SELH
        ld b,0
        call FS_DIR
        jp c,FS_FAIL
.l:     call FS_AVAIL
        jp c,FS_FAIL
        ld d,a
        ld a,b
        or c
        jr nz,.no
        bit 2,d
        jr nz,.yes
        ld a,(FS_G)
        dec a
        ld (FS_G),a
        jr nz,.l
.no:    ld c,0
        or a
        ret
.yes:   ld c,1
        or a
        ret

; every user handle closed (RUN, the end of a program, LOAD, NEW): a failed close is lost (the handle is discarded)
FW_CLOSEALL_N:                                ; NEW: a net CLOSE waits at most 100 frames
        ld e,100
        jr FW_CLOSEALL_E
FW_CLOSEALL:
        ld e,240                              ; P9.1: RUN, the end of a program and LOAD: a net CLOSE waits 240 frames (a link retries 5 x 600 ms, about 180 frames; a lost block must not drop the last line)
FW_CLOSEALL_E:
        ld a,(FS_USER)
        or a
        ret z
        ld a,(VM_HALTED)                      ; a program that ended, or stopped on an error, has VM_HALTED set: that is not a BREAK for these closes
        push af
        xor a
        ld (VM_HALTED),a
        call FW_CLOSE3
        pop af
        ld (VM_HALTED),a
        or a
        ret
FW_CLOSE3:                                   ; E = the net CLOSE's frames (240; NEW 100)
        ld d,0
.l:     ld a,d
        call FS_BITOF
        ld b,a
        ld a,(FS_USER)
        and b
        jr z,.nx
        push de
        ld c,d
        ld a,(FS_NETU)
        and b
        jr nz,.net
        call FS_CLOSE
        jr nc,.ok
        cp E_TIMEOUT
        jr z,.stop                            ; code review M1: after the first timeout (ABORT already sent) no more waits: the handles left keep their FS_USER bits; NEW's ABORT and CLOSE sweep ends them
        call FS_UNWIND_ONE
        jr .ok
.net:   ld h,0                                ; P9.1: a net handle; after a timeout every net handle is ABORTed and no more waits are made
        ld l,e
        call FN_CLOSEU
        jr nc,.ok
        cp NE_TMO
        jr z,.nto
        call FS_UNWIND_ONE
        jr .ok
.nto:   call FN_ABORTU                          ; code review I1/S1: only the user handles 0-2 (never LOAD's handle 3); the storage closes go on
        jr .ok
.ok:    pop de
.nx:    inc d
        ld a,d
        cp 3
        jr nz,.l
        ret
.stop:  call FS_WAITQ                         ; store-wait: the board's part sees the ABORT only when the running command has finished: wait for that end
        pop de
        ret
FWH_END:
