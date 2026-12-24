; LeapNext P2.5: SAVE / LOAD / VERIFY of programs (.BAS) and CODE (.TAP) on c: and m:, in bank 6 after the P2.4 driver (docs/parts/P2.5.md).
; It calls only P2.4's routines (near) and the source blocks' far entries (P6.1: SRC_E_GET/NEXT/PUT/FREE in bank 2, through the gate). It touches no port.
; Entry points: FS_FILE ($202E) and FS_PARSE ($2031). Registers: A, F, BC, DE, HL; IX, IY, I, the alternate set and IFF are untouched.
FH          EQU 3                    ; the statements' handle (owned): P8.3's user handles are 0-2
S_BADFILE   EQU 12                   ; private statuses: not BASIC run-time codes, FS_TO_BASIC passes them
S_VFAIL     EQU 13
S_SYNTAX    EQU 14
S_FULL      EQU 15
FP_XACC     EQU LN_CHUNK_BUF + 256   ; two spare bytes after the 256-byte piece (CHUNK_BUF is 264 B)

; FS_FILE: A = word (0 SAVE, 1 LOAD, 2 VERIFY), HL -> the opening quote in EDIT_LINE_BUF.
; Out: NC, A = word; or carry, A = status (the driver's 1-11 mapped to BASIC 21-31, 12 bad file, 13 verify failed, 14 syntax, 15 program full, 66 BREAK).
; FS_TOUCH = 1 when the stored program was replaced (the caller refreshes the editor).
FS_FILE:
        push af                              ; the word
        xor a
        ld (FS_TOUCH),a
        call FS_PARSE
        jr c,.fail
        pop af
        push af
        cp 2
        jr nz,.nv
        ld hl,FS_KIND
        set 7,(hl)
.nv:    ld c,a                               ; C = word
        ld a,(FS_KIND)
        bit 1,a
        jp nz,SF_ROUTE                       ; P5.3: ... ARRAY (kind 2), after FP_END; P6.6b: ... ALL (kind 6)
        and 1
        jr nz,.code
        ld a,c
        or a
        jr z,.sbas
        dec a
        jr z,.lbas
        call FP_VER_BAS
        jr .fin
.sbas:  call FP_SAVE_BAS
        jr .fin
.lbas:  call FP_LOAD_BAS
        jr .fin
.code:  ld a,c
        or a
        jr nz,.lcode
        call FP_SAVE_CODE
        jr .fin
.lcode: call FP_LOAD_CODE
.fin:   push af
        call VIEW_RESHOW                     ; P4.5: after a CODE transfer the windows come back, before any cleanup (FP_RESET writes into them)
        pop af
        jr nc,.ok
        push af                              ; the exit rules (docs/parts/P2.5.md "BREAK, handle cleanup"): whatever failed, handle 3 is closed
        ld a,(FS_OWN)                        ; and a LOAD that started storing leaves the empty program
        and 1 << FH
        jr z,.nd
        ld c,FH
        call FS_DISCARD
.nd:    ld a,(FS_TOUCH)
        dec a
        call z,FP_RESET                      ; (2 = the array LOAD's release step: the program stays)
        call FP_LDONE                        ; P6.6: after the program is empty, the load mark goes
        pop af
.fail:  pop bc
        call FS_TO_BASIC
        scf
        ret
.ok:    call FP_LDONE                        ; P6.6: a LOAD that ends well signs the head
        pop af
        or a
        ret

; FP_LDONE (P6.6): a LOAD that dropped the old program is over: bank 2 clears the mark and signs the head. Destroys AF, HL.
FP_LDONE:
        ld a,(SRC_LOADING)
        or a
        ret z
        call FARCALL
        DB BANK_SRC
        DW SRC_E_LOADED
        ret

; FS_PARSE: HL -> the opening quote. The name rules only, no file access. Out: NC, DETOK_BUF = the name (zero ended, capitals, default extension added),
; FS_VOLN, FS_KIND, FS_CSTART, FS_CLEN set; or carry, A = 3 (bad name) or 14 (syntax).
FS_PARSE:
        call FP_NAME
        ret c
        push de
        push bc
        call FP_QUAL
        pop bc
        pop de
        ret c
        bit 0,c
        jr z,.def
        ld a,(FS_VOLN)                       ; P9.1: a name with its own extension; a net name (C = 1 from FN_NAME) takes no CODE or ARRAY (23)
        cp 2
        jr c,.ok
        ld a,(FS_KIND)
        or a
        jr z,.ok
        ld a,3
        scf
        ret
.ok:    or a
        ret
.def:   ld hl,FX_BAS
        ld a,(FS_KIND)
        or a
        jr z,.cpy
        ld hl,FX_TAP
        dec a
        jr z,.cpy
        call SF_EXT                          ; P5.3: .ARR; P6.6b: .LNS
.cpy:   ld bc,5
        ldir
        or a
        ret

FP_SKIP: ld a,(hl)
        cp ' '
        ret nz
        inc hl
        jr FP_SKIP

; FP_NAME: HL -> '"'. Out NC: DETOK_BUF = name, FS_VOLN, HL after the closing quote, DE -> the name's zero, C = 1 if it has a dot.
; Rules: optional c: or m: (any case), 1-8 characters, optionally a dot and 1-3, each A-Z 0-9 _ -, folded to capitals. Carry, A = 3 (bad name) or 14 (no closing quote).
FP_NAME: inc hl
        ld a,(hl)
        or a
        jp z,.syn                            ; a quote at the very end of the line: no name, no closing quote (review L5: never read past the line's zero)
        xor a
        ld (FS_VOLN),a
        inc hl
        ld a,(hl)
        dec hl
        cp ':'
        jr nz,.nopfx
        ld a,(hl)
        or $20
        cp 'm'
        jr nz,.nm
        ld a,1
        ld (FS_VOLN),a
        jr .sk
.nm:    cp 'c'
        jp nz,FN_NAME                        ; P9.1: w: and P9.2: n: (any other letter is status 3 there): the text is not copied (banks/ln_net.inc)
        DS 4,0                               ; 4 NOPs: P9.2 saved 4 B here and every later address stays (t1:p25-bank6-watched)
.sk:    inc hl
        inc hl
.nopfx: ld de,LN_DETOK_BUF
        ld bc,$0900                          ; B = characters left in this part + 1 (9: the base), C bit 0 = a dot was seen
.ch:    ld a,(hl)
        cp '"'
        jr z,.done
        or a
        jr z,.syn
        inc hl
        cp '.'
        jr nz,.nodot
        bit 0,c
        jr nz,.bad
        ld c,1
        ld b,4                               ; the extension: 3 characters
        jr .put
.nodot: cp 'a'
        jr c,.up
        cp 'z'+1
        jr nc,.up
        sub 32
.up:    cp '-'
        jr z,.cnt
        cp '_'
        jr z,.cnt
        cp '0'
        jr c,.bad
        cp '9'+1
        jr c,.cnt
        cp 'A'
        jr c,.bad
        cp 'Z'+1
        jr nc,.bad
.cnt:   dec b
        jr z,.bad
.put:   ld (de),a
        inc de
        jr .ch
.done:  inc hl
        xor a
        ld (de),a
        ld a,(LN_DETOK_BUF)
        cp '.'
        jr z,.bad
        or a
        jr z,.bad
        dec de
        ld a,(de)
        inc de
        cp '.'
        jr z,.bad
        or a
        ret
.syn:   ld a,S_SYNTAX
        scf
        ret
.bad:   ld a,3
        scf
        ret

; FP_QUAL: HL after the name. Sets FS_KIND (0 program, 1 CODE), FS_CSTART, FS_CLEN. Carry, A = 14 on any other text.
FP_QUAL: xor a
        ld (FS_KIND),a
        ld (FS_CSTART),a
        ld (FS_CSTART+1),a
        ld (FS_CLEN),a
        ld (FS_CLEN+1),a
        call FP_SKIP
        or a
        ret z
        call SF_QUAL                         ; P5.3: ARRAY name (Z = it was; carry = bad); P6.6b: ALL
        jr c,.syn
        ret z
        ld de,FK_CODE
.cmp:   ld a,(de)
        or a
        jr z,.code
        ld c,a
        ld a,(hl)
        or $20
        cp c
        jr nz,.syn
        inc hl
        inc de
        jr .cmp
.code:  ld a,1
        ld (FS_KIND),a
        ld a,(hl)
        cp ' '
        jr z,.sp
        or a
        jr nz,.syn                           ; CODE5 and CODEX are refused (review L5)
.sp:    call FP_SKIP
        or a
        ret z                                ; CODE alone
        cp ','
        jr z,.syn                            ; CODE ,5 is refused
        call FP_NUM
        jr c,.syn
        ld (FS_CSTART),de
        call FP_SKIP
        cp ','
        jr nz,.end
        inc hl
        call FP_SKIP
        sub '0'
        cp 10
        jr nc,.syn                           ; CODE 5, is refused
        call FP_NUM
        jr c,.syn
        ld (FS_CLEN),de
        call FP_SKIP
.end:   or a
        ret z
.syn:   ld a,S_SYNTAX
        scf
        ret

; FP_NUM: HL -> text (spaces skipped). Out: DE = the number (0 if none), HL after the digits, carry = over 65,535.
FP_NUM: call FP_SKIP
        ld de,0
.d:     sub '0'
        cp 10
        ret nc
        push hl
        ld h,d
        ld l,e
        add hl,hl
        jr c,.ov
        ld b,h
        ld c,l
        add hl,hl
        jr c,.ov
        add hl,hl
        jr c,.ov
        add hl,bc
        jr c,.ov
        ld c,a
        ld b,0
        add hl,bc
        jr c,.ov
        ex de,hl
        pop hl
        inc hl
        ld a,(hl)
        jr .d
.ov:    pop hl
        ret

; FP_RANGE: HL = start, DE = length (not 0). Out: NC if the range lies in $4000-$9FFF, or in the 21 user characters LN_UDG_TABLE..LN_UDG_RUN_END-1 ($F180-$F227), or in $FF00-$FFFF, and ends at or before $10000; else carry.
; Not $0000-$3FFF (the bank is shown at $2000-$3FFF, ROM below), not $A000-$DFFF (P4.4b, owner ruling Q2: the live run tables, control stack and operand stack;
; VERIFY goes through this check too) and not $E000-$F17F or $F228-$FEFF (P4.2 H1; P6.1 H1: $F228-$F4FF holds the line buffers and SRC_SCR again: the fixed RAM cells moved there (system variables, VM and compiler cells,
; the three buffers, the label table below the user characters), the gate cells $F500-$F504 and the machine stack: a LOAD over them breaks the command that is running).
; $F180-$F227 (the 21 user characters) and $FF00-$FFFF stay. DE is kept; BC is not.
FP_RANGE:
        ld a,h
        cp $40
        ret c
        ld b,h                               ; BC = the start
        ld c,l
        add hl,de                            ; HL = the end (exclusive), low 16 bits
        jr nc,.in
        ld a,h
        or l
        scf
        ret nz                               ; past $10000
.in:    dec hl                               ; HL = the last byte (an end of $10000 gives $FFFF)
        ld a,b
        cp HIGH LN_SYSVARS_BASE              ; $E0
        jr nc,.hi                            ; starts at $E000 or above
        ld a,h
        cp HIGH LN_RUN_BASE                  ; $A0
        ccf
        ret c                                ; ends at $A000 or above and starts below $E000: it touches the run region $A000-$DFFF
.ok:    jp MAP_STOCK3                        ; P4.5: accepted: slots 2-4 show stock RAM for the transfer (NC, DE kept); FS_FILE's .fin puts them back
.hi:    cp $FF
        jr z,.ok                             ; starts in $FF00-$FFFF: fine
        cp HIGH LN_UDG_TABLE                 ; $F1
        jr c,.bad                            ; starts below the user characters
        jr nz,.s2
        ld a,c
        cp LOW LN_UDG_TABLE                  ; $80
        jr c,.bad
.s2:    ld a,h                               ; P6.1 code review H1: the last byte must be below $F228 (LN_UDG_RUN_END): $F228-$F4FF now holds the line buffers and SRC_SCR
        cp HIGH LN_UDG_RUN_END               ; $F2
        jr c,.ok
        jr nz,.bad
        ld a,l
        cp LOW LN_UDG_RUN_END                ; $28
        jr c,.ok
.bad:   scf                                  ; it touches $E000-$F17F or $F228-$FEFF
        ret
        ASSERT LN_SYSVARS_BASE == $E000 && LOW LN_SYSVARS_BASE == 0   ; P4.2 code review L1: the low bound is the sysvars' base
        ASSERT HIGH LN_UDG_TABLE == $F1 && LOW LN_UDG_TABLE == $80      ; P4.2 H1: one ASSERT per bound
        ASSERT HIGH LN_UDG_RUN_END == $F2 && LOW LN_UDG_RUN_END == $28
        ASSERT LN_UDG_TABLE == $F180 && LN_UDG_RUN_END == $F228

; ---- programs ----
FP_OPEN: ld hl,LN_DETOK_BUF                  ; D = mode (1 read, 2 write)
        ld a,(FS_VOLN)
        or $80
        ld b,a
        ld c,FH
        ld a,d
        jp FS_OPEN

; SAVE: each line's text and its CR, one FS_WRITE a line (P6.1: the lines come from the source blocks through SRC_E_GET / SRC_E_NEXT into LN_TOKEN_BUF, the text NUL-ended: the CR goes over the NUL).
FP_SAVE_BAS:
        ld d,2
        call FP_OPEN
        ret c
        ld de,0
        ld hl,LN_TOKEN_BUF
        call FARCALL
        DB BANK_SRC
        DW SRC_E_GET
.l:     jr c,.end
        ld c,a
        ld b,0
        ld hl,LN_TOKEN_BUF
        add hl,bc
        ld (hl),13
        inc bc
        ld d,b
        ld e,c                               ; DE = the line's bytes: the text and its CR
        ld hl,LN_TOKEN_BUF
        ld c,FH
        call FS_WRITE
        ret c
        ld hl,LN_TOKEN_BUF
        call FARCALL
        DB BANK_SRC
        DW SRC_E_NEXT
        jr .l
.end:   ld c,FH
        jp FS_CLOSE

; VERIFY: the file must be exactly the bytes SAVE would write.
FP_VER_BAS:
        ld d,1
        call FP_OPEN
        ret c
        ld de,0
        ld hl,LN_TOKEN_BUF
        call FARCALL
        DB BANK_SRC
        DW SRC_E_GET
.l:     jr c,.end
        ld c,a
        ld b,0
        ld hl,LN_TOKEN_BUF
        add hl,bc
        ld (hl),13
        inc bc                               ; BC = the line's bytes: the text and its CR (at most 256)
        DS 1,0                               ; pad (VERIFY only): keeps FS_READ's call off the watched $263E (t1:p25-bank6-watched)
        push bc
        ld d,b
        ld e,c
        ld hl,LN_CHUNK_BUF
        ld c,FH
        call FS_READ
        pop bc
        ret c
        ld a,d
        or e
        jr nz,.vf                            ; the file ends inside this line
        ld hl,LN_TOKEN_BUF
        ld de,LN_CHUNK_BUF
.c:     ld a,(de)
        cp (hl)
        jr nz,.vf
        inc hl
        inc de
        dec bc
        ld a,b
        or c
        jr nz,.c
        ld hl,LN_TOKEN_BUF
        call FARCALL
        DB BANK_SRC
        DW SRC_E_NEXT
        jr .l
.vf:    ld a,S_VFAIL
        scf
        ret
.end:   ld hl,LN_CHUNK_BUF
        ld de,1
        ld c,FH
        call FS_READ
        ret c
        ld a,d
        or e
        jp z,LC_VF                           ; one byte more in the file than the program holds
        ld c,FH
        jp FS_CLOSE

; LOAD: the old program is dropped at the first successful read (a failure before that leaves it alone); from then on any failure leaves the empty program.
FP_LOAD_BAS:
        ld d,1
        call FP_OPEN
        ret c
        ld hl,1
        ld (LN_TOKEN_BUF),hl                 ; the line being built: 2 bytes of length (text + CR), the text; 1 = no text yet
.rd:    ld hl,LN_CHUNK_BUF
        ld de,256
        ld c,FH
        call FS_READ
        ret c
        ld a,(FS_TOUCH)
        or a
        call z,SF_GUARD                      ; P6.6b: a session file is refused before the old program goes; else FP_RESET
        push de                              ; the bytes NOT read (not 0 = the end of the file)
        ld hl,256
        or a
        sbc hl,de
        ld b,h
        ld c,l
        ld hl,LN_CHUNK_BUF
.b:     ld a,b
        or c
        jr z,.got
        ld a,(hl)
        inc hl
        call FP_LCHAR
        jr c,.pf
        dec bc
        jr .b
.got:   pop de
        ld a,d
        or e
        jr z,.rd
        ld a,13                              ; the end of the file ends the last line
        call FP_LCHAR
        ret c
        ld c,FH
        jp FS_CLOSE
.pf:    pop de
        ret

; FP_RESET: the empty program (no source block, no code, compile or data bank), the pool ceiling back, FS_TOUCH = 1. Keeps DE and HL.
FP_RESET:
        push hl
        push de
        call FW_CLOSEALL                     ; P8.3: LOAD of a program closes the user handles
        call FARCALL                         ; P6.1: every source block back to the manager (the floor falls to 4)
        DB BANK_SRC
        DW SRC_E_FREE
        call FARCALL                         ; P6.5 b: the old program's run data banks (bank 0), then its code chain and compile banks (bank 3), as V2_CLEAR_ARRAYS orders them
        DB 0
        DW ARR_E_RESET
        call FARCALL
        DB BANK_COMPILE
        DW B3_E_SYM_RESET
        pop de
        ld hl,LN_PROG_AREA_START
        ld (LN_PROG_END),hl
        ld hl,LN_SOURCE_END
        ld (LN_VARS_START),hl
        ld a,1
        ld (FS_TOUCH),a
        ld (SRC_LOADING),a                   ; P6.6 2.1: a load is open (FP_LDONE ends it)
        pop hl
        ret

; FP_LCHAR: A = a byte of the file. Keeps BC, HL. Out: NC; or carry, A = 12 (a line over 255 characters, or a $00 byte) or 15 (program full).
; CR, LF and CRLF end a line; blank lines are skipped. P6.1: the line being built is [length:2][text...] in LN_TOKEN_BUF, the length 16-bit (the text + 1 for the CR: 1 = no text yet, 256 = 255 characters);
; at the end of a line the CR goes after the text and the text is appended to the source blocks (SRC_E_PUT at index SRC_LINES).
FP_LCHAR:
        push bc
        push hl
        cp 13
        jr z,.eol
        cp 10
        jr z,.eol
        or a
        jr z,.bad
        ld c,a
        ld hl,(LN_TOKEN_BUF)
        ld a,h
        or a
        jr nz,.bad                           ; 255 characters taken already: a 256th is a bad file
        ld e,l
        ld d,0
        inc hl
        ld (LN_TOKEN_BUF),hl
        ld hl,LN_TOKEN_BUF+1
        add hl,de
        ld (hl),c
        jr .ok
.eol:   ld hl,(LN_TOKEN_BUF)
        ld a,l
        dec a
        or h
        jr z,.ok                             ; no text: a blank line
        ex de,hl
        ld hl,LN_TOKEN_BUF+1
        add hl,de
        ld (hl),13
        ld de,(SRC_LINES)
        ld hl,LN_TOKEN_BUF+2
        call FARCALL
        DB BANK_SRC
        DW SRC_E_PUT
        ld hl,1
        ld (LN_TOKEN_BUF),hl
        jr c,.full
.ok:    or a
.x:     pop hl
        pop bc
        ret
.full:  ld a,S_FULL
        jr .err
.bad:   ld a,S_BADFILE
.err:   scf
        jr .x

; ---- CODE: a stock .TAP CODE file: a 19-byte header block, then the data block (docs/parts/P2.5.md "Formats") ----
FP_SAVE_CODE:
        ld hl,(FS_CLEN)
        ld a,h
        or l
        jp z,LC_SYN                          ; (n + 2 must fit 16 bits: FP_RANGE's $4000 floor already limits n to 49,152, so no separate test; review L2)
        ld hl,(FS_CSTART)
        ld de,(FS_CLEN)
        call FP_RANGE
        jp c,LC_SYN
        ld hl,LN_CHUNK_BUF
        ld (hl),19
        inc hl
        ld (hl),0
        inc hl
        ld (hl),0                            ; the flag: a header
        inc hl
        ld (hl),3                            ; type CODE
        inc hl
        ld de,LN_DETOK_BUF
        ld b,10
.nm:    ld a,(de)
        cp '.'
        jr z,.pad
        or a
        jr z,.pad
        inc de
        ld (hl),a
        inc hl
        dec b
        jr nz,.nm
        jr .nl
.pad:   ld a,' '
.p1:    ld (hl),a
        inc hl
        djnz .p1
.nl:    ld de,(FS_CLEN)
        ld (hl),e
        inc hl
        ld (hl),d
        inc hl
        ld de,(FS_CSTART)
        ld (hl),e
        inc hl
        ld (hl),d
        inc hl
        ld (hl),0                            ; param 2: 32768, stock's value for CODE
        inc hl
        ld (hl),$80
        inc hl
        ld b,18
        ld de,LN_CHUNK_BUF+2
        xor a
.x:     ex de,hl
        xor (hl)
        inc hl
        ex de,hl
        djnz .x
        ld (hl),a                            ; the header's parity
        ld d,2
        call FP_OPEN
        ret c
        ld hl,LN_CHUNK_BUF
        ld de,21
        ld c,FH
        call FS_WRITE
        ret c
        ld hl,(FS_CLEN)
        inc hl
        inc hl
        ld (LN_CHUNK_BUF),hl                 ; the data block: n + 2, the flag $FF
        ld a,$FF
        ld (LN_CHUNK_BUF+2),a
        ld hl,LN_CHUNK_BUF
        ld de,3
        ld c,FH
        call FS_WRITE
        ret c
        ld hl,(FS_CSTART)
        ld de,(FS_CLEN)
        ld c,FH
        call FS_WRITE
        ret c
        call FP_XOR
        ld (LN_CHUNK_BUF),a
        ld hl,LN_CHUNK_BUF
        ld de,1
        ld c,FH
        call FS_WRITE
        ret c
        ld c,FH
        jp FS_CLOSE
LC_SYN: ld a,S_SYNTAX
        scf
        ret

; FP_XOR: A = $FF xor (FS_CSTART .. +FS_CLEN), the data block's parity.
FP_XOR: ld hl,(FS_CSTART)
        ld bc,(FS_CLEN)
        ld a,$FF
.l:     xor (hl)
        inc hl
        dec bc
        ld d,a
        ld a,b
        or c
        ld a,d
        jr nz,.l
        ret

; LOAD / VERIFY "n" CODE [start[,length]]: FS_KIND bit 7 = VERIFY.
FP_LOAD_CODE:
        ld d,1
        call FP_OPEN
        ret c
        ld hl,LN_CHUNK_BUF
        ld de,24                             ; the header block (21), the data block's length (2) and flag (1)
        ld c,FH
        call FS_READ
        ret c
        ld a,d
        or e
        jp nz,LC_BAD
        ld hl,LN_CHUNK_BUF
        ld a,(hl)
        cp 19
        jp nz,LC_BAD
        inc hl
        ld a,(hl)
        inc hl
        or (hl)                              ; the length's high byte and the flag are 0
        jp nz,LC_BAD
        inc hl
        ld a,(hl)
        cp 3
        jp nz,LC_BAD
        ld b,19
        ld hl,LN_CHUNK_BUF+2
        xor a
.x:     xor (hl)
        inc hl
        djnz .x
        jp nz,LC_BAD                         ; flag .. parity xor to 0
        ld hl,(LN_CHUNK_BUF+14)              ; n
        ld a,h
        or l
        jp z,LC_BAD
        ld de,2
        add hl,de
        jp c,LC_BAD
        ld de,(LN_CHUNK_BUF+21)
        or a
        sbc hl,de
        jp nz,LC_BAD                         ; the data block's length must be n + 2
        ld a,(LN_CHUNK_BUF+23)
        inc a
        jp nz,LC_BAD                         ; the data flag $FF
        ld hl,(LN_CHUNK_BUF+14)
        ld de,(FS_CLEN)
        ld a,d
        or e
        jr z,.nolen
        or a
        sbc hl,de                            ; a typed length must hold the file's n
        jr c,.nolen
        jp nz,LC_BAD
.nolen: ld hl,(LN_CHUNK_BUF+14)
        ld (FS_CLEN),hl
        ld hl,(FS_CSTART)
        ld a,h
        or l
        jr nz,.hs
        ld hl,(LN_CHUNK_BUF+16)              ; no start typed: the header's
.hs:    ld (FS_CSTART),hl
        ld de,(FS_CLEN)
        call FP_RANGE
        jp c,LC_BAD
        ld a,(FS_KIND)
        rla
        jr c,.ver
        ld hl,(FS_CSTART)
        ld de,(FS_CLEN)
        ld c,FH
        call FS_READ
        ret c
        jr .par                              ; (a file cut inside the data block: the parity read below finds nothing and gives 12; a test of its own here could not differ, review L1 noTrunc)
.ver:   call FP_CVER
        ret c
.par:   call FP_XOR
        ld (FP_XACC),a
        ld hl,LN_CHUNK_BUF
        ld de,1
        ld c,FH
        call FS_READ
        ret c
        ld a,d
        or e
        jp nz,LC_BAD
        ld a,(FP_XACC)
        ld b,a
        ld a,(LN_CHUNK_BUF)
        cp b
        jp nz,LC_BAD
        ld c,FH
        jp FS_CLOSE
LC_VF:  ld a,S_VFAIL
        scf
        ret
LC_BAD: ld a,S_BADFILE
        scf
        ret

; FP_CVER: compare the file's next FS_CLEN bytes with RAM at FS_CSTART, 256 at a time. Out: NC equal; carry, A = 13 (a byte differs), 12 (file short) or the driver's status.
FP_CVER:
        ld hl,(FS_CSTART)
        ld de,(FS_CLEN)
.l:     ld a,d
        or e
        ret z
        push hl
        push de
        ld bc,256
        ld a,d
        or a
        jr nz,.b
        ld b,0
        ld c,e
.b:     push bc
        ld d,b
        ld e,c
        ld hl,LN_CHUNK_BUF
        ld c,FH
        call FS_READ
        pop bc
        jr c,.dr
        ld a,d
        or e
        jr nz,.sh
        pop de
        pop hl
        push de
        push bc
        ld de,LN_CHUNK_BUF
.c:     ld a,(de)
        cp (hl)
        jr nz,.mm
        inc hl
        inc de
        dec bc
        ld a,b
        or c
        jr nz,.c
        pop bc
        pop de
        ex de,hl
        or a
        sbc hl,bc
        ex de,hl
        jr .l
.mm:    pop bc
        pop de
        jp LC_VF
.sh:    pop de
        pop hl
        jp LC_BAD
.dr:    pop de
        pop hl
        ret

FX_BAS: DB ".BAS",0
FX_TAP: DB ".TAP",0
FK_CODE: DB "code",0
FP_END:
    DS 2,$FF                             ; P9.1: keeps the code after it off $2AAD and $2AB0 (t1:p25-bank6-watched)
    INCLUDE "banks/ln_arrfile.inc"       ; P5.3: SAVE / LOAD ... ARRAY
