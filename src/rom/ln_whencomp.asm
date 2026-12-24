; LeapNext P12.3: WHEN ERROR in the compile bank. Its own file, included after the fuse at the end of bank 3: placed before the fuse it put instructions on the watched addresses $3D00-$3D06.
; ---------------------------------------------------------------------------
; P12.3 (docs/parts/P12.3.md): WHEN ERROR [c [, n]] body [ELSE handler] END WHEN. The frame (kind $60) lives while the body compiles; its exit-chain head links the
; 3-B handler-address operands of WHEN_ON (123) and of every WHEN_OFF (124) of this block (its own end, and each EXIT that leaves it). Bytecode:
;   c = 0 : WHEN_ON handler : body : WHEN_OFF handler : JMP end : handler: c = code : n = line : [ELSE body] : end:
; A missing name is the hidden scalar $01 (SELECT's). Errors: 58 no ERROR, or a comma without a name; 59 not closed by END WHEN; 9 opened straight inside a one-line IF; 65 a FOR left open in the body.
; ---------------------------------------------------------------------------
WHEN_WORD:
        DB "ERROR"
; WHEN_HIDDEN -- BC = the hidden scalar's id (B = h). Destroys AF, DE, HL.
WHEN_HIDDEN:
        ld hl,SEL_NAME
        ld b,1
        call CSYM_FIND_OR_CREATE
        ld c,a
        ret
; EMIT_STORE_ID -- BC = a variable's id (B = h): emits STORE_VAR for it (the wide twin for h >= 1). Destroys AF, HL.
EMIT_STORE_ID:
        ld a,b
        or a
        jr nz,.wide
        ld a,4                   ; STORE_VAR
        rst $20
        ld a,c
        rst $20
        ret
.wide:
        ld a,OPW_STORE_N
        jp EMIT_WIDE

; NAME_IS -- Z = the current token is the name at DE (B letters, upper case). P12.7: shared with WINDOW SCROLL and WINDOW PAN. Keeps C; destroys AF, B, DE, HL.
NAME_IS:
        ld a,(TOK_TYPE)
        cp TOK_IDENT
        ret nz
        ld a,(TOK_LEN)
        cp b
        ret nz
        ld hl,(TOK_NAME)
.word:
        ld a,(hl)
        call FOLD_UPPER
        ex de,hl
        cp (hl)
        ex de,hl
        ret nz
        inc hl
        inc de
        djnz .word
        ret

COMPILE_WHEN:
        call ONELINE_TOP         ; a block straight inside a one-line IF's body: error 9, as a block IF
        jp z,.e9
        call CSTK_OPEN
        ret c
        ld de,CSTK_FRAME_LEN-1
        add hl,de
        ld (hl),$60
        rst $08                 ; consume WHEN
        ld de,WHEN_WORD
        ld b,5
        call NAME_IS
        jp nz,.e58
        rst $08                 ; consume ERROR
        ld a,(TOK_TYPE)
        cp TOK_IDENT
        jr nz,.noc
        call LOOP_NAME          ; BC = c's id
        ret c
        push bc
        ld a,(TOK_TYPE)
        cp TOK_COMMA
        jr nz,.non
        rst $08                 ; consume ','
        call LOOP_NAME          ; BC = n's id; no name: error 58
        jp c,.drop1
        push bc
        jr .names
        IF PADV_12 > 0
        DS PADV_12,$FF          ; P12.5b: as PADV_11 (t1:p33-banks-watched)
        ENDIF
.noc:
        call WHEN_HIDDEN
        push bc
.non:
        call WHEN_HIDDEN
        push bc
.names:                          ; the stack: c, n
        pop de
        pop bc
        push bc
        push de
        ld a,1                   ; PUSH_I8 0
        rst $20
        xor a
        rst $20
        call EMIT_STORE_ID       ; c = 0 on entry
        call CSTK_TOP
        ld a,123                 ; WHEN_ON
        call CHAIN_EMIT
        call COMPILE_STATEMENT_LIST
        ld a,(COMPILE_ERROR_CODE)
        or a
        jr nz,.drop2
        ld a,(TOK_TYPE)          ; the list stopped at ELSE or at END WHEN
        cp TOK_KW_ELSE
        jr z,.closed
        cp TOK_KW_WHEN
        jp nz,.e59
.closed:
        call CSTK_TOP
        call CSTK_KIND
        cp $60
        jr nz,.open
        ld a,124                 ; WHEN_OFF
        call CHAIN_EMIT
        ld a,6                   ; JMP end
        rst $20
        call EMIT_PLACEHOLDER_24 ; HL = its slot, A = its bank
        pop de
        pop bc
        push hl
        push af                  ; the end jump's slot
        push de
        push bc                  ; n, c
        call COMPILE_HERE        ; the handler starts here
        ld c,a
        push hl
        call CSTK_TOP
        pop de
        inc hl
        inc hl
        inc hl
        inc hl
        call CHAIN_PATCH
        call CSTK_CLOSE
        pop bc
        call EMIT_STORE_ID       ; c = the code (the trap leaves it on top)
        pop bc
        call EMIT_STORE_ID       ; n = the line
        ld a,(TOK_TYPE)
        cp TOK_KW_ELSE
        jr nz,.noelse
        rst $08                 ; consume ELSE
        call COMPILE_STATEMENT_LIST
        ld a,(COMPILE_ERROR_CODE)
        or a
        jr nz,.drop2
        ld a,(TOK_TYPE)
.noelse:
        cp TOK_KW_WHEN
        jp nz,.e59
        rst $08                 ; consume WHEN
        call COMPILE_HERE
        ex de,hl
        ld c,a
        pop af
        pop hl
        jp PATCH24
.open:
        pop bc
        pop bc
        jp ERR_OPEN_FRAME        ; HL = the frame: a FOR left open in the body
.e59:
        pop bc
        pop bc
        ld a,59
        jp COMPILE_RAISE_ERROR
.drop2:
        pop bc
.drop1:
        pop bc
        ret
.e58:
        ld a,58
        jp COMPILE_RAISE_ERROR
.e9:
        ld a,9
        jp COMPILE_RAISE_ERROR

; WHEN_CROSS -- P12.3: an EXIT leaves the block whose frame is HL: WHEN_OFF, linked into its chain. Keeps BC, HL.
WHEN_CROSS:
        push bc
        push hl
        ld a,124
        call CHAIN_EMIT
        pop hl
        pop bc
        ret

