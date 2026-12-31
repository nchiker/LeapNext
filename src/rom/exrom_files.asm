; LeapNext P2.5: the typed file commands SAVE / LOAD / VERIFY "name" [CODE ...] (docs/parts/P2.5.md "The shell side").
; Entered by a jp from V2_DISPATCH's .not_new (a typed line that is not RUN, LIST or NEW). Out: NC = handled (not stored); carry = not a command (stored).
; Included last in v2_exrom.asm so that no earlier EXROM address moves. Retired with the shell at P4.4 [PLAN 1.2].
V2_FILE_CMD:
    ld c,0                               ; C = the word: 0 SAVE, 1 LOAD, 2 VERIFY (V2_MATCH_PREFIX keeps C)
    ld de,V2_FILE_KW_SAVE
    call V2_FILE_TRY
    jr nc,.word
    inc c
    ld de,V2_FILE_KW_LOAD
    call V2_FILE_TRY
    jr nc,.word
    inc c
    ld de,V2_FILE_KW_VERIFY
    call V2_FILE_TRY
    IFDEF LN_APP
    jp c,V2_FILE_PLAIN                   ; no editor in the app build: MENU is not there (its BREAK on the list is, bank 7)
    ELSE
    jp c,V2_MENU_CMD
    ENDIF
.word:
    call V2_SKIP_SP                      ; A = the first character after the word and its spaces
    or a
    jr z,.bare
    cp '"'
    jp nz,V2_FILE_PLAIN                  ; `save = 1`, `LOAD(3)`: stored as text, as before
    ld a,c
    cp 2
    jr nc,.cmd
    push hl
    call V2_FILE_ISPIC                   ; P8.2: SAVE "x" PICTURE / LOAD "x" PICTURE are program lines (compiled), not commands; `:SAVE "x" PICTURE` runs at once
    pop hl
    jp z,V2_FILE_PLAIN
.cmd:
    call V2_HIST_REC                     ; P4.7b (keeps C)
    xor a
    ld (VM_HALTED),a                     ; an immediate statement clears the BREAK flag and the error code once (P2.4 "Immediate versus run mode")
    ld (VM_ERROR_CODE),a
    ld a,c
    rst $30
    DB 6
    DW FS_E_FILE
    push af
    ld a,(FS_TOUCH)
    dec a
    jr z,.refresh                        ; 1: the stored program was replaced (or emptied by a failed LOAD)
    dec a
    call z,V2_CLEAR_ARRAYS               ; 2: LOAD ... ARRAY released the run arrays (P5.3): the session ends
    jr .touched
.refresh:
    call V2_FILE_REFRESH
.touched:
    pop af
.msg:
    rst $30                              ; P6.6b S0: the text is bank 2's (FMSG_X): HL = V2_STATUS_BUF; carry = a run-time code
    DB BANK_SRC
    DW FMSG_ADDR
    call c,V2_RUNTIME_MSG                ; 66 BREAK; 21-31 "RUNTIME ERROR n" (the texts belong to P3.1/P8.1)
    jr .show
.bare:
    call V2_HIST_REC
    ld a,14                              ; the bare word: SYNTAX ERROR
    scf
    jr .msg
.show:
    call V2_SHOW_MESSAGE
    or a
    ret

; Z = the typed line ends with PICTURE (any case, trailing spaces ignored). Keeps C.
V2_FILE_ISPIC:
    ld hl,EDIT_LINE_BUF
.e: ld a,(hl)
    or a
    jr z,.back
    inc hl
    jr .e
.back:
    dec hl
    ld a,(hl)
    cp ' '
    jr z,.back
    ld de,V2_FILE_KW_PICT + 6
    ld b,7
.c: ld a,(de)
    xor (hl)
    and $DF
    ret nz
    dec hl
    dec de
    djnz .c
    ret
V2_FILE_KW_PICT: DB "PICTURE",0

V2_FILE_TRY:
    ld hl,EDIT_LINE_BUF
    jp V2_MATCH_PREFIX

V2_FILE_REFRESH:
    call V2_CLEAR_ARRAYS                 ; the pool ceiling, the symbol table and the variable session end with the old program
    call V2_RESET_EDIT
    ld de,(SRC_LINES)            ; P6.1: the cursor on the append line after a LOAD
    ld (CUR_EDIT_INDEX),de
    ret

; the old tail of V2_DISPATCH: a line starting with ':' is an immediate statement; any other line is stored
V2_FILE_PLAIN:
    ld a,(EDIT_LINE_BUF)
    cp ':'
    jp nz,V2_DISPATCH.unknown            ; (Leap's label, kept: carry set = not a command)
    call V2_REC_IMM
    or a
    ret

    IFNDEF LN_APP
; MENU (docs/parts/menu.md): a typed line that is the one word goes back to the board's boot menu. Not a token: `menu = 1` is stored as before, and a program
; cannot do it. Without the menu nothing is changed.
V2_MENU_CMD:
    ld hl,EDIT_LINE_BUF
    ld de,V2_MENU_KW
    call V2_MATCH_EXACT
    jp c,V2_FILE_PLAIN
    call V2_HIST_REC
    ld a,11
    rst $30
    DB 5
    DW B5_E_HW
    jr c,.none
    xor a
    ld (VM_HALTED),a                     ; a BREAK flag left over would cut a CLOSE short
    ld (VM_ERROR_CODE),a
    rst $30
    DB 6
    DW FS_E_RESET                        ; user files flushed and closed, links aborted
    ld a,12
    rst $30
    DB 5
    DW B5_E_HW                           ; does not return
.none:
    ld hl,V2_MENU_MSG
    call V2_SHOW_MESSAGE
    or a
    ret
V2_MENU_KW: DB "MENU",0
V2_MENU_MSG: DB "HOLD S1 FOR MENU",0
    ASSERT $ - V2_MENU_MSG <= 20
    ENDIF

V2_FILE_KW_SAVE: DB "SAVE",0
V2_FILE_KW_LOAD: DB "LOAD",0
V2_FILE_KW_VERIFY: DB "VERIFY",0
; P6.6b S0: the message texts are in bank 2 (banks/ln_fmsg.inc)
