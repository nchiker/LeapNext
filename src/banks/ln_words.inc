; LeapNext P8.1: FILES, DELETE, COPY "a" TO "b" and RAMDISK in bank 6 (docs/parts/P8.1.md), behind one entry, FS_WORD ($2034). Included after FA_END.
; A = the operation (FW_O_*, include/ln_fs.inc); B, C, DE are the operation's inputs (HL is not). Names come from HOME as quoted text (FW_NAMEA, FW_NAMEB) and go through the P2.5
; name rules (FP_NAME, no default extension). Out: NC, or carry and A = the BASIC run-time code (the driver's 1-11 plus 20, 14, 66). A statement-owned handle left open on a
; failure is DISCARDed by GATE_ERR (R6 step 8).
FW_NAMEA    EQU LN_DETOK_BUF + 128
FW_NAMEB    EQU LN_DETOK_BUF + 192
FW_TMP      EQU LN_DETOK_BUF + 32            ; COPY: the source's parsed name (14 B) and its volume
FW_TMPV     EQU LN_DETOK_BUF + 46
FW_OP       EQU LN_DETOK_BUF + 60            ; FW_DEC: where the next digit goes (2 B)
FW_V        EQU LN_DETOK_BUF + 62            ; a 32-bit number (4 B)
C_FORMAT    EQU 10
C_DIR       EQU 7

FS_WORD:
        cp FW_NOPS
        jr nc,FW_BADOP
        push de
        ld hl,FW_TAB
        ld e,a
        ld d,0
        add hl,de
        add hl,de
        ld e,(hl)
        inc hl
        ld d,(hl)
        ex de,hl
        pop de
        call FW_JP
        ret nc
        call FS_TO_BASIC
        scf
        ret
FW_JP:  jp (hl)
FW_BADOP: ld a,30
        scf
        ret
FW_TAB: DW FW_DELETE, FW_COPY, FW_RAMDISK, FW_DIR, FW_FMT, FW_FREE, FW_PICSAVE, FW_PICL1, FW_PICL2, FW_OPEN, FW_CLOSE, FW_FPRINT, FW_FLINE, FW_FEOF, FW_CLOSEALL, FN_NETID
FW_NOPS EQU ($ - FW_TAB) / 2

; FW_PARSE: HL = a quoted name. NC: LN_DETOK_BUF = the name, FS_VOLN. Carry, A = 3 / 14. The closing quote must end the text (a quote inside the string ended it early).
FW_PARSE:
        ld a,(hl)
        inc a                                 ; P9.1: $FF first = a net name (HOME wrote it quoted at LN_CHUNK_BUF: up to 255 characters)
        jr nz,.n
        ld hl,LN_CHUNK_BUF
.n:     call FP_NAME
        ret c
        ld a,(hl)
        or a
        ret z
        ld a,3
        scf
        ret

; FW_PARSEC: FW_PARSE for the words that take c: and m: only (DELETE, PICTURE): a net volume is status 3 (23).
FW_PARSEC:
        call FW_PARSE
        ret c
        ld a,(FS_VOLN)
        cp 2
        ccf                                   ; carry = a net volume
        ld a,3
        ret

FW_DELETE:
        ld hl,FW_NAMEA
        call FW_PARSEC
        ret c
        ld a,(FS_VOLN)
        ld b,a
        ld c,FH
        ld hl,LN_DETOK_BUF
        jp FS_ERASE

; FW_ARG: DE -> the part's argument ($C8-$CB: E, D, 0, 0). Loses A.
FW_ARG: ld a,R_RES
        out (FS_SEL),a
        ld a,e
        out (FS_DAT),a
        ld a,R_RES + 1
        out (FS_SEL),a
        ld a,d
        out (FS_DAT),a
        ld a,R_RES + 2
        out (FS_SEL),a
        xor a
        out (FS_DAT),a
        ld a,R_RES + 3
        out (FS_SEL),a
        xor a
        out (FS_DAT),a
        ret

; RAMDISK kb: the part's FORMAT (command 10) on m:, the argument in kilobytes (0 removes it, over 1,024 is part error 4, an open m: handle is error 10).
FW_RAMDISK:
        push de
        ld c,FH
        call FS_SELH
        call FS_WAIT
        pop de
        jp c,FS_ABORT_T
        call FW_ARG
        ld c,C_FORMAT
        call FS_RUN
        ret nc
        jp FS_FAIL

; COPY "a" TO "b": the source is read on handle 3, the destination is written on the lowest closed user handle; both are owned for the call, so any failure DISCARDs them (the old
; destination file stays) and a COPY onto the same name is the part's own refusal (OPEN for writing a name that is open: status 10).
FW_COPY:
        ld hl,FW_NAMEA
        call FW_PARSE
        ret c
        ld a,(FS_VOLN)
        cp 3                                  ; P9.2: a COPY from n: is refused (23)
        ld a,3
        scf
        ret z
        ld hl,LN_DETOK_BUF
        ld de,FW_TMP
        ld bc,14
        ldir
        ld a,(FS_VOLN)
        ld (FW_TMPV),a
        ld hl,FW_NAMEB
        call FW_PARSE
        ret c
        ld a,(FS_VOLN)
        cp 2
        jr c,.dok
        ld a,5                                ; P9.1: the destination is on a net volume: w: is read only (25); P9.2: n: is 23
        jr z,.dno
        ld a,3
.dno:   scf
        ret
.dok:   call FW_FREEH
        ret c
        ld (FS_DH),a
        ld hl,FW_TMP
        ld a,(FW_TMPV)
        or $88                               ; $80 owned, $08 raw (a w: source: the bytes as they are, OPEN_WEB)
        ld b,a
        ld c,FH
        ld a,1
        call FS_OPEN
        ret c
        ld a,(FS_VOLN)
        or $80
        ld b,a
        ld a,(FS_DH)
        ld c,a
        ld a,2
        ld hl,LN_DETOK_BUF
        call FS_OPEN
        ret c
.cp:    ld hl,LN_CHUNK_BUF
        ld de,256
        ld c,FH
        call FS_READ
        ret c
        push de                              ; the bytes not read: not 0 = the end of the file
        ld hl,256
        or a
        sbc hl,de
        ex de,hl                             ; DE = the bytes read
        ld a,d
        or e
        jr z,.nw
        ld hl,LN_CHUNK_BUF
        ld a,(FS_DH)
        ld c,a
        call FS_WRITE
        jr nc,.nw
        pop de
        ret
.nw:    pop de
        ld a,d
        or e
        jr z,.cp
        ld a,(FS_DH)
        ld c,a
        call FS_CLOSE
        ret c
        ld c,FH
        jp FS_CLOSE

; FW_FREEH: A = the lowest user handle (0-2) that is not open. Carry, A = 7 when all three are.
FW_FREEH:
        ld a,(FS_USER)
        ld c,a
        ld b,0
.l:     srl c
        jr nc,.f
        inc b
        ld a,b
        cp 3
        jr c,.l
        ld a,E_TOOMANY
        scf
        ret
.f:     ld a,b
        or a
        ret

; FILES, one page: B = volume, DE = the first entry. The part's DIR on handle 3 (owned), the page (16 entries of 12 name bytes and a 32-bit size) read into CHUNK_BUF, the handle closed.
; Out: NC, B = entries read (0-16), C = 1 when more follow.
FW_DIR:
        push de
        push bc
        ld c,FH
        call FS_SELH
        call FS_WAIT
        pop bc
        pop de
        jp c,FS_ABORT_T
        call FS_CLOSED
        ret c
        push bc
        call FS_CLEAR
        pop bc
        ld hl,FS_OWN
        set 3,(hl)
        bit 0,b
        jr z,.nv
        ld hl,FS_WR
        set 7,(hl)
.nv:    call FW_ARG
        call FS_VOLH
        ld c,C_DIR
        call FS_WR_CMD
        call FS_DONE
        jp c,FS_FAIL
        ld hl,LN_CHUNK_BUF
        ld de,256
        ld c,FH
        call FS_READ
        ret c
        ld hl,256
        or a
        sbc hl,de                            ; HL = the bytes read: entries x 16
        ld a,l
        rrca
        rrca
        rrca
        rrca
        and 15
        ld b,a
        ld a,h
        rlca
        rlca
        rlca
        rlca
        or b
        ld b,a                               ; B = the entries
        push bc
        call FS_RD_STAT
        cpl
        and 4
        rrca
        rrca                                 ; 1 = no EOF: more entries follow
        pop bc
        ld c,a
        push bc
        ld c,FH
        call FS_CLOSE
        pop bc
        ret c
        or a
        ret

; FW_FMT: B = entry (0-15) of the page in CHUNK_BUF -> its line at LN_DETOK_BUF: the name padded to 13, then the size in decimal, a zero at the end.
FW_FMT:
        ld a,b
        add a,a
        add a,a
        add a,a
        add a,a
        ld e,a
        ld d,0
        ld hl,LN_CHUNK_BUF
        add hl,de
        push hl
        ld de,LN_DETOK_BUF
        ld b,12
.n:     ld a,(hl)
        or a
        jr z,.p
        ld (de),a
        inc hl
        inc de
        djnz .n
.p:     inc b
        ld a,' '
.pl:    ld (de),a
        inc de
        djnz .pl
        pop hl
        ld bc,12
        add hl,bc
        ld (FW_OP),de
        call FW_DEC
        xor a
        ld (de),a
        ret

; FW_DEC: HL -> a little-endian 32-bit number; FW_OP = where its decimal digits go. Out: DE = after the digits. Loses A, BC, HL.
FW_DEC: ld c,(hl)
        inc hl
        ld b,(hl)
        inc hl
        ld e,(hl)
        inc hl
        ld d,(hl)
        ld l,c
        ld h,b                               ; DE:HL = the number
        ld c,0                               ; C = digits
.dig:   ld b,32                              ; LOOP: one division by 10 of the 32-bit number, a bit a pass
        xor a
.div:   add hl,hl
        rl e
        rl d
        rla
        cp 10
        jr c,.n
        sub 10
        inc l
.n:     djnz .div
        add a,'0'
        push af
        inc c
        ld a,h
        or l
        or d
        or e
        jr nz,.dig
        ld de,(FW_OP)
.o:     pop af
        ld (de),a
        inc de
        dec c
        jr nz,.o
        ret

; FW_FREE: B = volume -> LN_DETOK_BUF = "n BYTES FREE" (the part's INFO).
FW_FREE:
        push bc
        ld c,FH
        call FS_SELH
        call FS_WAIT
        pop bc
        jp c,FS_ABORT_T
        call FS_VOL
        ld c,C_INFO
        call FS_WR_CMD
        call FS_DONE
        jp c,FS_FAIL
        RDREG R_RES
        ld (FW_V),a
        RDREG R_RES + 1
        ld (FW_V + 1),a
        RDREG R_RES + 2
        ld (FW_V + 2),a
        RDREG R_RES + 3
        ld (FW_V + 3),a
        ld hl,FW_V
        ld de,LN_DETOK_BUF
        ld (FW_OP),de
        call FW_DEC
        ld hl,FW_FREE_TXT
        ld bc,FW_FREE_LEN
        ldir
        ret
FW_FREE_TXT: DB " BYTES FREE", 0
FW_FREE_LEN EQU $ - FW_FREE_TXT
FW_END:
