; LeapNext P6.6b (docs/parts/P6.6.md 3, 5): the session file, SAVE "name" ALL / LOAD "name" ALL (NAME.LNS), in bank 6 after the other file code, so that nothing above moves.
; The file: $00 "LNS" 1; the program text as .BAS, then $00 bytes (at least one) up to a multiple of 256 from the first text byte; the Array Store entries; a session flag; the variables.
; Entered from FS_FILE through SF_ROUTE with C = the word and FS_KIND bit 2 set (6; VERIFY $86). Handle FH throughout.
SF_KIND     EQU 6                    ; FS_KIND: ALL (bit 1 so that FS_FILE's test takes it to SF_ROUTE, bit 2 tells it from ARRAY)
SF_NOVARS   EQU 4                    ; FMSG rows (banks/ln_fmsg.inc): 1 LOADED is also the word
SF_SAVED    EQU 0
SF_LOADED   EQU 1
SF_FMT      EQU FS_CLEN+1            ; LOAD: the file's format number

; SF_QUAL: FP_QUAL's hook before FA_QUAL: HL at the first character after the name. "ALL" -> FS_KIND = 6, Z, no carry; anything else: FA_QUAL, HL as it was.
SF_QUAL:
        push hl
        ld de,SFK_ALL
.w:     ld a,(de)
        or a
        jr z,.tail
        ld c,a
        ld a,(hl)
        or $20
        cp c
        jr nz,.no
        inc hl
        inc de
        jr .w
.tail:  call FP_SKIP
        or a
        jr nz,.no
        pop hl
        ld a,SF_KIND
        ld (FS_KIND),a
        xor a
        ret
.no:    pop hl
        jp FA_QUAL
SFK_ALL: DB "all",0

; SF_EXT: FS_PARSE's default extension for a kind over 1: A = kind - 1. Out: HL = FX_ARR or FX_LNS. Keeps DE.
SF_EXT: ld hl,FX_ARR
        cp SF_KIND-1
        ret nz
        ld hl,FX_LNS
        ret
FX_LNS: DB ".LNS",0

; SF_GUARD (3.3, L1): a plain LOAD at its first read, DE = the bytes NOT read. A session file (first byte $00) is refused before the old program goes; else FP_RESET.
SF_GUARD:
        ld a,d
        or a
        jp nz,FP_RESET                  ; nothing was read (an empty file): there is no first byte to look at
        ld a,(LN_CHUNK_BUF)
        or a
        jp nz,FP_RESET
        pop hl                          ; FP_LOAD_BAS's caller is returned to
        ld a,S_BADFILE
        scf
        ret

SF_ROUTE:
        ld a,(FS_KIND)
        bit 2,a
        jp z,FA_CMD
        ld a,c
        cp 2
        jr z,.syn
        or a
        jr z,SF_SAVE
        jp SF_LOAD
.syn:   ld a,S_SYNTAX
        ; falls into SF_ERR
; SF_ERR: A = the status. Every exit leaves the pool pair shown (L8); FS_FILE's failure path closes the handle.
SF_ERR: push af
        call SF_TIDY
        pop af
        scf
        jp FS_FILE.fin
; SF_OK: A = the message (FMSG's row). FS_FILE's word is dropped.
SF_OK:  push af
        call SF_TIDY
        pop af
        pop hl
        or a
        ret
SF_TIDY:
        call CHIP_IDLE
        jp MAP_POOL

SF_MAGIC: DB 0,"LNS",1
SF_MAGIC_END:

; ---- SAVE ----
SF_SAVE:
        ld d,2
        call FP_OPEN
        jr c,SF_ERR
        ld hl,SF_MAGIC
        ld de,SF_MAGIC_END - SF_MAGIC
        ld c,FH
        call FS_WRITE
        jr c,SF_ERR
        call SF_TEXT_OUT
        jr c,SF_ERR
        call SF_REST_OUT                ; A = the message
        jr c,SF_ERR
        push af
        ld c,FH
        call FS_CLOSE
        jr c,.cl
        pop af
        jr SF_OK
.cl:    pop hl
        jr SF_ERR

; SF_TEXT_OUT: each line and its CR (as .BAS), then the $00 padding. Carry, A = status.
SF_TEXT_OUT:
        xor a
        ld (FS_CLEN),a                  ; the text's length mod 256
        ld de,0
        ld hl,LN_TOKEN_BUF
        call FARCALL
        DB BANK_SRC
        DW SRC_E_GET
.l:     jr c,.pad
        ld c,a
        ld b,0
        ld hl,LN_TOKEN_BUF
        add hl,bc
        ld (hl),13
        inc bc                          ; BC = the text and its CR (at most 256)
        ld hl,FS_CLEN
        ld a,(hl)
        add a,c
        ld (hl),a
        ld d,b
        ld e,c
        ld hl,LN_TOKEN_BUF
        ld c,FH
        call FS_WRITE
        ret c
        ld hl,LN_TOKEN_BUF
        call FARCALL
        DB BANK_SRC
        DW SRC_E_NEXT
        jr .l
.pad:   ld hl,LN_CHUNK_BUF
        ld de,LN_CHUNK_BUF+1
        ld bc,255
        ld (hl),0
        ldir
        ld de,256                       ; 256 - (length mod 256): at least one byte
        ld a,(FS_CLEN)
        or a
        jr z,.w
        neg
        ld e,a
        ld d,0
.w:     ld hl,LN_CHUNK_BUF
        ld c,FH
        jp FS_WRITE

; SF_REST_OUT: the Array Store's entries and the variables (bank 2). A = the message.
SF_REST_OUT:
        ld a,SV_SAVE_OP
        call FARCALL
        DB BANK_SRC
        DW SV_E_ADDR
        ret

; SF_OPS: bank 6's services for bank 2 (SF_OP_*), the file on handle FH. Out: carry clear, or carry set and A = the status.
SF_OPS: or a
        jr z,.read
        dec a
        jp z,FA_IMG                     ; SF_OP_IMAGE
        dec a
        jp z,FA_HEAD                    ; SF_OP_HEAD
        dec a
        jp z,FA_BODY                    ; SF_OP_BODY
        dec a
        jp z,SF_SKIP                    ; SF_OP_SKIP
        call FA_CHECK                   ; SF_OP_CHECK: DE = a number's element
        ret nc
        jp FA_BAD
.read:  ; SF_OP_READ: HL = where, DE = how many, all of them
        ld c,FH
        call FS_READ
        ret c
        ld a,d
        or e
        ret z
        ld a,S_BADFILE
        scf
        ret

; ---- LOAD ----
SF_LOAD:
        ld d,1
        call FP_OPEN
        jp c,SF_ERR
        ld de,SF_MAGIC_END - SF_MAGIC
        call FA_GET
        jp c,SF_ERR
        ld hl,LN_CHUNK_BUF
        ld de,SF_MAGIC
        ld b,4
.mg:    ld a,(de)
        cp (hl)
        jp nz,.bad
        inc de
        inc hl
        djnz .mg
        ld a,(hl)                       ; the format number: 0 is not one
        or a
        jp z,.bad
        ld (SF_FMT),a
        call SF_TEXT_IN
        jp c,SF_ERR
        call FP_LDONE                   ; the program is whole: a Reset from here on keeps it (3.3 step 3)
        ld a,(SF_FMT)
        dec a
        jr nz,.newer                    ; FS_TOUCH = 1: HOME refreshes the editor
        ; 3.3 step 3 (M1): the refresh here (HOME would do it after the command and take the variables), then FS_TOUCH = 2 until all went well
        call FARCALL
        DB $FF
        DW V2_FILE_REFRESH
        ld a,2
        ld (FS_TOUCH),a
        ld a,SV_STORE_OP                ; the Array Store's entries first: a stage releases the run arrays
        call SF_BANK2
        jp c,SF_AFTER
        ld hl,LN_CHUNK_BUF              ; the session flag
        ld de,1
        ld c,FH
        call FS_READ
        jp c,SF_AFTER
        ld a,d
        or e
        jr nz,.short
        ld a,(LN_CHUNK_BUF)
        or a
        jr z,.novars
        dec a
        jr nz,.short
        call FARCALL                    ; compile and start the session (the stored arrays are bound)
        DB $FF
        DW V2_ENSURE_SESSION
        jr nz,.nosess                   ; M2: the program does not compile
        jr c,.nosess                    ; a stored array has another shape
        ld a,(VM_HALTED)
        or a
        jr nz,.nosess                   ; no room for the variable tables: their pointers are not usable
        ld a,SV_VARS_OP
        call SF_BANK2
        jp c,SF_AFTER
        ld a,SF_LOADED
        jr .done
.novars:
        ld a,SF_NOVARS
.done:  push af
        xor a
        ld (FS_TOUCH),a
        ld c,FH
        call FS_DISCARD                 ; (a read handle)
        pop af
        jp SF_OK
.newer: ld c,FH
        call FS_DISCARD
        ld a,SF_NOVARS
        jp SF_OK
.short:
.nosess:
        ld a,S_BADFILE                  ; any status but BREAK or a driver's: NO VARIABLES
        jp SF_AFTER
.bad:   ld a,S_BADFILE
        jp SF_ERR

; SF_AFTER (3.4): a failure after the text: the Array Store goes, the program stays (FS_TOUCH = 2: HOME ends the session). BREAK and the driver's 1-11 are reported; anything else is NO VARIABLES.
SF_AFTER:
        push af
        call FARCALL
        DB 0
        DW ARR_E_NEW
        pop af
        cp E_BREAK
        jp z,SF_ERR
        cp S_BADFILE
        jp c,SF_ERR
        ld c,FH
        call FS_DISCARD
        ld a,SF_NOVARS
        jp SF_OK
SF_BANK2:
        call FARCALL
        DB BANK_SRC
        DW SV_E_ADDR
        ret

; SF_SKIP: the records of the array FA_HEAD described are read past (L5: its header is checked first).
SF_SKIP:
        call FA_SETUP
.chunk: call FA_CHUNK
        ret z
        push bc
        call FA_GET
        pop bc
        ret c
.s:     push bc
        call FA_STEP
        pop bc
        djnz .s
        jr .chunk

; SF_TEXT_IN: the text, 256 B pieces (the padding makes them end with it). The first good read releases the program and the Array Store (L2). Stops at the first $00. Carry, A = status.
SF_TEXT_IN:
        ld hl,1
        ld (LN_TOKEN_BUF),hl            ; FP_LCHAR's line: 1 = no text yet
.piece: ld de,256
        call FA_GET
        ret c
        ld a,(FS_TOUCH)
        or a
        jr nz,.on
        call FP_RESET
        call FARCALL
        DB 0
        DW ARR_E_NEW
.on:    ld hl,LN_CHUNK_BUF
        ld b,0
.b:     ld a,(hl)
        or a
        jr z,.end
        call FP_LCHAR
        ret c
        inc hl
        djnz .b
        jr .piece
.end:   ld a,13                         ; the end of the text ends the last line
        jp FP_LCHAR
SF_END:
