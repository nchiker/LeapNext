; LeapNext P12.3 (docs/parts/P12.3.md): WHEN ERROR, the HOME side (chunk 1). The control stack frame is T_WHEN [4][handler lo][hi][bank]; bank 0 (banks/ln_when.inc) edits it.

; The error trap, called by VM_ERR_COMMON after the R6 steps (FS_UNWIND, CHIP_ERR_RESET). Returns when the error is not to be caught (no WHEN_ON ran, BREAK); else the SP goes back
; to VM_RUN's first, and either a handler is found (the run resumes there) or today's path goes on at VM_ERR_STOP. VM_HALTED is never written.
WHEN_TRAP:
    ld a,(WH_LIVE)
    or a
    ret z
    ld a,(VM_ERROR_CODE)
    cp 66                       ; BREAK is not caught
    ret z
    ld a,(VM_HALTED)
    or a
    ret nz
    ld sp,(VM_RUN_SP)           ; a HOME raiser arrives on a deep stack
    xor a
    ld (WH_LIVE),a              ; no re-entry while unwinding
    rst $30
    DB BANK_COMPILE
    DW B3_E_ERRLINE             ; carry clear: HL = the failing line's index (reads VM_ERROR_CODE, VM_IP, WIN_CODE: all still the error's)
    jr c,.noline
    inc hl
    jr .line
.noline:
    ld hl,0
.line:
    push hl
    rst $30
    DB 0
    DW WHEN_E_TRAP              ; search, then unwind: HL = the handler, A = its bank
    jp c,VM_ERR_STOP            ; no handler: today's path (it reloads SP)
    push af
    push hl
    ld a,8                      ; the keep exit: DMA STOP, $08 back, the sound untouched (P12.9)
    rst $30
    DB 5
    DW B5_E_HW
    call MAP_POOL               ; after the unwind: a refill leaves its block in slot 3
    pop hl
    ld (VM_IP),hl
    pop af
    call VM_FAR_C               ; WIN_CODE and slot 4: the handler's bank
    ld hl,VM_STACK_TOP
    ld (VM_SP),hl
    xor a
    ld (WIDE_H),a
    pop hl
    call VM_PUSH_INT            ; the line, then the code on top: the handler stores c, then n
    ld a,(VM_ERROR_CODE)
    ld l,a
    ld h,0
    call VM_PUSH_INT
    ld a,1
    ld (WH_LIVE),a
    di
    ld a,(VM_HALTED)            ; a BREAK since the test above keeps its code and stops at VM_RUN
    or a
    jr nz,.brk
    ld (VM_ERROR_CODE),a
.brk:
    ei
    jp VM_RUN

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

; FOR_POP's read of the top: HL = VM_CSP. An empty stack is the underflow here: the byte at RT_BOT is a variable's record, and a FLOAT record's first byte reads as T_FOR. Destroys F, DE.
FOR_POP_TOP:
    ld hl,(VM_CSP)
    ld de,(RT_BOT)
    or a
    sbc hl,de
    add hl,de
    ret nz
    jp VM_ERR_CALL_STACK_UNDERFLOW

; FOR_POP with something else than its frame on top: A = the tag
VM_FOR_POP_OTHER:
    cp T_WHEN
    jp nz,VM_ERR_CALL_STACK_UNDERFLOW
    rst $30
    DB 0
    DW WHEN_E_FORPOP
    jp (iy)

; VM_OP_EXT_W2's tail (A = opcode - 120, not 2): 3 = WHEN_ON, 4 = WHEN_OFF [handler lo][hi][bank], 5 = opcode 125 (P12.5b), 6 = PLAY, 7 = COPY from a picture; all else is illegal.
VM_OP_EXT_W3:
    cp 6
    jp z,OP_PLAY                        ; P12.4: 126, before the bank-0 call
    jp nc,OP_COPY_PIC                   ; night fix H
    rst $30
    DB 0
    DW WHEN_E_OP
    jp (iy)
; COPY x0,y0,x1,y1 TO tx,ty,picture (opcode 127): the seventh value lies in S5_A0 + 12; bank 5 reads it when the opcode behind VM_IP is this one.
OP_COPY_PIC:
    cp 8
    jp z,OP_WINDOW                      ; P12.7: 128
    cp 9
    jp z,OP_FONT                        ; 129
    cp 7
    jp nz,VM_ERR_ILLEGAL_OPCODE
    ld b,7
    jp OP_COPY_BOX.go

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
