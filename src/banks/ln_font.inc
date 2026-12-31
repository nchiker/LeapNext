; FONT (docs/parts/font.md, font_review.md): command bank 5's part. B5_E_HW function 10 = FONT, S5_A0 = the address.
B5_HW_UP:
    cp 10
    jr z,B5_FONT
    jp c,B5_HW_P103
    cp 11
    jp z,B5_MENUQ                           ; the board's boot menu (ln_menu.inc)
    cp 12
    jp z,B5_MENUGO
    jp B5_E14
; FONT a: a = 0 the ROM font; a = 16384-40192 copy 768 B from stock RAM to RAM_FONT; anything else is carry (error 15) with nothing changed. The range is tested before any slot is switched.
B5_FONT:
    ld hl,(S5_A0)
    ld a,h
    or l
    jr z,.cell                              ; A = 0: off, carry clear
    ld a,h
    sub $40
    jr c,.bad                               ; the ROM
    cp $5D
    jr c,.copy                              ; up to $9CFF
    jr nz,.bad
    ld a,l
    or a
    jr nz,.bad                              ; $9D00 is the last: 768 B end at $9FFF
.copy:
    call MAP_STOCK3                         ; slots 2-4 = the user's stock RAM (keeps HL)
    ld de,RAM_FONT
    ld bc,RAM_FONT_SIZE
    ldir
    call VIEW_RESHOW                        ; the windows back (does not promise the carry)
    ld a,1
    or a
.cell:
    ld (TXT_FONT),a
    ret
.bad:
    scf
    ret
; NEW and cold start (B5_HW_RESET, A = 0): the font off, then the hard exit.
B5_FONT_OFF:
    ld (TXT_FONT),a
    jp B5_HW_EXIT
; A = a code -> HL = its 8 bytes: from RAM_FONT for 32-127 with a font set, else TXT_GLYPH's. Destroys AF, BC. Keeps DE.
B5_GLYPH:
    ld c,a
    ld a,(TXT_FONT)
    or a
    ld a,c
    jp z,TXT_GLYPH
    sub 32
    jr c,.rom
    cp 96
    jr nc,.rom
    ld l,a
    ld h,HIGH (RAM_FONT / 8)
    add hl,hl
    add hl,hl
    add hl,hl
    ret
.rom:
    add a,32
    jp TXT_GLYPH
