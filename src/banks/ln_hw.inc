; LeapNext P10.1 (docs/parts/P10.1.md 7): command bank 5, the hardware words. One entry, B5_E_HW. A = 0 exit, 1 SOUND chip,r,v (S5_A0 chip, S5_A0+2 r, S5_A0+4 v), 2 reset.
; Registers of the pair are selected by constant (R3) except AY 2's, whose number is a run-time value: B5_HW's two OUT (C) sites (t0 R3 allowance). A frame interrupt between a select and its data write is
; harmless: the ISR's NK_SAMPLE reads $27 and puts it back (R1), and selects before every read.
B5_HW:
    or a
    jr z,B5_HW_EXIT
    cp 2
    jr z,B5_HW_RESET
    jp nc,B5_HW_MORE                        ; 3 SPEED, 4 CBEEP
; SOUND chip,r,v: chip 1-2, r 0-15, v 0-255, else carry set and nothing written. Chip 1 = the stock AY (ports $F5/$F6); chip 2 = AY 2 (select $80 + r through $27, data through $2F).
    ld hl,(S5_A0)
    ld a,h
    or a
    jr nz,.range
    ld a,l
    dec a
    cp 2
    jr nc,.range
    ld e,a                                  ; 0 = chip 1, 1 = chip 2
    ld hl,(S5_A0+2)
    ld a,h
    or a
    jr nz,.range
    ld a,l
    cp 16
    jr nc,.range
    ld d,a
    ld hl,(S5_A0+4)
    ld a,h
    or a
    jr nz,.range
    ld a,e
    or a                                    ; carry clear
    ld a,d
    jr nz,.two
    out ($F5),a
    ld a,l
    out ($F6),a
    ret
.two:
    or $80
    ld c,CH_SEL
    out (c),a
    ld a,l
    ld c,CH_DAT
    out (c),a
    or a
    ret
.range:
    scf
    ret
; The exit of every VM exit (V2_SPILL_EXIT): DMA STOP, AY 2 silent (R7 = $FF, volumes R8-R10 = 0, so a channel on the envelope stops too), then the speed CBEEP took away goes back.
B5_HW_EXIT:
    ld a,$F1
    out (CH_SEL),a
    xor a
    out (CH_DAT),a
    ld a,$87
    out (CH_SEL),a
    ld a,$FF
    out (CH_DAT),a
    ld a,$88
    out (CH_SEL),a
    xor a
    out (CH_DAT),a
    ld a,$89
    out (CH_SEL),a
    xor a
    out (CH_DAT),a
    ld a,$8A
    out (CH_SEL),a
    xor a
    out (CH_DAT),a
    ld a,(CB_SAVED)
    cp $FF
    ret z
    ld a,$08
    out (CH_SEL),a
    ld a,(CB_SAVED)
    out (CH_DAT),a
    ld a,$FF
    ld (CB_SAVED),a
    ret
; Cold start and NEW: nothing to put back, then the exit's silence, then $08 = $09 (PLAN 1.9).
B5_HW_RESET:
    ld a,$FF
    ld (CB_SAVED),a
    call B5_HW_EXIT
    ld a,$08
    out (CH_SEL),a
    ld a,$09
    out (CH_DAT),a
    or a
    ret
; ---- P10.2 (docs/parts/P10.1.md 7, As built P10.2) ----
B5_HW_MORE:
    cp 4
    jr z,B5_CBEEP
; SPEED n: S5_A0 = n: 1, 2, 4, 8 write $08 = 0..3; a bigger n than the machine's ceiling ($09) gives the ceiling, silently; anything else is carry (error 14) and nothing is written.
    ld hl,(S5_A0)
    ld a,h
    or a
    jr nz,B5_HW_RANGE
    ld a,l
    ld c,3
    cp 8
    jr z,.have
    dec c
    cp 4
    jr z,.have
    dec c
    cp 2
    jr z,.have
    dec c
    dec a
    jr nz,B5_HW_RANGE                       ; 0, 3, 5-7, 9 and up
.have:
    ld a,$09
    out (CH_SEL),a
    in a,(CH_DAT)
    and 3                                   ; the ceiling
    cp c
    jr c,.set                               ; the ceiling is below n: the ceiling
    ld a,c
.set:
    ld c,a
    ld a,$08
    out (CH_SEL),a
    ld a,c
    out (CH_DAT),a
    or a
    ret
B5_HW_RANGE:
    scf
    ret
; CBEEP ms,semitones,border (S5_A0..A2): Leap's package body (ext_cbeep_module.asm CB_EXEC) with its tables and the beeper loop (kernel/sound/sound.asm). The checks and the table arithmetic come first and may
; return carry (error 15) with nothing touched. Only then: the border into the PORT_FE shadow, $08 read into CB_SAVED and written 0 (the loop runs at the 1x rate at every speed, so a note has one pitch), the loop
; (interrupts off), $08 written back from CB_SAVED, CB_SAVED = $FF. No VM exit lies between the two $08 writes; the exit's restore (B5_HW_EXIT) is a safety net.
B5_CBEEP:
    ld de,(S5_A0)
    bit 7,d
    jr nz,B5_HW_RANGE                       ; a negative duration
    ld hl,(S5_A0+2)
    ld bc,60
    add hl,bc                               ; 0..129 = semitones -60..69
    ld a,h
    or a
    jr nz,B5_HW_RANGE
    ld a,l
    cp 130
    jr nc,B5_HW_RANGE
    ld b,-1
.octave:
    inc b
    sub 12
    jr nc,.octave                           ; B = octave (0..10), A = note - 12
    add a,a
    add a,low (CB_TQ + 24)
    ld l,a
    ld h,high (CB_TQ + 24)                  ; HL -> Q[note] (the tables do not cross a page)
    push bc                                 ; octave
    push hl
    ld a,(hl)
    inc hl
    ld h,(hl)
    ld l,a                                  ; HL = Q[note]
    inc b
    jr .shift1
.shift:
    srl h
    rr l
.shift1:
    djnz .shift                             ; HL = Q >> octave
    ld bc,-15
    add hl,bc
    srl h
    rr l
    srl h
    rr l                                    ; HL = pitch (1 or more for every note)
    ex (sp),hl                              ; keep it; HL -> Q[note]
    ld bc,24
    add hl,bc
    ld c,(hl)
    inc hl
    ld b,(hl)                               ; BC = F[note]; DE = ms
    ld hl,0
    ld a,16
.mul:
    add hl,hl
    rl e
    rl d
    jr nc,.mul1
    add hl,bc
    jr nc,.mul1
    inc de
.mul1:
    dec a
    jr nz,.mul                              ; DEHL = ms x F
    pop bc                                  ; BC = pitch
    pop af                                  ; A = octave
    sub 22
    neg                                     ; A = 22 - octave
.down:
    srl d
    rr e
    rr h
    rr l
    dec a
    jr nz,.down                             ; DEHL = cycles
    ld a,d
    or e
    jr nz,B5_HW_RANGE                       ; more than 65535 cycles
    ex de,hl                                ; DE = cycles, BC = pitch
    ld a,(S5_A0+4)
    and 7
    ld (PORT_FE_SHADOW),a                   ; the border the program gives, MIC off
    ld a,$08
    out (CH_SEL),a
    in a,(CH_DAT)
    and 3
    ld (CB_SAVED),a
    xor a
    out (CH_DAT),a                          ; $08 = 0: the machine's own clock rate for the loop
    call SOUND_BEEP
    ld a,$08
    out (CH_SEL),a
    ld a,(CB_SAVED)
    out (CH_DAT),a
    ld a,$FF
    ld (CB_SAVED),a
    or a
    ret
; Q[n] = 4 x 3528000 / (52 f), F[n] = f x 65536 x 64 / 1000, f = the note in the lowest octave. The index arithmetic above does not carry out of the low byte: the 24 bytes of CB_TQ lie in one page.
    IF (($ & 255) + 24) > 256
        DS 256 - ($ & 255), $FF
    ENDIF
CB_TQ:
    DW 33194, 31331, 29572, 27912, 26346, 24867, 23471, 22154, 20911, 19737, 18629, 17584
CB_TF:
    DW 34292, 36331, 38491, 40780, 43205, 45774, 48496, 51380, 54435, 57672, 61101, 64734
    ASSERT high CB_TQ == high (CB_TF - 1)
    INCLUDE "kernel/sound/sound.asm"
B5_HW_END:
