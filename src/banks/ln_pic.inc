; LeapNext P8.2: SAVE s$ PICTURE and LOAD s$ PICTURE in bank 6 (docs/parts/P8.1.md 3): the drawn picture in HW's .TAP picture file (rom-ext/commands/bank-f1.asm "*save screen"). Included after FW_END; the
; operations FW_O_PICSAVE, FW_O_PICL1, FW_O_PICL2 of FS_WORD. Blocks: header (19 B: flag 0, type 4, name 10, length, mode, blocks), info (mode, 768 palette; modes 1-2 add 2,304 cell records), modes 3-6
; the cell records in 1 or 2 blocks of 4,608, then the picture blocks of 8,192 each through video window banks $E0-$E5 in slot 2 ($4000) and the base register $48 (stepped 6 a time). The block parity is the
; part's XOR register $CC (cleared after a block's length, read before the parity byte). Palette and records pass through LN_CHUNK_BUF in 256-byte pieces (select once, then inir / otir: R5).
; Errors: as the words (the driver's status; a bad file is status 6 = run-time 26; no usable mode 14). Handle 3 stays owned: a failure here is DISCARDed by GATE_ERR (R6 step 8); this code never jumps to it.
CV_MODE     EQU $41
CV_PIDX     EQU $42
CV_PRGB     EQU $43
CV_DRAWN    EQU $47
CV_WBASE    EQU $48
CV_RIDX     EQU $5B
CV_RDAT     EQU $5C
R_XOR       EQU $CC
FWP_T       EQU LN_DETOK_BUF + 66            ; 4 B: block length read or written, flag, parity
FWP_E       EQU LN_DETOK_BUF + 70            ; the length and the flag a read block must have
FWP_F       EQU LN_DETOK_BUF + 72
FWP_MODE    EQU LN_DETOK_BUF + 73
FWP_BASE    EQU LN_DETOK_BUF + 74            ; the window base to put back
FWP_ACT     EQU LN_DETOK_BUF + 75            ; 1 = the base register was changed
FWP_K       EQU LN_DETOK_BUF + 76            ; the window (0-5) of the next picture block
FWP_N       EQU LN_DETOK_BUF + 77            ; picture blocks left

        MACRO FWP_BLK reg, ins
        ld a,reg
        out (FS_SEL),a
        ld hl,LN_CHUNK_BUF
        ld b,0
        ld c,FS_DAT
        ins
        ret
        ENDM

FWP_PALIN:  FWP_BLK CV_PRGB, inir
FWP_PALOUT: FWP_BLK CV_PRGB, otir
FWP_RECIN:  FWP_BLK CV_RDAT, inir
FWP_RECOUT: FWP_BLK CV_RDAT, otir
FWP_RDMODE: ld a,CV_MODE
        out (FS_SEL),a
        in a,(FS_DAT)
        ret
FWP_RDDRAWN: ld a,CV_DRAWN
        out (FS_SEL),a
        in a,(FS_DAT)
        ret
FWP_RDBASE: ld a,CV_WBASE
        out (FS_SEL),a
        in a,(FS_DAT)
        ret
FWP_WRBASE: ld a,CV_WBASE                    ; C = the value
        out (FS_SEL),a
        ld a,c
        out (FS_DAT),a
        ret
FWP_PIDX: ld a,CV_PIDX
        out (FS_SEL),a
        xor a
        out (FS_DAT),a
        ret
FWP_RIDX: ld a,CV_RIDX
        out (FS_SEL),a
        xor a
        out (FS_DAT),a
        ret
; the part's XOR register of handle 3: cleared after a block's length; read before the parity byte (write) or after it (read: 0)
FWP_CLRX: ld c,FH
        call FS_SELH
        ld a,R_XOR
        out (FS_SEL),a
        xor a
        out (FS_DAT),a
        ret
FWP_RDX: ld c,FH
        call FS_SELH
        ld a,R_XOR
        out (FS_SEL),a
        in a,(FS_DAT)
        ret
FWP_WR: ld c,FH
        jp FS_WRITE
FWP_RD: ld c,FH
        call FS_READ
        ret c
        ld a,d
        or e
        ret z
FWP_BAD: ld a,6                              ; the file ended early or is not a picture file
        scf
        ret
FWP_JPHL: jp (hl)
FWP_TBL: DB 0, 3, 6, 6, 12, 12, 24
FWP_NBLK: push hl                            ; A = the mode (1-6) -> A = its picture blocks
        ld e,a
        ld d,0
        ld hl,FWP_TBL
        add hl,de
        ld a,(hl)
        pop hl
        ret
FWP_TAP: DB ".TAP", 0

; the name rules; a name without a dot gets .TAP (owner decision 6)
FWP_NAME: ld hl,FW_NAMEA
        call FW_PARSEC
        ret c
        bit 0,c
        ret nz
        ld hl,FWP_TAP
        ld bc,5
        ldir
        or a
        ret

; a block's start and end (write): DE = its length n (flag, data, parity), A = the flag
FWP_BEGW: ld (FWP_T),de
        ld (FWP_T + 2),a
        ld hl,FWP_T
        ld de,2
        call FWP_WR
        ret c
        call FWP_CLRX
        ld hl,FWP_T + 2
        ld de,1
        jp FWP_WR
FWP_ENDW: call FWP_RDX
        ld (FWP_T + 3),a
        ld hl,FWP_T + 3
        ld de,1
        jp FWP_WR
; (read) the length and the flag must be DE and A
FWP_BEGR: ld (FWP_E),de
        ld (FWP_F),a
        ld hl,FWP_T
        ld de,2
        call FWP_RD
        ret c
        ld hl,(FWP_T)
        ld de,(FWP_E)
        or a
        sbc hl,de
        jp nz,FWP_BAD
        call FWP_CLRX
        ld hl,FWP_T + 2
        ld de,1
        call FWP_RD
        ret c
        ld a,(FWP_T + 2)
        ld hl,FWP_F
        cp (hl)
        jp nz,FWP_BAD
        ret
FWP_ENDR: ld hl,FWP_T + 3
        ld de,1
        call FWP_RD
        ret c
        call FWP_RDX
        or a
        ret z
        jp FWP_BAD

; B pieces of 256 bytes between the chip (HL = FWP_PALIN or FWP_RECIN) and the file; FWP_LP the other way (HL = FWP_PALOUT or FWP_RECOUT)
FWP_SP: push bc
        push hl
        call FWP_JPHL
        ld hl,LN_CHUNK_BUF
        ld de,256
        call FWP_WR
        pop hl
        pop bc
        ret c
        djnz FWP_SP
        ret
FWP_LP: push bc
        push hl
        ld hl,LN_CHUNK_BUF
        ld de,256
        call FWP_RD
        jr c,.f
        pop hl
        push hl
        call FWP_JPHL
        or a
.f:     pop hl
        pop bc
        ret c
        djnz FWP_LP
        ret

; the window: slot 2 shows video bank $E0 + K. FWP_NEXT: K + 1; after 6 the base register steps by 6 (HW "nextbase")
FWP_MAP: call CHIP_IDLE
        ld a,(FWP_K)
        add a,$E0
        ld e,a
        jp MAP_S2
FWP_NEXT: ld hl,FWP_K
        inc (hl)
        ld a,(hl)
        cp 6
        ret nz
        ld (hl),0
        call CHIP_IDLE
        call FWP_RDBASE
        add a,6
        ld c,a
        jp FWP_WRBASE
; the base register to the drawn picture's first bank (0, or 24), the old value kept for FWP_FIN
FWP_PICBASE: call CHIP_IDLE
        call FWP_RDBASE
        ld (FWP_BASE),a
        ld a,1
        ld (FWP_ACT),a
        call FWP_RDDRAWN
        ld c,0
        or a
        jr z,.s
        ld c,24
.s:     call FWP_WRBASE
        ld a,(FWP_MODE)
        call FWP_NBLK
        ld (FWP_N),a
        xor a
        ld (FWP_K),a
        ret
; the exit, success or not: the base register back, the windows back
FWP_FIN: ld a,(FWP_ACT)
        or a
        jr z,.v
        xor a
        ld (FWP_ACT),a
        call CHIP_IDLE
        ld a,(FWP_BASE)
        ld c,a
        call FWP_WRBASE
.v:     jp VIEW_RESHOW

; SAVE s$ PICTURE: HW's header, in LN_CHUNK_BUF (flag 0, type 4, the name as typed after the prefix, 10 characters, spaces after; length, mode, blocks, parity)
FWP_HDR: ld hl,LN_CHUNK_BUF
        ld (hl),19
        inc hl
        ld (hl),0
        inc hl
        ld (hl),0
        inc hl
        ld (hl),4
        inc hl
        ex de,hl
        ld hl,FW_NAMEA + 2
        ld a,(hl)
        cp ':'
        jr z,.pfx
        dec hl
        jr .nm
.pfx:   inc hl
.nm:    ld b,10
.cp:    ld a,(hl)
        cp '"'
        jr z,.pad
        ld (de),a
        inc hl
        inc de
        djnz .cp
        jr .len
.pad:   ld a,' '
.p1:    ld (de),a
        inc de
        djnz .p1
.len:   ex de,hl
        ld a,(FWP_MODE)
        ld de,8192
        cp 3
        jr nc,.l2
        ld de,3*8192+3073                    ; 3 blocks + the info
        cp 1
        jr z,.l2
        ld de,3*8192+3073
        ld a,d
        add a,$60                            ; 6 blocks: 6 x 8,192 + 3,073 ($CC01), made so (the literal would read as an old EXROM address in T0's scan)
        ld d,a
.l2:    ld (hl),e
        inc hl
        ld (hl),d
        inc hl
        ld a,(FWP_MODE)
        ld (hl),a
        inc hl
        ld (hl),0
        inc hl
        call FWP_NBLK
        ld (hl),a
        inc hl
        ld (hl),0
        inc hl
        ld hl,LN_CHUNK_BUF + 2
        ld b,18
        xor a
.x:     xor (hl)
        inc hl
        djnz .x
        ld (hl),a
        ld hl,LN_CHUNK_BUF
        ld de,21
        jp FWP_WR

FWP_SAVE: call FWP_HDR
        ret c
        ld a,(FWP_MODE)
        ld de,3075
        cp 3
        jr c,.n
        ld de,771
.n:     ld a,$FF
        call FWP_BEGW
        ret c
        ld hl,FWP_MODE
        ld de,1
        call FWP_WR
        ret c
        call FWP_PIDX
        ld hl,FWP_PALIN
        ld b,3
        call FWP_SP
        ret c
        ld a,(FWP_MODE)
        cp 3
        jr nc,.big
        call FWP_RIDX
        ld hl,FWP_RECIN
        ld b,9
        call FWP_SP
        ret c
        call FWP_ENDW
        ret c
        jr .pics
.big:   call FWP_ENDW
        ret c
        ld a,(FWP_MODE)
        ld b,1
        cp 5
        jr c,.r1
        inc b
.r1:    call FWP_RIDX
.rb:    push bc
        ld de,4610
        ld a,$FF
        call FWP_BEGW
        jr c,.rf
        ld hl,FWP_RECIN
        ld b,18
        call FWP_SP
        jr c,.rf
        call FWP_ENDW
.rf:    pop bc
        ret c
        djnz .rb
.pics:  call FWP_PICBASE
.blk:   call FWP_MAP
        ld de,8194
        ld a,$FF
        call FWP_BEGW
        ret c
        ld hl,$4000
        ld de,8192
        call FWP_WR
        ret c
        call FWP_ENDW
        ret c
        call FWP_NEXT
        ld hl,FWP_N
        dec (hl)
        jr nz,.blk
        or a
        ret

; open for writing: the owned handle 3
FW_PICSAVE: call FWP_NAME
        ret c
        call CHIP_IDLE
        call FWP_RDMODE
        ld (FWP_MODE),a
        dec a
        cp 6
        jr c,.ok
        ld a,14                              ; the chip is in no picture mode
        scf
        ret
.ok:    ld a,(FS_VOLN)
        or $80
        ld b,a
        ld c,FH
        ld a,2
        ld hl,LN_DETOK_BUF
        call FS_OPEN
        ret c
        xor a
        ld (FWP_ACT),a
        call FWP_SAVE
        push af
        call FWP_FIN
        pop af
        ret c
        ld c,FH
        jp FS_CLOSE

; LOAD s$ PICTURE, part 1: open, the header block and the info block's mode. Out: B = the file's mode, C = the picture drawn on, D = the chip's mode (HOME switches the mode when they differ, then calls part 2).
FW_PICL1: call FWP_NAME
        ret c
        ld a,(FS_VOLN)
        or $80
        ld b,a
        ld c,FH
        ld a,1
        ld hl,LN_DETOK_BUF
        call FS_OPEN
        ret c
        ld de,19
        xor a
        call FWP_BEGR
        ret c
        ld hl,LN_CHUNK_BUF
        ld de,17
        call FWP_RD
        ret c
        call FWP_ENDR
        ret c
        ld a,(LN_CHUNK_BUF)
        cp 4
        jp nz,FWP_BAD
        ld a,(LN_CHUNK_BUF + 13)
        dec a
        cp 6
        jp nc,FWP_BAD
        inc a
        ld (FWP_MODE),a
        ld a,(LN_CHUNK_BUF + 14)
        ld hl,LN_CHUNK_BUF + 16
        or (hl)
        jp nz,FWP_BAD
        ld a,(FWP_MODE)
        call FWP_NBLK
        ld hl,LN_CHUNK_BUF + 15
        cp (hl)
        jp nz,FWP_BAD
        ld a,(FWP_MODE)
        ld de,3075
        cp 3
        jr c,.n
        ld de,771
.n:     ld a,$FF
        call FWP_BEGR
        ret c
        ld hl,LN_CHUNK_BUF
        ld de,1
        call FWP_RD
        ret c
        ld a,(LN_CHUNK_BUF)
        ld hl,FWP_MODE
        cp (hl)
        jp nz,FWP_BAD
        call CHIP_IDLE
        call FWP_RDDRAWN
        ld c,a
        call FWP_RDMODE
        ld d,a
        ld a,(FWP_MODE)
        ld b,a
        or a
        ret

FWP_LOAD: call CHIP_IDLE
        call FWP_PIDX
        ld hl,FWP_PALOUT
        ld b,3
        call FWP_LP
        ret c
        ld a,(FWP_MODE)
        cp 3
        jr nc,.big
        call FWP_RIDX
        ld hl,FWP_RECOUT
        ld b,9
        call FWP_LP
        ret c
        call FWP_ENDR
        ret c
        jr .pics
.big:   call FWP_ENDR
        ret c
        ld a,(FWP_MODE)
        ld b,1
        cp 5
        jr c,.r1
        inc b
.r1:    call FWP_RIDX
.rb:    push bc
        ld de,4610
        ld a,$FF
        call FWP_BEGR
        jr c,.rf
        ld hl,FWP_RECOUT
        ld b,18
        call FWP_LP
        jr c,.rf
        call FWP_ENDR
.rf:    pop bc
        ret c
        djnz .rb
.pics:  call FWP_PICBASE
.blk:   call FWP_MAP
        ld de,8194
        ld a,$FF
        call FWP_BEGR
        ret c
        ld hl,$4000
        ld de,8192
        call FWP_RD
        ret c
        call FWP_ENDR
        ret c
        call FWP_NEXT
        ld hl,FWP_N
        dec (hl)
        jr nz,.blk
        or a
        ret

; part 2 (the mode is the file's now): palette, records, picture; then the file closed
FW_PICL2: xor a
        ld (FWP_ACT),a
        call FWP_LOAD
        push af
        call FWP_FIN
        pop af
        ret c
        ld c,FH
        jp FS_CLOSE
FWP_END:
