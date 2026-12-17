; LeapNext P7.1 (docs/parts/P7.1.md): command bank 5, pictures: PICTURE, FLIP, CAMERA and the exit reset. One entry, B5_E_MOTION.
; A = 0 exit (B = VM_ERROR_CODE), 1 PICTURE, 2 FLIP, 3 CAMERA. Carry set = a value out of range (the caller raises error 14; nothing was written to the chip).
; Registers are selected by constant and the data port used at once (R5); the ISR puts CH_SEL back.
B5_MOTION:
    or a
    jp z,.exit
    ld c,a
    ld a,1
    ld (MOT_USED),a
    dec c
    jr z,.picture
    dec c
    jr z,.flip
; CAMERA x,y: "with flip" held on around the four writes, so a latch in between cannot take half of them.
    SELR CR_MOTCTL
    in a,(CH_DAT)
    ld e,a
    or 4
    ld d,a
    SELR CR_MOTCTL
    ld a,d
    out (CH_DAT),a
    ld hl,(S5_A0)
    SELR CR_CAMXL
    ld a,l
    out (CH_DAT),a
    SELR CR_CAMXH
    ld a,h
    out (CH_DAT),a
    ld hl,(S5_A0+2)
    SELR CR_CAMYL
    ld a,l
    out (CH_DAT),a
    SELR CR_CAMYH
    ld a,h
    out (CH_DAT),a
    SELR CR_MOTCTL
    ld a,e
    out (CH_DAT),a
    or a
    ret
.picture:
    ld hl,(S5_A0)                           ; d
    ld de,(S5_A0+2)                           ; s
    ld a,h
    or d
    jr nz,.range
    ld a,l
    cp 2
    jr nc,.range
    ld a,e
    cp 2
    jr nc,.range
    call .ctlplain                          ; PICTURE ends "with flip"
    ld a,l
    call .draw
    SELR CR_SHOWN
    in a,(CH_DAT)
    cp e
    ret z                                   ; no carry: the shown picture does not change, no wait
    SELR CR_SHOWN
    ld a,e
    out (CH_DAT),a
    call .wait
    or a
    ret
.range:
    scf
    ret
.flip:
    SELR CR_DRAWN
    in a,(CH_DAT)
    ld d,a
    SELR CR_SHOWN
    in a,(CH_DAT)
    cp d
    jr z,.only                              ; drawn = shown: only the drawing switches, "with flip" untouched
    SELR CR_MOTCTL
    in a,(CH_DAT)
    or 4
    ld e,a
    SELR CR_MOTCTL
    ld a,e
    out (CH_DAT),a
    SELR CR_SHOWN
    ld a,d
    out (CH_DAT),a
    call .wait
    jr nz,.break                            ; BREAK: the drawn picture is left as it is
.only:
    ld a,d
    xor 1
    call .draw
.break:
    or a
    ret
; $64 &= 3. Destroys AF.
.ctlplain:
    push de
    SELR CR_MOTCTL
    in a,(CH_DAT)
    and 3
    ld d,a
    SELR CR_MOTCTL
    ld a,d
    out (CH_DAT),a
    pop de
    ret
; A = the picture to draw on. A change in modes 1-2 sets MOT_WIDE. Destroys AF, B.
.draw:
    ld b,a
    SELR CR_DRAWN
    in a,(CH_DAT)
    cp b
    ret z
    IDLE
    SELR CR_DRAWN
    ld a,b
    out (CH_DAT),a
    ld a,(TXT_MODE)
    cp 3
    ret nc
    ld a,1
    ld (MOT_WIDE),a
    ret
; After a $46 write: wait for the frame counter to change, then for line 40 or later (the latch is at line 39, so no write made after this joins that frame). Z = done; NZ = BREAK. Destroys AF, HL.
.wait:
    SELR CR_FRAME
    in a,(CH_DAT)                           ; read after the write (an engine stall on it counts)
    ld l,a
.frame:
    ld a,(VM_HALTED)
    or a
    ret nz
    SELR CR_FRAME
    in a,(CH_DAT)
    cp l
    jr z,.frame
.line:
    ld a,(VM_HALTED)
    or a
    ret nz
    SELR CR_LINELO
    in a,(CH_DAT)
    ld l,a
    SELR CR_LINEHI
    in a,(CH_DAT)
    or a
    jr nz,.done
    ld a,l
    cp 40
    jr c,.line
.done:
    xor a
    ret
; The program's exit (end, STOP, error, BREAK): drawn := shown so the messages are seen, "with flip" off; on an error or BREAK the sprite layer and "go" off too.
.exit:
    SELR CR_SHOWN
    in a,(CH_DAT)
    ld c,a
    IDLE                                    ; R8
    SELR CR_DRAWN
    ld a,c
    out (CH_DAT),a
    SELR CR_MOTCTL
    in a,(CH_DAT)
    and 3
    ld c,a
    ld a,b
    or a
    jr z,.keep
    ld c,0
.keep:
    SELR CR_MOTCTL
    ld a,c
    out (CH_DAT),a
    or a
    ret
