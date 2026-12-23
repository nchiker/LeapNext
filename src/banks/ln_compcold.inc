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

; CC_MAP_E -- slot 4 shows the bank EMIT_BANK (CMAP_E's copy). Destroys AF, E.
CC_MAP_E:
        call CHIP_IDLE
        ld a,(EMIT_BANK)
        ld e,a
        jp MAP_S4

; CODE_CLOSE_X -- the far jump at the end of the bank, the fill, the next bank. The next bank is the trailer's `next` when the bank has one (a session statement
; that closed it was undone: M3, D13: no second claim), else a claim from the manager above the floor (refused = error 55). A fresh claim is linked at once and its
; trailer written at once (no BREAK poll between, M7). Destroys AF, BC, DE, HL.
CODE_CLOSE_X:
        ld a,(COMPILE_ERROR_CODE)
        or a
        ret nz                  ; a compile error (the map was full): no close
        ld a,(CODE_TRAILER)
        cp CODE_NONE
        ld c,0                  ; C = 0: reuse
        jr nz,.have
        call FARCALL
        DB 0
        DW MGR_E_CLAIM_CODE
        jr nc,.got
.full:
        ld a,55                 ; no code bank can be claimed, or no room for the far jump
        ld (COMPILE_ERROR_CODE),a
        ret
.got:
        ld hl,CODE_NB
        inc (hl)
        ld (CODE_TRAILER),a     ; linked from this bank
        ld c,1                  ; C = 1: fresh
.have:
        ld b,a                  ; B = the next bank
        ld hl,(LM_PTR)          ; the room left below the line map: the far jump needs CODE_FAR_JMP bytes (one very long line can leave 0-3 with no error yet)
        ld de,(EMIT_PTR)
        or a
        sbc hl,de
        jr c,.full
        ld de,CODE_FAR_JMP
        sbc hl,de               ; (carry clear here)
        jr c,.full
        ex de,hl                ; DE = the bytes to fill after the far jump
        ld hl,(EMIT_PTR)
        ld (hl),6               ; JMP [$8000][next]
        inc hl
        ld (hl),0
        inc hl
        ld (hl),$80
        inc hl
        ld (hl),b
        inc hl                  ; the waste from here to the map: opcode 34 (illegal), so a stray fall-through is an error, not an end
        ld a,d
        or e
        jr z,.nofill
        push bc
        ld b,d
        ld c,e                  ; BC = the bytes to fill
        ld (hl),34
        dec bc
        ld a,b
        or c
        jr z,.one
        ld d,h
        ld e,l
        inc de
        ldir
.one:
        pop bc
.nofill:
        ld a,b
        ld (EMIT_BANK),a
        ld hl,EMIT_IDX
        inc (hl)
        call CC_MAP_E           ; B and C are kept
        ld hl,CODE_TRAILER
        dec c
        jr nz,.reuse
        ld (hl),CODE_NONE       ; a fresh bank: no next, written before anything can read it
.reuse:
        inc hl
        ld a,(EMIT_IDX)
        ld (hl),a
        inc hl
        ld de,(LEX_LINE)        ; the first line whose code starts here
        ld (hl),e
        inc hl
        ld (hl),d
        ld hl,V2_CODE_BASE
        ld (EMIT_PTR),hl
        ld (LM_START),hl
        ld hl,CODE_MAP_TOP
        ld (LM_PTR),hl
        ld hl,0
        ld (CMP_END),hl         ; a stale relational end in the old bank must not match the new bank's first bytes
        ret
