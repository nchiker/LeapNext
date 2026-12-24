; P12.8b: MOVE s(,) [, n], many sprites from one array (docs/parts/P12.8b_sprites.md). Command bank 1, entry B1_E_SPRS; called by bank 0's W_SPRS.
; The number conversion and the bounce are ports of Hardware-IDE rom-ext/commands/sprites.inc (MIT, "Written for TS2068 Hardware Lab"), read only; coordinates are LeapNext's (top left, y down).
; In: A:HL = the array's descriptor (a logical data address, 24 bits; 0 = not DIM'd), DE = n. Out: carry set = refused, A = the run-time error (10, 14); nothing is written then.
; Row i of the array drives sprite n+i. 2 columns: x, y, placed only. 4 or more: x, y, dx, dy: moved, bounced, all four written back, placed. Every row is checked before anything is written.
; Slots 2-3 are left showing a data pair, as an array opcode leaves them; MAP_DATA polls the chip and so changes the selected register: every row maps first and selects $60 / $61 after its last map. IY is not touched.
; Scratch: the statement cells (bank 5's; free between statements)
; Each name lies inside one of bank 5's cells (tools/census.mjs: an alias; across two cells would read as an overlap).
SPR_ROW     EQU S5_A0           ; 3: the row's address (logical)
SPR_DATA    EQU S5_A0+3         ; 3: row 0's
SPR_STRIDE  EQU S5_A0+6         ; 3: columns x 5 (up to 163,835)
SPR_XMAX    EQU S5_A0+9         ; 2: the screen's width less 16
SPR_ROWS    EQU S5_A0+11        ; 1
SPR_YMAX    EQU S5_X0           ; 2: its lines less 16
SPR_LEFT    EQU S5_Y0           ; 1
SPR_NUM     EQU S5_Y0+1         ; 1: the row's sprite
SPR_FIRST   EQU S5_X1           ; 1: n
SPR_MOVES   EQU S5_X1+1         ; 1: 0 = two columns
SPR_CTL     EQU S5_Y1           ; 1: $64 as it was
SPR_OUT     EQU S5_BUF          ; 4: x, y for the record
CR_SPRSEE   EQU $62             ; the see-through colour

    MACRO SPSEL r                ; register r selected, by constant (R5)
    ld a,r
    out (CH_SEL),a
    ENDM

B1_SPRS:
    ld b,a
    or h
    or l
    jp z,SPR_E10                ; not DIM'd
    ld a,d
    or a
    jp nz,SPR_E14
    ld a,e
    cp 64
    jp nc,SPR_E14
    ld (SPR_FIRST),a
    ld a,b
    call SPR_MAP                ; HL = the descriptor
    inc hl
    ld e,(hl)
    inc hl
    ld d,(hl)                   ; DE = the rows (at least 1)
    inc hl
    ld a,d
    or a
    jp nz,SPR_E14
    ld a,e
    cp 65
    jp nc,SPR_E14
    ld (SPR_ROWS),a
    ld a,(SPR_FIRST)
    add a,e
    cp 65
    jp nc,SPR_E14
    ld e,(hl)
    inc hl
    ld d,(hl)                   ; DE = the columns (+3)
    ld a,d
    or a
    jr nz,.moves
    ld a,e
    cp 2
    jr z,.placed
    cp 4
    jp c,SPR_E14
.moves:
    ld a,1
    jr .sized
.placed:
    xor a
.sized:
    ld (SPR_MOVES),a
    push de                     ; the columns
    ld de,6
    add hl,de                   ; -> +10, the data address
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld a,(hl)
    ld (SPR_DATA),de
    ld (SPR_DATA+2),a
    pop hl                      ; stride = 5 x the columns, 24 bits
    ld d,h
    ld e,l
    xor a
    add hl,hl
    adc a,a
    add hl,hl
    adc a,a
    add hl,de
    adc a,0
    ld (SPR_STRIDE),hl
    ld (SPR_STRIDE+2),a
    ld a,(TXT_MODE)             ; the edges, by the mode
    ld hl,256-16
    cp 3
    jr c,.narrow
    ld hl,512-16
.narrow:
    ld (SPR_XMAX),hl
    ld hl,176-16
    cp 5
    jr c,.short
    ld hl,368-16
.short:
    ld (SPR_YMAX),hl
; first pass: every number of every row, before anything is written
    call SPR_REWIND
.check:
    call SPR_ROWMAP
    call SPR_GET                ; x
    jp c,SPR_E14
    call SPR_GET                ; y
    jp c,SPR_E14
    ld a,(SPR_MOVES)
    or a
    jr z,.checked
    call SPR_GETD               ; dx
    jp c,SPR_E14
    call SPR_GETD               ; dy
    jp c,SPR_E14
.checked:
    call SPR_NEXT
    jr nz,.check
; second pass: compute, write back, place. "go" is off meanwhile, so all the records change in one frame
    ld a,1
    ld (MOT_USED),a
; an update the chip has not copied yet is waited for (at most one frame): turning "go" off would cancel it, and a loop paced to the frames (PAUSE 1) could then cancel every one
; (the records copy at line 39). Not with "with flip" (bit 2): that one waits for a FLIP.
; A statement that starts at or after the sprite where the last MOVE s(,) ended (MOT_SPRTOP = its n + rows) does not wait: it changes other sprites and shows with them.
.taken:
    SPSEL CR_SPRSEE             ; $62 written with what it holds: nothing changes on a chip, and the simulator (and so the Pi 400) makes a copy due since line 39
    in a,(CH_DAT)               ; on a write, not on the read of $64 below (else the wait would last to the frame's end and halve a loop's rate)
    ld c,a
    SPSEL CR_SPRSEE
    ld a,c
    out (CH_DAT),a
    SPSEL CR_MOTCTL
    in a,(CH_DAT)
    ld c,a
    and 6
    cp 2
    jr nz,.free                 ; nothing waiting (or it waits for a FLIP)
    ld a,(SPR_FIRST)
    ld hl,MOT_SPRTOP
    cp (hl)
    jr nc,.free                 ; sprites past the last ones: join the update that waits
    ld a,(VM_HALTED)
    or a
    jr z,.taken                 ; BREAK leaves the wait
.free:
    ld a,(SPR_FIRST)
    ld hl,SPR_ROWS
    add a,(hl)
    ld (MOT_SPRTOP),a           ; it only rises while statements join, so a loop always comes to one that waits
    ld a,c
    ld (SPR_CTL),a
    and 5
    ld c,a
    SPSEL CR_MOTCTL
    ld a,c
    out (CH_DAT),a
    ld a,(SPR_FIRST)
    ld (SPR_NUM),a
    call SPR_REWIND
.row:
    call SPR_ROWMAP
    ld a,(SPR_MOVES)
    or a
    jr z,.place
    ld bc,(SPR_XMAX)
    call SPR_AXIS               ; DE = the new x; HL = past dx
    ld (SPR_OUT),de
    ld bc,-10
    add hl,bc                   ; -> y
    ld bc,(SPR_YMAX)
    call SPR_AXIS
    ld (SPR_OUT+2),de
    jr .send
.place:
    call SPR_GET
    ld (SPR_OUT),de
    call SPR_GET
    ld (SPR_OUT+2),de
.send:
    SPSEL CR_SPRSEL
    ld a,(SPR_NUM)
    out (CH_DAT),a
    SPSEL CR_SPRDAT
    ld hl,SPR_OUT
    ld b,4
.byte:
    ld a,(hl)
    out (CH_DAT),a              ; x, y: the record's first four bytes; shape and flags stay
    inc hl
    djnz .byte
    ld hl,SPR_NUM
    inc (hl)
    call SPR_NEXT
    jr nz,.row
    ld a,(SPR_CTL)
    and 5                       ; the layer and "with flip" as they were
    or 2                        ; go
    ld c,a
    SPSEL CR_MOTCTL
    ld a,c
    out (CH_DAT),a
    or a
    ret
SPR_E10:
    ld a,10
    scf
    ret
SPR_E14:
    ld a,14
    scf
    ret

; SPR_REWIND: the row cursor at row 0. SPR_NEXT: at the next row; Z = that was the last.
SPR_REWIND:
    ld hl,(SPR_DATA)
    ld (SPR_ROW),hl
    ld a,(SPR_DATA+2)
    ld (SPR_ROW+2),a
    ld a,(SPR_ROWS)
    ld (SPR_LEFT),a
    ret
SPR_NEXT:
    ld hl,(SPR_ROW)
    ld de,(SPR_STRIDE)
    add hl,de
    ld (SPR_ROW),hl
    ld a,(SPR_ROW+2)
    ld hl,SPR_STRIDE+2
    adc a,(hl)
    ld (SPR_ROW+2),a
    ld hl,SPR_LEFT
    dec (hl)
    ret

; SPR_ROWMAP: the current row shown, HL = its window address. SPR_MAP: the same for A:HL (bank 0's ARR_B_BANK: the pair holds the bank and the next, so a row's 20 B fit). Destroys AF, E.
SPR_ROWMAP:
    ld hl,(SPR_ROW)
    ld a,(SPR_ROW+2)
SPR_MAP:
    add a,a
    add a,a
    add a,a
    ld e,a
    ld a,h
    rlca
    rlca
    rlca
    and 7
    or e
    ld e,a
    ld a,h
    and $1F
    or $40
    ld h,a
    push hl
    call MAP_DATA
    pop hl
    ret

; SPR_AXIS: HL = a position's five bytes, its change two numbers on; BC = the high edge. Both are moved and written back. Out: DE = the new position, HL = just past the change.
SPR_AXIS:
    push hl
    call SPR_GET
    push de                     ; the position
    ld de,5
    add hl,de
    call SPR_GET                ; DE = the change
    pop hl                      ; HL = the position
    call SPR_BOUNCE
    ex (sp),hl                  ; HL = the address, the new position waits
    ld c,e
    ld b,d                      ; BC = the new change
    pop de
    push de
    call SPR_PUT
    ld de,5
    add hl,de
    ld e,c
    ld d,b
    call SPR_PUT
    pop de
    ret

; SPR_BOUNCE: HL = the position, DE = the change, BC = the high edge (the low one is 0) -> HL = the new position, DE = the new change. On an edge is not past it.
SPR_BOUNCE:
    or a
    adc hl,de
    jp pe,.over
    jp m,.low
    ld a,c
    sub l
    ld a,b
    sbc a,h
    ret nc                      ; 0 to the high edge
.high:
    ld h,b
    ld l,c
    bit 7,d
    ret nz                      ; already going back
    jr .turn
.over:
    jp m,.high                  ; past 32767 the sum reads as negative
.low:
    ld hl,0
    bit 7,d
    ret z
.turn:
    ld a,e
    cpl
    ld e,a
    ld a,d
    cpl
    ld d,a
    inc de
    ret

; SPR_GET: the number at HL (the 5-byte form) as a whole number -32768..32767 in DE, rounded floor(v+0.5); HL past it. Carry set = out of range. Keeps BC.
; A whole number is [0][sign][low][high][0 or 1: a whole FLOAT]; any other [exponent + 128][mantissa, its top bit the sign].
SPR_GET:
    ld a,(hl)
    or a
    jr nz,.fraction
    inc hl
    ld a,(hl)
    inc hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    inc hl
    xor d                       ; the sign and the high byte's top bit must agree
    jp m,SPR_BAD
    ret
.fraction:
    push bc
    sub 128                     ; the bits before the point
    jr c,.nought                ; under a half
    cp 17
    jr nc,.bad1                 ; 65536 or more
    ld b,a
    ld a,23
    sub b
    ld b,a                      ; B = how far the top 24 bits move down to leave the whole part and the half bit (7 to 23)
    inc hl
    ld c,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld e,(hl)
    inc hl
    ld a,(hl)
    inc hl
    push hl
    ld l,a                      ; L: not zero when anything is below the half bit
    ld h,c                      ; H: bit 7 the sign
    set 7,c
.bytes:
    ld a,b
    cp 8
    jr c,.bits
    sub 8
    ld b,a
    ld a,l
    or e
    ld l,a
    ld e,d
    ld d,c
    ld c,0
    jr .bytes
.bits:
    or a
    jr z,.half
.bit:
    srl c
    rr d
    rr e
    jr nc,.next
    set 0,l
.next:
    djnz .bit
.half:
    srl c
    rr d
    rr e                        ; DE = the whole part, carry = the half bit
    jr nc,.sized
    bit 7,h
    jr z,.up
    ld a,l                      ; negative: only more than a half goes away from nought
    or a
    jr z,.sized
.up:
    inc de
    ld a,d
    or e
    jr z,.bad2
.sized:
    bit 7,h
    jr nz,.negative
    bit 7,d
    jr nz,.bad2
.out:
    pop hl
    pop bc
    or a
    ret
.nought:
    ld bc,5
    add hl,bc
    ld de,0
    pop bc
    or a
    ret
.negative:
    ld a,d
    or e
    jr z,.out
    ld a,e
    cpl
    ld e,a
    ld a,d
    cpl
    ld d,a
    inc de
    bit 7,d
    jr nz,.out                  ; else under -32768
.bad2:
    pop hl
.bad1:
    pop bc
SPR_BAD:
    scf
    ret

; SPR_GETD: the same for dx and dy: -255..255.
SPR_GETD:
    call SPR_GET
    ret c
    ld a,d
    or a
    ret z
    inc a
    jr nz,SPR_BAD
    ld a,e
    or a
    ret nz
    jr SPR_BAD                  ; -256

; SPR_PUT: DE as a whole number into the five bytes at HL, HL past them. Keeps BC, DE.
SPR_PUT:
    ld (hl),0
    inc hl
    ld a,d
    add a,a
    sbc a,a
    ld (hl),a
    inc hl
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    ld (hl),0
    inc hl
    ret
