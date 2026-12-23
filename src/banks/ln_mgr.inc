; LeapNext P5.1: the memory manager (docs/parts/P5.1.md; PLAN 1.6, OD19). Bank 0. One owner of every added-RAM bank that is not fixed: a bitmap (1 = free), the logical map, claims by holder, a floor.
; Claims and releases happen in main code only (R1: the ISR reads no manager state). No owner table: a bank's owner is the structure that lists it (the WIN_* cells, the shim, MGR_STMT, the two ends of the map).
; Every claim counts first and then commits: carry set = refused, nothing changed. The count cells are the authority (0 = nothing held), so zeroed cells release nothing.
    ASSERT $ <= MGR_E_INIT
    DS MGR_E_INIT - $, $FF
E_MGR_INIT:       JP MGR_INIT
E_MGR_CLAIM_STMT: JP MGR_CLAIM_STMT
E_MGR_CLAIM_DATA: JP MGR_CLAIM_DATA
E_MGR_CLAIM_CSP:  JP MGR_CLAIM_CSP
E_MGR_RELEASE:    JP MGR_RELEASE
E_MGR_FREE:       JP MGR_FREE
    ASSERT E_MGR_INIT == MGR_E_INIT && E_MGR_CLAIM_STMT == MGR_E_CLAIM_STMT && E_MGR_CLAIM_DATA == MGR_E_CLAIM_DATA
E_MGR_FILL:       JP MGR_FILL
E_ARR_DIM:        JP ARR_B_DIMW        ; P5.2 (banks/ln_arr.inc)
E_ARR_LOAD:       JP ARR_B_LOAD
E_ARR_FREE:       JP ARR_B_FREE
E_ARR_RESET:      JP ARR_B_RESET       ; P5.3
E_ARR_BIND:       JP ARR_B_BIND
E_ARR_CLEAR:      JP ARR_B_CLEAR
E_ARR_NEW:        JP ARR_B_NEW
E_ARR_FIND:       JP ARR_B_FIND
E_ARR_COUNT:      JP ARR_B_COUNT
E_ARR_STAGE:      JP ARR_B_STAGE
E_ARR_COMMIT:     JP ARR_B_COMMIT
E_ARR_CHECK:      JP ARR_B_BIND.check  ; P5.3: carry = a shape differs, nothing written
E_FMT:            JP B0_FLOAT_TO_STRING ; P5.3b: the float formatter
E_CHIME:          JP B0_CHIME           ; P5.3b: the boot chime
E_STR_GROW:       JP B0_STR_GROW        ; P5.4: a string variable's block grows (banks/ln_heap.inc)
E_STR_INSTR:      JP B0_STR_INSTR       ; P5.4: INSTR
E_MGR_CLAIM_SRC:  JP MGR_CLAIM_SRC      ; P6.1: a source block
E_MGR_RELEASE_ONE: JP MGR_RELEASE_ONE   ; P6.1: one source block back
E_MGR_CLAIM_CODE: JP MGR_CLAIM_CODE     ; P6.3: a code bank
E_MGR_RELEASE_CODE: JP MGR_RELEASE_CODE ; P6.3: the code chain back
    ASSERT E_MGR_CLAIM_SRC == MGR_E_CLAIM_SRC && E_MGR_RELEASE_ONE == MGR_E_RELEASE_ONE
    ASSERT E_MGR_CLAIM_CODE == MGR_E_CLAIM_CODE && E_MGR_RELEASE_CODE == MGR_E_RELEASE_CODE
    ASSERT E_FMT == FMT_E_FLOAT && E_CHIME == CHIME_E
    ASSERT E_MGR_CLAIM_CSP == MGR_E_CLAIM_CSP && E_MGR_RELEASE == MGR_E_RELEASE && E_MGR_FREE == MGR_E_FREE && E_MGR_FILL == MGR_E_FILL

; MGR_FILL: FILL with its scratch claimed for the statement (P5.1 step b; plan review M2). In: B5_E_FILL's (A = the print attribute, S5_A0.. the values). Out: carry set = refused (the claim: OP_FILL raises error 64), nothing drawn.
; The claim by the chip's mode: the stack bank and 1 band (modes 1-2: MODE 0 is chip mode 2), 2 bands (3-4) or 3 (5-6). The release covers FILL's normal end and its BREAK exit (both return here).
MGR_FILL:
    push af
    ld a,(TXT_MODE)
    ld b,2
    cp 3
    jr c,.claim
    inc b
    cp 5
    jr c,.claim
    inc b
.claim:
    call MGR_CLAIM_STMT
    jr c,.refused
    pop af
    CALL FARCALL
    DB 5
    DW B5_E_FILL
    push af
    ld a,MGR_H_STMT
    call MGR_RELEASE
    pop af
    ret
.refused:
    pop bc                          ; (the flags stay: carry set)
    ret

; MGR_INIT: cold start, after WIN_BOOT (WIN_FIT and the window cells set; never below 64 banks). Destroys AF, BC, DE, HL.
; Free = banks 0 .. fitted-1, less the shim's slot-0 copy (fitted-1, computed as the shim computes it: no cell holds it) and the three window banks (read from their cells).
MGR_INIT:
    ld hl,RAM_MAP
    ld de,RAM_MAP + 1
    ld bc,RAM_MAP_SIZE - 1
    ld (hl),$FF
    ldir
    ld a,(WIN_POOL_LO)
    ld (hl),a                       ; P6.2 (D13): HL = RAM_MAP + $FF after the LDIR: compile bank 255 is the pool-low bank
    ld hl,RAM_MGR
    ld de,RAM_MGR + 1
    ld bc,RAM_MGR_SIZE - 1
    ld (hl),0
    ldir
    ld hl,MGR_STMT
    ld b,4
.stmt:
    ld (hl),$FF
    inc l
    djnz .stmt
    ld a,MGR_FLOOR_BANKS
    ld (MGR_FLOOR),a
    ld a,$FE
    ld (MGR_CSP_BASE),a             ; P6.2 (D13): claims start at $FE
    ld hl,$FFFF
    ld (SRC_CUR_IDX),hl             ; P6.1 code review M1: the reader's cursor is invalid until the first read (0 would read as "index 0 is at block 0, pointer 0")
    ld a,(WIN_FIT)
    or a
    ret z
    ld b,a
    ld c,0
.give:
    ld a,c
    call MGR_GIVE
    inc c
    djnz .give
    ld a,(WIN_FIT)
    dec a
    call MGR_TAKE                   ; the shim's copy bank
    ld a,(WIN_POOL_LO)
    call MGR_TAKE
    ld a,(WIN_POOL_HI)
    call MGR_TAKE
    ld a,(WIN_CODE)
    call MGR_TAKE                   ; ($FF, no bank, is over MGR_MAX_BANKS: ignored)
    ret

; MGR_BIT: A = a bank (< MGR_MAX_BANKS) -> HL = its bitmap byte, A = its mask. Destroys E, F.
MGR_BIT:
    ld e,a
    rrca
    rrca
    rrca
    and $1F
    add a,LOW MGR_BITMAP
    ld l,a
    ld h,HIGH MGR_BITMAP
    ld a,e
    and 7
    ld e,a
    ld a,1
    ret z
.shift:
    add a,a
    dec e
    jr nz,.shift
    ret

; MGR_GIVE / MGR_TAKE: bank A becomes free / taken and the free count follows; a bank already so, or no bank (>= MGR_MAX_BANKS), changes nothing. Keep BC, D. Destroy AF, E, HL.
MGR_GIVE:
    cp MGR_MAX_BANKS
    ret nc
    call MGR_BIT
    ld e,a
    and (hl)
    ret nz
    ld a,e
    or (hl)
    ld (hl),a
    ld hl,MGR_FREE_CNT
    inc (hl)
    ret
MGR_TAKE:
    cp MGR_MAX_BANKS
    ret nc
    call MGR_BIT
    ld e,a
    and (hl)
    ret z
    ld a,e
    cpl
    and (hl)
    ld (hl),a
    ld hl,MGR_FREE_CNT
    dec (hl)
    ret

; MGR_HIGHEST / MGR_LOWEST: take the highest / lowest free bank -> A. The caller has checked the count: at least one bit is set. Keep B, D. Destroy F, C, E, HL.
MGR_HIGHEST:
    ld hl,MGR_BITMAP + MGR_BITMAP_SIZE - 1
.byte:
    ld a,(hl)
    or a
    jr nz,.found
    dec l
    jr .byte
.found:
    ld c,7
.bit:
    add a,a
    jr c,MGR_GOT
    dec c
    jr .bit
MGR_LOWEST:
    ld hl,MGR_BITMAP
.byte:
    ld a,(hl)
    or a
    jr nz,.found
    inc l
    jr .byte
.found:
    ld c,0
.bit:
    rrca
    jr c,MGR_GOT
    inc c
    jr .bit
MGR_GOT:                            ; L = the byte, C = the bit
    ld a,l
    sub LOW MGR_BITMAP
    add a,a
    add a,a
    add a,a
    add a,c
    ld c,a
    call MGR_TAKE
    ld a,c
    ret

; MGR_CLAIM_STMT: B = 1-4 banks for one statement, may use the floor -> MGR_STMT[0..B-1] (highest first), MGR_STMT_N = B, carry clear. Carry: B is 0 or over 4, a statement claim is held already, or fewer than B free.
; Destroys AF, BC, DE, HL.
MGR_CLAIM_STMT:
    ld a,b
    dec a
    cp 4
    ccf
    ret c
    ld a,(MGR_STMT_N)
    or a
    jr nz,MGR_REFUSE
    ld a,(MGR_FREE_CNT)
    cp b
    ret c
    ld a,b
    ld (MGR_STMT_N),a
    ld d,LOW MGR_STMT
.one:
    call MGR_HIGHEST
    ld h,HIGH MGR_STMT
    ld l,d
    ld (hl),a
    inc d
    djnz .one
    or a
    ret
MGR_REFUSE:
    scf
    ret

; MGR_ROOM: B = banks wanted: carry = more than the free banks above the floor. Destroys AF.
MGR_ROOM:
    call MGR_FREE
    cp b
    ret

; MGR_CLAIM_DATA / MGR_CLAIM_CSP: B banks, never into the floor, lowest bank first -> appended to the data end of the map (upward) / the compile end (downward). Carry: not enough, nothing changed.
; The two ends cannot run into each other: at most 224 banks, 256 entries. Destroys AF, BC, DE, HL.
MGR_CLAIM_DATA:
    call MGR_ROOM
    ret c
    inc b
    dec b
    ret z
.one:
    call MGR_LOWEST
    ld c,a
    ld hl,MGR_DATA_N
    ld a,(MGR_DATA_BASE)
    add a,(hl)
    inc (hl)
    ld l,a
    ld h,HIGH RAM_MAP
    ld (hl),c
    djnz .one
    or a
    ret
MGR_CLAIM_CSP:
    call MGR_ROOM
    ret c
    inc b
    dec b
    ret z
.one:
    call MGR_LOWEST
    ld c,a
    ld hl,MGR_CSP_N
    ld a,(MGR_CSP_BASE)
    sub (hl)
    inc (hl)
    ld l,a
    ld h,HIGH RAM_MAP
    ld (hl),c
    djnz .one
    or a
    ret

; MGR_RELEASE: A = the holder (MGR_H_STMT, MGR_H_DATA, MGR_H_CSP): all its banks free, its entries $FF, its count 0. A count of 0 (or another A) does nothing. Keeps BC, DE, HL; carry clear.
MGR_RELEASE:
    push bc
    push de
    push hl
    or a
    jr z,.stmt
    cp MGR_H_DATA
    jr z,.data
    cp MGR_H_CSP
    jr z,.csp
.out:
    pop hl
    pop de
    pop bc
    or a
    ret
.stmt:
    ld hl,MGR_STMT_N
    ld a,MGR_STMT & $FF
    ld d,HIGH MGR_STMT
    ld c,1
    jr .go
.data:
    ld hl,MGR_DATA_N
    ld a,(MGR_DATA_BASE)
    ld d,HIGH RAM_MAP
    ld c,1
    jr .go
.csp:
    ld hl,MGR_CSP_N
    ld a,(MGR_CSP_BASE)
    ld d,HIGH RAM_MAP
    ld c,$FF
.go:                                ; HL = the count cell, D:A = the first entry, C = the step
    ld e,a
    ld a,(hl)
    or a
    jr z,.out
    ld b,a
    ld (hl),0
.one:
    ld a,(de)
    push af
    ld a,$FF
    ld (de),a
    pop af
    push de
    call MGR_GIVE                   ; ($FF is no bank: the second check)
    pop de
    ld a,e
    add a,c
    ld e,a
    djnz .one
    jr .out

; P6.1 (docs/parts/P6.1.md 2.7, plan review M2, L1): the source holder. The owner list is the chain (bank 4 walks it); here are the claim of one block and the release of one.
; MGR_CLAIM_SRC: -> A = the lowest free bank (as data claims), carry clear; the editor may take the bank at the floor but never FILL's 4: carry (nothing changed) when 4 or fewer banks are free.
; The first block raises the floor to 5 (the editor's share, 1). Destroys BC, DE, HL.
MGR_CLAIM_SRC:
    ld a,(MGR_FREE_CNT)
    cp MGR_FLOOR_BANKS + 1
    ret c
    call MGR_LOWEST
.count:                             ; (P6.6: MGR_SRC_TAKE joins here) A = the bank taken
    ld c,a
    ld hl,SRC_NBLK
    ld a,(hl)
    inc (hl)
    or a
    jr nz,.done
    ld hl,MGR_FLOOR
    inc (hl)
.done:
    ld a,c
    or a
    ret
; MGR_RELEASE_ONE: A = a source bank: free, count down; the last block lowers the floor again. A count of 0 changes nothing. Destroys AF, E, HL.
MGR_RELEASE_ONE:
    call MGR_GIVE
    ld hl,SRC_NBLK
    ld a,(hl)
    or a
    ret z
    dec (hl)
    ret nz
    ld hl,MGR_FLOOR
    dec (hl)
    or a
    ret

; MGR_FREE: -> A = free banks above the floor (0 if the floor is not covered), carry clear. Destroys F.
MGR_FREE:
    push hl
    ld hl,MGR_FLOOR
    ld a,(MGR_FREE_CNT)
    sub (hl)
    pop hl
    ret nc
    xor a
    ret

    ASSERT E_ARR_DIM == ARR_E_DIM && E_ARR_LOAD == ARR_E_LOAD && E_ARR_FREE == ARR_E_FREE
    ASSERT E_ARR_RESET == ARR_E_RESET && E_ARR_BIND == ARR_E_BIND && E_ARR_CLEAR == ARR_E_CLEAR && E_ARR_NEW == ARR_E_NEW
    ASSERT E_ARR_FIND == ARR_E_FIND && E_ARR_COUNT == ARR_E_COUNT && E_ARR_STAGE == ARR_E_STAGE && E_ARR_COMMIT == ARR_E_COMMIT && E_ARR_CHECK == ARR_E_CHECK
