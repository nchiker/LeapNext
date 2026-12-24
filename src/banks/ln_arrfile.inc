; LeapNext P5.3 (docs/parts/P5.3.md 1.5): SAVE / LOAD "name" ARRAY a, in bank 6 after FP_END. The file "LNA1": "LNA1", kind 1 B (2 numeric, 3 string), dimensions 1 B (1-4; strings 1),
; each dimension 2 B little-endian (1-65,535, as DIM: OD21-g), width 1 B (numeric 5; string 2-255), then count x width bytes (numeric: the element form; string: [len][content][zeros]).
; The data pair is mapped straight from here (MAP_DATA, slot 0); the pool pair comes back on every exit. BREAK is the driver's poll, a piece at a time.
S_NOTDIM    EQU 16
S_NOMEM     EQU 64
FA_CB       EQU LN_CHUNK_BUF
; the walk cells (bank 0's array scratch, include/ln_arrf.inc): ARR_LIN = records left (3), ARR_MA = the next record's data address (3), ARR_STRIDE = the record's bytes
AF_NMAX     EQU AS_IDX          ; the records of one 256-byte piece

; FA_QUAL: HL at the first character after the name. "array name[$]" -> Z and carry clear: FS_KIND = 2, ARR_NAME, AS_NLEN, AS_KIND set. Another word: NZ, HL kept. Carry, A = 14: bad.
FA_QUAL:
        push hl
        ld de,FK_ARRAY
.w:     ld a,(de)
        or a
        jr z,.is
        ld c,a
        ld a,(hl)
        or $20
        cp c
        jr nz,.not
        inc hl
        inc de
        jr .w
.not:   pop hl
        or 1                                 ; NZ, no carry
        ret
.is:    pop de
        ld a,(hl)
        cp ' '
        jr nz,.syn
        call FP_SKIP
        ld de,ARR_NAME
        ld b,0                               ; the lexer's identifier: a letter, then letters and digits, at most 31
        ld c,2                               ; C = kind
.ch:    ld a,(hl)
        and $DF
        cp 'A'
        jr c,.digit
        cp 'Z'+1
        jr c,.take
.digit: ld a,b
        or a
        jr z,.end
        ld a,(hl)
        cp '_'                               ; OD21-b: '_' continues a name
        jr z,.take
        cp '0'
        jr c,.end
        cp '9'+1
        jr nc,.end
.take:  ld a,b
        cp 31
        jr nc,.syn
        ld a,(hl)
        ld (de),a
        inc de
        inc hl
        inc b
        jr .ch
.end:   ld a,b
        or a
        jr z,.syn
        ld a,(hl)
        cp '$'
        jr nz,.tail
        inc hl
        inc c
.tail:  call FP_SKIP
        or a
        jr nz,.syn
        ld a,c
        cp 2
        jr nz,.named                         ; name$: no keyword ends in $
        push bc
        ld hl,ARR_NAME
        CALL FARCALL                         ; night fix E: a keyword is no array name (no program could bind the entry)
        DB BANK_NAMES
        DW NAME_KW_ADDR                      ; carry = a keyword
        pop bc
        jr c,.syn
.named:
        ld a,b
        ld (AS_NLEN),a
        ld a,c
        ld (AS_KIND),a
        ld a,2
        ld (FS_KIND),a
        xor a
        ret
.syn:   ld a,S_SYNTAX
        scf
        ret
FK_ARRAY: DB "array",0
FX_ARR: DB ".ARR",0

; FA_CMD: C = word (0 SAVE, 1 LOAD, 2 VERIFY). Ends at FS_FILE.fin with the file routines' carry / A.
FA_CMD: ld a,c
        cp 2
        jr z,.syn
        or a
        jr z,.save
        call FA_LOAD
        jr .out
.save:  call FA_SAVE
.out:   push af
        call CHIP_IDLE
        call MAP_POOL
        pop af
        jp FS_FILE.fin
.syn:   ld a,S_SYNTAX
        scf
        jp FS_FILE.fin
        DS 1,$FF                 ; P12.1: keeps FA_SAVE's later instructions off the watched fetch addresses $2AAD and $2AB0 (t1:p25-bank6-watched)

FA_SAVE:
        CALL FARCALL
        DB 0
        DW ARR_E_FIND                        ; ARR_DESC = the array's descriptor
        ld a,S_NOTDIM
        ret c
        ld d,2
        call FP_OPEN
        ret c
        call FA_IMG
        ret c
        ld c,FH
        jp FS_CLOSE
; FA_IMG (P6.6b: also the session file's): ARR_DESC and ARR_STRIDE = the array; "LNA1", the header and the records to the file. Out: carry = status; ARR_MA = the end of the data.
FA_IMG: ld hl,FA_MAGIC
        ld de,FA_CB
        ld bc,4
        ldir
        ld a,(ARR_DESC)
        ld c,a
        and 3
        ld (de),a
        inc de
        ld a,c
        rrca
        rrca
        rrca
        rrca
        and 3
        inc a
        ld (de),a
        inc de
        add a,a
        ld c,a
        ld b,0
        ld hl,ARR_DESC+1
        ldir
        ld a,(ARR_DESC+9)
        ld (de),a
        ld (ARR_STRIDE),a
        inc de
        call FA_SETUP
        call FA_PUT                          ; the header
        ret c
.chunk: call FA_CHUNK                        ; B = the records of this piece
        jr z,.done
        ld de,FA_CB
.rec:   push bc
        push de
        call FA_SHOW                         ; HL = the record's window address
        pop de
        push de
        ld a,(ARR_STRIDE)
        ld c,a
        ld b,0
        ldir
        pop hl                               ; the record in the buffer, DE = its end
        ld a,(ARR_DESC)
        and 3
        cp 3
        jr nz,.next
        ld c,(hl)                            ; a string: zeros after the content (M4: no old bytes leave the machine)
        ld b,0
        inc hl
        add hl,bc
.zero:  or a
        sbc hl,de
        add hl,de
        jr nc,.next
        ld (hl),0
        inc hl
        jr .zero
.next:  call FA_STEP
        pop bc
        djnz .rec
        call FA_PUT
        ret c
        jr .chunk
.done:  or a
        ret
FA_PUT: ex de,hl                             ; DE = the buffer's end
        ld de,FA_CB
        or a
        sbc hl,de
        ex de,hl                             ; DE = the length
        ld hl,FA_CB
        ld c,FH
        jp FS_WRITE
FA_SETUP:                                    ; the records: ARR_LIN = the count, ARR_MA = the data (DE kept)
        ld hl,(ARR_DESC+13)
        ld (ARR_LIN),hl
        ld a,(ARR_DESC+15)
        ld (ARR_LIN+2),a
        ld hl,(ARR_DESC+10)
        ld (ARR_MA),hl
        ld a,(ARR_DESC+12)
        ld (ARR_MA+2),a
        push de
        ld a,(ARR_STRIDE)
        ld e,a
        ld d,0
        ld b,d
        ld hl,256
        or a
.fit:   sbc hl,de
        jr c,.full
        inc b
        jr .fit
.full:  ld a,b
        ld (AF_NMAX),a
        pop de
        ret
        DS 1,0                               ; pad (never run, after the ret): keeps FA_CHUNK's `or h` and `ld a,l` off the watched $2AAD, $2AB0 (t1:p25-bank6-watched; P6.5 b-pad)
; FA_CHUNK: B = min(records left, AF_NMAX), Z = none; DE = their bytes. FA_SETUP sets AF_NMAX = the records that fit 256 bytes.
FA_CHUNK:
        ld a,(AF_NMAX)
        ld b,a
        ld a,(ARR_LIN+2)
        ld hl,(ARR_LIN)
        or h
        jr nz,.n
        ld a,l
        cp b
        jr nc,.n
        ld b,a
.n:     ld a,b
        or a
        ret z
        ld hl,0
        ld a,(ARR_STRIDE)
        ld e,a
        ld d,0
        ld c,b
.m:     add hl,de
        dec c
        jr nz,.m
        ex de,hl
        or 1
        ret
FA_SHOW: ld hl,(ARR_MA)                     ; HL = the next record's window address, mapped
        ld a,(ARR_MA+2)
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
FA_STEP: ld a,(ARR_STRIDE)                         ; past one record (DE kept)
        ld c,a
        ld b,0
        ld hl,(ARR_MA)
        add hl,bc
        ld (ARR_MA),hl
        ld hl,ARR_MA+2
        ld a,(hl)
        adc a,0
        ld (hl),a
        ld hl,(ARR_LIN)
        ld a,(ARR_LIN+2)
        ld bc,1
        or a
        sbc hl,bc
        sbc a,0
        ld (ARR_LIN),hl
        ld (ARR_LIN+2),a
        ret

; FA_GET: DE = bytes to read into the buffer, all of them. Carry: A = 12 (the file is short) or the driver's status.
FA_GET: ld hl,FA_CB
        ld c,FH
        call FS_READ
        ret c
        ld a,d
        or e
        ret z
        ld a,S_BADFILE
        scf
        ret

FA_LOAD:
        ld d,1
        call FP_OPEN
        ret c
        call FA_HEAD
        ret c
        ld a,2
        ld (FS_TOUCH),a                      ; the run arrays go now: the shell ends the session
        CALL FARCALL
        DB 0
        DW ARR_E_STAGE
        ld a,S_NOMEM
        ret c
        call FA_BODY
        ret c
        ld hl,FA_CB                          ; the length is exact: one more byte is not there
        ld de,1
        ld c,FH
        call FS_READ
        ret c
        ld a,d
        or e
        jr z,FA_BAD
        ld c,FH
        call FS_CLOSE
        ret c
        CALL FARCALL
        DB 0
        DW ARR_E_COMMIT
        or a
        ret
FA_BAD: ld a,S_BADFILE
        scf
        ret
; FA_HEAD (P6.6b: also the session file's): "LNA1", kind (= AS_KIND), dimensions, sizes, width, from the file, with every check: ARR_DESC, ARR_STRIDE, the count. Carry: A = the status.
FA_HEAD:
        ld de,6
        call FA_GET
        ret c
        ld hl,FA_CB
        ld de,FA_MAGIC
        ld b,4
.mg:    ld a,(de)
        cp (hl)
        jp nz,FA_BAD
        inc de
        inc hl
        djnz .mg
        ld a,(AS_KIND)
        cp (hl)                              ; the kind of the typed name
        jp nz,FA_BAD
        ld c,a
        inc hl
        ld a,(hl)                            ; dimensions
        ld b,a
        dec a
        cp 4
        jp nc,FA_BAD
        ld a,c
        cp 3
        jr nz,.dims
        ld a,b
        dec a
        jp nz,FA_BAD
.dims:  push bc
        ld a,b
        add a,a
        inc a
        ld e,a
        ld d,0
        call FA_GET
        pop bc
        ret c
        ld hl,ARR_DESC+1                      ; the unused dimensions are 1
        ld a,4
.one:   ld (hl),1
        inc hl
        ld (hl),0
        inc hl
        dec a
        jr nz,.one
        ld a,b
        dec a
        add a,a
        add a,a
        add a,a
        add a,a
        or c
        ld (ARR_DESC),a
        ld a,b
        add a,a
        ld c,a
        ld b,0
        ld hl,FA_CB
        ld de,ARR_DESC+1
        ldir
        ld a,(hl)                            ; the width
        ld (ARR_DESC+9),a
        ld (ARR_STRIDE),a
        ld c,a
        ld a,(AS_KIND)
        cp 3
        ld a,c
        jr z,.sw
        cp 5
        jp nz,FA_BAD
        jr .sizes
.sw:    cp 2
        jp c,FA_BAD
.sizes: ld hl,ARR_DESC+1
        ld b,4
.sz:    ld e,(hl)
        inc hl
        ld a,(hl)
        inc hl
        or e
        jp z,FA_BAD
        djnz .sz
        CALL FARCALL
        DB 0
        DW ARR_E_COUNT                       ; the count and the bytes; carry = 2^24 elements or 2^21 bytes and over
        jp c,FA_BAD
        ret
; FA_BODY (P6.6b: also the session file's): the records from the file into ARR_DESC's data, each checked. Carry: A = the status.
FA_BODY:
        call FA_SETUP
.chunk: call FA_CHUNK
        ret z                                ; (no carry: `or a`)
        push bc
        call FA_GET
        pop bc
        ret c
        ld de,FA_CB
.rec:   push bc
        call FA_CHECK                        ; DE = the record
        jr c,.badp
        push de
        call FA_SHOW
        ex de,hl
        pop hl
        ld a,(ARR_STRIDE)
        ld c,a
        ld b,0
        ldir
        push hl
        call FA_STEP
        pop de
        pop bc
        djnz .rec
        jr .chunk
.badp:  pop bc
        jp FA_BAD
; FA_CHECK: DE -> a record of the file. Carry = not one a program could have stored (M2). Keeps DE.
FA_CHECK:
        ld a,(AS_KIND)
        cp 3
        jr z,.str
        ld a,(de)
        or a
        ret nz                               ; a float: any mantissa
        ld h,d
        ld l,e
        inc hl
        ld c,(hl)                            ; C = byte 1, the sign
        inc hl
        ld a,(hl)
        inc hl
        ld b,(hl)                            ; B = byte 3
        or b                                 ; A = lo | hi
        inc hl
        ld l,(hl)                            ; L = byte 4
        ld h,a
        ld a,c
        inc a
        cp 2
        ccf
        ret c                                ; byte 1 is $00 or $FF
        ld a,l
        or a
        jr z,.int
        dec a
        jr nz,.no
        ld a,c                               ; a float in the small form: not minus zero
        or a
        ret z
        ld a,h
        or a
        ret nz
.no:    scf
        ret
.int:   ld a,b                               ; an integer: the sign is bit 15's
        rla
        sbc a,a
        cp c
        ret z
        scf
        ret
.str:   ld a,(de)                          ; P5.4: STR_MAX_CONTENT is 255: any length byte passes that test (the width's is below)
        ld c,a
        ld a,(ARR_STRIDE)
        dec a
        cp c                                 ; carry: len >= width
        ret
FA_MAGIC: DB "LNA1"
FA_END:
