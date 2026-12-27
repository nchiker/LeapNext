; LeapNext P9.1 and P9.2: the network part (registers $D0-$D9 through the same pair $27 / $2F), in bank 6 after ln_hand.inc (docs/parts/P9.1.md). w: is read only: a text program (LOAD), COPY to c: (raw bytes), OPEN(s$, "r")
; with FLINE$ and FEOF. P9.2 (the link, n:): SAVE / LOAD "n:k" (a program link, handle 3), OPEN("n:k", m$) (a text link, both ways, whatever the mode letter), FPRINT, FLINE$, FEOF, CLOSE, and NETID k (FN_NETID).
; FS_NETL bit h = the net handle h is a link (cleared with the other bits). Everything from FN_LINK on is P9.2 (t1:p92-regs, t1:p92-loops).
; Every net error is the part's code + 40 (41-51, FS_TO_BASIC passes 12 and over); 31 = the W1 deadline (NE_W1 frames), 66 = BREAK. Contract of the routines: A, F, BC, DE, HL lost unless said otherwise; IX, IY untouched.
; Net handle h (0-3) is the part's handle h; user handles 0-2 and the statements' handle 3 use them. FS_NETU bit h = handle h is a net handle; FS_H = the handle of the call in progress.
; The name is never copied: FN_P points at its text (in EDIT_LINE_BUF for typed words, in LN_CHUNK_BUF for OPEN and COPY) and FN_OPEN sends the bytes to $D7 up to the closing quote.
N_VER       EQU $D0
N_STAT      EQU $D1
N_CMD       EQU $D2
N_ERR       EQU $D3
N_HAND      EQU $D4
N_AVL       EQU $D5
N_AVH       EQU $D6
N_DATA      EQU $D7
N_NUM       EQU $D8                          ; P9.2: this machine's number / take this one (written on a closed handle)
NC_WEBR     EQU 1                            ; OPEN_WEB: the bytes as they are
NC_WEBT     EQU 2                            ; OPEN_WEB_TEXT
NC_LINK     EQU 3                            ; P9.2: OPEN_LINK (lines of text, both ways)
NC_RECV     EQU 5                            ; RECEIVE
NC_CLOSE    EQU 6
NC_ABORT    EQU 7
NC_DROP     EQU 9                            ; a link stays open; the message being written, any waiting and the error are given up
NC_FILE     EQU 10                           ; OPEN_FILE_LINK (a program)
NE_W1       EQU 3700                         ; W1: web opens and reads, link SEND and CLOSE: 61.7 s at 60 Hz, past the host's 60 s total
NE_TMO      EQU 31                           ; the deadline
NE_BASE     EQU 40
NE_STATE    EQU 10                           ; status 10 (30): not open that way

; FN_NAME: FP_NAME's w: and n: branch (A = the prefix letter in lower case, HL -> it; any other letter is status 3). The text up to the closing quote (1-255 characters) is left in place: FN_P = its address, FS_VOLN = 2 (w:) or 3 (n:).
; n: takes 1 or 2 digits (the number itself, 0-99, is the part's to refuse: 43). Out: NC, HL after the quote, C = 1 (no default extension), DE = DETOK_BUF; or carry, A = 3 (empty, over 255, a bad n: number, another letter) / 14 (no closing quote).
FN_NAME: ld e,2
        cp 'w'
        jr z,.v
        inc e
        cp 'n'
        jr nz,.bad
.v:     ld a,e
        ld (FS_VOLN),a
        inc hl
        inc hl
        ld (FN_P),hl
        ld b,0
.l:     ld a,(hl)
        cp '"'
        jr z,.d
        or a
        jr z,.syn
        inc hl
        inc b
        jr nz,.l                              ; LOOP: at most 255 characters
        jr .bad                               ; a 256th
.d:     inc hl
        ld a,b
        or a
        jr z,.bad                             ; "w:" and nothing after it
        ld a,e
        cp 3
        jr nz,.ok
        ld a,b
        cp 3
        jr nc,.bad                            ; n: takes 1 or 2 digits
        push hl
        ld hl,(FN_P)
.dg:    ld a,(hl)
        sub '0'
        cp 10
        jr nc,.bd                             ; LOOP: at most 2
        inc hl
        djnz .dg
        pop hl
.ok:    ld c,1
        ld de,LN_DETOK_BUF
        or a
        ret
.bd:    pop hl
.bad:   ld a,3
        scf
        ret
.syn:   ld a,S_SYNTAX
        scf
        ret

; FN_ISNET: C = a handle. Out: NZ = a net handle, B = its bit. Keeps C.
FN_ISNET: ld a,c
        call FS_BITOF
        ld b,a
        ld a,(FS_NETU)
        and b
        ret

; FN_ISLINK: the handle in FS_H. Out: NZ = a link (P9.2). Loses A, B.
FN_ISLINK: ld a,(FS_H)
        call FS_BITOF
        ld b,a
        ld a,(FS_NETL)
        and b
        ret

; FN_SELH: C = the handle: FS_H, and the part's chosen handle.
FN_SELH: ld a,c
        ld (FS_H),a
        ld a,N_HAND
        out (FS_SEL),a
        ld a,c
        out (FS_DAT),a
        ret

FN_WR_CMD: ld a,N_CMD                        ; C = command
        out (FS_SEL),a
        ld a,c
        out (FS_DAT),a
        ret

; FN_WAIT: DE = the deadline in frames (0 = none: BREAK only). Waits for BUSY = 0 (LOOP N1; the frame count is 16 bits, 65,536 looks without a frame tick end it too, as FS_WAIT).
; Out: NC, A = status; or C, A = NE_TMO / E_BREAK. Loses BC, DE, HL.
FN_WAIT: push de
        ld hl,(LN_FRAMES)
        ld (FS_T0),hl
.rearm: ld de,(LN_FRAMES)
        ld bc,0                               ; looks since the last frame tick
.look:  RDREG N_STAT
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
.tmo:   ld a,NE_TMO
        jr .err
.brk:   ld a,E_BREAK
.err:   scf
        pop hl
        ret
.idle:  rla
        or a
        pop hl
        ret
.tick:  ld hl,(FS_T0)
        ld de,(LN_FRAMES)
        ex de,hl
        or a
        sbc hl,de                             ; HL = the frames waited
        pop de
        push de
        ld a,d
        or e
        jr z,.rearm
        sbc hl,de
        jr c,.rearm
        jr .tmo

; FN_ERR: the chosen handle's error -> carry, A = 41-51 (the part's code 1-11 + 40; anything else 45).
FN_ERR: RDREG N_ERR
        or a
        jr z,.u
        cp 12
        jr c,.k
.u:     ld a,5
.k:     add a,NE_BASE
        scf
        ret

; FN_DONE: DE = the deadline: wait for the command, then ERROR. Out: NC; or C, A.
FN_DONE: call FN_WAIT
        ret c
        bit 1,a
        ret z
        jr FN_ERR

; FN_AVAIL: wait (W1); Out: NC, BC = AVAIL, A = status; or C, A. Keeps DE, HL.
FN_AVAIL: push de
        push hl
        call FN_ISLINK                        ; W1 for a web handle; W2 (no deadline, BREAK only) for a link
        ld de,0
        jr nz,.w
        ld de,NE_W1
.w:     call FN_WAIT
        jr c,.x
        bit 1,a
        jr z,.ok
        call FN_ERR
        jr .x
.ok:    push af
        RDREG N_AVL
        ld c,a
        RDREG N_AVH
        ld b,a
        pop af
        or a
.x:     pop hl
        pop de
        ret

; FN_OPENED: the chosen handle must be open (the BREAK of a send wait ABORTs it: the next access gives 30). Out: NC; or C, A = NE_STATE.
FN_OPENED: RDREG N_STAT
        bit 5,a
        jr z,.cl
        or a
        ret
.cl:    ld a,NE_STATE
        scf
        ret

; FN_FAIL: A = the code, carry set. A timeout ABORTs the chosen handle; an owned handle is aborted and cleared; BREAK on a user handle changes nothing. Out: A kept, carry set.
FN_FAIL: cp NE_TMO
        jr nz,.nt
        push af
        ld c,NC_ABORT
        call FN_WR_CMD
        pop af
.nt:    push af
        ld a,(FS_H)
        call FS_BITOF
        ld b,a
        ld a,(FS_OWN)
        and b
        call nz,FN_UNWIND
        pop af
        scf
        ret

; FN_UNWIND: ABORT the handle in FS_H (FS_UNWIND_ONE's net branch, FS_DISCARD) and clear its bits. Out: NC.
FN_UNWIND: ld a,(FS_H)
        ld c,a
        call FN_SELH
        ld c,NC_ABORT
        call FN_WR_CMD
        jp FS_CLEAR

; FN_OPEN: FS_OPEN's net branch. A = 1 (read; 2 and 3 are status 5: the web is read only), B = flags (bit 3 raw, bit 7 owned), C = the handle; the name at FN_P.
; The part's handle must be closed. Out: NC, HL = DE = 0; or C, A (41 = no part or the switch is off).
FN_OPEN: bit 0,b                             ; P9.2: a link (n:, B bit 0) takes every mode: handle 3 is a program link (1 LOAD, 2 SAVE), a user handle a text link
        jr nz,.go
        cp 1
        jr z,.go
        ld a,5                                ; the web is read only
        scf
        ret
.go:    push bc
        RDREG N_VER
        cp 1
        ld a,NE_BASE + 1
        jr nz,.nf
        call FN_SELH
        RDREG N_STAT
        bit 5,a
        ld a,NE_STATE
        jr nz,.nf
        call FS_CLEAR                         ; any bits of this handle are stale
        pop bc
        push bc                               ; B = flags
        ld a,(FS_H)
        call FS_BITOF                         ; A = the handle's bit (loses B)
        ld d,a
        ld hl,FS_NETU
        or (hl)
        ld (hl),a
        pop bc
        push bc
        bit 0,b
        jr z,.nl
        ld a,d
        ld hl,FS_NETL
        or (hl)
        ld (hl),a
.nl:    bit 7,b
        jr z,.no
        ld a,(FS_OWN)
        or d
        ld (FS_OWN),a
.no:    ld hl,(FN_P)
        ld a,N_DATA
        out (FS_SEL),a
        ld c,0
.nm:    ld a,(hl)
        cp '"'
        jr z,.nz
        out (FS_DAT),a
        inc hl
        dec c
        jr nz,.nm                             ; LOOP N2: at most 255 characters (FN_NAME's bound), then the zero
.nz:    xor a
        out (FS_DAT),a
        ld c,NC_WEBT
        bit 3,b
        jr z,.cm
        ld c,NC_WEBR
.cm:    bit 0,b
        jr z,.sc
        ld c,NC_LINK
        ld a,(FS_H)
        cp FH
        jr nz,.sc
        ld c,NC_FILE
.sc:    call FN_WR_CMD
        ld de,NE_W1
        call FN_DONE
        jr c,.pf
        pop bc
        ld hl,0
        ld d,h
        ld e,l
        or a
        ret
.nf:    pop bc
        scf
        ret
.pf:    pop bc
        call FN_FAIL
        push af
        call FS_CLEAR                         ; a user handle that failed to open has no bits either
        pop af
        ret

; FN_READ: FS_READ's net branch: C = handle, HL = destination, DE = count. Out: NC, HL advanced, DE = bytes NOT read (not 0 = the end); or C, A.
FN_READ: call FN_SELH
        call FN_OPENED
        jp c,FN_FAIL
.next:  ld a,d                                ; LOOP N3: one piece (1-256 bytes) a pass
        or e
        ret z
        ld a,(VM_HALTED)
        or a
        ld a,E_BREAK
        jp nz,FN_FAIL
        call FN_RAV
        jp c,FN_FAIL
        push af
        ld a,b
        or c
        jr nz,.have
        pop af
        bit 2,a                               ; AVAIL 0: the end?
        ret nz
        ld a,NE_BASE + 5                      ; no data, not busy, no error, no end: failed
        jp FN_FAIL
.have:  pop af
        call FS_MIN                           ; BC = min(AVAIL, DE)
        push bc
        ld a,N_DATA
        out (FS_SEL),a
        ld b,c
        ld c,FS_DAT
        inir
        pop bc
        call FS_SUBDE
        jr .next

; FN_EOF: FW_FEOF's net branch: C = handle. Out: NC, C = 1 at the end, else 0; or C, A.
FN_EOF: call FN_SELH
        call FN_OPENED
        jp c,FN_FAIL
        call FN_ISLINK
        jr nz,.lk
        call FN_AVAIL
        jp c,FN_FAIL
        ld d,a
        ld a,b
        or c
        jr nz,.no
        bit 2,d
        jr nz,.yes
        jr .no
.lk:    RDREG N_AVL                           ; P9.2: a link never waits here: the end mark is known only once a FLINE$ has fetched it
        ld b,a
        RDREG N_AVH
        or b
        jr nz,.no
        RDREG N_STAT
        bit 2,a
        jr nz,.yes
.no:    ld c,0
        or a
        ret
.yes:   ld c,1
        or a
        ret

; FN_CLOSEU: C = handle, HL = the deadline in frames. A handle the part shows closed counts as closed. A failure (45, 31, 66) returns it and KEEPS FS_USER and the link; on 31 the part handle is ABORTed first (S2), so the second CLOSE finds it closed and clears it.
; Out: NC, the handle's bits cleared; or C, A.
FN_CLOSEU: push hl
        call FN_SELH
        pop de
        RDREG N_STAT
        bit 5,a
        jp z,FS_CLEAR
        push de
        ld c,NC_CLOSE
        call FN_WR_CMD
        pop de
        call FN_DONE
        jp nc,FS_CLEAR
        cp NE_TMO
        scf
        ret nz
        push af                               ; code review S2: a timeout ABORTs the part handle (bits kept): the next CLOSE finds it closed and clears
        ld c,NC_ABORT
        call FN_WR_CMD
        pop af
        scf
        ret

; FN_ABORTALL: ABORT every net handle (the part present), clear the net handles' bits in FS_USER and FS_OWN, zero the net cells (NEW, and a closeall that timed out). Nothing is touched when no net handle is open.
FN_ABORTALL: ld b,4
        ld c,15
.go:    ld a,(FS_NETU)                        ; board-1227: no net handle among C's bits: no register is touched (a write makes the board's part wait for its helper at cold start and NEW)
        and c
        ret z
        RDREG N_VER
        cp 1
        jr nz,.z
.l:     ld a,N_HAND                           ; LOOP N4: B handles (4 at NEW, 3 from FN_ABORTU)
        out (FS_SEL),a
        ld a,b
        dec a
        out (FS_DAT),a
        ld a,N_CMD
        out (FS_SEL),a
        ld a,NC_ABORT
        out (FS_DAT),a
        djnz .l
.z:     ld a,(FS_NETU)
        and c
        cpl
        ld b,a
        ld a,(FS_USER)
        and b
        ld (FS_USER),a
        ld a,(FS_OWN)
        and b
        ld (FS_OWN),a
        ld a,(FS_NETU)
        and b
        ld (FS_NETU),a
        ld a,(FS_NETL)
        and b
        ld (FS_NETL),a
        ret
; FN_ABORTU: as FN_ABORTALL for the user handles 0-2 only (a timed-out closeall: LOAD's handle 3 is not touched)
FN_ABORTU: ld b,3
        ld c,7
        jr FN_ABORTALL.go

; ---- P9.2: the link ------------------------------------------------------------------------------------------------------------------------------------------------------------------
FN_LINK:
; FN_RAV: the read pass's wait: FN_AVAIL for a web handle, FN_LAVAIL for a link. Same in and out as FN_AVAIL.
FN_RAV: call FN_ISLINK
        jp z,FN_AVAIL
; FN_LAVAIL: a link's AVAIL. AVAIL 0 and not at an end mark: RECEIVE and look again (W2, BREAK only: FN_AVAIL). An end mark (END, AVAIL 0) counts as the end only when this call has asked (FS_G = 1): at
; the start of a call an old end mark is used up, so the next FLINE$ waits for more. Out: NC, BC = AVAIL, A = status (BC = 0 and bit 2 set: the end); or C, A.
FN_LAVAIL: xor a
        ld (FS_G),a
.l:     call FN_AVAIL
        ret c
        push af
        ld a,b
        or c
        jr nz,.have
        ld a,(FS_G)
        or a
        jr z,.ask
        pop af
        push af
        bit 2,a
        jr nz,.have
.ask:   ld a,1
        ld (FS_G),a
        pop af
        ld c,NC_RECV
        call FN_WR_CMD
        jr .l                                 ; LOOP N5: each pass is a RECEIVE then a wait that ends in data, an end mark, an error or BREAK
.have:  pop af
        or a
        ret

; FN_WRITE: FS_WRITE's net branch: B = the handle's bit, C = the handle, HL = the source, DE = the count. A web handle is read only: status 10 (30). A link: the part's OPEN bit first (R1: a byte to a closed handle would be taken
; as an address; the BREAK of a send wait ABORTs the handle and nothing is written after it). A text link (a user handle) starts with DROP (a stale error and any waiting go) and every CR on it sends the message: the wait is W1
; (a CR inside the text sends there; the rest follows). A program link (handle 3) only writes; the CLOSE sends. BREAK in a send wait ABORTs the handle (a write during the send is part error 8: it cannot resume).
; Out: NC, HL advanced, DE = 0; or C, A.
FN_WRITE: ld a,(FS_NETL)
        and b
        ld a,NE_STATE
        scf
        ret z
        call FN_SELH
        call FN_OPENED
        jp c,FN_FAIL
        ld b,0
        ld a,c
        cp FH
        jr z,.l
        inc b                                 ; B = 1: a text link
        push bc
        ld c,NC_DROP
        call FN_WR_CMD
        pop bc
.l:     ld a,d
        or e
        jr z,.e
        ld a,N_DATA                           ; LOOP N6: one byte a pass, at most the count
        out (FS_SEL),a
        ld a,(hl)
        out (FS_DAT),a
        inc hl
        dec de
        cp 13
        jr nz,.l
        bit 0,b
        jr z,.l
        push bc
        push de
        push hl
        ld de,NE_W1
        call FN_DONE
        pop hl
        pop de
        pop bc
        jr nc,.l
        cp E_BREAK
        jr nz,.f
        push af
        ld c,NC_ABORT
        call FN_WR_CMD
        pop af
        jr .f
.e:     RDREG N_STAT                          ; a program link: the part's refusal (64 KB, error 4) shows here
        bit 1,a
        ret z
        call FN_ERR
.f:     push af                               ; a send that failed: the part's error is cleared (DROP), the link stays; a timeout is ABORTed by FN_FAIL
        cp NE_TMO
        jr z,.t
        cp E_BREAK
        jr z,.t
        ld c,NC_DROP
        call FN_WR_CMD
.t:     pop af
        jp FN_FAIL

; FN_NETID: FS_WORD's NETID k: C = k (0-255). The claim is written on the closed handle 3 and waited for (W1); any failure ABORTs handle 3 (the claim is given up in the part). 41 no network, 43 outside 1-64, 51 taken.
; Out: NC; or C, A.
FN_NETID: push bc
        RDREG N_VER
        cp 1
        ld a,NE_BASE + 1
        jr nz,.nf
        ld c,FH
        call FN_SELH
        pop bc
        ld a,N_NUM
        out (FS_SEL),a
        ld a,c
        out (FS_DAT),a
        ld de,NE_W1
        call FN_DONE
        ret nc
        push af
        ld c,NC_ABORT
        call FN_WR_CMD
        pop af
        scf
        ret
.nf:    pop bc
        scf
        ret
FN_END:
