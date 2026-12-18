; LeapNext P10.1 (docs/parts/P10.1.md 7): command bank 5, the hardware words. One entry, B5_E_HW. A = 0 exit, 1 SOUND chip,r,v (S5_A0 chip, S5_A0+2 r, S5_A0+4 v), 2 reset.
; Registers of the pair are selected by constant (R3) except AY 2's, whose number is a run-time value: B5_HW's two OUT (C) sites (t0 R3 allowance). A frame interrupt between a select and its data write is
; harmless: the ISR's NK_SAMPLE reads $27 and puts it back (R1), and selects before every read.
B5_HW:
    or a
    jr z,B5_HW_EXIT
    cp 2
    jr z,B5_HW_RESET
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
B5_HW_END:
