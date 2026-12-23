; The editor's keyword highlighter scan, in bank 4 since P4.4-2 (code review M3: it keeps HOME chunk 1's free run; before, it was in the shell). Every word is looked up in bank 2's name table.
; Only already-settled lines are scanned (V2_LIST, V2_REDRAW's .settled path); the actively edited row is drawn plain (V2_DRAW_BOLD_ENABLE 0).
; In: HL = null-terminated line text in RAM (it must not be in HOME chunk 1, which bank 4 hides). Out: KW_SPAN_TABLE/KW_SPAN_COUNT (up to KW_SPAN_MAX [start][length] pairs, silently capped).
; Destroys: AF, BC, DE, HL.
V2_KW_DETECT_SPANS:
    ld (V2_KW_LINE_BASE),hl
    xor a
    ld (KW_SPAN_COUNT),a
    ld hl,(V2_KW_LINE_BASE)
.scan:
    ld a,(hl)
    or a
    ret z
    cp '"'
    jr nz,.notquote
.string:
    inc hl                  ; string contents are never keywords
    ld a,(hl)
    or a
    ret z
    cp '"'
    jr nz,.string
    jp .advance
.notquote:
    and $DF             ; case-insensitivity: fold a copy for this A-Z
                         ; word-boundary test only -- (hl) itself (and
                         ; the span offsets recorded below) still point
                         ; at the real, as-typed source text
    cp 'A'
    jp c,.advance
    cp 'Z'+1
    jp nc,.advance
    ld (V2_KW_WORD_START),hl
.wordlen:
    inc hl
    ld a,(hl)
    cp '$'
    jr nz,.not_dollar
    inc hl                  ; string identifier suffix ("To$"): part of
    jr .wordlen_done        ; the word, so it can never equal a keyword
.not_dollar:
    cp '_'                  ; OD21-b: '_' continues a name
    jr z,.wordlen
    cp '0'
    jr c,.wordlen_done
    cp '9'+1
    jr c,.wordlen           ; digits continue an identifier ("To1")
    and $DF
    cp 'A'
    jr c,.wordlen_done
    cp 'Z'+1
    jr c,.wordlen
.wordlen_done:
    ld (V2_KW_SCAN_RESUME),hl        ; one past the word's last char
    ld de,(V2_KW_WORD_START)
    or a
    sbc hl,de                         ; HL = word length
    ld a,l
    ld (V2_KW_WORD_LEN),a
    ld hl,(V2_KW_WORD_START)
    ld a,(V2_KW_WORD_LEN)
    ld b,a
    call FARCALL                    ; P2.3: the keyword is looked up in bank 2's name table (bank 4 to bank 2 through the gate)
    db BANK_NAMES
    dw NAME_KW_ADDR                 ; Out: carry + A = token ($FF = a word not built yet: still a keyword)
    jr nc,.plain_word
    ld (V2_KW_TMP_OFFSET),a
    call V2_KW_FUNC                 ; P12.9: PLAY and SPEED are functions too: marked as one only when () follows
    jr nc,.record_span
    inc hl
.args:
    ld a,(hl)
    inc hl
    cp ' '
    jr z,.args
    cp ')'
    jr nz,.record_span
    jr .func_span
.plain_word:
    call V2_KW_FUNC
    jr nc,.word_done
.func_span:                         ; P12.9: a function name before '(': length bit 6 marks the span
    ld a,(V2_KW_WORD_LEN)
    or $40
    ld (V2_KW_WORD_LEN),a
    xor a
    ld (V2_KW_TMP_OFFSET),a         ; not REM
.record_span:
    ld a,(KW_SPAN_COUNT)
    cp KW_SPAN_MAX
    jr nc,.word_done                              ; already full
    ld hl,KW_SPAN_TABLE
    ld d,0
    ld e,a
    add hl,de
    add hl,de                                      ; HL -> this span's
                                                      ; own [start][len]
                                                      ; pair (2 bytes/
                                                      ; entry)
    ld de,(V2_KW_WORD_START)
    ld bc,(V2_KW_LINE_BASE)
    push hl
    ex de,hl
    or a
    sbc hl,bc                                        ; HL = offset =
                                                        ; word_start -
                                                        ; line_base
    ld a,l
    pop hl
    ld (hl),a
    inc hl
    ld a,(V2_KW_WORD_LEN)
    ld (hl),a
    ld a,(KW_SPAN_COUNT)
    inc a
    ld (KW_SPAN_COUNT),a
    ld a,(V2_KW_TMP_OFFSET)
    cp TOK_KW_REM
    jr nz,.word_done
    ; P4.7c: the text after REM is one more span, length $80 (to the line's end, and the colouring's mark)
    ld a,(KW_SPAN_COUNT)
    cp KW_SPAN_MAX
    ret nc
    ld e,a
    inc a
    ld (KW_SPAN_COUNT),a
    ld d,0
    ld hl,KW_SPAN_TABLE
    add hl,de
    add hl,de
    dec hl
    dec hl                  ; REM's own entry
    ld a,(hl)
    inc hl
    add a,(hl)
    inc hl
    ld (hl),a
    inc hl
    ld (hl),$80
    ret
.word_done:
    ld hl,(V2_KW_SCAN_RESUME)
    jp .scan
.advance:
    inc hl
    jp .scan
; P12.9: carry = the word just read is a built-in function call (then HL = its '('), as the compiler reads it: the next non-space is '(', and the name (without '$') is in bank 2's function
; table with argtype bit 7 (a string result) matching the '$', or the word is DIMN (not in the table). Destroys AF, BC, DE, HL.
V2_KW_FUNC:
    ld hl,(V2_KW_SCAN_RESUME)
.space:
    ld a,(hl)
    cp ' '
    jr nz,.got
    inc hl
    jr .space
.got:
    cp '('
    jr z,.paren
    or a
    ret
.paren:
    push hl                         ; the '('
    ld hl,(V2_KW_SCAN_RESUME)
    dec hl
    ld a,(hl)                       ; the word's last character
    cp '$'
    ld a,(V2_KW_WORD_LEN)
    ld b,a
    ld c,0
    jr nz,.look
    dec b
    ld c,$80
.look:
    ld hl,(V2_KW_WORD_START)
    push bc
    call FARCALL
    db BANK_NAMES
    dw NAME_FN_ADDR                 ; Out: carry = a function, E = argtype
    pop bc
    jr nc,.dimn
    ld a,e
    xor c
    and $80
    jr nz,.no
.yes:
    pop hl
    scf
    ret
.dimn:
    ld a,c
    or a
    jr nz,.no
    ld a,b
    cp 4
    jr nz,.no
    ld hl,(V2_KW_WORD_START)
    ld de,V2_KW_S_DIMN
.cmp:
    ld a,(hl)
    and $DF
    ex de,hl
    cp (hl)
    ex de,hl
    jr nz,.no
    inc hl
    inc de
    djnz .cmp
    jr .yes
.no:
    pop hl
    or a
    ret
V2_KW_S_DIMN:
    db "DIMN"
