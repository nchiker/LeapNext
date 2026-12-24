; LeapNext P12.5b (docs/parts/P12.5b.md 3): bank 0's opcode 125: a string or array parameter or local of a PROC, a DEF FN string or array parameter. The frame is [T_SAVE][kind][id lo][id h][saved locator 3][generation 2].
; The kind is the sub-code AND $17 (4 string, 6 number array, 7 string array, + 16 local). A string's block is never shared: a parameter is bound to a copy, so the frame's restore frees the variable's present block
; and puts the saved locator back. An array parameter is the caller's array under another name: its locator is written, and put back. An array local starts not DIM'd; its block is released when the frame goes. After CLEAR (another generation) a saved block is gone: a string is left empty,
; an array not DIM'd (a saved locator in the Array Store still goes back).

; W_SAVEOP: the sub-code at VM_IP: 0 UNBIND, 1 COPY, 2 / 3 PUSH REF [lo][h] of a number / string array, 4 and up BIND [lo][h], $80 MOVE s(,) [, n] (P12.8b, 2 bytes)
W_SAVEOP:
    ld hl,(VM_IP)
    ld a,(hl)
    inc hl
    ld (VM_IP),hl
    or a
    jp m,W_SPRS                 ; before W_FETCH could read it as a string BIND
    jp z,W_UNBIND
    dec a
    jp z,W_SCOPY
    inc a
    push af
    call W_FETCH                ; W_ID
    pop af
    ld b,a                      ; B = the sub-code
    cp 4
    jp c,W_PUSHREF
    and 2                       ; kinds 6 and 7
    jr nz,W_ABIND
; a string: BIND
    bit 4,b
    jr nz,.new                  ; a local: nothing on the stack
    push bc
    call VM_POP                 ; the argument: a string's index
    ld a,l
    WFAR STR_TO_TEMP            ; a temporary (the argument may be this very variable)
    pop bc
    ld c,a                      ; C = it
.new:
    xor a                       ; the variable starts empty: no block is shared with the frame
    ld h,a
    ld l,a
    push af
    push hl
; W_FRAME: B = the sub-code, on the stack the variable's new locator ([low word], then bits 16-23 in AF): the frame, the old locator saved, the new one written
W_FRAME:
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
    ld a,b
    call W_VLOC                 ; HL = the variable's locator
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
    pop hl                      ; the variable's locator
    pop bc
    pop de                      ; the new low word
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    pop af
    ld (hl),a
    bit 1,b
    jr nz,.array
    bit 4,b
    jp nz,W_OK
    ld a,c
    jp W_STORE_S_A              ; the frame is complete: error 64 here is restored by the trap
.array:
    call ARR_B_UNCACHE
    jp W_OK

; an array parameter: the pushed locator (tag $80 + bits 16-23) becomes the name's. Error 7: not a reference (a GOTO between PROCs); 10: not DIM'd; 65: another number of dimensions
W_ABIND:
    bit 4,b
    jp nz,W_SAVEOP.new          ; a local: not DIM'd (locator 0), nothing on the stack
    push bc
    call VM_POP                 ; A = the tag, HL = bits 0-15
    pop bc
    add a,a                     ; carry = bit 7
    ld e,7
    jr nc,.err
    srl a
    ld e,a
    or h
    or l
    ld a,e
    ld e,10
    jr z,.err
    push af                     ; the new locator, for W_FRAME
    push hl
    push bc
    call ARR_B_SHOW             ; HL = the descriptor
    pop bc
    ld a,b
    rrca                        ; dimensions - 1: bits 5-6 of the sub-code -> bits 4-5, as the descriptor's
    xor (hl)
    and $30
    jr z,W_FRAME
    ld e,65
.err:
    ld a,e
    jp GATE_ERR

; [125][2 / 3] PUSH REF: the array's locator as one operand entry, tag $80 + bits 16-23 (no other tag has bit 7), value bits 0-15
W_PUSHREF:
    ld a,b
    call W_VLOC
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld a,(hl)
    or $80
    ex de,hl
    call VM_PUSH
    jp W_OK

; W_VLOC: A = a sub-code or frame kind, W_ID = the id -> HL = the variable's locator. Destroys AF, BC, DE.
W_VLOC:
    and 3                       ; 4 a string variable (0), 6 a number array (2), 7 a string array (3): ARR_B_LOCATOR's kinds
    jp z,W_SLOC
    ld bc,(W_ID)
    ld e,a
    ld a,b
    ld (ARR_IDH),a
    ld b,e
    call ARR_B_LOCATOR
    xor a
    ld (ARR_IDH),a
    ret

; [125][$80] MOVE s(,) [, n] (P12.8b): n on top, under it the array's reference. n is cut as MOVE's (65,536 or more: error 15). Bank 1 does the work (banks/ln_sprs.inc).
W_SPRS:
    WFAR VM_POP_ADDR            ; HL = n
    push hl
    call VM_POP                 ; the reference: HL = bits 0-15, A = $80 + bits 16-23
    and $7F
    pop de                      ; DE = n
    call FARCALL
    DB 1
    DW B1_E_SPRS
    jp c,GATE_ERR               ; A = 10 or 14, nothing written
    jp W_OK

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
    ld a,(hl)                   ; the kind
    inc hl
    ld c,(hl)
    inc hl
    ld b,(hl)
    inc hl
    ld (W_ID),bc
    push hl                     ; the saved locator
    ld b,a
    push bc
    call W_VLOC                 ; HL = the variable's
    pop bc                      ; B = the kind
    push hl
    bit 1,b
    jr nz,.old
    push bc
    call W_SFREE                ; a string's present block goes (always of the present generation: CLEAR zeroes the tables)
    pop bc
.old:
    pop de                      ; DE = the variable's locator
    pop hl                      ; HL = the saved one
    push hl
    inc hl
    inc hl
    inc hl
    ld a,(RAM_GEN)
    sub (hl)
    inc hl
    ld c,a
    ld a,(RAM_GEN + 1)
    sub (hl)
    inc hl
    or c                        ; Z = the generation it was saved in
    ex (sp),hl                  ; HL = the saved locator, (SP) = the frame's end
    jr nz,.other
    bit 1,b
    jr z,.copy
    bit 4,b
    jr z,.copy
    push bc                     ; a local array: its present block goes back
    push de
    push hl
    ex de,hl
    call ARR_B_RELEASE
    pop hl
    pop de
    pop bc
    jr .copy
.other:
    bit 1,b
    jr z,.gone
    push de                     ; an array after CLEAR: a saved locator in the Array Store is still good
    push hl
    inc hl
    ld e,(hl)
    inc hl
    ld a,(hl)
    ld h,e                      ; A:H = the data address's high bytes
    call ARR_B_BANK             ; E = its logical bank
    ld a,(MGR_ST_N)
    ld d,a
    ld a,e
    cp d                        ; carry = a bank of the store
    pop hl
    pop de
    jr c,.copy
.gone:
    xor a
    ld (de),a
    inc de
    ld (de),a
    inc de
    ld (de),a
    jr .end
.copy:
    push bc
    ldi
    ldi
    ldi
    pop bc
.end:
    bit 1,b
    call nz,ARR_B_UNCACHE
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
