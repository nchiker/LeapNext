; The app build's command bank 7 (docs/parts/APP.md): the list, the loader, the end and error handling. Not in src/banks/: every .asm there is a
; bank of the ordinary set. HOME's names come from build/v2_app.inc, generated from the app HOME's symbols.
    DEVICE NOSLOT64K
    INCLUDE "build/v2_app.inc"
    INCLUDE "include/keys.inc"
    INCLUDE "include/ln_text.inc"            ; UNDO_REC, the bank 4 and 5 entries, the text mode cells
    INCLUDE "include/ln_fs.inc"              ; FS_E_RESET, FS_E_WORD, FW_O_*
    INCLUDE "include/ln_arrf.inc"            ; ARR_E_NEW
    INCLUDE "include/ln_srcapi.inc"          ; BANK_SRC, SRC_E_FREE
    INCLUDE "include/ln_compile.inc"         ; BANK_COMPILE, B3_E_ERRLINE

FSE_OPEN    EQU $2010                        ; bank 6's entry table (banks/bank6-storage.asm)
FSE_DISCARD EQU $2016
FSE_READ    EQU $2019
FH          EQU 3                            ; the handle the loader reads through, statement-owned
VOL_C_OWNED EQU $80

; kept over a load: 16 B of the editor's undo record, which nothing else uses here
APP_NAME    EQU UNDO_REC                     ; 13: "XXXXXXXX.APP",0 (0 first = none chosen)
APP_LIST    EQU UNDO_REC + 13                ; 1: not 0 = show the list, do not run by itself
APP_SEL     EQU UNDO_REC + 14                ; 1: the list cursor

; RAM outside the cells: names (while listing) or the staged cells (while loading) from the run tables' floor, then the scratch
NAMES       EQU $A320
NAME_LEN    EQU 13
MAX_NAMES   EQU 200
STAGE       EQU $A320
CELLS       EQU $E000
CELLLEN     EQU $1800
SCRATCH     EQU STAGE + CELLLEN              ; $BB20
HDR         EQU SCRATCH                      ; 20
HDR_LEN     EQU 20
FSIZE       EQU SCRATCH + 20                 ; 4
CK          EQU SCRATCH + 24                 ; 2: the running sums
CKF         EQU SCRATCH + 26                 ; 2: the file's
BNUM        EQU SCRATCH + 28
LEFT        EQU SCRATCH + 29
COUNT       EQU SCRATCH + 30
MORE        EQU SCRATCH + 31
FIRST       EQU SCRATCH + 32                 ; 2: the directory entry the page starts at
DRVERR      EQU SCRATCH + 34                 ; 1: the storage driver's code of a failed open or read
LINEBUF     EQU SCRATCH + 40                 ; 32
    ASSERT NAMES + MAX_NAMES * NAME_LEN <= SCRATCH
WINDOW2     EQU $4000                        ; slot 2: the code bank being filled

    ORG $2000
    ASSERT BANK_NUMBER == 7
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO
    DS $2010 - $, $FF
    JP APP_INIT                              ; APP_E_INIT $2010
    JP APP_LOAD                              ; APP_E_LOAD $2013
    JP APP_END                               ; APP_E_END  $2016
    ASSERT APP_E_INIT == $2010 && APP_E_LOAD == $2013 && APP_E_END == $2016
    DS $2020 - $, $FF
; The build identity of the app set (8 B): tools/build.mjs writes it here after hashing the set with this field zero.
APP_ID:
    DS 8, 0

; ---------------------------------------------------------------------------- cold start
APP_INIT:
    ld hl,UNDO_REC
    ld b,16
    xor a
.z: ld (hl),a
    inc hl
    djnz .z
    call FARCALL                             ; NEW's frees: every source block, the Array Store
    DB BANK_SRC
    DW SRC_E_FREE
    call FARCALL
    DB 0
    DW ARR_E_NEW
    ret

; ---------------------------------------------------------------------------- small pieces
CLEAN_FLAGS:                                 ; halt, error and BREAK leave these set; FS_READ then fails with 66
    xor a
    ld (VM_HALTED),a
    ld (VM_ERROR_CODE),a
    ret

; Before a load and a list: the files and links closed, both sound chips silent, DMA stopped, font off, the speed at the ceiling, the sprite shapes empty.
CLEANUP:
    call CLEAN_FLAGS
    call FARCALL
    DB 6
    DW FS_E_RESET
    ld a,2
    call FARCALL
    DB 5
    DW B5_E_HW
    ld a,5
    call FARCALL
    DB 5
    DW B5_E_HW
    ret

CLEARSCR:                                    ; mode 2, 32 x 24, cleared
    call FARCALL
    DB 4
    DW B4_E_ED_LEAVE
    ret

; PRINT: HL = text (NUL), B = row, C = col, A = attribute.
PRINT:
    ld d,0
    jp GFX_PRINT_STRING_ATTR

; WAITKEY: only a key pressed from now on counts. -> A.
WAITKEY:
    xor a
    ld (KBD_REPEAT),a                        ; first: a key held now does not repeat
    ld (KBD_KEYHIT),a
    jp IO_READ_KEY

; ---------------------------------------------------------------------------- load: returns when a program is loaded
APP_LOAD:
    call CLEANUP
    ld a,(APP_LIST)
    or a
    jp nz,DIRLOOP
    ld a,(APP_NAME)
    or a
    jr nz,DOLOAD
DIRLOOP:
    call CLEAN_FLAGS
    call SCAN
    jr nc,.got
    cp 66
    jp z,DIRLOOP                             ; BREAK: nothing
    call CARD_ERROR
    jp DIRLOOP
.got:
    ld a,(COUNT)
    or a
    jr nz,.some
    call CLEARSCR
    ld hl,MSG_NONE
    ld bc,$0A06
    ld a,TXT_ATTR_DEFAULT
    call PRINT
    call FOOTER
    call WAITKEY
    cp KEY_BREAK
    call z,APP_MENU
    jp DIRLOOP
.some:
    cp 1
    jr nz,.list
    ld a,(APP_LIST)
    or a
    jr nz,.list
    xor a
    ld (APP_SEL),a
    call CHOOSE
    jr DOLOAD
.list:
    call LIST
DOLOAD:
    call CLEAN_FLAGS
    call LOADFILE
    jr c,.bad
    xor a
    ld (APP_LIST),a
    ret
.bad:                                        ; A = 0 BREAK, else the reason
    push af
    ld a,1
    ld (APP_LIST),a
    call CHIP_IDLE
    call MAP_P2                              ; slot 2 shows the pool again
    ld c,FH
    call FARCALL
    DB 6
    DW FSE_DISCARD
    pop af
    or a
    jp z,DIRLOOP
    cp 5
    jr z,.card
    call BADFILE
    jp DIRLOOP
.card:                                       ; the driver refused the open or a read: the card, not the file
    ld a,(DRVERR)
    call CARD_ERROR
    jp DIRLOOP

; BADFILE: A = reason (1-4): the file's name, the reason, a key.
BADFILE:
    push af
    call CLEARSCR
    ld hl,APP_NAME
    ld bc,$0A00
    ld a,TXT_ATTR_DEFAULT
    call PRINT
    pop af
    dec a
    add a,a
    ld e,a
    ld d,0
    ld hl,REASONS
    add hl,de
    ld e,(hl)
    inc hl
    ld d,(hl)
    ex de,hl
    ld bc,$0B00
    ld a,TXT_ATTR_DEFAULT
    call PRINT
    jp WAITKEY

; CARD_ERROR: A = the driver's code.
CARD_ERROR:
    push af
    call CLEARSCR
    ld hl,MSG_CARD
    ld de,LINEBUF
    ld bc,MSG_CARD_LEN
    ldir
    pop af
    ld c,'0'                                 ; (not '0' - 1: $2F is the register pair's data port, which R3 refuses)
.t: sub 10
    jr c,.d
    inc c
    jr .t
.d: add a,10 + '0'
    ex de,hl
    ld (hl),c
    inc hl
    ld (hl),a
    inc hl
    ld (hl),0
    ld hl,LINEBUF
    ld bc,$0A00
    ld a,TXT_ATTR_DEFAULT
    call PRINT
    call FOOTER
    call WAITKEY
    cp KEY_BREAK
    ret nz
; falls into APP_MENU
; ---------------------------------------------------------------------------- the board's boot menu (docs/parts/menu.md)
; APP_MENU: files closed, sound off, to the menu; returns (nothing changed) where there is none.
APP_MENU:
    ld a,11
    call FARCALL
    DB 5
    DW B5_E_HW
    ret c
    call CLEAN_FLAGS
    call FARCALL
    DB 6
    DW FS_E_RESET
    ld a,12
    call FARCALL
    DB 5
    DW B5_E_HW                               ; does not return

; FOOTER: what BREAK (or the board) does, on row 22 of the list, the "no files" screen and CARD ERROR.
FOOTER:
    ld a,11
    call FARCALL
    DB 5
    DW B5_E_HW
    ld hl,MSG_BOARD
    ld bc,$1607
    jr nc,.print
    ld hl,MSG_HOLD
    ld c,3
.print:
    ld a,TXT_ATTR_DEFAULT
    jp PRINT
MSG_BOARD: DB "ESC: BOARD MENU",0
MSG_HOLD:  DB "Hold S1 2 seconds for menu",0

; ---------------------------------------------------------------------------- the directory of c:
; SCAN: the *.APP names to NAMES, COUNT of them. Carry, A = code: the card's error.
SCAN:
    xor a
    ld (COUNT),a
    ld h,a
    ld l,a
    ld (FIRST),hl
.page:
    ld de,(FIRST)
    ld b,0                                   ; volume c:
    ld a,FW_O_DIR
    call FARCALL
    DB 6
    DW FS_E_WORD
    ret c
    ld a,c
    ld (MORE),a
    ld a,b
    or a
    ret z
    ld hl,(FIRST)
    ld e,b
    ld d,0
    add hl,de
    ld (FIRST),hl
    ld hl,LN_CHUNK_BUF
.entry:
    push bc
    push hl
    call ADDNAME
    pop hl
    ld de,16
    add hl,de
    pop bc
    djnz .entry
    ld a,(MORE)
    or a                                     ; (carry clear)
    ret z
    jr .page

; ADDNAME: HL = a directory entry (12 name bytes, NUL padded). Kept when it ends ".APP".
ADDNAME:
    push hl
    ld b,0
.len:
    ld a,(hl)
    or a
    jr z,.end
    inc hl
    inc b
    ld a,b
    cp 12
    jr c,.len
.end:
    ld a,b
    cp 5
    jr c,.no
    dec hl
    ld de,SUFFIX + 3
    ld b,3
.sfx:
    ld a,(hl)
    and $DF                                  ; capitals
    ex de,hl
    cp (hl)
    ex de,hl
    jr nz,.no
    dec hl
    dec de
    djnz .sfx
    ld a,(hl)
    cp '.'
    jr nz,.no
    ld a,(COUNT)
    cp MAX_NAMES
    jr nc,.no
    call NAMEAT                              ; DE = its slot
    ld hl,COUNT
    inc (hl)
    pop hl
    ld bc,12
    ldir
    xor a
    ld (de),a
    ret
.no:
    pop hl
    ret

; NAMEAT: A = index -> DE = NAMES + 13 * A.
NAMEAT:
    ld l,a
    ld h,0
    ld e,l
    ld d,h
    add hl,hl
    add hl,de                                ; 3
    add hl,hl
    add hl,hl                                ; 12
    add hl,de                                ; 13
    ld de,NAMES
    add hl,de
    ex de,hl
    ret

; CHOOSE: the name at APP_SEL -> APP_NAME.
CHOOSE:
    ld a,(APP_SEL)
    call NAMEAT
    ex de,hl
    ld de,APP_NAME
    ld bc,NAME_LEN
    ldir
    ret

; ---------------------------------------------------------------------------- the list: 16 lines a page, up, down, ENTER
LIST:
    ld a,(COUNT)
    ld hl,APP_SEL
    cp (hl)
    jr z,.clip
    jr nc,.draw0
.clip:
    dec a
    ld (hl),a
.draw0:
    call DRAWHEAD
    xor a
    ld (KBD_REPEAT),a
    ld (KBD_KEYHIT),a
.draw:
    call DRAWPAGE
.key:
    call IO_READ_KEY
    cp KEY_ENTER
    jp z,CHOOSE
    cp KEY_CURSOR_UP
    jr z,.up
    cp KEY_CURSOR_DOWN
    jr z,.down
    cp KEY_BREAK                             ; the board's menu, where there is one; the rest: nothing
    call z,APP_MENU                          ; (a BREAK still held from the run does not repeat: KBD_REPEAT = 0 above)
    jr .key
.down:
    ld a,(APP_SEL)
    inc a
    ld hl,COUNT
    cp (hl)
    jr nc,.key
    ld (APP_SEL),a
    and 15
    jr nz,.draw
    jr .draw0
.up:
    ld a,(APP_SEL)
    or a
    jr z,.key
    dec a
    ld (APP_SEL),a
    ld b,a
    and 15
    cp 15
    jr nz,.draw
    jr .draw0

DRAWHEAD:
    call CLEARSCR
    ld hl,MSG_HEAD
    ld bc,$0108
    ld a,TXT_ATTR_DEFAULT
    call PRINT
    jp FOOTER

DRAWPAGE:
    ld a,(APP_SEL)
    and $F0                                  ; the page's first index
    ld c,a
    ld b,16
.line:
    ld a,(COUNT)
    cp c
    ret z
    ret c
    push bc
    ld a,c
    call NAMEAT
    ex de,hl                                 ; HL = the name
    ld de,LINEBUF
    ld b,14
.cp:
    ld a,(hl)
    or a
    jr z,.pad
    ld (de),a
    inc hl
    inc de
    djnz .cp
    jr .term
.pad:
    ld a,' '
.p: ld (de),a
    inc de
    djnz .p
.term:
    xor a
    ld (de),a
    ld a,(APP_SEL)
    cp c
    ld a,TXT_ATTR_DEFAULT
    jr nz,.attr
    ld a,TXT_ATTR_BAR
.attr:
    push af
    ld a,c
    and 15
    add a,4
    ld b,a
    ld c,8
    pop af
    ld hl,LINEBUF
    call PRINT
    pop bc
    inc c
    djnz .line
    ret

; ---------------------------------------------------------------------------- the file (docs/parts/APP.md section 4)
; LOADFILE: NC = APP_NAME is loaded: the cells copied, the code banks filled. Carry: A = 0 BREAK, 1 NOT AN APP, 2 OLD VERSION, 3 OTHER MEMORY SIZE,
; 4 FILE DAMAGED, 5 the driver's error (DRVERR). The cells are written only after the whole file has verified.
LOADFILE:
    ld hl,0
    ld (CK),hl
    ld hl,HDR
    ld b,HDR_LEN
    xor a
.z: ld (hl),a
    inc hl
    djnz .z
    ld hl,APP_NAME
    ld a,1                                   ; read
    ld b,VOL_C_OWNED
    ld c,FH
    call FARCALL
    DB 6
    DW FSE_OPEN
    jp c,READFAIL
    ld (FSIZE),hl
    ld (FSIZE+2),de
    ld hl,HDR
    ld de,HDR_LEN
    call READ
    jr nc,.whole
    or a
    jp z,BREAK
    cp 5
    scf
    ret z                                    ; the driver's error
    call MAGIC
    jp nz,NOTAPP
    jp DAMAGED
.whole:
    call MAGIC
    jp nz,NOTAPP
    ld a,(HDR+4)
    cp 1
    jp nz,OLD
    ld a,(HDR+5)
    cp 1
    jp nz,NOTAPP
    ld a,(HDR+6)
    ld hl,WIN_FIT
    cp (hl)
    jp nz,OTHERSIZE
    ld hl,HDR+8
    ld de,APP_ID
    ld b,8
.id:
    ld a,(de)
    cp (hl)
    jp nz,OLD
    inc hl
    inc de
    djnz .id
    ld a,(HDR+7)
    or a
    jp z,DAMAGED
    ; the length: the part's size = the header's = 6,166 + 8,193 x n
    ld b,a
    ld hl,6166
    ld c,0                                   ; C:HL
    ld de,8193
.sz:
    add hl,de
    jr nc,.nc
    inc c
.nc:
    djnz .sz
    ld de,(FSIZE)
    or a
    sbc hl,de
    jp nz,DAMAGED
    ld a,(FSIZE+2)
    cp c
    jp nz,DAMAGED
    ld a,(FSIZE+3)
    or a
    jp nz,DAMAGED
    ld hl,FSIZE
    ld de,HDR+16
    ld b,4
.ln:
    ld a,(de)
    cp (hl)
    jp nz,DAMAGED
    inc hl
    inc de
    djnz .ln
    ld hl,STAGE
    ld de,CELLLEN
    call READ
    jp c,READERR
    ld a,(STAGE + (CODE_NB - CELLS))
    inc a
    ld hl,HDR+7
    cp (hl)
    jp nz,DAMAGED
    ld a,(hl)
    ld (LEFT),a
    call CHIP_IDLE                           ; the display reset may have just started a clear
    ld a,(CODE_HEAD)
    ld (BNUM),a
    ld b,1                                   ; 1 = the first bank
.bank:
    push bc
    ld hl,BNUM
    ld de,1
    call READ
    pop de                                   ; D = 1 on the first pass
    jp c,READERR
    ld a,(CODE_HEAD)
    ld hl,BNUM
    cp (hl)
    jp c,DAMAGED                             ; above CODE_HEAD: the windows' banks and the shim's
    ld c,a
    dec d
    jr nz,.ok
    ld a,c
    cp (hl)
    jp nz,DAMAGED                            ; the first is CODE_HEAD
.ok:
    ld e,(hl)
    call MAP_S2
    ld hl,WINDOW2
    ld de,$2000
    call READ
    jp c,READERR
    ld b,0
    ld hl,LEFT
    dec (hl)
    jr nz,.bank
    ld hl,CKF
    ld de,2
    call READRAW
    jp c,READERR
    ld hl,(CK)
    ld de,(CKF)
    or a
    sbc hl,de
    jp nz,DAMAGED
    ld a,(VM_HALTED)
    or a
    jp nz,BREAK
    ld c,FH
    call FARCALL
    DB 6
    DW FSE_DISCARD
    jp COMMIT
NOTAPP:
    ld a,1
    scf
    ret
OLD:
    ld a,2
    scf
    ret
OTHERSIZE:
    ld a,3
    scf
    ret
DAMAGED:
    ld a,4
    scf
    ret
READERR:                                     ; from READ: A = 0 BREAK, 4 short, 5 the driver's error: kept
    or a
    jp z,BREAK
    scf
    ret
BREAK:
    xor a
    scf
    ret
READFAIL:                                    ; A = the driver's status -> carry, A = 0 BREAK, or 5 with the status in DRVERR
    cp 66
    jp z,BREAK
    ld (DRVERR),a
    ld a,5
    scf
    ret

; MAGIC: Z = HDR starts "LNAP".
MAGIC:
    ld hl,HDR
    ld de,MAGIC_TEXT
    ld b,4
.m: ld a,(de)
    cp (hl)
    ret nz
    inc hl
    inc de
    djnz .m
    ret

; READ: HL = destination, DE = count, all of it, added to the sums. READRAW: not added. Carry: A = 0 BREAK, 4 short, 5 the driver's error.
READ:
    push hl
    push de
    call READRAW
    pop bc
    pop hl
    ret c
    ; Fletcher: E = the sum of the bytes, D = the sum of the sums, 8 bits each
    ld de,(CK)
.s: ld a,e
    add a,(hl)
    ld e,a
    add a,d
    ld d,a
    cpi                                      ; HL + 1, BC - 1, P/V = more
    jp pe,.s
    ld (CK),de
    or a
    ret
READRAW:
    ld c,FH
    call FARCALL
    DB 6
    DW FSE_READ
    jr c,READFAIL
    ld a,d
    or e
    ret z                                    ; (carry clear)
    jp DAMAGED

; COMMIT: the staged cells to $E000, round the kept ranges; then the windows are shown again from the new cells.
    MACRO COPYSEG from, to                   ; [from, to)
    ld hl,STAGE + ((from) - CELLS)
    ld de,from
    ld bc,(to) - (from)
    ldir
    ENDM
KEEP1 EQU IO_SCAN_TABLE                      ; 8
KEEP2 EQU FS_OWN                             ; the storage driver's cells, to FS_NETL
KEEP3 EQU RND_STATE                          ; 2: else every run has the exporter's sequence
KEEP4 EQU KBD_LASTK                          ; the key tracking, to KBD_REPEAT
KEEP5 EQU FRAMES                             ; 2
KEEP6 EQU GATE_SHOWN                         ; 5: the gate
KEEP7 EQU NK_NOW                             ; 7: the native keys
KEEP8 EQU TXT_MODE                           ; to TXT_PVEC + 2: the text mode, TXT_PALDIRTY, the print vector
    ASSERT KEEP1 == $E020 && KEEP2 == $E10D && FS_NETL == $E11A && KEEP3 == $E12C && KEEP4 == $E16B && KBD_REPEAT == $E170 && KEEP5 == $E175
    ASSERT KEEP6 == $F500 && KEEP7 == $F520 && KEEP8 == $F527 && TXT_PVEC + 3 == $F531 && UNDO_REC == $F5C3
COMMIT:
    di
    ld a,(VM_HALTED)                         ; a BREAK since the last test: the cells are still the running machine's
    or a
    jr z,.copy
    ei
    jp BREAK
.copy:
    COPYSEG CELLS, KEEP1
    COPYSEG KEEP1 + 8, KEEP2
    COPYSEG FS_NETL + 1, KEEP3
    COPYSEG KEEP3 + 2, KEEP4
    COPYSEG KBD_REPEAT + 1, KEEP5
    COPYSEG KEEP5 + 2, KEEP6
    COPYSEG KEEP6 + 5, KEEP7
    COPYSEG TXT_PVEC + 3, UNDO_REC
    COPYSEG UNDO_REC + 16, CELLS + CELLLEN
    xor a                                    ; a key held during the load (ENTER in the list) is not the program's: no repeat, no pending press
    ld (KBD_REPEAT),a
    ld (KBD_KEYHIT),a
    ei
    call WIN_RESHOW                          ; marks the three window shadows unknown and maps the slots from the new cells
    call FARCALL                             ; the copy replaced the manager's map: the other language's kept program is reserved again
    DB BANK_SRC
    DW SRC_E_RESERVE
    or a
    ret

; ---------------------------------------------------------------------------- the end of a run
APP_END:
    ld a,(VM_ERROR_CODE)
    cp 66
    jr z,.break
    or a
    jr z,.ended
    call FARCALL                             ; the failing line, from the code banks and the map (before the flags are cleared)
    DB BANK_COMPILE
    DW B3_E_ERRLINE
    ld a,0
    jr c,.noline
    ld (CUR_EDIT_INDEX),hl
    ld a,2
.noline:
    ld (V2_MSG_LINE),a
    ld a,(VM_ERROR_CODE)
    call FARCALL
    DB $FF
    DW V2_RUNTIME_MSG                        ; HL = the message, in HOME chunk 1 or already in V2_STATUS_BUF
    ld de,V2_STATUS_BUF
    call FARCALL
    DB $FF
    DW V2_STATUS_APPEND                      ; copies it where HOME chunk 1 is shown
    xor a
    ld (de),a
    call CLOSEFILES
    ld hl,V2_STATUS_BUF
    call GFX_STATUS_BAR
    ld a,(V2_MSG_LINE)
    or a
    jr z,.wait
    call FARCALL
    DB 4
    DW B4_E_ERRLINE
    jr .wait
.ended:
    call CLOSEFILES
.wait:
    call WAITKEY
    sub KEY_BREAK
    ld a,0
    jr nz,.set
    inc a
.set:
    ld (APP_LIST),a
    ret
.break:
    call CLOSEFILES
    ld a,1
    jr .set

CLOSEFILES:
    call CLEAN_FLAGS
    ld a,FW_O_CLOSEALL
    call FARCALL
    DB 6
    DW FS_E_WORD
    ret

; ---------------------------------------------------------------------------- texts
REASONS:    DW R_NOTAPP, R_OLD, R_SIZE, R_DAMAGED
R_NOTAPP:   DB "NOT AN APP",0
R_OLD:      DB "OLD VERSION: EXPORT AGAIN",0
R_SIZE:     DB "OTHER MEMORY SIZE",0
R_DAMAGED:  DB "FILE DAMAGED",0
MSG_NONE:   DB "PUT .APP FILES ON C:",0
MSG_HEAD:   DB "CHOOSE A PROGRAM",0
MSG_CARD:   DB "CARD ERROR "
MSG_CARD_LEN EQU $ - MSG_CARD
MAGIC_TEXT: DB "LNAP"
SUFFIX:     DB ".APP"
APP_END_OF_BANK:
    ASSERT $ <= $4000
    DS $4000 - $, $FF
    SAVEBIN "bank.bin", $2000, $2000
