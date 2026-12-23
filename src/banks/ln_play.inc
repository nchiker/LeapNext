; LeapNext P12.4 (docs/parts/P12.4.md): PLAY. Command bank 1: the string reader (the check at PLAY and the player use the same one), start, stop, and the player's tick.
; The tick runs in the frame interrupt (rom/ln_pltail.asm shows this bank): AF BC DE HL only, and it touches only slots 5-7 and the second AY (PLAN 1.8 R1). The stack stays shallow.
; A voice is 7 bytes: pos (the next character, 1-255; 0 = past a 255-character string), units left (signed), length, octave, volume, flags, accidental. The one in hand is copied to PL_W.
; H = the voice's string page throughout the reader ([length][characters]); B = the characters the voice may still take in this tick.
PLV_ON      EQU 1                       ; flags: the voice is playing
PLV_EVT     EQU 2                       ;        it has had a note or a rest (so it has touched the chip)
PLV_PEND    EQU 4                       ;        a note started: its volume goes out next frame
PLV_ACC     EQU 8                       ;        a # or $ waits for its note
PL_PAGE     EQU HIGH PL_BUF

    ASSERT $ <= B1_E_PL
    DS B1_E_PL - $, $FF
    JP PL_TICK                          ; B1_E_PL + 0
    JP PL_STOP                          ; + 3
    JP PL_START                         ; + 6

; PL_STOP: a tune that is on stops and the whole second AY goes silent; nothing when none is on. Destroys AF, BC, E.
PL_STOP:
    ld a,(PL_ON)
    or a
    ret z
PL_OFF:
    xor a
    ld (PL_ON),a
    ld e,$FF
    ld a,7
    call PL_AY
    ld e,0
    ld a,8
    call PL_AY
    ld a,9
    call PL_AY
    ld a,10
; PL_AY: register A (0-15) of the second AY := E. Destroys AF, C.
PL_AY:
    or $80
    ld c,CH_SEL
    out (c),a                           ; the register number is a run-time value (R3 allowance: two OUT (C) sites)
    ld c,CH_DAT
    out (c),e
    ret
; PL_MIXRD: A = the mixer (register 7) of the second AY.
PL_MIXRD:
    ld a,$87
    out ($27),a
    in a,(CH_DAT)
    ret

; PL_VOL: the volume register of the voice of page H := E. Destroys AF, C.
PL_VOL:
    ld a,h
    sub PL_PAGE - 8
    jr PL_AY

; PL_GET: the voice's next character. Carry = past the end (nothing moved); else A = it, pos + 1, B - 1. Destroys L.
PL_GET:
    ld a,(PL_W)
    dec a
    ld l,0
    cp (hl)                             ; pos - 1 < length: inside
    ccf
    ret c
    inc a
    ld l,a
    inc a
    ld (PL_W),a
    ld a,(hl)
    dec b
    or a
    ret
; PL_BACK: the last character again.
PL_BACK:
    ld a,(PL_W)
    dec a
    ld (PL_W),a
    inc b
    ret

; PL_NUM: DE = the number here (1 to 3 digits; a space or anything else ends it). Carry = none, or a fourth digit. Destroys AF, C, L.
PL_NUM:
    ld de,0
    ld c,d                              ; the digits
.l: call PL_GET
    jr c,.end
    sub '0'
    cp 10
    jr nc,.back
    inc c
    bit 2,c
    jr nz,.bad
    push hl
    ld l,e
    ld h,d
    add hl,hl
    add hl,hl
    add hl,de
    add hl,hl                           ; x 10
    ld e,a
    ld d,0
    add hl,de
    ex de,hl
    pop hl
    jr .l
.back:
    call PL_BACK
.end:
    ld a,c
    or a
    ret nz                              ; (NC)
.bad:
    scf
    ret

; PL_NEXT: one command of the voice in PL_W. Carry = a bad one; else A = 0 a setting, 1 a note (E = its number, 21-119; 60 = middle C), 2 a rest, 3 the end of the string, 4 "))" at its end. Destroys C, DE, L.
PL_NEXT:
    call PL_GET
    jr c,.end
    cp ' '
    jr z,.set
    cp '#'
    jp z,.sharp
    cp '$'
    jp z,.flat
    ld e,a
    or $20
    sub 'a'
    cp 7
    jp c,.note
    ld a,(PL_W+5)
    and PLV_ACC                         ; # and $ go before a note only
    jr nz,.bad
    ld a,e
    cp '&'
    jr z,.rest
    cp 'N'
    jr z,.set
    cp 'O'
    jr z,.oct
    cp 'V'
    jr z,.vol
    cp 'T'
    jr z,.tempo
    cp ')'
    jr z,.loop
    sub '0'
    cp 10
    jr c,.len
.bad:
    scf
    ret
.set:
    xor a
    ret
.rest:
    ld a,2
    or a
    ret
.end:
    ld a,(PL_W+5)
    and PLV_ACC
    jr nz,.bad
    ld a,3
    or a
    ret
.loop:
    call PL_GET
    jr c,.bad
    cp ')'
    jr nz,.bad
    call PL_GET
    jr nc,.bad                          ; at the very end only
    ld a,4
    or a
    ret
.oct:
    call PL_NUM
    ret c
    ld a,d
    or a
    jr nz,.bad
    ld a,e
    cp 9
    jr nc,.bad
    ld (PL_W+3),a
    jr .set
.vol:
    call PL_NUM
    ret c
    ld a,d
    or a
    jr nz,.bad
    ld a,e
    cp 16
    jr nc,.bad
    ld (PL_W+4),a
    jr .set
.tempo:
    ld a,h
    cp PL_PAGE                          ; the first string only
    jr nz,.bad
    call PL_NUM
    ret c
    ld a,d
    or a
    jr nz,.bad
    ld a,e
    sub 60
    cp 181                              ; 60-240
    jr nc,.bad
    ld a,e
    ld (PL_TEMPO),a
    jr .set
.len:
    call PL_BACK
    call PL_NUM
    ret c
    ld a,d
    or a
    jr nz,.bad
    ld a,e
    cp 10
    jr nc,.bad
    rrca                                ; 1 3 5 7 9 only
    jr nc,.bad
    and 7
    inc a
    ld c,a
    ld a,3
.l2:add a,a
    dec c
    jr nz,.l2                           ; 6 12 24 48 96 units
    ld (PL_W+2),a
    jp .set
.sharp:
    ld a,1
    jr .acc
.flat:
    ld a,-1
.acc:
    ld e,a
    ld a,(PL_W+6)
    add a,e
    jp pe,.keep                         ; (127 of them: it stays there)
    ld (PL_W+6),a
.keep:
    ld a,(PL_W+5)
    or PLV_ACC
    ld (PL_W+5),a
    jp .set
.note:                                  ; A = 0-6 for a-g, E = the character
    push hl
    ld c,a
    ld a,e
    cp 'a'
    ld e,0
    jr nc,.low
    ld e,12                             ; a capital: an octave up
.low:
    ld hl,PL_SEMI
    ld a,c
    add a,l
    ld l,a
    jr nc,.n1
    inc h
.n1:
    ld a,(PL_W+3)
    inc a
    ld c,a
    ld a,(hl)
    add a,e
    sub 12
.o: add a,12
    dec c
    jr nz,.o                            ; + octave x 12
    ld l,a
    ld h,c                              ; (0)
    ld a,(PL_W+6)
    ld e,a
    add a,a
    sbc a,a
    ld d,a
    add hl,de
    bit 7,h
    jr nz,.floor
    ld a,h
    or a
    jr nz,.high
    ld a,l
    cp 120                              ; above capital B of octave 8
    jr nc,.high
    cp 21
    jr nc,.ok
.floor:
    ld a,21                             ; below A0: A0
.ok:
    ld e,a
    pop hl
    xor a
    ld (PL_W+6),a
    ld a,(PL_W+5)
    and $FF - PLV_ACC
    ld (PL_W+5),a
    ld a,1
    or a
    ret
.high:
    pop hl
    scf
    ret

; PL_WINIT: the settings a voice starts (and restarts at "))") with: pos 1, a quarter, octave 5, volume 15. Keeps BC, DE, HL and the units left.
PL_WINIT:
    ld a,1
    ld (PL_W),a
    ld a,24
    ld (PL_W+2),a
    ld a,5
    ld (PL_W+3),a
    ld a,15
    ld (PL_W+4),a
    ld a,(PL_W+5)
    and $FF - PLV_ACC
    ld (PL_W+5),a
    xor a
    ld (PL_W+6),a
    ret

; PL_VPTR: HL = the stored voice of page D. Destroys AF.
PL_VPTR:
    ld a,d
    sub PL_PAGE
    ld l,a
    add a,a
    add a,l
    add a,a
    add a,l                             ; x 7
    add a,low PL_VOICES
    ld l,a
    ld h,high PL_VOICES
    ASSERT high PL_VOICES == high (PL_VOICES + 20)
    ret

; PL_START: the three strings are at PL_BUF (an unused one has length 0), PL_ON = 0. They are read in full first: carry = a bad one (nothing starts). No note and no rest anywhere: no tune.
PL_START:
    xor a
    ld (PL_LOOP),a
    ld (PL_SUM),a                       ; here: "a voice has a note or a rest"
    ld h,PL_PAGE
.v: call PL_WINIT
    xor a
    ld (PL_W+5),a
    ld l,a
    or (hl)
    jr z,.next
.c: call PL_NEXT
    ret c
    dec a
    jr z,.ev
    dec a
    jr z,.ev
    dec a
    jr z,.next
    dec a
    jr nz,.c
    ld a,(PL_W+5)
    and PLV_EVT                         ; a loop needs a note or a rest
    scf
    ret z
    ld a,1
    ld (PL_LOOP),a
.next:
    inc h
    ld a,h
    cp PL_PAGE + 3
    jr c,.v
    ld a,(PL_SUM)
    or a
    ret z                               ; (NC) no tune
    xor a
    ld (PL_SUM),a
    ld a,120
    ld (PL_TEMPO),a
    ld d,PL_PAGE
.s: ld h,d
    ld l,0
    ld a,(hl)
    or a
    jr z,.off
    ld a,PLV_ON
.off:
    ld (PL_W+5),a
    call PL_WINIT
    xor a
    ld (PL_W+1),a
    call PL_VPTR
    push de
    ex de,hl
    ld hl,PL_W
    ld bc,7
    ldir
    pop de
    inc d
    ld a,d
    cp PL_PAGE + 3
    jr c,.s
    ld a,1
    ld (PL_ON),a                        ; last: the interrupt never sees half a tune
    or a
    ret
.ev:
    ld a,1
    ld (PL_SUM),a
    ld a,(PL_W+5)
    or PLV_EVT
    ld (PL_W+5),a
    jr .c

; PL_TICK: the player is part 3.
PL_TICK:
    ret
PL_SEMI:    DB 9, 11, 0, 2, 4, 5, 7     ; a b c d e f g
