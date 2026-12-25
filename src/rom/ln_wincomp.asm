; LeapNext P12.7 (docs/parts/P12.7.md): the compiler's WINDOW, in the compile bank after ln_whencomp.asm.
; Bytecode [OPC_WINDOW][sub]: 0 WINDOW (no argument), 1 WINDOW n, 5 WINDOW n, left, top, width, height, 2 WINDOW SCROLL rows, 3 WINDOW PAN columns. SCROLL and PAN are matched as text: both stay free as names.
OPC_WINDOW      EQU 128
OPC_FONT        EQU 129          ; FONT address: one argument through COMPILE_NARG (STMT_TABLE), no routine of its own
W_SCROLL:       DB "SCROLL"
W_PAN:          DB "PAN"
COMPILE_WINDOW:
        rst $08                 ; consume WINDOW
        ld c,0
        ld a,(TOK_TYPE)
        or a                    ; TOK_EOF
        jr z,.emit
        cp TOK_COLON
        jr z,.emit
        cp TOK_KW_ELSE
        jr z,.emit
        ld de,W_SCROLL
        ld b,6
        ld c,2
        call NAME_IS
        jr z,.word
        ld de,W_PAN
        ld b,3
        ld c,3
        call NAME_IS
        jr z,.word
        call COMPILE_EXPR
        call CHK_ERR
        ld c,1
        ld a,(TOK_TYPE)
        cp TOK_COMMA
        jr nz,.emit
        rst $08
        ld b,4
        call COMPILE_ARGS       ; exactly four more: any other count is a syntax error
        call CHK_ERR
        ld c,5
        jr .emit
.word:  rst $08                 ; consume the word
        push bc
        call COMPILE_EXPR
        pop bc
        call CHK_ERR
.emit:  push bc
        ld a,OPC_WINDOW
        rst $20
        pop bc
        ld a,c
        rst $20
        ret
