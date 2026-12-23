; LeapNext P12.4 (docs/parts/P12.4.md): PLAY, the HOME side (chunk 1). Opcode 126 [OPC_PLAY][n] with n strings on the operand stack (the first pushed first).
; The old tune stops, the strings are copied to PL_BUF (a page each), then bank 1 reads the copies and starts: a bad one is error 15.
OP_PLAY:
        ld hl,(VM_IP)
        ld b,(hl)
        inc hl
        ld (VM_IP),hl
        push bc
        rst $30
        DB 1
        DW B1_E_PLSTOP
        xor a
        ld (PL_BUF+$100),a              ; a string that is not given: empty
        ld (PL_BUF+$200),a
        pop bc
.l:     push bc
        rst $10                         ; the last string first
        ld a,l
        call VM_STR_ADDR                ; HL -> [length][characters]
        pop bc
        ld a,b
        add a,HIGH PL_BUF - 1
        ld d,a
        ld e,0
        push bc
        ld c,(hl)
        ld b,0
        inc bc
        ldir
        pop bc
        djnz .l
        rst $30
        DB 1
        DW B1_E_PLSTART
        jp c,VM_ERR_RANGE               ; 15
        jp (iy)
; PLAY(): 1 while a tune plays.
BUILTIN_FN_PLAY:
        ld a,(PL_ON)
        ld l,a
        ld h,0
        jp VM_PUSH_INT
