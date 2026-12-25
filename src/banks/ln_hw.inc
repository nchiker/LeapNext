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
; Cold start and NEW: nothing to put back, then the exit's silence, then $08 = $09 (PLAN 1.9).
B5_HW_RESET:
    ld a,$FF
    ld (CB_SAVED),a
    inc a
    ld (WH_LIVE),a                          ; P12.3: cold start and NEW
    call B5_FONT_OFF                        ; A = 0: FONT off (cold start and NEW), then B5_HW_EXIT
    ld a,$09
    out (CH_SEL),a
    in a,(CH_DAT)
    and 3                                   ; the ceiling (HARDWARE_CONTROL.md: a $08 above it is clamped there; write the value itself)
    ld c,a
    ld a,$08
    out (CH_SEL),a
    ld a,c
    out (CH_DAT),a
    or a
    ret
; The exits (P12.9, docs/parts/P12.9.md 2). Function 0, hard (an error or BREAK, RUN's start, BREAK in the editor, NEW and cold start): the tune off first, every voice of both chips silent (chip 1: the
; volumes only, never R7: its bits 6-7 set the joystick port's direction). Function 8, keep (a typed line that ends well, a trapped error): no sound is touched. Function 9, a stored run's end: the end rule.
; All three stop DMA and put back the speed CBEEP took away.
B5_HW_EXIT:
    xor a
    ld (PL_ON),a                            ; first: the interrupt never writes after the silence
    call B5_AY2_OFF
    ld b,8
.ay1:
    ld a,b
    out ($F5),a
    xor a
    out ($F6),a
    inc b
    ld a,b
    cp 11
    jr nz,.ay1
B5_HW_SOFT:
    ld a,$F1
    out (CH_SEL),a
    xor a
    out (CH_DAT),a
B5_HW_SPDBACK:                              ; CB_SAVED to $08 if there is one; also CBEEP's end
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
; The end rule, a voice: a dying envelope (volume bit 4 and a shape 0-7, 9 or 15) is left to die, anything else gets volume 0. Chip 1 always. Chip 2: no tune, all three voices; a tune without a loop,
; the voices whose PL_VOICES flags are 0; a looped tune, PL_ON = 0 and the chip off. PL_ON is tested before PL_LOOP and the flags: both can be stale or noise.
B5_HW_PEND:
    ld a,13
    out ($F5),a
    in a,($F6)
    call B5_DYMASK
    ld b,8
.one:
    ld a,b
    out ($F5),a
    in a,($F6)
    and d
    jr nz,.kept
    out ($F6),a
.kept:
    inc b
    ld a,b
    cp 11
    jr nz,.one
    ld a,(PL_ON)
    ld h,a                                  ; 0 = no tune
    or a
    jr z,.two
    ld a,(PL_LOOP)
    dec a
    jr nz,.two
    ld (PL_ON),a                            ; 0, first
    call B5_AY2_OFF
    jp B5_HW_SOFT
.two:
    ld a,$8D
    out (CH_SEL),a
    in a,(CH_DAT)
    call B5_DYMASK
    ld a,(PL_VOICES)
    call B5_VFREE
    jr nz,.v1
    ld a,$88
    out (CH_SEL),a
    call B5_END2
.v1:
    ld a,(PL_VOICES+5)
    call B5_VFREE
    jr nz,.v2
    ld a,$89
    out (CH_SEL),a
    call B5_END2
.v2:
    ld a,(PL_VOICES+10)
    call B5_VFREE
    jp nz,B5_HW_SOFT
    ld a,$8A
    out (CH_SEL),a
    call B5_END2
    jp B5_HW_SOFT
B5_DYMASK:                                  ; A = the shape (R13): D = $10 if it dies away, else 0
    and 15
    ld d,$10
    cp 8
    ret c
    cp 9
    ret z
    cp 15
    ret z
    ld d,0
    ret
B5_VFREE:                                   ; A = a voice's flags, H = PL_ON: Z = the voice is not a tune's
    inc h
    dec h
    ret z
    or a
    ret
B5_END2:                                    ; the selected volume register of the second AY, D = the mask of B5_DYMASK
    in a,(CH_DAT)
    and d
    ret nz
    out (CH_DAT),a
    ret
B5_AY2_OFF:                                 ; the second AY: mixer off, the three volumes 0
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
    ret
; ---- P10.2 (docs/parts/P10.1.md 7, As built P10.2) ----
B5_HW_MORE:
    cp 4
    jr z,B5_CBEEP
    jp nc,B5_HW_UP                          ; 5 and up: P10.3, and FONT (ln_font.inc)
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
; return carry (error 15) with nothing touched. Only then: the border into the PORT_FE shadow, $08 read and, unless it reads 0, saved in CB_SAVED and written 0 (the loop runs at the 1x rate at every speed, so a note has one pitch), the loop
; (interrupts off), $08 written back from CB_SAVED if it was saved, CB_SAVED = $FF. No VM exit lies between the two $08 writes; the exit's restore (B5_HW_EXIT) is a safety net.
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
    jr z,.beep                              ; 1x already, or $08 reads 0 whatever was written (the FPGA board in an SCLD 2 mode, SC18): no write, CB_SAVED stays $FF
    ld (CB_SAVED),a
    xor a
    out (CH_DAT),a                          ; $08 = 0: the machine's own clock rate for the loop
.beep:
    call SOUND_BEEP
    call B5_HW_SPDBACK
    or a                                    ; the tail returns carry, which OP_CBEEP reads as error 15
    ret
; Q[n] = 4 x 3528000 / (52 f), F[n] = f x 65536 x 64 / 1000, f = the note in the lowest octave. The index arithmetic above does not carry out of the low byte: the 24 bytes of CB_TQ lie in one page.
    IF (($ & 255) + 24) >= 256
        DS 256 - ($ & 255), $FF
    ENDIF
CB_TQ:
    DW 33194, 31331, 29572, 27912, 26346, 24867, 23471, 22154, 20911, 19737, 18629, 17584
CB_TF:
    DW 34292, 36331, 38491, 40780, 43205, 45774, 48496, 51380, 54435, 57672, 61101, 64734
    ASSERT high CB_TQ == high (CB_TF - 1)
    ASSERT high CB_TQ == high (CB_TQ + 24)
    INCLUDE "kernel/sound/sound.asm"
; ---- P10.3 (docs/parts/P10.1.md 9): 6 REG r,v (S5_A0, S5_A0+2), 7 MEMCOPY sb,sa,tb,ta,n (S5_A0..S5_A0+8). Carry = error, A = 14 (a number out of range or a range past the end of its place) or 15 (a place or a register that is refused); nothing written or moved. ----
B5_HW_P103:
    cp 7
    jr z,B5_MEMCOPY
    cp 5
    jp z,B5_SHCLR                           ; cold start only (SC17)
    cp 8
    jp z,B5_HW_SOFT                         ; P12.9: the exit that keeps the sound
    cp 9
    jp z,B5_HW_PEND                         ; P12.9: a stored run's end
    cp 6
    jr nz,B5_E14                            ; 10 up is not a function: error 14, never REG on stale values
; REG r,v: both 0-255, else 14. Refused (15, nothing written): $10-$1F, $30-$3F, $4A, $F0-$FF (PLAN 1.7). The guard and the write are one routine: no entry past the guard.
    ld de,(S5_A0)
    ld hl,(S5_A0+2)
    ld a,d
    or h
    jr nz,B5_E14
    ld a,e
    cp $F0
    jr nc,B5_E15
    cp $4A
    jr z,B5_E15
    and $D0
    cp $10
    jr z,B5_E15                             ; $10-$1F and $30-$3F
    ld a,e
    ld c,CH_SEL
    out (c),a                               ; the register number is a run-time value (R3 allowance: one OUT (C) site)
    ld a,l
    out (CH_DAT),a
    or a
    ret
B5_E14:
    ld a,14
    scf
    ret
B5_E15:
    ld a,15
    scf
    ret
; MEMCOPY: every number is checked into the 12-byte descriptor (S5_BUF, DMA.md) before the first go; then SRC_DMA's loop: GO, repeat while MORE, ERROR raises 15; a BREAK ends the statement between goes (VM_HALTED).
B5_MEMCOPY:
    ld hl,(S5_A0+8)
    ld (S5_BUF+8),hl                        ; n, low byte first; bytes 10 and 11 are 0
    xor a
    ld (S5_BUF+10),a
    ld (S5_BUF+11),a
    ld hl,S5_BUF
    ld bc,(S5_A0)
    ld de,(S5_A0+2)
    call B5_MC_SIDE                         ; the source (A = 0)
    ret c
    ld hl,S5_BUF+4
    ld bc,(S5_A0+4)
    ld de,(S5_A0+6)
    ld a,1
    call B5_MC_SIDE                         ; the target
    ret c
    ld hl,(S5_A0+8)
    ld a,h
    or l
    ret z                                   ; n = 0: nothing to do, no go
    ld a,$F2
    out (CH_SEL),a
    xor a
    out (CH_DAT),a                          ; index 0
    ld a,$F3
    out (CH_SEL),a
    ld hl,S5_BUF
    ld b,12
.d: ld a,(hl)
    out (CH_DAT),a
    inc hl
    djnz .d
.go:
    ld a,$F1
    out (CH_SEL),a
    ld a,1
    out (CH_DAT),a                          ; GO
    in a,(CH_DAT)                           ; status
    rrca
    jr nc,.end                              ; bit 0 MORE clear
    ld a,(VM_HALTED)                        ; BREAK between goes: the statement ends, the exit does DMA STOP
    or a
    ret nz                                  ; NC
    jr .go
.end:
    rrca
    ret nc
    ld a,15                                 ; bit 1 ERROR (carry set): not expected after the checks
    ret
; One side of MEMCOPY. HL = its place of the descriptor (S5_BUF or S5_BUF+4), BC = bank, DE = address, A = 0 source, 1 target; n is in S5_BUF+8.
; Bank 255 = own RAM (place 0, start and end inside $4000-$9FFF, else 15); 256-319 = video memory (place 2, address = (bank - 256) x 8192 + DE, at most 524,287, else 14); 254 = fill (source only, DE 0-255 is the value);
; 0-223 = added memory (15); everything else 14. Carry = error (A = 14 or 15).
B5_MC_SIDE:
    push hl
    ld l,a                                  ; L = source or target
    ld a,b
    or a
    jr nz,.hi
    ld a,c
    cp 255
    jr z,.own
    cp 254
    jr z,.fill
    cp 224
    jr nc,.e14                              ; 224-253
.e15:
    ld a,15
    jr .err
.e14:
    ld a,14
.err:
    pop hl
    scf
    ret
.hi:
    dec a
    jr nz,.e14                              ; 512 and up
    ld a,c
    cp 64
    jr nc,.e14                              ; 320 and up
    ld b,a
    rrca
    rrca
    rrca
    and 7
    ld h,a                                  ; H = the bank's 64K steps
    ld a,b
    and 7
    rrca
    rrca
    rrca                                    ; (bank AND 7) x 32 = the middle byte of bank x 8192
    add a,d
    ld d,a
    jr nc,.n1
    inc h
.n1:
    ld a,h
    cp 8
    jr nc,.e14                              ; the start is past 524,287
    ld a,(S5_BUF+8)
    add a,e
    ld b,a                                  ; B = low byte of start + n
    ld a,(S5_BUF+9)
    adc a,d
    ld c,a                                  ; C = middle byte
    ld a,h
    adc a,0                                 ; A = top byte
    cp 8
    jr c,.vok
    jr nz,.e14                              ; past 524,288
    ld a,b
    or c
    jr nz,.e14                              ; start + n over 524,288
.vok:
    ld b,h
    ld a,2
    jr .put
.own:
    ld a,d
    cp $40
    jr c,.e15
    cp $A0
    jr nc,.e15                              ; the start is outside $4000-$9FFF
    ld hl,(S5_BUF+8)
    add hl,de
    jr c,.e15
    ld bc,$A001
    sbc hl,bc
    jr nc,.e15                              ; start + n over $A000
    ld b,0
    xor a
    jr .put
.fill:
    ld a,l
    or a
    jr nz,.e15                              ; a fill is not a target
    ld a,d
    or a
    jr nz,.e14                              ; a fill value over 255
    ld b,0
    ld a,4
.put:                                       ; A = place, E, D, B = the address
    pop hl
    ld (hl),a
    inc hl
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    ld (hl),b
    or a
    ret
B5_HW_END:
