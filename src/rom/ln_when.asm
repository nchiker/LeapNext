; LeapNext P12.3 (docs/parts/P12.3.md): WHEN ERROR, the HOME side (chunk 1). The control stack frame is T_WHEN [4][handler lo][hi][bank]; bank 0 (banks/ln_when.inc) edits it.

; VM_CS_UNWIND's and VM_FIND_FOR's exit for a tag that is not T_FOR (A = the tag, HL = the frame): both step over a T_WHEN.
VM_CSU_OTHER:                   ; else: carry clear, A = the tag
    cp T_WHEN
    jr nz,.r
    ld de,T_WHEN_LEN
    add hl,de
    jp VM_CS_UNWIND.next
.r: or a
    ret
VM_FF_OTHER:                    ; else: NZ = not found
    cp T_WHEN
    ret nz
    ld de,T_WHEN_LEN
    add hl,de
    jp VM_FIND_FOR.l

; FOR's re-entry: HL = the loop's old frame, C = the variable (kept). With no WHEN run yet, everything above goes, as before.
FOR_DROP:
    ld de,VM_FOR_FRAME_LEN
    ld a,(WH_LIVE)
    or a
    jr nz,.w
    add hl,de
    ld (VM_CSP),hl
    ret
.w: push bc
    rst $30
    DB 0
    DW WHEN_E_FORDROP
    pop bc
    ret

; FOR_POP with something else than its frame on top: A = the tag
VM_FOR_POP_OTHER:
    cp T_WHEN
    jp nz,VM_ERR_CALL_STACK_UNDERFLOW
    rst $30
    DB 0
    DW WHEN_E_FORPOP
    jp (iy)

; VM_OP_EXT_W2's tail (A = opcode - 120, not 2): 3 = WHEN_ON, 4 = WHEN_OFF [handler lo][hi][bank]; all else is illegal.
VM_OP_EXT_W3:
    cp 5
    jp nc,VM_ERR_ILLEGAL_OPCODE
    rst $30
    DB 0
    DW WHEN_E_OP
    jp (iy)

; VM_PARAM_SAVE_PUSH's end: DE = the frame's end. A saved record that is not FLOAT has dead float bytes: the variable's id (lo, h = 0) goes into the first two, for the trap's unwind.
VM_PARAM_ID:
    ld hl,-8
    add hl,de                   ; -> the saved tag
    ld a,(hl)
    cp TAG_FLOAT
    ret z                       ; a FLOAT record holds its own id
    inc hl
    inc hl
    inc hl                      ; -> the float bytes
    ld a,(VM_PARAM_BIND_INDEX_TMP)
    ld (hl),a
    inc hl
    ld (hl),0
    ret
