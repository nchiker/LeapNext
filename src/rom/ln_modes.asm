; ============================================================================
; rom/ln_modes.asm -- LeapNext P3.3: MODE, PALETTE and the colour and width hooks of the VM (docs/parts/P3.3.md). HOME chunk 1 (not slot 0): it runs in the VM's context, never inside a bank.
; Everything the layout pins ($0CD5-$2009) forbid to grow is patched IN PLACE to the same size and jumps here (plan review H2): the opcode table is extended by a second table (VM_OP_TABLE2)
; reached from VM_RUN's illegal-opcode jump, OP_INK/OP_PAPER/OP_AT/OP_TAB keep their labels and sizes.
; ============================================================================
VM_OP_EXT_COUNT EQU 31                  ; the opcodes 78 up to the highest built (87-105 are stubs): OP_MODE 78, OP_PALETTE 79 (a part that builds the next one adds its `dw` here and raises this; t2:p23-registry counts both tables)

; VM_RUN's `cp 78 / jp nc,VM_OP_EXT`: A = the opcode (78 or more). Out of the second table's range it is the illegal opcode as before.
VM_OP_EXT:
        sub 78
        cp VM_OP_EXT_COUNT
        jp nc,VM_OP_EXT_W               ; P6.2b: 109-119 are the wide opcodes (OP_WIDE), the rest is illegal
        add a,a
        ld l,a
        ld h,0
        ld de,VM_OP_TABLE2
        add hl,de
        ld e,(hl)
        inc hl
        ld d,(hl)
        ex de,hl
        jp (hl)                         ; the handler ends jp (iy), as every handler

VM_OP_TABLE2:
        dw OP_MODE                      ; 78
        dw OP_PALETTE                   ; 79
        dw OP_CIRCLE                    ; 80 (P3.5)
        dw OP_FILL                      ; 81
        dw OP_BLOCK                     ; 82
        dw OP_FRAME                     ; 83
        dw OP_INVERT                    ; 84
        dw OP_CPLOT                     ; 85
        dw OP_COPY_BOX                  ; 86 (87, COPY_FILE, is P8.1)
        dw OP_COPY_FILE                 ; 87 (P8.1); 99-105 are not built: the illegal opcode until the owning part puts its handler in
        dw OP_PICTURE                   ; 88 (P7.1)
        dw OP_FLIP                      ; 89
        dw OP_CAMERA                    ; 90
        dw OP_SPRITE                    ; 91 (P7.2)
        dw OP_MOVE                      ; 92
        dw OP_SHOW                      ; 93
        dw OP_HIDE                      ; 94
        dw OP_GRAB                      ; 95
        dw OP_FILES                     ; 96 (P8.1)
        dw OP_DELETE                    ; 97
        dw OP_RAMDISK                   ; 98
        dw OP_CLOSE                     ; 99 (P8.3)
        dw OP_FPRINT                    ; 100
        dw OP_NETID                     ; 101 (P9.2)
        dw OP_SPEED                     ; 102 (P10.2)
        dw OP_CBEEP                     ; 103
        dw OP_REG                       ; 104 (P10.3)
        dw OP_MEMCOPY                   ; 105
        dw ARR_OP_LOADN                 ; 106 (P5.2) a(i,j[,k[,l]])
        dw ARR_OP_STOREN                ; 107
        dw ARR_OP_DIMN                  ; 108
        ASSERT ($ - VM_OP_TABLE2) == 2 * VM_OP_EXT_COUNT

; MODE n: 0-6 (0 is 2, PLAN 3.1); anything else, also a negative or above 255, is run-time error 12 before any chip write (Leap's own retired number).
; The switch is bank 4's (B4_E_MODE); then the print path is recomputed, the print position homed (as OP_CLS), and the screen cleared in the current print colours.
OP_MODE:
        rst $18                         ; HL = the value
        ld a,h
        or a
        jr nz,VM_ERR_MODE
        ld a,l
        cp 7
        jr nc,VM_ERR_MODE
        or a
        jr nz,.go
        ld a,2
.go:
        call MODE_APPLY
        jp (iy)
MODE_APPLY:                             ; A = the mode 1-6 (P8.2: also LOAD ... PICTURE of another mode): the switch, both pictures cleared, drawn = shown = 0
        rst $30
        DB 4
        DW B4_E_MODE
        call VM_SETX
        ld hl,0
        ld (VM_OUTPUT_ROW),hl           ; (VM_OUTPUT_ROW, VM_OUTPUT_COL are adjacent)
        call VM_COMPUTE_PRINT_ATTR
        push af
        call GFX_CLS_ATTR               ; after the switch (P3.6: the watch is off, there is no redraw)
        ld a,1                          ; P7.1 D6: picture 1 is cleared too (the mode write leaves drawn = shown = 0)
        call MOT_SET_DRAWN
        pop af
        call GFX_CLS_ATTR
        xor a
        jp MOT_SET_DRAWN
; A -> the drawn picture register. Destroys AF.
MOT_SET_DRAWN:
        push af
        ld a,CR_CMD                     ; R8: not busy first
        out (CH_SEL),a
.w:     in a,(CH_DAT)
        rlca
        jr c,.w
        ld a,CR_DRAWN
        out (CH_SEL),a
        pop af
        out (CH_DAT),a
        ret
; P7.1: PICTURE d,s  FLIP  CAMERA x,y (the values as a graphics statement's; bank 5 checks and writes the chip).
OP_PICTURE:
        ld b,2
        call GFX5_ARGS
        ld a,1
        jr OP_MOTION
OP_FLIP:
        ld a,2
        jr OP_MOTION
OP_CAMERA:
        ld b,2
        call GFX5_ARGS
        ld a,3
OP_MOTION:
        rst $30
        DB 5
        DW B5_E_MOTION
        jp c,VM_ERR_RANGE14
        call VM_SETX
        jp (iy)
; The run's exit (from V2_SPILL_EXIT, only when a motion word ran): B = the error code (BREAK is 66).
MOT_EXIT:
        ld a,(VM_ERROR_CODE)
        ld b,a
        xor a
        rst $30
        DB 5
        DW B5_E_MOTION
        ret
; FRAMES(): the interrupt frame count 0..65535 (one instruction reads it: atomic against the ISR).
BUILTIN_FN_FRAMES:
        ld hl,(FRAMES)
        bit 7,h
        jp nz,VM_PUSH_U16
        jp VM_PUSH_INT
VM_ERR_MODE:
        ld a,12
        jp VM_ERR_COMMON

; P7.2: SPRITE n,x,y,s,f (the compiler pushes f = 0 when it is left out)  MOVE n,x,y  SHOW n  HIDE n  GRAB s,x,y. SPRITE and SHOW hand bank 5 the print attribute in E (its BRIGHT).
OP_SPRITE:
        ld b,5
        call GFX5_ARGS
        ld e,a
        ld a,4
        jr OP_MOTION
OP_MOVE:
        ld b,3
        call GFX5_ARGS
        ld a,5
        jr OP_MOTION
OP_SHOW:
        ld b,1
        call GFX5_ARGS
        ld e,a
        ld a,6
        jr OP_MOTION
OP_HIDE:
        ld b,1
        call GFX5_ARGS
        ld a,7
        jr OP_MOTION
OP_GRAB:
        ld b,3
        call GFX5_ARGS
        ld a,8
        jr OP_MOTION
; TOUCH(n) and HIT(n,m): a value above 255 (negative included) is error 14 here, 64-255 in bank 5.
BUILTIN_FN_TOUCH:
        call VM_POP8
        ld e,a
        ld a,9
        jr MOT_ASK
BUILTIN_FN_HIT:
        call VM_POP8                    ; m
        push af
        call VM_POP8                    ; n
        pop de                          ; D = m
        ld e,a
        ld a,10
MOT_ASK:
        rst $30
        DB 5
        DW B5_E_MOTION
        jp c,VM_ERR_RANGE14
        ld h,0
        jp VM_PUSH_INT

; PALETTE c,r,g,b: each 0-255, else run-time error 14. The compiler pushed c, r, g, b; they pop in the other order.
OP_PALETTE:
        call VM_POP8
        push af                         ; blue
        call VM_POP8
        push af                         ; green
        call VM_POP8
        push af                         ; red
        call VM_POP8
        ld b,a                          ; entry
        pop af
        ld c,a
        pop af
        ld d,a
        pop af
        ld e,a
        rst $30
        DB 5
        DW B5_E_PALETTE
        jp (iy)
; P3.5 (docs/parts/P3.5.md): CIRCLE FILL BLOCK FRAME INVERT CPLOT COPY. The values pop as a package statement's did (VM_POP_ADDR: a float is cut, 32768-65535 stay patterns, 65536 or more is run-time
; error 15) into S5_A0.. (the first value in S5_A0), then one far call into bank 5 with A = the print attribute and B = OVER (INVERT forces 1). The entry applies the mode's coordinate rule.
OP_CIRCLE:
        ld b,3
        call GFX5_ARGS
        rst $30
        DB 5
        DW B5_E_CIRCLE
        jp (iy)
OP_FILL:
        ld b,2
        call GFX5_ARGS
        rst $30
        DB 5
        DW B5_E_FILL
        jp (iy)
OP_BLOCK:
        ld b,4
        call GFX5_ARGS
        rst $30
        DB 5
        DW B5_E_BLOCK
        jp (iy)
OP_FRAME:
        ld b,4
        call GFX5_ARGS
        rst $30
        DB 5
        DW B5_E_FRAME
        jp (iy)
OP_INVERT:
        ld b,4
        call GFX5_ARGS
        ld b,1
        rst $30
        DB 5
        DW B5_E_INVERT
        jp (iy)
OP_CPLOT:
        ld b,2
        call GFX5_ARGS
        rst $30
        DB 5
        DW B5_E_CPLOT
        jp (iy)
OP_COPY_BOX:
        ld b,6
.go:    call GFX5_ARGS
        rst $30
        DB 5
        DW B5_E_COPY            ; carry = a picture number that is not 0 or 1 (only after OP_COPY_PIC): error 14, nothing copied
        jp c,VM_ERR_RANGE14
        jp (iy)
; B = the count (1-7; a seventh lies in S5_X0, behind S5_A0's 12 bytes): pops B values into S5_A0 (the first) ... in order. Out: A = the print attribute, B = CURRENT_OVER. Destroys the other registers.
GFX5_ARGS:
        ld a,b
        add a,a
        ld e,a
        ld d,0
        ld hl,S5_A0 - 2
        add hl,de                       ; HL = the last cell
.pop:
        push hl
        push bc
        call VM_POP_ADDR
        ex de,hl
        pop bc
        pop hl
        ld (hl),e
        inc hl
        ld (hl),d
        dec hl
        dec hl
        dec hl                          ; the cell before
        djnz .pop
        call VM_COMPUTE_PRINT_ATTR
        ld c,a
        ld a,(CURRENT_OVER)
        ld b,a
        ld a,c
        ret

; Pops a value: A = its low byte if it is 0-255; else error 14 (a pushed value on the stack is dropped by the error unwind).
VM_POP8:
        rst $18
        ld a,h
        or a
        ld a,l
        ret z
VM_ERR_RANGE14:
        ld a,14
        jp VM_ERR_COMMON

; INK and PAPER keep the whole low byte (TXT_INK8, TXT_PAPER8: 0-255 in every mode); the stock attribute keeps the low 3 bits as before (CURRENT_INK, CURRENT_PAPER). A = the low byte of the value.
OP_INK_X:
        ld (TXT_INK8),a
        and $07
        ld (CURRENT_INK),a
        call VM_SETX
        jp (iy)
OP_PAPER_X:
        ld (TXT_PAPER8),a
        and $07
        ld (CURRENT_PAPER),a
        call VM_SETX
        jp (iy)

; The print path: TXT_X is set when the mode is 3-6 or INK or PAPER is above 7, and TXT_PVEC then jumps to the wide path (VM_PRINT_WIDE), else to GFX_PRINT_STRING_ATTR (P3.1's, untouched).
; Destroys AF, B, HL.
VM_SETX:
        ld a,(TXT_INK8)
        ld b,a
        ld a,(TXT_PAPER8)
        or b
        and $F8
        ld hl,MOT_WIDE                  ; a picture file loaded in modes 1-2 keeps the wide path
        or (hl)
        ld b,a
        ld a,(TXT_MODE)
        cp 3
        ccf
        sbc a,a                         ; $FF in modes 3-6, else 0
        or b
        ld (TXT_X),a
        ld hl,UW_OPEN                   ; P13.D 2b: an open window takes bank 5's print (it alone knows windows); TXT_X stays, so the colour rule stays on
        or (hl)
        ld hl,TXT_FONT                  ; FONT: so does a user font (the narrow path has its own glyph lookups)
        or (hl)
        ld hl,GFX_PRINT_STRING_ATTR
        jr z,.set
        ld hl,VM_PRINT_WIDE
.set:
        ld (TXT_PVEC+1),hl
        ret

; The wide path's far-call stub (the three PRINT sites call TXT_PVEC, which jumps here): B5_PRINT in bank 5. In and out as GFX_PRINT_STRING_ATTR.
VM_PRINT_WIDE:
        rst $30
        DB 5
        DW B5_E_PRINT
        ret

; AT and TAB: the column wraps at PR_COLS and the row clamps to PR_ROWS-1 (P12.7: the current window's size; any width, so a subtract loop) (OP_AT, OP_TAB jump here for the pinned bytes they cannot grow). A = the value's low byte. Destroys HL, C.
VM_AT_COL:
        ld hl,PR_COLS
        ld c,(hl)
.mod:   cp c
        jr c,.set
        sub c
        jr .mod
.set:   ld (VM_OUTPUT_COL),a
        ret
VM_AT_ROW:
        ld hl,PR_ROWS
        ld c,(hl)
        cp c
        ret c
        ld a,c
        dec a
        ret

; P12.7 (docs/parts/P12.7.md): opcode 128 [OPC_WINDOW][sub]: 0 close all, 1 select (n), 2 SCROLL (rows), 3 PAN (columns), 5 open (n, left, top, width, height). Bank 5 does the work (banks/ln_uwin.inc).
OP_WINDOW:
        ld hl,(VM_IP)
        ld a,(hl)
        inc hl
        ld (VM_IP),hl
        or a
        jr z,.go
        ld b,1
        cp 5
        jr nz,.pop
        ld b,a
.pop:   push af
        call GFX5_ARGS
        pop af
.go:    call WIN_FAR
        jp c,VM_ERR_RANGE14
        call VM_SETX
        jp (iy)
; FONT address (docs/parts/font.md): opcode 129. Bank 5 (B5_E_HW function 10) checks, copies and sets TXT_FONT; carry = a bad address, error 15, the font as it was.
OP_FONT:
        ld b,1
        call GFX5_ARGS
        ld a,10
        rst $30
        DB 5
        DW B5_E_HW
        jp c,VM_ERR_RANGE
        call VM_SETX
        jp (iy)
; OP_CLS's clear: A = the attribute. In a window bank 5 clears it (the caller homes the position).
VM_CLS:
        ld e,a
        ld a,(UW_CUR)
        or a
        ld a,e
        jp z,GFX_CLS_ATTR
        ld a,6
WIN_FAR:
        rst $30
        DB 5
        DW B5_E_WIN
        ret
; VM_ADVANCE_OUTPUT_ROW past the last row (A = row + 1, the flags of `cp (PR_ROWS)`). The screen: scroll (and the boxes of the open windows). A window: Z = that was the last row: it only becomes full
; (row = PR_ROWS); NZ = it was full: one row up, still full. Both drop the return address, so the row stored there is not used.
VM_SCROLL_NL:
        push af
        ld a,(UW_OPEN)
        or a
        jr nz,.some
        pop af
        jp GFX_SCROLL_OUTPUT_UP
.some:  ld a,(UW_CUR)
        or a
        jr nz,.win
        pop af
        call GFX_SCROLL_OUTPUT_UP
        ld a,8
        jr WIN_FAR
.win:   pop af
        jr z,.full
        ld a,7
        call WIN_FAR
.full:  ld a,(PR_ROWS)
        ld (VM_OUTPUT_ROW),a
        pop hl
        ret
; ============================================================================
; P8.1: FILES ["vol"], DELETE s$, COPY a$ TO b$, RAMDISK kb (docs/parts/P8.1.md). The work is bank 6's FS_WORD; HOME pops the operands, writes the names as quoted text
; (FW_NAMEA, FW_NAMEB), prints the FILES lines and raises the errors (GATE_ERR: it also DISCARDs an owned handle, R6 step 8).
; ============================================================================
FW_NAMEA        EQU DETOK_BUF + 128
FW_NAMEB        EQU DETOK_BUF + 192
FW_VOL          EQU DETOK_BUF + 240     ; FILES: the volume, the next entry (2), the entries of this page, the next to print, more
FW_NEXT         EQU DETOK_BUF + 241
FW_CNT          EQU DETOK_BUF + 243
FW_I            EQU DETOK_BUF + 244
FW_MORE         EQU DETOK_BUF + 245

; FW_FAR: A = the operation; the far call of FS_E_WORD. Carry = failed (A = the code: GATE_ERR). Returns the operation's B, C, HL.
FW_FAR:
        rst $30
        DB 6
        DW FS_E_WORD
        ret
FW_RUN: call FW_FAR
        jp c,GATE_ERR
        jp (iy)

; FW_QUOTE: pops a string and writes it at DE as "text" and a zero. A name over 40 characters, with a quote or a zero in it, is run-time error 23 (status 3).
FW_QUOTE:
        push de                         ; (the pop and the address call lose DE)
        rst $10
        ld a,l
        call VM_STR_ADDR                ; HL -> [length][content]
        pop de
        ld b,(hl)
        inc hl
        ld c,40
        ld a,b
        cp 2
        jr c,.lim
        ld a,e
        cp FW_NAMEB & $FF
        jr z,.lim                       ; P9.2: COPY's destination (quoted first) is read in place: a w: one is 25, an n: one 23, and it does not overwrite the source at CHUNK_BUF
        ld a,(hl)
        or $20
        cp 'w'                          ; P9.1: a name that starts w: (any case; P9.2: or n:) is quoted at CHUNK_BUF, up to 255 characters, and FW_NAMEA gets $FF (bank 6's FW_PARSE reads it there)
        jr z,.net
        cp 'n'
        jr nz,.lim
.net:
        inc hl
        ld a,(hl)
        dec hl
        cp ':'
        jr nz,.lim
        ld a,$FF
        ld (de),a
        ld de,CHUNK_BUF
        ld c,255
.lim:   ld a,'"'
        ld (de),a
        inc de
        ld a,c
        cp b
        jr c,FW_BADNAME
        inc b
.l:     dec b
        jr z,.e
        ld a,(hl)
        or a
        jr z,FW_BADNAME
        cp '"'
        jr z,FW_BADNAME
        ld (de),a
        inc hl
        inc de
        jr .l
.e:     ld a,'"'
        ld (de),a
        inc de
        xor a
        ld (de),a
        ret
FW_BADNAME:
        ld a,23
        jp GATE_ERR

OP_DELETE:
        ld de,FW_NAMEA
        call FW_QUOTE
        ld a,FW_O_DELETE
        jr FW_RUN
OP_COPY_FILE:
        ld de,FW_NAMEB
        call FW_QUOTE
        ld de,FW_NAMEA
        call FW_QUOTE
        ld a,FW_O_COPY
        jr FW_RUN
; FILES [vol]: "", "c:" or "m:" (any case); anything else is error 23. The listing is 16 entries a page; BREAK is polled between lines.
OP_FILES:
        rst $10
        ld a,l
        call VM_STR_ADDR
        ld a,(hl)
        or a
        ld b,0
        jr z,.go
        cp 2
        jr nz,FW_BADNAME
        inc hl
        ld a,(hl)
        inc hl
        ld c,(hl)
        ld b,0
        or $20
        cp 'c'
        jr z,.col
        cp 'm'
        jr nz,FW_BADNAME
        inc b
.col:   ld a,c
        cp ':'
        jr nz,FW_BADNAME
.go:    ld a,b
        ld (FW_VOL),a
        ld hl,0
        ld (FW_NEXT),hl
.page:  ld a,(FW_VOL)
        ld b,a
        ld de,(FW_NEXT)
        ld a,FW_O_DIR
        call FW_FAR
        jp c,GATE_ERR
        ld a,b
        ld (FW_CNT),a
        ld a,c
        ld (FW_MORE),a
        xor a
        ld (FW_I),a
.line:  ld a,(VM_HALTED)
        or a
        jp nz,VM_RUN_LOOP
        ld a,(FW_I)
        ld hl,FW_CNT
        cp (hl)
        jr z,.pend
        ld b,a
        inc a
        ld (FW_I),a
        ld a,FW_O_FMT
        call FW_FAR
        call FW_PRINTLN
        jr .line
.pend:  ld a,(FW_MORE)
        or a
        jr z,.free
        ld hl,(FW_NEXT)
        ld de,16
        add hl,de
        ld (FW_NEXT),hl
        jr .page
.free:  ld a,(FW_VOL)
        ld b,a
        ld a,FW_O_FREE
        call FW_FAR
        jp c,GATE_ERR
        call FW_PRINTLN
        jp (iy)

OP_RAMDISK:
        call VM_POP_COERCE_INT          ; HL = kb, a fraction dropped
        bit 7,h
        jp nz,VM_ERR_RANGE14
        ex de,hl
        push de
        ld a,FW_O_RAMDISK
        call FW_FAR
        pop hl                          ; HL = kb (the flags are kept)
        jp c,GATE_ERR
; docs/parts/ramdisk-msg.md: a typed RAMDISK says what it did. Typed = the shell's flag and an empty control stack (a PROC of the program that a typed line CALLs is silent).
        ld a,(V2_RUN_IS_STORED)
        or a
        jr nz,.quiet
        push hl
        ld hl,(RT_BOT)
        ld bc,(VM_CSP)
        sbc hl,bc                       ; (carry is clear: the stack grows down from RT_BOT)
        jr nz,.pop
        ld hl,FW_RD_TXT
        ld de,DETOK_BUF
        ld bc,9                         ; "RAM DISK "
        ldir
        ex (sp),hl                      ; HL = kb; the text's "REMOVED" waits on the stack
        ld a,h
        or l
        jr nz,.size
        pop hl
        ld c,FW_RD_REM
        ldir
        jr .say
.size:  pop bc
        ld bc,-1000
        call FW_RD_DIG
        ld bc,-100
        call FW_RD_DIG
        ld bc,-10
        call FW_RD_DIG
        ld a,l
        add a,'0'
        ld (de),a
        inc de
        ld a,'K'
        ld (de),a
        inc de
        xor a
        ld (de),a
.say:   call FW_PRINTLN
        jr .quiet
.pop:   pop hl
.quiet: jp (iy)
; FW_RD_DIG: HL = the number, BC = -1000, -100 or -10: its digit at DE, leading zeros left out (DE still at the first digit's place).
FW_RD_DIG:
        ld a,'0' - 1
.l:     inc a
        add hl,bc
        jr c,.l
        sbc hl,bc
        cp '0'
        jr nz,.put
        ld a,e
        cp (DETOK_BUF + 9) & $FF
        ret z
        ld a,'0'
.put:   ld (de),a
        inc de
        ret
FW_RD_TXT: DB "RAM DISK REMOVED", 0
FW_RD_REM EQU $ - FW_RD_TXT - 9

; FW_PRINTLN: DETOK_BUF = zero-ended text: printed at the output position as PRINT does, then a new line. Loses all but IY.
FW_PRINTLN:
        ld hl,DETOK_BUF
        ld (VM_PRINT_TEXT_TMP),hl
        call VM_COMPUTE_PRINT_ATTR
        ld e,a
        ld a,(VM_OUTPUT_ROW)
        ld b,a
        ld a,(VM_OUTPUT_COL)
        ld c,a
        ld a,(CURRENT_OVER)
        ld d,a
        ld a,e
        ld hl,(VM_PRINT_TEXT_TMP)
        call TXT_PVEC
        ld a,b
        ld (VM_OUTPUT_ROW),a
        ld a,c
        ld (VM_OUTPUT_COL),a
        jp VM_ADVANCE_OUTPUT_ROW

; P8.2: SAVE s$ PICTURE; LOAD s$ PICTURE: part 1 (bank 6) returns B = the file's mode, C = the picture drawn on, D = the chip's mode; a different mode switches (owner 4) and the drawn picture is put back;
; part 2 reads the rest. Modes 1-2: a loaded picture takes the wide path (MOT_WIDE, set before part 2), so the colour rule is off on it until the next mode write.
OP_PICSAVE:
        ld de,FW_NAMEA
        call FW_QUOTE
        ld a,FW_O_PICSAVE
        jp FW_RUN
OP_PICLOAD:
        ld de,FW_NAMEA
        call FW_QUOTE
        ld a,FW_O_PICL1
        call FW_FAR
        jp c,GATE_ERR
        ld a,b
        ld (FW_VOL),a
        ld e,a
        ld a,c
        ld (FW_I),a                     ; the drawn picture
        ld a,e
        cp d
        jr z,.same
        call MODE_APPLY
        ld a,(FW_I)
        call MOT_SET_DRAWN
.same:  ld a,(FW_VOL)
        cp 3
        jr nc,.part2
        ld a,1                          ; before part 2: a load that fails partway has still changed cells
        ld (MOT_WIDE),a
        call VM_SETX
.part2: ld a,FW_O_PICL2
        call FW_FAR
        jp c,GATE_ERR
        jp (iy)

; P8.3: the user handles (docs/parts/P8.1.md 2). FW_H: HL = a handle number -> C (255 when it is over 255: error 27 in bank 6).
FW_H:
        ld c,l
        ld a,h
        or a
        ret z
        ld c,$FF
        ret
OP_CLOSE:
        call VM_POP_COERCE_INT
        call FW_H
        ld a,FW_O_CLOSE
        jp FW_RUN
; P9.2: NETID k: this machine takes the number k (1-64) in the link; bank 6 asks the part (error 43 outside 1-64, 51 taken, 41 no network).
OP_NETID:
        call VM_POP_COERCE_INT
        call FW_H
        ld a,FW_O_NETID
        jp FW_RUN
OP_FPRINT:
        rst $10                         ; a$ on top, the handle below it
        ld a,l
        call VM_STR_ADDR                ; HL -> [length][content]
        ld a,(hl)
        inc hl
        ld (FW_CNT),a
        or a
        jr z,.n
        ld de,CHUNK_BUF
        ld c,a
        ld b,0
        ldir
.n:     call VM_POP_COERCE_INT
        call FW_H
        ld a,(FW_CNT)
        ld e,a
        ld d,0
        ld a,FW_O_FPRINT
        jp FW_RUN
FW_BADMODE:
        ld a,14
        jp GATE_ERR
BUILTIN_FN_OPEN:
        rst $10                         ; m$ on top, s$ below it
        ld a,l
        call VM_STR_ADDR
        ld a,(hl)
        dec a
        jr nz,FW_BADMODE
        inc hl
        ld a,(hl)
        or $20
        ld b,1
        cp 'r'
        jr z,.m
        inc b
        cp 'w'
        jr z,.m
        inc b
        cp 'a'
        jr nz,FW_BADMODE
.m:     ld a,b
        ld (FW_I),a
        ld de,FW_NAMEA
        call FW_QUOTE
        ld a,(FW_I)
        ld b,a
        ld a,FW_O_OPEN
        call FW_FAR
        jp c,GATE_ERR
        ld l,c
        ld h,0
        jp VM_PUSH_INT
BUILTIN_FN_FLINE:
        call VM_POP_COERCE_INT
        call FW_H
        ld a,FW_O_FLINE
        call FW_FAR
        jp c,GATE_ERR
        ld a,b
        ld (FW_CNT),a
        call VM_STR_ALLOC_TEMP          ; HL -> the record, A = its index
        push af
        ld a,(FW_CNT)
        ld (hl),a
        inc hl
        or a
        jr z,.e
        ex de,hl
        ld hl,CHUNK_BUF
        ld c,a
        ld b,0
        ldir
.e:     jp VM_PUSH_STR_RESULT
BUILTIN_FN_FEOF:
        call VM_POP_COERCE_INT
        call FW_H
        ld a,FW_O_FEOF
        call FW_FAR
        jp c,GATE_ERR
        ld l,c
        ld h,0
        jp VM_PUSH_INT
; P10.1 (docs/parts/P10.1.md): VM_OP_EXT_W's tail (A = opcode - 120, 2 or more): 122 is SOUND chip,r,v, all else is illegal.
VM_OP_EXT_W2:
        cp 2
        jp nz,VM_OP_EXT_W3               ; P12.3: 123 WHEN_ON, 124 WHEN_OFF (rom/ln_when.asm)
; SOUND chip,r,v (the compiler pushed chip, r, v; bank 5 checks and writes; carry = out of range, error 14, nothing written).
OP_SOUND3:
        ld b,3
        call GFX5_ARGS
        ld a,1
HW_FAR:                                 ; A = the B5_E_HW function, the values in S5_A0..: carry = out of range, error 14 (nothing written)
        rst $30
        DB 5
        DW B5_E_HW
        jp c,VM_ERR_RANGE14
        jp (iy)
; P10.2: SPEED n (1, 2, 4, 8; above the machine's ceiling the ceiling) and CBEEP ms,semitones,border (the compiler pushed all three; bank 5 checks, then does the beep: out of range is error 15 as Leap's package)
OP_SPEED:
        rst $18
        ld (S5_A0),hl
        ld a,3
        jr HW_FAR
OP_CBEEP:
        ld b,3
        call GFX5_ARGS
        ld a,4
        rst $30
        DB 5
        DW B5_E_HW
        jp c,VM_ERR_RANGE
        jp VM_RUN.loop                  ; not jp (iy): a BREAK during a run of CBEEP lines stops it at the next statement (the 5.2 waits rule)
; P10.3: REG r,v (r and v 0-255, else 14; a register the PLAN 1.7 list refuses is 15, nothing written) and MEMCOPY sb,sa,tb,ta,n (bank 5 checks all five numbers, then moves in goes of up to 4,096 B; 14 = a number out of range or a range past
; its place's end, 15 = a place that is not allowed). Bank 5 returns carry = error, A = 14 or 15; no carry = done, or ended by BREAK (VM_HALTED is set and VM_RUN.loop sees it).
OP_REG:
        ld b,2
        ld c,6
        jr HW_ARGS
OP_MEMCOPY:
        ld b,5
        ld c,7
HW_ARGS:
        push bc
        call GFX5_ARGS
        pop bc
        ld a,c
        rst $30
        DB 5
        DW B5_E_HW
        jr c,.err
        jp VM_RUN.loop                  ; 5.2: MEMCOPY can run long, so a BREAK ends it here (a wait's rule)
.err:   cp 15
        jp z,VM_ERR_RANGE
        jp VM_ERR_RANGE14
; KEY(n): 1 while new key n (0-30) is held, else 0: bit (n AND 7) of register $20 + (n >> 3), read directly (NK_NOW is masked). 0 when the keyboard part is absent (NK_PRESENT = 0). The ISR puts $27 back (R1).
BUILTIN_FN_KEY:
        call VM_POP8
        cp 31
        jp nc,VM_ERR_RANGE14
        ld d,a
        ld hl,0
        ld a,(NK_PRESENT)
        or a
        jp z,VM_PUSH_INT
        ld a,d
        rrca
        rrca
        rrca
        and 3
        or $20
        ld c,CH_SEL
        out (c),a                       ; the register ($20-$23) is a run-time value (R3 allowance: one OUT (C) site)
        ld a,d
        and 7
        inc a
        ld b,a
        in a,(CH_DAT)
.sh:    rrca
        djnz .sh
        jp nc,VM_PUSH_INT
        inc hl
        jp VM_PUSH_INT
; SPEED() and MAXSPEED(): 1 << $08 (the speed now) and 1 << $09 (the machine's ceiling): 1, 2, 4, 8. The registers are selected by constant.
BUILTIN_FN_SPEED:
        ld a,$08
        out (CH_SEL),a
        in a,(CH_DAT)
        jr FN_SPEED_GO
BUILTIN_FN_MAXSPEED:
        ld a,$09
        out (CH_SEL),a
        in a,(CH_DAT)
FN_SPEED_GO:
        and 3
        ld b,a
        ld hl,1
        jp z,VM_PUSH_INT
.sh:    add hl,hl
        djnz .sh
        jp VM_PUSH_INT
; Cold start and NEW: AY 2 silent, DMA STOP, the speed ($08) back to $09 and CB_SAVED = $FF (B5_E_HW function 2).
HW_RESET:
        ld a,2
        rst $30
        DB 5
        DW B5_E_HW
        ret
