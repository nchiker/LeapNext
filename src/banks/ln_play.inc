; LeapNext P12.4 (docs/parts/P12.4.md): PLAY. Command bank 1: the string reader (PLAY checks the strings and turns them into events with it), start, stop, and the player's tick.
; The tick runs in the frame interrupt (rom/ln_pltail.asm shows this bank): AF BC DE HL only, and it touches only slots 5-7 and the second AY (PLAN 1.8 R1). The stack stays shallow.
; PLAY turns each string, where it lies in PL_BUF, into events of one byte each; the tick reads only events. They never take more room than the characters.
;   0 end   1 rest   2 loop   21-119 a note (octave and accidentals are in it)   $80 + units/2 a length   $E0 + v a volume   $F0, t a tempo
; Settings are written only before a note or rest, and only when changed. A string of 255 notes puts its end code at offset 0 of its page (the low byte wraps).
; A voice in the tick (PL_VOICES, 5 bytes): flags, units left (signed), position, volume, length. PL_E = the units of this frame (the clock steps after the voices).
; While PLAY reads a string: PL_W holds the reader (pos, -, length, octave, volume, flags, accidental); H = the string's page.
PLV_PEND    EQU 1                       ; flags: a note started: its volume goes out next frame
PLV_EVT     EQU 2                       ;        it has had a note or a rest (so it has touched the chip)
PLV_ON      EQU 4                       ;        the voice is playing
PLV_ACC     EQU 8                       ;        (the reader) a # or $ waits for its note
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
    DS 12, $FF                           ; pad: no instruction at the watched addresses $263E, $2AAD, $2AB0 (t1:p33-banks-watched)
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

; PL_PUT: the event A at the writer's place in page H. Destroys L.
PL_PUT:
    push af
    ld a,(PL_WR)
    ld l,a
    inc a
    ld (PL_WR),a
    pop af
    ld (hl),a
    ret
; PL_START: the three strings are at PL_BUF (an unused one has length 0), PL_ON = 0. Each is read in full and turned into events: carry = a bad one (nothing starts). No note and no rest anywhere: no tune.
PL_START:
    xor a
    ld (PL_LOOP),a
    ld (PL_SUM),a
    ld h,PL_PAGE
.v: call PL_WINIT
    ld a,1
    ld (PL_WR),a
    ld a,24
    ld (PL_LL),a
    ld a,15
    ld (PL_LV),a
    ld a,120
    ld (PL_LT),a
    ld (PL_TEMPO),a
    xor a
    ld (PL_W+5),a
    call .vptr
    ld l,a
    or (hl)
    jr z,.off
    ld a,PLV_ON
.off:
    ld (de),a
    inc e
    xor a
    ld (de),a
    inc e
    inc a
    ld (de),a
    inc e
    ld a,15
    ld (de),a
    inc e
    ld a,24
    ld (de),a
    ld a,(hl)
    or a
    jr z,.next
.c: call PL_NEXT
    ret c
    or a
    jr z,.c
    dec a
    jr z,.nt
    dec a
    jr z,.rs
    dec a
    jr z,.en
    ld a,(PL_W+5)
    and PLV_EVT
    scf
    ret z
    ld a,1
    ld (PL_LOOP),a
    inc a
    jr .put
.en:ld a,(PL_TEMPO)                  ; a tempo after the last note still counts for the other voices
    ld de,PL_LT
    call .df
    jr z,.e1
    ld a,$F0
    call PL_PUT
    ld a,b
    call PL_PUT
.e1:xor a
.put:
    call PL_PUT
.next:
    inc h
    ld a,h
    cp PL_PAGE + 3
    jr c,.v
    ld a,(PL_SUM)
    or a
    ret z
    xor a
    ld (PL_SUM),a
    ld (PL_E),a
    ld a,120
    ld (PL_TEMPO),a
    ld a,1
    ld (PL_ON),a
    or a
    ret
.rs: ld e,1                             ; a rest
.nt: ld c,e                             ; a note or rest: the changed settings first
    ld a,(PL_W+2)
    ld de,PL_LL
    call .df
    jr z,.d1
    srl a
    or $80
    call PL_PUT
.d1:ld a,(PL_W+4)
    inc e
    call .df
    jr z,.d2
    or $E0
    call PL_PUT
.d2:ld a,(PL_TEMPO)
    inc e
    call .df
    jr z,.d3
    ld b,a
    ld a,$F0
    call PL_PUT
    ld a,b
    call PL_PUT
.d3:ld a,c
    call PL_PUT
    ld a,1
    ld (PL_SUM),a
    ld a,(PL_W+5)
    or PLV_EVT
    ld (PL_W+5),a
    jp .c
.df:ld b,a
    ld a,(de)
    cp b
    ld a,b
    ld (de),a
    ret
.vptr:                      ; DE = the voice of page H, A = 0
    ld a,h
    sub PL_PAGE
    ld e,a
    add a,a
    add a,a
    add a,e
    add a,low PL_VOICES
    ld e,a
    ld d,high PL_VOICES
    xor a
    ret

; PL_TICK: one frame of a tune (PL_ON = 1; interrupts off).
PL_TICK:
    ld a,(RAM_VM + $83)                 ; VM_ERROR_CODE: the BREAK key stops the music (the interrupt sets 66 there)
    cp 66
    jp z,PL_OFF
    ld d,PL_PAGE
    ld hl,PL_VOICES
.v: ld a,(hl)
    or a
    jr z,.skip
    rra
    jr nc,.cnt
    res 0,(hl)
    inc l
    inc l
    inc l
    ld a,d
    add a,$88 - PL_PAGE
    out (CH_SEL),a
    ld a,(hl)
    out (CH_DAT),a
    dec l
    dec l
    dec l
.cnt:
    inc l
    ld a,(PL_E)
    ld b,a
    ld a,(hl)
    sub b
    ld (hl),a
    jr z,.ev
    jp p,.nx
.ev:call PL_EVENT
.nx:dec l
.skip:
    ld a,l
    add a,5
    ld l,a
    inc d
    ld a,d
    cp PL_PAGE + 3
    jr nz,.v
    ld b,0
    ld hl,PL_TEMPO
    ld a,(PL_SUM)
    add a,(hl)
    jr c,.s
.l: cp 150
    jr c,.d
.s: sub 150
    inc b
    jr .l
.d: ld (PL_SUM),a
    ld a,b
    ld (PL_E),a
    ret
; PL_EVENT: the voice of page D (HL = its units left) has run out: events up to its next note or rest. At most 8 are taken (only a POKE can make more).
PL_EVENT:
    push hl
    inc l
    ld e,(hl)
    ld b,8
.n: ld a,(de)
    inc e
    or a
    jp m,.set
    cp 3
    jr c,.ctl
    call .store
    or PLV_PEND + PLV_EVT
    ld (hl),a
    ld l,c
    ld h,0
    add hl,hl
    ld bc,PL_PER - 42
    add hl,bc
    ld a,d
    add a,a
    add a,low ($80 - 2 * PL_PAGE)
    out (CH_SEL),a
    ld b,a
    ld a,(hl)
    out (CH_DAT),a
    inc hl
    ld a,b
    inc a
    out (CH_SEL),a
    ld a,(hl)
    out (CH_DAT),a
    ld a,$87
    out (CH_SEL),a
    ld a,d
    add a,a
    add a,low (PL_MIX - 2 * PL_PAGE)
    ld l,a
    ld h,high PL_MIX
    in a,(CH_DAT)
    and (hl)
    inc l
    or (hl)
    out (CH_DAT),a
.quiet:
    ld a,d
    add a,$88 - PL_PAGE
    out (CH_SEL),a
    xor a
    out (CH_DAT),a
    pop hl
    ret
.set:
    cp $E0
    jr nc,.vt
    add a,a
    inc l
    inc l
    ld (hl),a
    dec l
    dec l
    djnz .n
    jr .end
.vt:cp $F0
    jr nc,.t
    and 15
    inc l
    ld (hl),a
    dec l
    djnz .n
    jr .end
.t: ld a,(de)
    inc e
    ld (PL_TEMPO),a
    djnz .n
    jr .end
.ctl:
    or a
    jr z,.end
    dec a
    jr z,.rest
    ld e,1
    inc l
    ld (hl),15
    inc l
    ld (hl),24
    dec l
    dec l
    ld a,d
    cp PL_PAGE
    jr nz,.lp
    ld a,120
    ld (PL_TEMPO),a
.lp:dec b
    jp nz,.n
.end:
    dec l
    dec l
    ld a,(hl)
    ld (hl),0
    ld e,a
    ld a,(PL_VOICES)
    ld hl,PL_VOICES+5
    or (hl)
    ld hl,PL_VOICES+10
    or (hl)
    jr nz,.e2
    call PL_OFF
    pop hl
    ret
.e2:bit 1,e                             ; PLV_EVT: a voice that played nothing leaves the chip alone
    jr nz,.quiet
    pop hl
    ret
.rest:
    call .store
    or PLV_EVT
    ld (hl),a
    jr .quiet
.store:                     ; pos; the length added to what is left; HL -> flags, A = them; C = A in
    ld c,a
    ld (hl),e
    inc l
    inc l
    ld a,(hl)
    dec l
    dec l
    dec l
    add a,(hl)
    ld (hl),a
    dec l
    ld a,(hl)
    ret
    DS 1, $FF                           ; (the second pad)
PL_SEMI:    DB 9, 11, 0, 2, 4, 5, 7     ; a b c d e f g
PL_MIX:     DB $FE,$08,$FD,$10,$FB,$20   ; per voice: the mixer's AND (tone on) and OR (noise off)
    ASSERT high PL_MIX == high (PL_MIX+5)
; the tone period (110,250 / f) of notes 21 (A0) to 119
PL_PER:     DW 4009,3784,3572,3371,3182,3003,2835,2676,2526,2384,2250,2124,2005,1892,1786,1686,1591,1502,1417,1338,1263,1192,1125,1062,1002,946,893,843,796,751,709,669,631,596,563,531,501,473,446,421,398,375,354,334,316,298,281,265,251,237,223,211,199,188,177,167,158,149,141,133,125,118,112,105,99,94,89,84,79,74,70,66,63,59,56,53,50,47,44,42,39,37,35,33,31,30,28,26,25,23,22,21,20,19,18,17,16,15,14
