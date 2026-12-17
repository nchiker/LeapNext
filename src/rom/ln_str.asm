; ============================================================================
; rom/ln_str.asm -- LeapNext P5.4 (docs/parts/P5.4.md): strings. HOME chunk 1's half of the string heap: a string variable is a 3-byte locator in the run tables
; (offset low; class << 5 | offset high; the logical bank). Class 0 = no block (the empty string, read at STR_EMPTY); 1-5 = a 16, 32, 64, 128 or 256 B block in the data space
; (content up to 15, 31, 63, 127, 255). A temporary is RAM_STRTMP + 256 x its number (VM_STR_ADDR, slot 0). Bank 0 (banks/ln_heap.inc) allocates, frees and searches.
; Runs in the VM's context. A record pointer is good until the next map (PLAN 1.8 R4): the table in P5.4.md 1.4 lists every consumer.
; ============================================================================

; STR_LOCP: A = a variable's index -> HL = its locator. Keeps A and BC; destroys DE.
STR_LOCP:
    ld e,a
    ld d,0
    ld l,a
    ld h,d
    add hl,hl
    add hl,de
    ld de,(RT_STRTAB_PTR)
    add hl,de
    ret

; STR_LOC: A = a variable's index -> carry clear: E = its block's bank (the map's entry, the engine idle), HL = the block's offset in it (0-$1FFF); carry set: HL = STR_EMPTY (no block).
; Keeps BC; destroys AF, DE.
STR_LOC:
    call STR_LOCP
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld l,(hl)                   ; L = the logical bank
    ld a,d
    and $E0
    jr z,.empty
    ld a,d
    and $1F
    ld d,a                      ; DE = the offset
    ld h,HIGH RAM_MAP
    push de
    ld e,(hl)                   ; E = the bank
    call CHIP_IDLE
    pop hl
    or a
    ret
.empty:
    ld hl,STR_EMPTY
    scf
    ret

; STR_VAR: VM_STR_ADDR's variable path. A = a variable's index -> HL = its record, slot 2 showing its bank. Keeps A and BC; destroys DE, F.
STR_VAR:
    push af
    ld l,a
    ld h,0
    ld e,l
    ld d,h
    add hl,hl
    add hl,de
    ld de,(RT_STRTAB_PTR)
    add hl,de                   ; HL = the locator
.l:                      ; P6.2b: (alias STR_VAR_L) STR_VAR_W (rom/exrom_v2_vm_core.asm) enters here with HL = a locator and AF pushed
    ld e,(hl)
    inc hl
    ld a,(hl)
    cp $20
    jr c,.empty                 ; class 0
    and $1F
    or $40
    ld d,a                      ; DE = the window address
    inc hl
    ld l,(hl)
    ld h,HIGH RAM_MAP
    ld a,(hl)                   ; A = the bank
    ld hl,WIN_SH
    cp (hl)
    jr nz,.miss                 ; a hit writes nothing and needs no poll (P5.2 note R5/R8; ARR_MAPPED)
    ex de,hl
    pop af
    ret
.miss:
    push de
    ld e,a
    call CHIP_IDLE
    call MAP_S2
    pop hl
    pop af
    ret
.empty:
    ld hl,STR_EMPTY
STR_RET:
    pop af
    ret

; VM_STR_ADDR_B: the same, for a second string at once: a variable's bank is shown in slot 3 only ($6000 + the offset), slot 2 stays. A temporary needs no map. Keeps A and BC; destroys DE, F.
VM_STR_ADDR_B:
    ld hl,RT_STR_COUNT
    cp (hl)
    jp nc,VM_STR_ADDR
    push af
    call STR_LOC
    jr c,STR_RET
    ld a,h
    or $60
    ld h,a
    call MAP_S3
    jr STR_RET

; STR_TO_TEMP: A = a string's index -> A = a temporary's index, HL = its record. A variable's value is copied to a free temporary (nothing is left mapped that matters: a
; temporary is in slot 7); a temporary is itself. For PRINT, and for the element store (which maps the array after it). Destroys BC, DE.
STR_TO_TEMP:
    ld hl,RT_STR_COUNT
    cp (hl)
    jp nc,VM_STR_ADDR
    call VM_STR_ADDR            ; HL = the variable's record (slot 2)
    push hl
    call VM_STR_ALLOC_TEMP      ; HL = a free temporary's record, A = its index
    ex de,hl
    pop hl
    push de
    push af
    ld c,(hl)
    ld b,0
    inc bc
    ldir
    pop af
    pop hl
    ret

; STR_STORE: A = the target variable, B = the source (a variable's index or a temporary's). The target keeps its block when the value fits it, else bank 0 gives it a bigger one first
; (error 64 if there is none: the old value stays). Copies the length byte and the content. Destroys AF, BC, DE, HL.
STR_STORE:
    ld (VM_STR_TARGET_TMP),a
    ld a,b
    ld (VM_STR_CONCAT_B_TMP),a
    call VM_STR_ADDR            ; HL = the source record
    ld c,(hl)                   ; C = its length
    ld a,(VM_STR_TARGET_TMP)
    call STR_LOCP               ; HL = the target's locator
    inc hl
    ld a,(hl)
    dec hl
    and $E0
    jr z,.none
    rlca
    rlca
    rlca
    ld b,a                      ; B = the class (1-5)
    ld a,c
    rrca
    rrca
    rrca
    and $1F                     ; length / 8: it fits a block of class k when that is under 2^k
.sh:
    srl a
    djnz .sh
    jr z,.copy
.grow:
    ld a,c
    rst $30
    DB 0
    DW STR_E_GROW               ; HL = the locator, A = the length; carry = no block
    jp c,VM_ERR_ARRAY_SPACE
.copy:
    ld a,(VM_STR_TARGET_TMP)
    call VM_STR_ADDR            ; HL = the target record (slot 2)
    push hl
    ld a,(VM_STR_CONCAT_B_TMP)
    call VM_STR_ADDR_B          ; HL = the source record (slot 3)
    pop de
    ld c,(hl)
    ld b,0
    inc bc
    ldir
    ret
.none:
    ld a,c
    or a
    ret z                       ; "" into a variable with no block: it stays empty
    jr .grow

; STRARR_STORE_V: OP_STRARR_STORE's body. The value is a temporary before the element is mapped (a variable's block would take the element's window).
STRARR_STORE_V:
    rst $10                     ; QUAL (Q-02): the value is a string index (TAG_STR for a temp)
    ld a,l
    call STR_TO_TEMP
    ld (VM_STRARR_VALUE_IDX_TMP),a
    rst $10
    or a
    jp nz,VM_ERR_ARRAY_TYPE
    ex de,hl
    ARR_OPERAND
    call ARR_SELEM
    push hl
    ld a,(VM_STRARR_VALUE_IDX_TMP)
    call VM_STR_ADDR            ; HL -> the source record (a temporary: nothing is mapped)
    ld c,(hl)
    inc hl
    ld a,(VM_STRARR_WIDTH_TMP)
    dec a                       ; the most content bytes
    cp c
    jr nc,.len_ok
    ld c,a                      ; cut to the element's width
.len_ok:
    pop de
    ld a,c
    ld (de),a
    inc de
    or a
    jr z,.done
    ld b,0
    ldir
.done:
    jp (iy)

; INPUT_STR_DONE: ENTER in INPUT a$: the typed temporary gets its length, then the variable is stored (error 64 keeps the old value).
INPUT_STR_DONE:
    ld hl,(VM_INPUT_STR_PTR)    ; one past the last typed byte: its high byte is the temporary's page
    ld a,(VM_INPUT_COUNT)
    ld c,a
    ld a,l
    sub c
    ld l,a
    jr nc,.nb
    dec h
.nb:
    dec hl                      ; HL -> the record's length byte (the record is page-aligned: L = 0)
    ld a,(RT_STR_COUNT)
    ld b,a
    ld a,h
    sub HIGH RAM_STRTMP
    add a,b
    ld b,a                      ; B = the temporary's index
    ld (hl),c
    ld a,(VM_INPUT_TARGET_TMP)
    call VM_INPUT_STORE_S       ; P6.2b: a wide target (WIDE_H) is bank 0's store
    jp OP_INPUT_STR.end

; INSTR(a$, b$) (fn_index 33): the position (from 1) of the first b$ in a$, 0 if there is none, 1 for an empty b$.
BUILTIN_FN_INSTR:
    rst $10                     ; HL = the needle's index
    push hl
    rst $10                     ; HL = the haystack's index
    ld a,l
    call VM_STR_ADDR            ; HL = the haystack record (slot 2)
    pop de                      ; E = the needle's index
    push hl
    ld a,e
    call VM_STR_ADDR_B          ; HL = the needle record (slot 3)
    ex de,hl
    pop hl
    rst $30
    DB 0
    DW STR_E_INSTR              ; HL = haystack, DE = needle -> HL = the position
    jp VM_PUSH_INT
