; LeapNext P7.1/P7.2 (docs/parts/P7.1.md): command bank 5, pictures and sprites, and the exit reset. One entry, B5_E_MOTION.
; A = 0 exit (B = VM_ERROR_CODE), 1 PICTURE, 2 FLIP, 3 CAMERA, 4 SPRITE, 5 MOVE, 6 SHOW, 7 HIDE, 8 GRAB (the values in S5_A0..; 4 and 6: E = the print attribute), 9 TOUCH (E = n), 10 HIT (E = n, D = m); 9 and 10 answer in L.
; Carry set = a value out of range (the caller raises error 14; nothing was written to the chip).
; Registers are selected by constant and the data port used at once (R5); the ISR puts CH_SEL back.
B5_MOTION:
    or a
    jp z,.exit
    ld c,a
    ld a,1
    ld (MOT_USED),a
    ld a,c
    cp 4
    jp nc,.p72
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
    call .wait                              ; BREAK too: the drawing moves on, so nothing after FLIP draws on the queued picture (the exit sets drawn := shown)
.only:
    ld a,d
    xor 1
    call .draw
    or a
    ret
; P7.2 (note 5.3): sprites. Protocol of every record change: "go" off, write the record, $64 with "go" back on; a latch in between takes no half record.
.p72:
    sub 4
    jr z,.sprite
    dec a
    jp z,.move
    dec a
    jp z,.show
    dec a
    jp z,.hide
    dec a
    jp z,.grab
    dec a
    jp z,.touch
; HIT(n,m): question $84 on the records as written; 1 only when both are shown and pixels overlap.
    ld a,e
    or d
    cp 64                                   ; both below 64 (a power of two)
    jp nc,.range
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,e
    out (CH_DAT),a
    ld a,d
    out (CH_DAT),a
    SELR CR_CMD
    ld a,$84
    out (CH_DAT),a
    call .answers
    in a,(CH_DAT)
    ld l,a
    in a,(CH_DAT)
    cp 3
    jr z,.hit1
    ld l,0
.hit1:
    or a
    ret
; SPRITE n,x,y,s,f: visible, layer on.
.sprite:
    call .num
    jp nc,.range
    ld a,(S5_A0+7)
    ld hl,S5_A0+9
    or (hl)
    jp nz,.range                            ; s or f above 255, or negative
    ld a,(S5_A0+8)
    cp 4
    jp nc,.range
    call .gooff
    call .place
    ld a,(S5_A0+6)
    out (CH_DAT),a                          ; shape
    ld a,(S5_A0+8)
    add a,a
    inc a                                   ; flags: visible, mirrored (1), upside down (2)
    out (CH_DAT),a
    jr .showgo
.show:
    call .num
    jp nc,.range
    call .gooff
    call .flags
    ld a,c
    or 1
    out (CH_DAT),a
.showgo:
    ld a,(TXT_PAPER8)                       ; $63 := the colour the paper is painted with (BRIGHT: 8-15 for 0-7)
    cp 8
    jr nc,.bg
    bit 6,e
    jr z,.bg
    or 8
.bg:
    ld c,a
    SELR CR_BG
    ld a,c
    out (CH_DAT),a
    ld a,d
    and 4                                   ; "with flip" as it was
    or 3                                    ; shown, go
    jr .ctl
.move:
    call .num
    jp nc,.range
    call .gooff
    call .place
    jr .keepgo
.hide:
    call .num
    jp nc,.range
    call .gooff
    call .flags
    ld a,c
    and $FE
    out (CH_DAT),a
.keepgo:
    ld a,d
    and 5                                   ; the layer and "with flip" as they were
    or 2                                    ; go
.ctl:
    ld c,a
    SELR CR_MOTCTL
    ld a,c
    out (CH_DAT),a
    or a
    ret
; Carry set = S5_A0 is a sprite number (0-63).
.num:
    ld hl,(S5_A0)
    ld a,h
    or a
    ret nz                                  ; no carry
    ld a,l
    cp 64
    ret
; D = $64 as it was; "go" off; the record pointer at sprite S5_A0, the data register selected. Destroys AF, C, H. Waits at most 3 lines.
.gooff:
    call .ln                                ; not in lines 36-38: "go" off across line 39 cancels a waiting update for that frame, every frame for a loop paced to the frames (code review M2)
    jr nz,.gonow
    cp LATCH_LINE
    jr nc,.gonow
    cp LATCH_LINE-3
    jr nc,.gooff
.gonow:
    SELR CR_MOTCTL
    in a,(CH_DAT)
    ld d,a
    and 5
    ld c,a
    SELR CR_MOTCTL
    ld a,c
    out (CH_DAT),a
.select:
    SELR CR_SPRSEL
    ld a,(S5_A0)
    out (CH_DAT),a
    SELR CR_SPRDAT
    ret
; The record's x and y from S5_A1, S5_A2. Destroys AF, B, HL.
.place:
    ld hl,S5_A0+2
    ld b,4
.pl:
    ld a,(hl)
    out (CH_DAT),a
    inc hl
    djnz .pl
    ret
; C = the record's flags (byte 5); the pointer back at byte 5 (a read steps it). Destroys AF, B.
.flags:
    call .skip5
    in a,(CH_DAT)
    ld c,a
    call .select
.skip5:
    ld b,5
.sk:
    in a,(CH_DAT)
    djnz .sk
    ret
; GRAB s,x,y: command 11 (shape s from 16 x 16 pixels at x,y of the drawn picture).
.grab:
    ld a,(S5_A0+1)
    or a
    jp nz,.range
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    call .place                             ; parameters 0-3: x, y
    SELR CR_PIDX
    ld a,8
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,(S5_A0)
    out (CH_DAT),a
    SELR CR_CMD
    ld a,11
    out (CH_DAT),a
    or a
    ret
; TOUCH(n): question $83 clears all the chip's bits, so they are OR-ed into MOT_TOUCH; sprite n's two bits are told and cleared.
.touch:
    ld a,e
    cp 64
    jp nc,.range
    IDLE
    SELR CR_CMD
    ld a,$83
    out (CH_DAT),a
    call .answers
    ld hl,MOT_TOUCH
    ld b,16
.or:
    in a,(CH_DAT)
    or (hl)
    ld (hl),a
    inc hl
    djnz .or
    ld a,e
    and 7
    inc a
    ld b,a
    ld a,$80
.bit:
    rlca
    djnz .bit
    ld c,a                                  ; the mask
    ld a,e
    rrca
    rrca
    rrca
    and 7
    ld e,a
    ld d,0
    ld hl,MOT_TOUCH
    add hl,de
    call .told                              ; carry: touched a sprite
    ld a,0
    adc a,a
    ld b,a
    ld e,8
    add hl,de
    call .told                              ; carry: touched the picture
    jr nc,.tdone
    set 1,b
.tdone:
    ld l,b
    or a
    ret
; The bit C of (HL): carry = it was set; cleared. Destroys AF.
.told:
    ld a,c
    and (hl)
    ret z                                   ; no carry
    xor (hl)
    ld (hl),a
    scf
    ret
; After a question: not busy, then the answer pointer at 0 and the answer data selected.
.answers:
    IDLE                                    ; A = the last status, turned left once: the refused bit (0) is now bit 1
    and 2
    jr nz,.refused                          ; night fix J: a chip without sprites refuses $83 / $84 and leaves the old answers
    SELR CR_AIDX
    xor a
    out (CH_DAT),a
    SELR CR_ADAT
    ret
.refused:                                   ; the answer is 0: the caller (.touch or HIT) is left
    pop hl
    ld l,0
    ret                                     ; carry clear (and)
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
; After a $46 write: wait until the latch of that write is behind us (it is at line 39; no write made after this joins that frame). Z = done; NZ = BREAK. Destroys AF, HL.
; Fast test (the line read after the write): below 39 (and not 256 or later), the write was made before line 39 of this frame, or in an earlier frame whose line 39 is at the latest this frame's: only line 40 is waited for. Strictly below:
; a write at line 39 latches a frame later. $67 is tested as lines 256-261 read 0-5 in $66. Else: the frame counter ($65, read first, before the line) changes, then line 40 or later.
.wait:
    SELR CR_FRAME
    in a,(CH_DAT)                           ; read after the write (an engine stall on it counts)
    ld l,a
    call .ln
    jr nz,.frame
    cp LATCH_LINE
    jr c,.line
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
    call .ln
    jr nz,.done
    cp LATCH_LINE+1
    jr c,.line
.done:
    xor a
    ret
; A = the raster line's low byte, NZ if the line is 256 or later (reading $66 holds $67). Destroys AF, H.
.ln:
    SELR CR_LINELO
    in a,(CH_DAT)
    ld h,a
    SELR CR_LINEHI
    in a,(CH_DAT)
    or a
    ld a,h
    ret
; The program's exit (end, STOP, error, BREAK): drawn := shown so the messages are seen, "with flip" off; on an error or BREAK the sprite layer and "go" off too.
.exit:
    ld a,(UW_OPEN)                          ; P12.7: the program's exit closes the windows (the pixels stay)
    or a
    jr z,.shown
    push bc
    call UW_CLOSEALL
    pop bc
.shown:
    SELR CR_SHOWN
    in a,(CH_DAT)
    ld c,a
    IDLE                                    ; R8
    SELR CR_DRAWN                           ; not through .draw: MOT_WIDE stays as it is (only messages follow, and they write a cell before they read the copy)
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
; SC17, cold start only (V2_COMMAND_LOOP's head, after the first mode switch; never at NEW): sprite shapes 0-255 (banks 48-55, never cleared by the machine) are GRABbed at x = y = -16, where every pixel is outside the picture
; and reads 0, the see-through colour. Parameters keep their values, so x and y are written once. NC.
B5_SHCLR:
    IDLE
    SELR CR_PIDX
    xor a
    out (CH_DAT),a
    SELR CR_PDAT
    ld hl,$FFF0                             ; -16
    ld a,l
    out (CH_DAT),a                          ; x
    ld a,h
    out (CH_DAT),a
    ld a,l
    out (CH_DAT),a                          ; y
    ld a,h
    out (CH_DAT),a
    ld e,0                                  ; the shape
.shape:
    IDLE
    SELR CR_PIDX
    ld a,8
    out (CH_DAT),a
    SELR CR_PDAT
    ld a,e
    out (CH_DAT),a
    SELR CR_CMD
    ld a,11
    out (CH_DAT),a
    inc e
    jr nz,.shape
    or a
    ret
