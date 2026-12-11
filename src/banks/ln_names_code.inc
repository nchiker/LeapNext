; NAME_KW: In HL = word text (as typed, any case), B = length. Out: carry set = a keyword row matched, A = token ($FF = not built yet);
;          carry clear = not a keyword. Destroys A, BC, DE, HL (and F).
; NAME_FN: same In. Out: carry set = a function row matched, A = fn_index ($FF = not built yet), B = argcount, E = argtype.
NAME_KW:
    ld c,0
    jr NAME_FIND
NAME_FN:
    ld c,$20
NAME_FIND:
    ld a,b
    cp 16
    ret nc                      ; longer than any word: carry clear
    or c
    ld c,a                      ; C = wanted (length | class bit)
    ld a,(hl)
    and $DF
    sub 'A'
    cp 26
    ret nc                      ; first character is not a letter: carry clear
    ex de,hl                    ; DE = text
    add a,a
    ld l,a
    ld h,0
    push de
    ld de,NAME_INDEX
    add hl,de
    ld a,(hl)
    inc hl
    ld h,(hl)
    ld l,a                      ; HL = first row of the letter's group
    pop de
.row:
    ld a,(hl)
    or a
    ret z                       ; group end: carry clear
    and $2F                     ; length and class bit
    cp c
    jr nz,.skip
    push de
    push bc
    push hl                     ; row start
    inc hl
.cmp:
    ld a,(de)
    and $DF
    cp (hl)
    jr nz,.nomatch
    inc hl
    inc de
    djnz .cmp
    ex (sp),hl                  ; HL = row start, the payload address waits on the stack
    ld a,(hl)
    ld c,a                      ; C = byte0
    pop hl                      ; HL = payload
    pop de                      ; drop BC
    pop de                      ; drop DE
    bit 5,c
    jr nz,.fn
    ld a,(hl)                   ; keyword: token
    jr .ny
.fn:
    ld b,(hl)                   ; argcount
    inc hl
    ld a,(hl)                   ; fn_index
    inc hl
    ld e,(hl)                   ; argtype
.ny:
    bit 4,c
    jr z,.ok
    ld a,$FF                    ; not built yet
.ok:
    scf
    ret
.nomatch:
    pop hl
    pop bc
    pop de
.skip:
    ld a,(hl)
    and $0F
    add a,2                     ; byte0 + text + one payload byte
    bit 5,(hl)
    jr z,.add
    add a,2                     ; a function row has three payload bytes
.add:
    add a,l
    ld l,a
    jr nc,.row
    inc h
    jr .row
