; P12.5b size picks (docs/parts/P12.5b_size_review.md): cold compiler routines moved out of bank 3, which keeps a far-call stub at each site. Far entries at the top of bank 2 (include/ln_srcapi.inc).
; No RST $08/$20 here (they jump to bank 3's table while bank 2 is shown). Slot 2 / slot 4 are shown by the helpers below, copies of bank 3's.

; CC_SHOW -- A = L: slot 2 shows the bank of L (CS_SHOW's copy). Keeps BC, DE, HL; destroys AF.
CC_SHOW:
        push hl
        ld h,HIGH RAM_MAP
        ld l,a
        ld a,(hl)
        ld hl,WIN_SH
        cp (hl)
        jr z,.hit
        push de
        ld e,a
        call CHIP_IDLE
        call MAP_S2
        pop de
.hit:
        pop hl
        ret

; CC_RAISE -- A = the compile error; the first error is kept (COMPILE_RAISE_ERROR's copy). Keeps every register.
CC_RAISE:
        push hl
        ld hl,COMPILE_ERROR_CODE
        inc (hl)
        dec (hl)
        jr nz,.keep
        ld (hl),a
.keep:
        pop hl
        ret

; LABEL_CHECK_ALL_X -- after the compile: raise error 7 if any label was
; referenced but never defined.
LABEL_CHECK_ALL_X:
        ld hl,(SYM_NREC)
        ld a,h
        or l
        ret z
        ld a,CS_L0
        ld d,a
        call CC_SHOW
        ld hl,CS_LOG0
.rec:
        ld a,(hl)
        or a
        jr z,.eb
        ld c,a                  ; C = rec_len
        inc hl
        ld a,(hl)               ; kind
        dec hl
        cp SYM_K_LAB
        jr nz,.next
        push hl
        ld b,0
        add hl,bc
        dec hl                  ; flags = last byte of the record
        ld a,(hl)
        pop hl
        and 1                   ; defined
        jr nz,.next
        ld a,7
        jp CC_RAISE
.next:
        ld a,c
        add a,l
        ld l,a
        jr nc,.rec
        inc h
        jr .rec
.eb:
        ld a,(SYM_END_V+2)
        cp d
        ret z
        dec d
        ld a,d
        call CC_SHOW
        ld hl,CS_LOWIN
        jr .rec
