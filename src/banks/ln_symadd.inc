; P12.5b size pick 6 (docs/parts/P12.5b_size_review.md 4; docs/parts/P12.8b_plan_review.md 4): adding a symbol, moved from rom/exrom_v2_symtab.asm (bank 3 keeps SYM_FIND, its CS_HASH and a far-call stub SYM_ADD).
; Behaviour and bytes written are unchanged. Slot 2 (compile banks) is shown by CC_SHOW (banks/ln_compcold.inc). No RST $08/$20 here. Entries at CC_SYMADD_ADDR / CC_REPAIR_ADDR (include/ln_srcapi.inc).
    INCLUDE "include/ln_symhash.inc"                    ; CS_TOP, HASH_MASK, HASH_MIN, CS_HASH_BODY

; [cap][error code when the cap is reached], per kind. R10.7 P3: the run-time
; tables are sized from the compiler's counts, so the only remaining caps are the
; one-byte symbol operand (255 per kind) less the round-robin temp slots that
; follow the numeric (float temps) and string (string temps) variables.
SYM_CAPS_X:
        db 0, 16, 1             ; numbers: count (0, 16) = 16 x 252 = 4,032 names
        db 0, 16, 1             ; strings
        db 255, 15, 39          ; arrays: count 4,095 = $FFF (id $FFF stays unused, P6.2 ruling; the census answer is in P6.2b.md)
        db 255, 15, 39          ; string arrays
        db 0, 0, 0              ; labels: none

; CS_GROW -- the log needs the next bank (L-1 of SYM_END_V's). Out: carry clear, A = that L: held (claimed now unless a failed statement's undo left it held, M4); carry = refused (the caller raises 62). Keeps BC (the far call does not).
CS_GROW_X:
        push bc
        ld a,(SYM_END_V+2)
        dec a
        push af
        ld c,a
        ld a,(MGR_CSP_BASE)
        sub c                   ; k = the claim number of L
        ld hl,MGR_CSP_N
        cp (hl)
        jr c,.have              ; k < the banks held
        ld b,1
        call FARCALL
        DB 0
        DW MGR_E_CLAIM_CSP
        jr c,.nope
.have:
        pop af
        pop bc
        or a
        ret
.nope:
        pop af
        pop bc
        scf
        ret

; HASH_LINK -- the record at HL (slot 2 shows its bank D = L) goes to the head of its bucket. Out: slot 2 shows the record's bank again. Destroys AF, BC, DE, HL.
HASH_LINK_X:
        push hl
        push de
        inc hl
        ld c,(hl)               ; kind
        inc hl
        ld b,(hl)               ; name length
        ld de,SYM_NAME_OFS-2
        add hl,de               ; -> the name
        call CS_HASH_X
        pop bc                  ; B = L
        pop de                  ; DE = the record
        push de
        ld a,CS_L0
        call CC_SHOW
        ld a,(hl)
        ld (hl),e
        ld e,a                  ; E = the old head's lo
        inc hl
        ld c,(hl)               ; C = its hi
        ld (hl),d
        inc hl
        ld d,(hl)               ; D = its L
        ld (hl),b
        ld a,b
        call CC_SHOW
        pop hl
        inc hl
        inc hl
        inc hl
        inc hl
        inc hl                  ; next (P6.2b: the index is 2 bytes)
        ld (hl),e
        inc hl
        ld (hl),c
        inc hl
        ld (hl),d
        ret

; HASH_BUILD -- (re)build the index from the log: clear the buckets, link every record oldest first, then the flag and HASH_N. Destroys AF, BC, DE, HL; slot 2 is left on a compile bank.
HASH_BUILD_X:
        ld a,CS_L0
        call CC_SHOW
        ld hl,CS_LOWIN
        ld de,CS_LOWIN+1
        ld bc,3*HASH_BUCKETS-1
        ld (hl),0
        ldir
        ld hl,CS_LOG0
        ld d,CS_L0
.rec:
        ld a,(hl)
        or a
        jr z,.end
        push hl
        push de
        call HASH_LINK_X
        pop de
        pop hl
        ld a,(hl)
        add a,l
        ld l,a
        jr nc,.rec
        inc h
        jr .rec
.end:
        ld a,(SYM_END_V+2)
        cp d
        jr z,.done
        dec d
        ld a,d
        call CC_SHOW
        ld hl,CS_LOWIN
        jr .rec
.done:
        ld a,1
        ld (SYM_HASHON),a
        ld hl,(SYM_NREC)
        ld (HASH_N),hl
        ret

; COMPILER_INIT_SESSION's repair (D5): the log's terminator at SYM_END_V (an undone statement left record bytes there) and a stale index (HASH_N is not SYM_NREC: records were inserted that the undo took away).
CS_REPAIR_X:
        ld a,(SYM_END_V+2)
        call CC_SHOW
        ld hl,(SYM_END_V)
        ld (hl),0
        ld a,(SYM_HASHON)
        or a
        ret z
        ld hl,(SYM_NREC)
        ld de,(HASH_N)
        or a
        sbc hl,de
        ret z
        jp HASH_BUILD_X

; SYM_ADD -- after a not-found SYM_FIND: A = next index, C = kind, B = name length, E = size of the extra fields (zero-filled); the name pointer is still in SS_NAME.
;   success: carry clear, A = index, HL -> the extra bytes (slot 2 shows the record's bank)
;   failure: carry set,   A = the compile error code to raise (the kind's cap error, or 62 = compile memory exhausted); nothing changed
SYM_ADD_X:
        push de                 ; E = extra size
        ld l,c
        ld h,0
        ld d,h
        ld e,c
        add hl,hl
        add hl,de               ; 3 x kind
        ld de,SYM_CAPS_X
        add hl,de
        ld e,(hl)               ; cap lo
        inc hl
        ld d,(hl)               ; cap h (0 = none)
        inc hl
        ld a,(hl)               ; error code
        push af
        ld a,d
        or a
        jr z,.capok
        ld a,LOW SYM_COUNTS_H
        add a,c
        ld l,a
        ld h,HIGH SYM_COUNTS_H
        ld a,(hl)               ; the count's h
        cp d
        jr nz,.capok
        ld l,c
        ld h,HIGH SYM_COUNTS
        ld a,(hl)               ; the count's lo
        cp e
        jr nz,.capok
        pop af                  ; A = the cap's error code
        pop de
        scf
        ret
.capok:
        pop af
        pop de                  ; E = extra size
        ld a,b
        add a,SYM_NAME_OFS
        add a,e
        ld d,a                  ; D = rec_len
        push de
        ld e,a
        ld d,0
        ld hl,(SYM_END_V)
        add hl,de
        inc hl                  ; the terminator included
        ld de,CS_TOP+1
        or a
        sbc hl,de
        jr c,.fits
        call CS_GROW_X            ; the record would cross the bank edge: it starts the next bank (claimed first, nothing written yet)
        jr nc,.newbank
        pop de
        ld a,62
        scf
        ret
.newbank:
        ld (SYM_END_V+2),a
        ld hl,CS_LOWIN
        ld (SYM_END_V),hl
.fits:
        ld a,(SYM_END_V+2)
        call CC_SHOW
        pop de                  ; D = rec_len, E = extra
        ld hl,(SYM_END_V)
        push hl                 ; the record
        ld (hl),d
        inc hl
        ld (hl),c
        inc hl
        ld (hl),b
        inc hl
        call SYM_TAKE_ID_X        ; P6.2b: A = the new id's lo, D = its h (both also in SYM_ID_NEW); the kind's count moves on. Keeps BC, E, HL
        ld (hl),a               ; index lo
        inc hl
        ld (hl),d               ; index h
        inc hl
        xor a
        ld (hl),a               ; next = none
        inc hl
        ld (hl),a
        inc hl
        ld (hl),a
        inc hl
        push de
        ex de,hl
        ld hl,(SS_NAME)
        ld c,b
        ld b,0
        ldir                    ; copy the name
        ex de,hl                ; HL = first extra byte
        pop de                  ; E = extra size
        push hl                 ; -> extras
        ld a,e
        or a
        jr z,.noext
        ld b,a
.zx:
        ld (hl),0
        inc hl
        djnz .zx
.noext:
        ld (hl),0               ; terminator
        ld (SYM_END_V),hl
        ld hl,(SYM_NREC)
        inc hl
        ld (SYM_NREC),hl
        pop de                  ; -> extras
        pop hl                  ; the record
        push de
        ld a,(SYM_HASHON)
        or a
        jr z,.nohash
        ld a,(SYM_END_V+2)
        ld d,a
        call HASH_LINK_X
        ld hl,(HASH_N)
        inc hl
        ld (HASH_N),hl
        jr .done
.nohash:
        ld hl,(SYM_NREC)
        ld a,l
        cp HASH_MIN
        jr nz,.done
        ld a,h
        or a
        jr nz,.done
        call HASH_BUILD_X         ; the log has just reached HASH_MIN records
        ld a,(SYM_END_V+2)
        call CC_SHOW
.done:
        pop hl                  ; -> extras
        ld de,(SYM_ID_NEW)      ; E = the id's lo, D = its h
        ld a,e
        or a
        ret

; SYM_TAKE_ID -- C = kind. Out: A = the new id's lo, D = its h, both also in SYM_ID_NEW; the kind's count moves to the next id: numbers and strings wrap the lo at 252 (h + 1), the others at 256.
; Keeps BC, E, HL (the caller's record cursor); destroys F. (An id's lo is never 252..255 for a number or string: those are the temporaries' one-byte indexes.)
SYM_TAKE_ID_X:
        push hl
        ld a,LOW SYM_COUNTS_H
        add a,c
        ld l,a
        ld h,HIGH SYM_COUNTS_H
        ld d,(hl)               ; the id's h
        ld a,LOW SYM_COUNTS
        add a,c
        ld l,a
        ld h,HIGH SYM_COUNTS
        ld a,(hl)               ; the id's lo
        push af
        ld (SYM_ID_NEW),a
        ld a,d
        ld (SYM_ID_NEW+1),a
        ld a,(hl)
        inc a                   ; the next lo
        ld (hl),a
        ld a,c
        cp 2
        jr nc,.plain
        ld a,(hl)
        cp 252
        jr nz,.out              ; numbers, strings: below 252
        ld (hl),0
        jr .carry
.plain:
        ld a,(hl)
        or a
        jr nz,.out              ; 256 wraps to 0: h + 1
.carry:
        ld a,LOW SYM_COUNTS_H
        add a,c
        ld l,a
        ld h,HIGH SYM_COUNTS_H
        inc (hl)
.out:
        pop af
        pop hl
        ret

; CS_HASH_X -- bank 3's CS_HASH, the same bytes (include/ln_symhash.inc; t1:p62-hash compares the two bodies).
CS_HASH_X:
        CS_HASH_BODY
CS_HASH_X_END:
