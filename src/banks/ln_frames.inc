; LeapNext P12.5b (docs/parts/P12.5b.md 3): bank 0's opcode 125: a string parameter or local of a PROC, a DEF FN string parameter. The frame is [T_SAVE][kind][id lo][id h][saved locator 3][generation 2].
; The kind is the sub-code AND $17 (4 string, + 16 local). A block is never shared: a parameter is bound to a copy, so the frame's restore frees the variable's present block and puts the saved locator back.
; After CLEAR (another generation) the saved block is gone: the variable is left empty.

; W_SAVEOP: the sub-code at VM_IP: 0 UNBIND, 1 COPY, 4 and up BIND [lo][h]
W_SAVEOP:
    ld hl,(VM_IP)
    ld a,(hl)
    inc hl
    ld (VM_IP),hl
    or a
    jr z,W_UNBIND
    dec a
    jr z,W_SCOPY
    inc a
; BIND: A = the sub-code, HL = VM_IP at the id
    push af
    call W_FETCH                ; W_ID
    pop af
    ld b,a
    bit 4,a
    jr nz,.frame                ; a local: nothing on the stack
    push bc
    call VM_POP                 ; the argument: a string's index
    ld a,l
    WFAR STR_TO_TEMP            ; a temporary (the argument may be this very variable)
    pop bc
    ld c,a                      ; C = it
.frame:
    ld a,T_SAVE_LEN
    call W_ALLOC                ; HL = the frame; error 6 with nothing changed. Keeps BC
    push bc
    ld (hl),T_SAVE
    inc hl
    ld a,b
    and $17
    ld (hl),a
    inc hl
    ld de,(W_ID)
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    push hl
    call W_SLOC                 ; HL = the variable's locator
    pop de
    push hl
    ldi
    ldi
    ldi                         ; saved
    ld hl,(RAM_GEN)
    ex de,hl
    ld (hl),e
    inc hl
    ld (hl),d
    pop hl
    xor a                       ; the variable starts empty: no block is shared with the frame
    ld (hl),a
    inc hl
    ld (hl),a
    inc hl
    ld (hl),a
    pop bc
    bit 4,b
    jp nz,W_OK
    ld a,c
    jp W_STORE_S_A              ; the frame is complete: error 64 here is restored by the trap

; [125][1] COPY: the string on top goes into a temporary (a temporary stays itself)
W_SCOPY:
    call VM_POP
    ld a,l
    WFAR STR_TO_TEMP
    ld l,a
    ld h,0
    ld a,TAG_STR
    call VM_PUSH
    jp W_OK

; [125][0] UNBIND
W_UNBIND:
    ld c,T_SAVE
    call W_TOFRAME
    call W_SREST
    ld (WC_CSP),hl
    jp W_OK

; W_SREST: HL = a T_SAVE frame's kind byte -> the variable restored; HL = the frame's end. Destroys AF, BC, DE, W_ID. (Also W_TRAP's.)
W_SREST:
    inc hl                      ; the kind (strings only)
    ld c,(hl)
    inc hl
    ld b,(hl)
    inc hl
    ld (W_ID),bc
    push hl                     ; the saved locator
    call W_SLOC                 ; HL = the variable's
    push hl
    call W_SFREE                ; its present block goes (always of the present generation: CLEAR zeroes the tables)
    pop de
    pop hl
    push hl
    inc hl
    inc hl
    inc hl
    ld c,(hl)
    inc hl
    ld b,(hl)                   ; BC = the frame's generation
    inc hl
    ex (sp),hl                  ; HL = the saved locator, (SP) = the frame's end
    ld a,(RAM_GEN)
    cp c
    jr nz,.gone
    ld a,(RAM_GEN + 1)
    cp b
    jr nz,.gone
    ldi
    ldi
    ldi
    pop hl
    ret
.gone:
    xor a
    ld (de),a
    inc de
    ld (de),a
    inc de
    ld (de),a
    pop hl
    ret

; W_SFREE: HL = a locator: its block, if it has one, goes to its class's list. Destroys AF, BC, DE, HL.
W_SFREE:
    ld e,(hl)
    inc hl
    ld a,(hl)
    inc hl
    ld b,(hl)                   ; B = the logical bank
    ld c,a
    and $E0
    ret z                       ; class 0: no block
    rlca
    rlca
    rlca
    push af                     ; the class
    ld a,c
    and $1F
    ld d,a                      ; DE = the offset in the bank
    ld a,b
    rrca
    rrca
    rrca
    ld c,a
    and $E0
    or d
    ld d,a                      ; DE = the data address's low 16 bits (bank x 8192 + offset)
    ld a,c
    and $1F
    ld (HEAP_BLK+2),a
    ld (HEAP_BLK),de
    pop af
    jp B0_STR_FREE
