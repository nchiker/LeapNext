; LeapNext P6.6b (docs/parts/P6.6.md 3): the session file's per-variable code, in bank 2 behind SV_E_ADDR; bank 6 (banks/ln_sfile.inc) drives it. A = SV_SAVE_OP / SV_STORE_OP / SV_VARS_OP, the file open on handle 3.
; Out: carry clear, A = the message row (FMSG); carry set, A = the status. It reads and writes the file through bank 6 (FS_WRITE and SF_OPS), walks the compile space's records through bank 0 (CSW_FIRST / CSW_NEXT).
; Name and value are written separately (L3: CHUNK_BUF is 264 B). Errors leave by SV_FAIL, which drops the whole stack back to the entry.
SV_CHUNK    EQU LN_CHUNK_BUF
; cells in TOKEN_BUF (free here: the text is done; 258 B)
SV_SP       EQU LN_TOKEN_BUF          ; 2
SV_BYTE     EQU LN_TOKEN_BUF + 2      ; 1
SV_CUR      EQU LN_TOKEN_BUF + 3      ; 3: the walk's cursor: record (2), its bank's map index
SV_REC      EQU LN_TOKEN_BUF + 16     ; 48: a copy of a symbol record [len][kind][nlen][id:2][next:3][name][extra], or of a store entry's head
    ASSERT SV_REC + 48 <= LN_TOKEN_BUF + TOKEN_BUF_LEN

SV_X:
    ld (SV_SP),sp
    jp SV_SAVE

SV_FAIL:                            ; A = the status
    ld sp,(SV_SP)
    scf
    ret

; SV_WR: HL = bytes in RAM (not this bank: bank 6 is shown), DE = how many, to the file.
SV_WR:
    ld c,3
    call FARCALL
    DB 6
    DW FS_E_WRITE
    ret nc
    jr SV_FAIL
SV_WRB:                             ; A = one byte
    ld (SV_BYTE),a
    ld hl,SV_BYTE
    ld de,1
    jr SV_WR
; SV_OP: bank 6's services (SF_OPS): A = which, HL / DE as it says.
SV_OP:
    call FARCALL
    DB 6
    DW FS_E_SF
    ret nc
    jr SV_FAIL

; SV_HDR: A = kind, B = name length, HL = the name: [kind][length][name] to the file. Destroys CHUNK_BUF.
SV_HDR:
    ld de,SV_CHUNK
    ld (de),a
    inc de
    ld a,b
    ld (de),a
    inc de
    ld c,a
    ld b,0
    ldir
    ld hl,SV_CHUNK
    ex de,hl
    or a
    sbc hl,de
    ex de,hl                        ; DE = the length
    jr SV_WR

; SV_MAPD: A:HL = a data address -> its bank pair mapped, HL = its window address. Destroys AF, DE.
SV_MAPD:
    call SV_BANKOF
    ld a,h
    and $1F
    or $40
    ld h,a
    push hl
    call MAP_DATA
    pop hl
    ret
SV_BANKOF:                          ; A:H = a data address -> E = its logical bank. Destroys AF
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
    ret

SV_UNMAP:
    call CHIP_IDLE
    jp MAP_POOL

; ---- the walk over the compile space's records ----
SV_FIRST:                           ; -> carry = no record; else HL = it, D = its bank's map index
    call FARCALL
    DB 0
    DW MGR_E_CSW_FIRST
    ret
SV_NEXT:                            ; SV_CUR -> the next one; carry = past the last
    ld hl,(SV_CUR)
    ld a,(SV_CUR+2)
    ld d,a
    call FARCALL
    DB 0
    DW MGR_E_CSW_NEXT
    ret
; SV_KEEP: HL, D = the record (shown): the cursor and its copy. Destroys AF, BC, DE, HL.
SV_KEEP:
    ld (SV_CUR),hl
    ld a,d
    ld (SV_CUR+2),a
    ld c,(hl)
    ld b,0
    ld de,SV_REC
    ldir
    ret

; SV_SLOT: HL = a table's pointer cell, DE = the id -> HL = the variable's 3-byte slot. Keeps DE.
SV_SLOT:
    ld a,(hl)
    inc hl
    ld h,(hl)
    ld l,a
    add hl,de
    add hl,de
    add hl,de
    ret
SV_FSLOT:                           ; DE = the id -> HL = its 5-byte float. Destroys BC
    ld h,d
    ld l,e
    add hl,hl
    add hl,hl
    add hl,de
    ld bc,(RT_FLOATTAB_PTR)
    add hl,bc
    ret

; SV_STRWIN: HL = a string's locator -> HL = its record [len][content], slot 2 showing its bank; carry = no block (the empty string). Destroys AF, DE.
SV_STRWIN:
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld l,(hl)                       ; the logical bank
    ld a,d
    and $E0
    scf
    ret z
    ld a,d
    and $1F
    or $40
    ld d,a                          ; DE = the window address
    ld h,HIGH RAM_MAP
    push de
    ld e,(hl)
    call CHIP_IDLE
    call MAP_S2
    pop hl
    or a
    ret

; ---- SAVE: the Array Store's entries, $FF, the session flag, the variables, $FF ----
SV_SAVE:
    ld a,(MGR_ST_N)
    or a
    jr z,.stored
    ld hl,16
    ld (ARR_MA),hl
    xor a
    ld (ARR_MA+2),a
.ent:
    ld hl,ST_NEXT                   ; past the last entry?
    ld a,(ARR_MA)
    sub (hl)
    inc hl
    ld a,(ARR_MA+1)
    sbc a,(hl)
    inc hl
    ld a,(ARR_MA+2)
    sbc a,(hl)
    jr nc,.stored
    ld hl,(ARR_MA)
    ld a,(ARR_MA+2)
    call SV_MAPD
    ld de,SV_REC
    ld bc,48                        ; the descriptor, the name's length, the name
    ldir
    call SV_UNMAP
    ld hl,SV_REC
    ld de,ARR_DESC
    ld bc,16
    ldir
    ld a,(SV_REC+9)
    ld (ARR_STRIDE),a
    ld a,(SV_REC+16)
    ld b,a
    ld a,(SV_REC)
    and 3
    ld hl,SV_REC+17
    call SV_HDR
    ld a,SF_OP_IMAGE
    call SV_OP                      ; ARR_MA ends at the data's end (L4)
    ld hl,(ARR_MA)                  ; up to the next multiple of 16
    ld a,(ARR_MA+2)
    ld de,15
    add hl,de
    adc a,0
    ld (ARR_MA+2),a
    ld a,l
    and $F0
    ld l,a
    ld (ARR_MA),hl
    jr .ent
.stored:
    ld a,$FF
    call SV_WRB
    ld a,(SESS_VALID)               ; variables only with a session and its tables (M3)
    or a
    jr z,.none
    ld hl,(RT_BOT)
    ld de,(RT_LIMIT)
    or a
    sbc hl,de
    jr c,.none
    ld de,H_MIN
    sbc hl,de
    jr c,.none
    ld a,1
    call SV_WRB
    call SV_FIRST
    jr c,.end
.var:
    call SV_KEEP
    call SV_PUTVAR
    call SV_NEXT
    jr nc,.var
.end:
    ld a,$FF
    call SV_WRB
    xor a                           ; SAVED
    ret
.none:
    xor a
    call SV_WRB
    ld a,3                          ; SAVED, NO VARIABLES
    or a
    ret

; SV_PUTVAR: SV_REC = a record: its [kind][length][name][value], unless it has no value to write (a label, PROC or FN; an array not DIM'd, or bound to the store).
SV_PUTVAR:
    ld a,(SV_REC+1)
    cp 4
    ret nc
    ld de,(SV_REC+3)                ; the id (lo, h)
    cp 2
    jr nc,.array
    push af
    push de
    call .name
    pop de
    pop af
    or a
    jr nz,.string
    ld hl,RT_SYMTAB_PTR
    call SV_SLOT
    ld a,(hl)
    cp TAG_FLOAT
    jr z,.float
    inc hl
    ld e,(hl)
    inc hl
    ld d,(hl)                       ; DE = the whole number: 00 sign lo hi 00
    ld hl,SV_CHUNK
    ld (hl),0
    inc hl
    ld a,d
    rla
    sbc a,a
    ld (hl),a
    inc hl
    ld (hl),e
    inc hl
    ld (hl),d
    inc hl
    ld (hl),0
    jr .five
.float:
    call SV_FSLOT                   ; the variable's own float (H1: no id in the file)
    ld de,SV_CHUNK
    ld bc,5
    ldir
    ld a,(SV_CHUNK)
    or a
    jr nz,.five
    ld a,1                          ; a decimal in the small form: byte 4 = 1, as ARR_STOREF
    ld (SV_CHUNK+4),a
.five:
    ld hl,SV_CHUNK
    ld de,5
    jp SV_WR
.string:
    ld hl,RT_STRTAB_PTR
    call SV_SLOT
    call SV_STRWIN
    jr c,.empty
    ld c,(hl)
    ld b,0
    inc bc
    push bc
    ld de,SV_CHUNK
    ldir
    call SV_UNMAP
    pop de
    ld hl,SV_CHUNK
    jp SV_WR
.empty:
    xor a
    jp SV_WRB
.array:
    ld hl,RT_ARRPTR_PTR
    jr z,.loc                       ; (Z from cp 2)
    ld hl,RT_STRARRPTR_PTR
.loc:
    call SV_SLOT
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld a,(hl)
    ex de,hl                        ; A:HL = the descriptor
    ld d,a
    or h
    or l
    ret z                           ; not DIM'd
    ld a,d
    push af
    push hl
    call SV_BANKOF
    ld a,(MGR_ST_N)
    ld d,a
    ld a,e
    cp d
    pop hl
    pop de                          ; D = the address's high byte
    ret c                           ; bound to the store: written as a store entry
    ld a,d
    call SV_MAPD
    ld de,ARR_DESC
    ld bc,16
    ldir
    call SV_UNMAP
    ld a,(ARR_DESC+9)
    ld (ARR_STRIDE),a
    call .name
    ld a,SF_OP_IMAGE
    jp SV_OP
.name:
    ld a,(SV_REC+2)
    ld b,a
    ld a,(SV_REC+1)
    ld hl,SV_REC+8
    jp SV_HDR
