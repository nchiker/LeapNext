; LeapNext P12.7 (docs/parts/P12.7.md): user windows, command bank 5. Window n (1-6) is the chip's window record n + 1; record 0 holds the screen's saved state.
; The rules: $53 is 0 except inside a routine here and 0 at every return; the engine is polled before every $53, $55, parameter and command write; commands 1 and 2 use the record's colours.
; Record bytes: 0-3 the rectangle; 4-5 the print position (saved while the window is not current; the chip's cursor during a string); 6-8 the drawing ink and paper (swapped for INVERSE) and flags
; (OVER, BRIGHT, FLASH, bit 4 = scrolls by itself).

; A = the function (ln_text.inc, B5_E_WIN). Carry set = a value out of range, nothing done.
B5_WIN:
    cp 1
    jp c,UW_CLOSEALL                        ; 0
    jp z,UW_SELECT                          ; 1
    cp 5
    jp c,UW_SCROLL                          ; 2, 3
    jp z,UW_OPENW
    cp 7
    jp c,UW_CLS                             ; 6
    jp z,UW_LSCROLL                         ; 7
    ld de,$00FF                             ; 8: one row up
    jp UW_BOXES

; ---- the chip, one write at a time (each destroys AF) ----
; $53 := the chip window of window A (0: the screen; n: record n + 1).
UW_SELN:
    or a
    jr z,UW_SEL
    inc a
; $53 := the chip window A.
UW_SEL:
    push af
    IDLE
    SELR CR_WIN
    pop af
    out (CH_DAT),a
    ret
UW_SELCUR:
    ld a,(UW_CUR)
    jr UW_SELN
; The selected window's record index := A; the record data port is left selected.
UW_IDX:
    push af
    IDLE
    SELR CR_WRI
    pop af
    out (CH_DAT),a
    SELR CR_WRD
    ret
; The parameter index := A; the parameter data port is left selected.
UW_PIDX:
    push af
    IDLE
    SELR CR_PIDX
    pop af
    out (CH_DAT),a
    SELR CR_PDAT
    ret
; Command A.
UW_CMD:
    push af
    IDLE                                    ; leaves the command register selected
    pop af
    out (CH_DAT),a
    ret

; E = the drawing ink, D = the paper (swapped for INVERSE), C = BRIGHT and FLASH as the record's flags. Destroys AF.
UW_COLS:
    ld a,(TXT_INK8)
    ld e,a
    ld a,(TXT_PAPER8)
    ld d,a
    ld a,(LN_INVERSE)
    or a
    jr z,.n
    ld a,e
    ld e,d
    ld d,a
.n: ld a,(CURRENT_FLASH)
    add a,a
    ld c,a
    ld a,(CURRENT_BRIGHT)
    or c
    add a,a
    add a,a
    ld c,a
    ret

; The selected window's drawing colours (record bytes 6-8) and parameters 29-31 (which count only for the screen in modes 3-6). Destroys AF, C, DE.
UW_PAINT:
    call UW_COLS
    ld a,6
    call UW_IDX
    ld a,e
    out (CH_DAT),a
    ld a,d
    out (CH_DAT),a
    ld a,(CURRENT_OVER)
    add a,a
    or c
    or $10                                  ; scrolls by itself
    out (CH_DAT),a
    ld a,29
    call UW_PIDX
    ld a,e
    out (CH_DAT),a
    ld a,d
    out (CH_DAT),a
    ld a,c
    out (CH_DAT),a
    ret

; The cells a window keeps besides its place (record bytes 9-14): INK, PAPER, BRIGHT, FLASH, INVERSE, OVER.
UW_CELLS:       DW TXT_INK8, TXT_PAPER8, CURRENT_BRIGHT, CURRENT_FLASH, LN_INVERSE, CURRENT_OVER
; Write them to the selected window. Destroys AF, B, DE, HL.
UW_KEEP:
    ld a,9
    call UW_IDX
    ld hl,UW_CELLS
    ld b,6
.l: ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld a,(de)
    out (CH_DAT),a
    djnz .l
    ret
; Read them from the selected window, CURRENT_INK and CURRENT_PAPER with them. Destroys AF, B, DE, HL.
UW_TAKE:
    ld a,9
    call UW_IDX
    ld hl,UW_CELLS
    ld b,6
.l: ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    in a,(CH_DAT)
    ld (de),a
    djnz .l
    ld a,(TXT_INK8)
    and 7
    ld (CURRENT_INK),a
    ld a,(TXT_PAPER8)
    and 7
    ld (CURRENT_PAPER),a
    ret

; The selected window takes the print position and the colours in force. Destroys AF, BC, DE, HL.
UW_SAVE:
    call UW_PAINT
    call UW_KEEP
    ld a,4
    call UW_IDX
    ld a,(VM_OUTPUT_ROW+1)                  ; the column
    out (CH_DAT),a
    ld a,(VM_OUTPUT_ROW)
    out (CH_DAT),a
    ret

; The selected window is window A: its print position, colours and size become the print path's. Destroys AF, BC, DE, HL.
UW_LOAD:
    ld c,a
    push bc
    call UW_TAKE
    pop bc
    ld a,4
    call UW_IDX
    in a,(CH_DAT)
    ld (VM_OUTPUT_ROW+1),a
    in a,(CH_DAT)
    ld (VM_OUTPUT_ROW),a
    ld a,c
    or a
    jr nz,.win
    ld a,(TXT_COLS)
    ld (PR_COLS),a
    ld a,(TXT_ROWS)
    ld (PR_ROWS),a
    ret
.win:
    ld a,2
    call UW_IDX
    in a,(CH_DAT)
    ld (PR_COLS),a
    in a,(CH_DAT)
    ld (PR_ROWS),a
    ret

; A = a window 1-6 -> A = its bit of UW_OPEN. Destroys F, B.
UW_BIT:
    ld b,a
    xor a
    scf
.l: rla
    djnz .l
    ret
; C = a window 1-6: Z = it is closed. Destroys AF, B.
UW_ISOPEN:
    ld a,c
    call UW_BIT
    ld b,a
    ld a,(UW_OPEN)
    and b
    ret

; WINDOW n: n in S5_A0 (0 = the screen).
UW_SELECT:
    ld hl,(S5_A0)
    ld a,h
    or a
    jr nz,UW_BAD
    ld c,l
    ld a,l
    cp 7
    jr nc,UW_BAD
    or a
    jr z,.ok
    call UW_ISOPEN
    jr z,UW_BAD
.ok:
    ld a,(UW_CUR)
    cp c
    ret z                                   ; (no carry: A = C)
    call UW_SELCUR
    push bc
    call UW_SAVE
    pop bc
    ld a,c
    ld (UW_CUR),a
    call UW_SELN
    ld a,c
    call UW_LOAD
    xor a
    jp UW_SEL                               ; (no carry)
UW_BAD:
    scf
    ret

; WINDOW n, left, top, width, height: n in S5_A0, the rest in S5_A0+2.. Width or height 0 closes the window.
UW_OPENW:
    ld hl,(S5_A0)
    ld a,h
    or a
    jr nz,UW_BAD
    ld a,l
    dec a
    cp 6
    jr nc,UW_BAD
    ld c,l
    ld hl,(S5_A0+6)
    ld a,h
    or l
    jp z,UW_CLOSE1
    ld hl,(S5_A0+8)
    ld a,h
    or l
    jp z,UW_CLOSE1
    ld a,(S5_A0+3)                          ; left, top, width, height: 0-255 (a negative value has a high byte)
    ld hl,S5_A0+5
    or (hl)
    ld hl,S5_A0+7
    or (hl)
    ld hl,S5_A0+9
    or (hl)
    jr nz,UW_BAD
    ld a,(TXT_COLS)                         ; left < cols and width <= cols - left
    ld hl,S5_A0+2
    sub (hl)
    jr c,UW_BAD
    jr z,UW_BAD
    ld hl,S5_A0+6
    cp (hl)
    jr c,UW_BAD
    ld a,(TXT_ROWS)
    ld hl,S5_A0+4
    sub (hl)
    jr c,UW_BAD
    jr z,UW_BAD
    ld hl,S5_A0+8
    cp (hl)
    jr c,UW_BAD
    ld a,c
    call UW_SELN
    xor a
    call UW_IDX
    ld hl,S5_A0+2
    ld b,4
.rect:
    ld a,(hl)
    out (CH_DAT),a
    inc hl
    inc hl
    djnz .rect
    push bc
    call UW_PAINT                           ; the current colours; command 1 clears with them and homes the cursor
    call UW_KEEP
    pop bc
    ld a,1
    call UW_CMD
    xor a
    call UW_SEL
    ld a,c
    call UW_BIT
    ld hl,UW_OPEN
    or (hl)
    ld (hl),a
    ld a,1
    ld (MOT_USED),a                         ; P7.1's cells: the exit closes, and modes 1-2 take the wide print path
    ld (MOT_WIDE),a
    ld a,(UW_CUR)
    cp c
    jr nz,.done
    ld hl,0
    ld (VM_OUTPUT_ROW),hl
    ld a,(S5_A0+6)
    ld (PR_COLS),a
    ld a,(S5_A0+8)
    ld (PR_ROWS),a
.done:
    or a
    ret

    DS 7, $FF                               ; P12.7 (code review M2): no instruction starts at a fetch-watched address (t1:p33-banks-watched)
; C = a window 1-6: closed; the current one selects the screen. Carry clear. Destroys AF, B, DE.
UW_CLOSE1:
    call UW_ISOPEN
    ret z
    ld a,c
    call UW_SELN
    ld a,2
    call UW_IDX
    xor a
    out (CH_DAT),a                          ; width 0
    ld a,c
    call UW_BIT
    cpl
    ld hl,UW_OPEN
    and (hl)
    ld (hl),a
    xor a
    call UW_SEL
    ld a,(UW_CUR)
    cp c
    jr nz,.done
    xor a
    ld (UW_CUR),a
    push bc
    call UW_LOAD                            ; A = 0: the screen's ($53 is 0)
    pop bc
.done:
    or a
    ret

; WINDOW (and the program's exit): every window closed, the screen current. Carry clear.
UW_CLOSEALL:
    ld c,6
.l: call UW_CLOSE1
    dec c
    jr nz,.l
    or a
    ret

; CLS in the current window (HOME homes the position).
UW_CLS:
    call UW_SELCUR
    call UW_PAINT
    ld a,1
    call UW_CMD
    xor a
    jp UW_SEL

; A line end in a full window: one row up.
UW_LSCROLL:
    call UW_SELCUR
    call UW_PAINT
    ld a,13
    call UW_PIDX
    ld a,1
    out (CH_DAT),a
    ld a,2
    call UW_CMD
    xor a
    jp UW_SEL

; WINDOW SCROLL rows (A = 2) and WINDOW PAN columns (A = 3), the signed count in S5_A0: the current window's contents move down or right (negative: up or left), the current paper fills in.
; Command 5 copies the whole window (the chip clips both places to it), command 4 clears the strip left behind. On the screen the open windows are kept out, so the boxes repair what the copy skipped.
UW_SCROLL:
    sub 2
    ld c,a                                  ; C = 0 rows, 1 columns
    ld a,(PR_ROWS)
    jr z,.size
    ld a,(PR_COLS)
.size:
    ld e,a                                  ; E = the size along the axis; the count is cut to -E..E
    ld hl,(S5_A0)
    bit 7,h
    jr nz,.neg
    ld a,h
    or a
    jr nz,.most
    ld a,l
    cp e
    jr c,.have
.most:
    ld a,e
    jr .have
.neg:
    ld a,h
    inc a
    jr nz,.least
    ld a,l
    neg
    jr z,.least
    cp e
    jr c,.minus
.least:
    ld a,e
.minus:
    neg
.have:
    or a
    ret z                                   ; (no carry)
    ld b,a                                  ; B = the count
    push bc
    call UW_SELCUR
    call UW_PAINT
    pop bc
    xor a
    call UW_PIDX
    xor a
    out (CH_DAT),a                          ; 0-3: x = 0, y = 0
    out (CH_DAT),a
    out (CH_DAT),a
    out (CH_DAT),a
    ld a,(PR_COLS)
    call UW_OUTX8                           ; 4-5: width
    ld a,(PR_ROWS)
    call UW_OUTX8                           ; 6-7: height
    call UW_SHIFT
    ld a,d
    call UW_OUTX8                           ; 8-9: to x
    ld a,e
    call UW_OUTX8                           ; 10-11: to y
    ld a,14
    call UW_PIDX
    xor a
    out (CH_DAT),a                          ; from the drawn picture
    ld a,5
    call UW_CMD
    ld hl,0                                 ; the strip: the window, cut to |count| along the axis, at its start (count > 0) or its end
    ld (S5_BX),hl
    ld (S5_BY),hl
    ld a,(PR_COLS)
    call UW_X8
    ld (S5_BW),hl
    ld a,(PR_ROWS)
    call UW_X8
    ld (S5_BH),hl
    ld a,b
    or a
    jp p,.len
    neg
.len:
    call UW_X8
    ld a,c
    or a
    jr nz,.cols
    ld (S5_BH),hl
    ld a,(PR_ROWS)
    bit 7,b
    jr z,.box
    add a,b
    call UW_X8
    ld (S5_BY),hl
    jr .box
.cols:
    ld (S5_BW),hl
    ld a,(PR_COLS)
    bit 7,b
    jr z,.box
    add a,b
    call UW_X8
    ld (S5_BX),hl
.box:
    push bc
    ld a,1
    call B5_BOX4A
    pop bc
    ld a,(UW_CUR)
    or a
    jr nz,.done
    ld a,1
    ld (MOT_USED),a                         ; P7.1's cells: as opening a window
    ld (MOT_WIDE),a
    call UW_SHIFT
    call UW_BOXES
.done:
    xor a
    jp UW_SEL
; B = the count, C = the axis -> D = the cells across, E = down.
UW_SHIFT:
    ld de,0
    ld a,c
    or a
    jr nz,.cols
    ld e,b
    ret
.cols:
    ld d,b
    ret
; Two parameter bytes: the signed cell count A in pixels. Destroys AF, HL.
UW_OUTX8:
    call UW_X8
    ld a,l
    out (CH_DAT),a
    ld a,h
    out (CH_DAT),a
    ret

; B5_PRINT in a window: HL text, B row, C col -> B, C after it (row = PR_ROWS, column 0: full).
UW_PRINT:
    ld a,(hl)
    or a
    ret z
    push hl
    push bc
    call UW_SELCUR
    call UW_PAINT
    pop bc
    ld a,4
    call UW_IDX
    ld a,c
    out (CH_DAT),a
    ld a,b
    out (CH_DAT),a
    pop hl
.letter:
    ld a,(hl)
    or a
    jr z,.end
    push hl
    call TXT_GLYPH
    ld a,16
    call UW_PIDX
    REPT 8
    ld a,(hl)
    out (CH_DAT),a
    inc hl
    ENDR
    ld a,3
    call UW_CMD                             ; wraps, and scrolls when the next letter arrives
    pop hl
    inc hl
    jr .letter
.end:
    ld a,4
    call UW_IDX
    in a,(CH_DAT)
    ld c,a
    in a,(CH_DAT)
    ld b,a
    ld a,(PR_COLS)
    dec a
    cp c
    jr nc,.pos
    ld c,0
    inc b
.pos:
    xor a
    jp UW_SEL

; The main screen has moved by D cells across and E down (signed): one paper box in window 0 for each open window, that window's rectangle moved the same way. The chip keeps the box out of every
; open window, so exactly the cells the scroll skipped are cleared. The paper is the one the scroll used. Destroys AF, BC, DE, HL.
UW_BOXES:
    ld a,(UW_OPEN)
    or a
    ret z
    ld c,6
.win:
    call UW_ISOPEN
    jr z,.next
    push bc
    push de
    ld a,c
    call UW_SELN
    xor a
    call UW_IDX
    in a,(CH_DAT)                           ; left
    add a,d
    call UW_X8
    ld (S5_BX),hl
    in a,(CH_DAT)                           ; top
    add a,e
    call UW_X8
    ld (S5_BY),hl
    in a,(CH_DAT)
    call UW_X8
    ld (S5_BW),hl
    in a,(CH_DAT)
    call UW_X8
    ld (S5_BH),hl
    xor a
    call UW_SEL
    ld a,1
    call B5_BOX4A
    pop de
    pop bc
.next:
    dec c
    jr nz,.win
    ret
; HL = the signed cell count A in pixels (x 8). Destroys AF.
UW_X8:
    ld l,a
    rla
    sbc a,a
    ld h,a
    add hl,hl
    add hl,hl
    add hl,hl
    ret
