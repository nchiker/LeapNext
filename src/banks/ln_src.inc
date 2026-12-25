; LeapNext P6.1 (docs/parts/P6.1.md, plan review H1, M1, M2, M4): the source blocks. The program text is a chain of 8 KB banks, each holding whole records [length:2][text][CR] after an 8-byte header
; (next bank, previous bank, records, bytes used, 2 reserved). Included by bank 2, the names bank (banks/bank2-names.asm; P6.1 bank-2 ruling: bank 4's gap held 1,126 B, the store is about 1,350 B). Every far entry shows one block over slot 3 ($6000-$7FFF) while it works and puts the pool pair back
; before it returns (R4: no pointer into the window survives a return). Claims come first, the relink last (R6): carry = refused, nothing changed. The DMA moves the tails (place 1 to place 1: no window needed).
; Text in and out: NUL-terminated (a CR also ends the text going in), at most 255 characters.
SS_BLK      EQU SRC_SCR + 0      ; 1: the block in hand
SS_IDX      EQU SRC_SCR + 1      ; 2: the index
SS_TXT      EQU SRC_SCR + 3      ; 2: the new text (0 = delete)
SS_S        EQU SRC_SCR + 5      ; 2: bytes of the new record (n + 3; 0 = delete)
SS_SO       EQU SRC_SCR + 7      ; 2: bytes of the old record (0 = none); on entry $FFFF = the record at the index
SS_P        EQU SRC_SCR + 9      ; 2: the window address of the edit point
SS_DB       EQU SRC_SCR + 11     ; 1: the DMA target bank
SS_N2       EQU SRC_SCR + 12     ; 1: the second block in hand
SS_TMP      EQU SRC_SCR + 13     ; 2
SS_USED     EQU SRC_SCR + 15     ; 2: the used bytes after the edit
SS_DESC     EQU SRC_SCR + 17     ; 12: the DMA descriptor
SS_CNT      EQU SRC_SCR + 29     ; 2: the records of the left half of a split
SS_SPL      EQU SRC_SCR + 31     ; 2: the window address where it splits
SS_RLEN     EQU SRC_SCR + 33     ; 2: the bytes of the right half
SS_RLN      EQU SRC_SCR + 35     ; 2: its records
SS_O        EQU SRC_SCR + 37     ; 1: the old next block
SS_X        EQU SRC_SCR + 38     ; 1: the earlier block of a merge
SS_LY       EQU SRC_SCR + 39     ; 2: the later block's records
SS_SF       EQU SRC_SCR + 41     ; 1: the right half's bank + 1 after a split (0 = no split)
    ASSERT SS_SF + 1 <= SRC_SCR + SRC_SCR_SIZE

; SRC_MAP: A = a bank -> slot 3 shows it (R8: after a not-busy poll). Keeps BC, DE, HL; destroys AF.
SRC_MAP:
    push de
    push af
    call CHIP_IDLE
    pop af
    ld e,a
    call MAP_S3
    pop de
    ret
; SRC_DONE: the end of every far entry: the pool pair back, AF kept.
SRC_DONE:
    push af
    call CHIP_IDLE
    call MAP_P3
    pop af
    ret

; SRC_DMA (the only code of this file that writes the register pair; t0 R3 allowance): HL = 12 descriptor bytes -> go, loop while MORE. Carry = refused (ERROR: nothing moved: DMA.md "Rules").
SRC_DMA:
    ld a,$F2
    out ($27),a
    xor a
    out ($2F),a                      ; index 0
    ld a,$F3
    out ($27),a
    ld b,12
.d: ld a,(hl)
    out ($2F),a
    inc hl
    djnz .d
.go:
    ld a,$F1
    out ($27),a
    ld a,1
    out ($2F),a                      ; GO
    in a,($2F)                       ; status
    rrca
    jr c,.go                         ; bit 0: MORE
    rrca
    ret                              ; bit 1 (ERROR) -> carry

; SRC_A24: A = a bank, HL = a window address -> (DE)... = place 1, the 3-byte address bank * 8192 + (HL & $1FFF); DE moved on 4. Destroys AF, B, HL.
SRC_A24:
    ld b,a
    ld a,1
    ld (de),a
    inc de
    ld a,l
    ld (de),a
    inc de
    ld a,h
    and $1F
    ld h,a
    ld a,b
    rrca
    rrca
    rrca
    and $E0
    or h
    ld (de),a
    inc de
    ld a,b
    rrca
    rrca
    rrca
    and $1F
    ld (de),a
    inc de
    ret
; SRC_MOVE: A = the source bank, HL = its window address, SS_DB = the target bank, DE = its window address, BC = bytes (not 0) -> carry = refused.
SRC_MOVE:
    push bc
    push de
    ld de,SS_DESC
    call SRC_A24
    ld a,(SS_DB)
    pop hl
    call SRC_A24
    pop bc
    ld a,c
    ld (de),a
    inc de
    ld a,b
    ld (de),a
    inc de
    xor a
    ld (de),a
    inc de
    ld (de),a                        ; byte 11 = 0
    ld hl,SS_DESC
    jp SRC_DMA

; SRC_LOC: DE = an index -> carry = past SRC_LINES. Else SS_BLK = its block (shown), HL = SS_P = the window address of its record (the end of the records when DE = SRC_LINES). Needs SRC_NBLK not 0.
SRC_LOC:
    ld a,(SRC_NBLK)
    or a
    scf
    ret z                            ; no block: no record
    ld hl,(SRC_LINES)
    or a
    sbc hl,de
    ret c
    jr z,.end
    ld a,(SRC_HEAD)
.hop:
    ld (SS_BLK),a
    call SRC_MAP
    ld hl,(SRC_WIN + 2)
    ld a,e
    sub l
    ld a,d
    sbc a,h
    jr c,.in                         ; the index is in this block
    ld a,e
    sub l
    ld e,a
    ld a,d
    sbc a,h
    ld d,a
    ld a,(SRC_WIN)                   ; SB_NEXT
    jr .hop
.in:
    ld hl,SRC_REC
.w: ld a,d
    or e
    jr z,.got
    ld c,(hl)
    inc hl
    ld b,(hl)
    inc hl
    add hl,bc
    dec de
    jr .w
.end:
    ld a,(SRC_TAIL)
    ld (SS_BLK),a
    call SRC_MAP
    ld hl,(SRC_WIN + 4)
    ld de,SRC_REC
    add hl,de
.got:
    ld (SS_P),hl
    or a
    ret

; ---- the readers ----
SRC_X_GET:                           ; DE = index, HL = the buffer -> the text, NUL-ended; A = its length; carry = no such record (the buffer holds the empty text). The cursor goes on to the next one.
    ld (SS_IDX),de
    push hl
    call SRC_LOC
    pop hl
    jp c,SRC_NONE
    ld a,(SS_BLK)
    ld (SRC_CUR_BLK),a
    ld de,(SS_P)
    ld (SRC_CUR_PTR),de
    ld de,(SS_IDX)
    ld (SRC_CUR_IDX),de
    call SRC_COPY
    jp SRC_DONE
SRC_X_NEXT:                          ; HL = the buffer -> the record after the last one returned (as SRC_X_GET)
    call SRC_COPY
    jp SRC_DONE
    DS 6,0                           ; P6.1 (bank-2 ruling): pad (never executed) so that no instruction starts at a watched address after it (t1:p33-banks-watched); the clamp below moved them
SRC_COPY:
    ld de,(SRC_CUR_IDX)
    push hl
    ld hl,(SRC_LINES)
    or a
    sbc hl,de
    pop hl
    jr c,SRC_NONE
    jr z,SRC_NONE
    ld a,(SRC_CUR_BLK)
    call SRC_MAP
    push hl
    ld hl,(SRC_WIN + 4)
    ld de,SRC_REC
    add hl,de
    ex de,hl                         ; DE = the end of the records
    ld hl,(SRC_CUR_PTR)
    or a
    sbc hl,de
    ld hl,(SRC_CUR_PTR)
    jr c,.have
    ld a,(SRC_WIN)                   ; the next block
    ld (SRC_CUR_BLK),a
    call SRC_MAP
    ld hl,SRC_REC
.have:
    ld c,(hl)
    inc hl
    ld b,(hl)
    inc hl
    push hl
    add hl,bc
    ld (SRC_CUR_PTR),hl
    pop hl
    pop de                           ; DE = the buffer
    dec bc                           ; BC = the text
    ld a,b                           ; P6.1 (memory safety): a corrupt length (over 256, or 0) cannot overrun the caller's 256 B buffer: at most 255 characters are copied
    or a
    jr z,.bounded
    ld bc,255
.bounded:
    ld a,c
    push af
    ld a,b
    or c
    jr z,.nul
    ldir
.nul:
    xor a
    ld (de),a
    ld hl,(SRC_CUR_IDX)
    inc hl
    ld (SRC_CUR_IDX),hl
    pop af
    or a
    ret
    DS 2, $FF                               ; P12.7: no instruction starts at a fetch-watched address (t1:p33-banks-watched); FONT: 4 -> 2 B (the name row)
SRC_NONE:
    xor a
    ld (hl),a
    scf
    ret

    DS 1, $FF                        ; P12.5b: this pad and the two below keep bank 2's code off the watched fetch addresses (t1:p33-banks-watched, t2:p23-registry (5))
; ---- the writers ----
SRC_X_PUT:                           ; DE = index (SRC_LINES = append), HL = the text -> carry = refused (PROGRAM FULL), nothing changed
    ld (SS_TXT),hl
    ld (SS_IDX),de
    ld hl,(SRC_LINES)
    or a
    sbc hl,de
    ld hl,0
    jr z,.set                        ; append: no old record
    dec hl                           ; $FFFF: the record at the index (a past-the-end index is refused by SRC_LOC)
.set:
    ld (SS_SO),hl
    jr SRC_GO
SRC_X_INS:                           ; DE = index (SRC_LINES = append), HL = the text
    ld (SS_TXT),hl
    ld (SS_IDX),de
    ld hl,0
    ld (SS_SO),hl
    jr SRC_GO
SRC_X_DEL:                           ; DE = index -> carry = no such record
    ld (SS_IDX),de
    ld hl,(SRC_LINES)
    or a
    sbc hl,de
    jr c,.no
    jr z,.no
    nop                              ; P6.1 (bank-2 ruling): a pad so that no instruction starts at the watched $25D4 (t1:p33-banks-watched)
    ld hl,0
    ld (SS_TXT),hl
    dec hl
    ld (SS_SO),hl
    jr SRC_GO
.no:
    scf
    ret
SRC_GO:
    ld hl,$FFFF
    ld (SRC_CUR_IDX),hl              ; any edit makes the reader's cursor stale (the editor's V2_COPY_RECORD then finds the record by its index)
    call SRC_EDIT
    call SRC_SIGN_HEAD
    jp SRC_DONE
; SRC_SIGN_HEAD: the chain is whole again: its head is signed (no block, or a LOAD open: nothing). Keeps the flags and A; destroys HL.
SRC_SIGN_HEAD:
    push af
    ld a,(SRC_LOADING)
    or a
    jr nz,.none                      ; code review M2: the head stays unsigned until the LOAD ends
    ld a,(SRC_NBLK)
    or a
    jr z,.none
    ld a,(SRC_HEAD)
    call SRC_MAP
    ld a,(SRC_HEAD)
    call SRC_SIGN
.none:
    pop af
    ret
; SRC_UNSIGN (P6.6 2.4, code review M2): a change rewrites several header fields and moves records, so a Reset in the middle could pass the walk with a line lost and another doubled. The head is unsigned from the first write to a
; block of the chain until SRC_SIGN_HEAD: a Reset then gives the empty program. Not called before the line search, which changes nothing. SS_BLK is shown again. A LOAD open: nothing (the head is unsigned already).
; Destroys AF, HL.
SRC_UNSIGN:
    ld a,(SRC_LOADING)
    or a
    ret nz
    ld a,(SRC_HEAD)
    call SRC_MAP
    ld hl,0
    ld (SRC_WIN + 6),hl
    ld a,(SS_BLK)
    jp SRC_MAP

    DS 4, $FF                        ; P12.5b: a pad (as above)
; SRC_EDIT: SS_IDX, SS_TXT (0 = delete) and SS_SO (0, or $FFFF = the record at the index) set. Carry = refused.
SRC_EDIT:
    xor a
    ld (SS_SF),a
    ld hl,(SS_TXT)
    ld bc,0
    ld a,h
    or l
    jr z,.s
    call SRC_TLEN                    ; BC = the characters
    inc bc
    inc bc
    inc bc                           ; + the 2 length bytes and the CR
.s: ld (SS_S),bc
    ld a,(SRC_NBLK)
    or a
    jr nz,.have
    call SRC_FIRST                   ; the first block, lazily (D4)
    ret c
.have:
    ld de,(SS_IDX)
    call SRC_LOC
    ret c
    ld hl,(SS_SO)
    ld a,h
    or l
    jr z,.sized
    ld hl,(SS_P)
    ld c,(hl)
    inc hl
    ld b,(hl)
    inc bc
    inc bc
    ld (SS_SO),bc                    ; the old record: its length + 2
    jr .room
.sized:
    ld hl,(SRC_LINES)                ; a record that adds a line: not past 32,767
    ld de,SRC_MAX_LINES
    or a
    sbc hl,de
    scf
    ret z
.room:
    nop                              ; P6.1 (bank-2 ruling): two pads so that no instruction starts at the watched $263E (t1:p33-banks-watched)
    nop
    ld hl,(SS_S)
    ld de,(SS_SO)
    or a
    sbc hl,de                        ; d
    ld de,(SRC_WIN + 4)
    add hl,de
    ld (SS_USED),hl                  ; the bytes used after the edit, if it fits
    ld de,SRC_CAP + 1
    or a
    sbc hl,de
    jp c,SRC_FIT
    ld hl,(SS_IDX)                   ; no room: at the chain's end a fresh block (no split) ...
    ld de,(SRC_LINES)
    or a
    sbc hl,de
    jr nz,.split
    call SRC_NEWTAIL
    ret c
    ld hl,(SS_S)
    ld (SS_USED),hl
    jp SRC_FIT
.split:                              ; ... else the block splits at the half
    call SRC_CLAIM
    ret c
    ld (SS_N2),a
    ld hl,(SRC_WIN + 4)
    srl h
    rr l
    ld de,SRC_REC
    add hl,de
    ex de,hl                         ; DE = the half
    ld hl,SRC_REC
    ld bc,0
.walk:
    push bc
    ld c,(hl)
    inc hl
    ld b,(hl)
    inc hl
    add hl,bc
    pop bc
    inc bc
    ld a,l
    sub e
    ld a,h
    sbc a,d
    jr c,.walk                       ; HL = the first record boundary at or past the half, BC = the records before it
    ld (SS_SPL),hl
    ld (SS_CNT),bc
    ld hl,(SRC_WIN + 4)
    ld de,SRC_REC
    add hl,de
    ld de,(SS_SPL)
    or a
    sbc hl,de
    ld (SS_RLEN),hl                  ; the right half's bytes
    ld b,h
    ld c,l
    ld a,(SS_N2)
    ld (SS_DB),a
    ld a,(SS_BLK)
    ld hl,(SS_SPL)
    ld de,SRC_REC
    call SRC_MOVE
    jr nc,.moved
    ld a,(SS_N2)                     ; refused: the claim goes back, nothing changed
    call SRC_FREE1
    scf
    ret
.moved:
    call SRC_UNSIGN                  ; the new block is filled; the chain changes from here
    ld a,(SRC_WIN)
    ld (SS_O),a
    ld hl,(SRC_WIN + 2)
    ld de,(SS_CNT)
    or a
    sbc hl,de
    ld (SS_RLN),hl
    ld a,(SS_N2)                     ; the new block's header
    ld b,a
    inc b
    ld a,b
    ld (SS_SF),a
    dec b
    ld a,b
    call SRC_MAP
    ld a,(SS_O)
    ld (SRC_WIN),a
    ld a,(SS_BLK)
    ld (SRC_WIN + 1),a
    ld hl,(SS_RLN)
    ld (SRC_WIN + 2),hl
    ld hl,(SS_RLEN)
    ld (SRC_WIN + 4),hl
    ld a,(SS_N2)
    call SRC_SIGN                    ; P6.6 (plan review H1): a split writes its own header, so it signs here
    ld a,(SS_BLK)                    ; the left block's
    call SRC_MAP
    ld a,(SS_N2)
    ld (SRC_WIN),a
    ld hl,(SS_CNT)
    ld (SRC_WIN + 2),hl
    ld hl,(SS_SPL)
    ld de,SRC_REC
    or a
    sbc hl,de
    ld (SRC_WIN + 4),hl
    ld a,(SS_O)                      ; the old next block points back to the new one (or the tail moves)
    cp $FF
    jr z,.tail
    call SRC_MAP
    ld a,(SS_N2)
    ld (SRC_WIN + 1),a
    jr .half
.tail:
    ld a,(SS_N2)
    ld (SRC_TAIL),a
.half:
    ld hl,(SS_P)                     ; the edit goes in the half that holds its offset: before the split left, from it right
    ld de,(SS_SPL)
    or a
    sbc hl,de
    jr c,.left
    ld de,SRC_REC
    add hl,de
    ld (SS_P),hl
    ld a,(SS_N2)
    ld (SS_BLK),a
.left:
    ld a,(SS_BLK)
    call SRC_MAP
    ld hl,(SS_S)
    ld de,(SS_SO)
    or a
    sbc hl,de
    ld de,(SRC_WIN + 4)
    add hl,de
    ld (SS_USED),hl
    ; falls into SRC_FIT

; SRC_FIT: the edit in place in SS_BLK (shown): move the tail by d with the DMA, write the record, the header's used and records, the lines. Then the merge checks after a shrink.
SRC_FIT:
    call SRC_UNSIGN
    ld hl,(SS_S)
    ld de,(SS_SO)
    or a
    sbc hl,de
    jr z,.write                      ; d = 0
    ld hl,(SS_P)
    add hl,de                        ; HL = the tail's start (P + old size)
    push hl
    ld de,SRC_REC
    or a
    sbc hl,de
    ex de,hl
    ld hl,(SRC_WIN + 4)
    or a
    sbc hl,de
    ld b,h
    ld c,l                           ; BC = the tail's bytes
    pop hl
    ld a,b
    or c
    jr z,.write
    push bc
    push hl
    ld hl,(SS_S)
    ld de,(SS_P)
    add hl,de
    ex de,hl                         ; DE = P + the new size
    pop hl
    pop bc
    ld a,(SS_BLK)
    ld (SS_DB),a
    call SRC_MOVE
    ret c
.write:
    ld hl,(SS_S)
    ld a,h
    or l
    jr z,.hdr
    ld hl,(SS_P)
    call SRC_WREC
.hdr:
    ld hl,(SS_USED)
    ld (SRC_WIN + 4),hl
    ld hl,(SS_S)
    ld a,h
    or l
    ld de,$FFFF
    jr z,.adj                        ; a delete: one line less
    ld hl,(SS_SO)
    ld a,h
    or l
    ld de,1
    jr z,.adj                        ; an insert: one more
    ld e,d                           ; a replace: DE = 0
.adj:
    ld hl,(SRC_WIN + 2)
    add hl,de
    ld (SRC_WIN + 2),hl
    ld hl,(SRC_LINES)
    add hl,de
    ld (SRC_LINES),hl
    ld hl,(SS_S)
    ld de,(SS_SO)
    or a
    sbc hl,de
    jr nc,.grew
    jp SRC_SHRUNK

.grew:                              ; a split left the right half R beside the old next block, and the left half L beside its previous block P: merge each pair that fits (H1: the pair rule holds after a split on both sides; code review H2)
    ld a,(SS_SF)
    or a
    ret z
    dec a
    ld (SS_X),a                      ; R
    call SRC_PAIR
    jr nc,.left
    ld a,(SS_X)
    call SRC_MERGE                   ; R takes the old next block
    ret c
.left:
    ld a,(SS_X)
    call SRC_MAP
    ld a,(SRC_WIN + 1)               ; L = R's previous (the left half)
    call SRC_MAP
    ld a,(SRC_WIN + 1)               ; P = L's previous
    cp $FF
    ret z
    ld (SS_X),a
    call SRC_PAIR                    ; P and L
    ret nc
    ld a,(SS_X)
    jp SRC_MERGE                     ; P takes L

; SRC_SHRUNK (plan review H1): SS_BLK shrank. Empty: released (the only block stays). Else it takes its next block if the two fit in C - 258, then the result goes into the previous one if they fit: every adjacent pair stays over C - 258.
SRC_SHRUNK:
    ld hl,(SRC_WIN + 2)
    ld a,h
    or l
    jr nz,.pair
    ld a,(SRC_NBLK)
    cp 1
    ret z
    ld a,(SS_BLK)
    jp SRC_UNLINK
.pair:
    ld a,(SS_BLK)
    call SRC_PAIR
    jr nc,.prev
    ld a,(SS_BLK)
    call SRC_MERGE
    ret c
.prev:
    ld a,(SS_BLK)
    call SRC_MAP
    ld a,(SRC_WIN + 1)
    cp $FF
    ret z
    ld (SS_X),a
    call SRC_PAIR
    ret nc
    ld a,(SS_X)
    ; falls into SRC_MERGE

; SRC_MERGE: A = a block X, Y = its next: Y's records go to the end of X (DMA), X's header grows, Y is unlinked and released. Carry = the DMA was refused (nothing changed).
SRC_MERGE:
    ld (SS_X),a
    call SRC_MAP
    ld hl,(SRC_WIN + 4)
    ld (SS_TMP),hl                   ; used(X)
    ld a,(SRC_WIN)
    ld (SS_N2),a
    call SRC_MAP
    ld hl,(SRC_WIN + 2)
    ld (SS_LY),hl
    ld bc,(SRC_WIN + 4)              ; used(Y) = the bytes to move
    ld (SS_USED),bc
    ld a,b
    or c
    jr z,.hdr
    ld a,(SS_X)
    ld (SS_DB),a
    ld hl,(SS_TMP)
    ld de,SRC_REC
    add hl,de
    ex de,hl
    ld hl,SRC_REC
    ld a,(SS_N2)
    call SRC_MOVE
    ret c
.hdr:
    ld a,(SS_X)
    call SRC_MAP
    ld hl,(SRC_WIN + 4)
    ld de,(SS_USED)
    add hl,de
    ld (SRC_WIN + 4),hl
    ld hl,(SRC_WIN + 2)
    ld de,(SS_LY)
    add hl,de
    ld (SRC_WIN + 2),hl
    ld a,(SS_N2)
    ; falls into SRC_UNLINK

; SRC_UNLINK: A = a block: its neighbours point past it (the head or tail cell when it is first or last), and it goes back to the manager. Carry clear.
SRC_UNLINK:
    ld (SS_N2),a
    call SRC_MAP
    ld hl,(SRC_WIN)                  ; L = next, H = previous
    ld a,h
    cp $FF
    jr nz,.p
    ld a,l
    ld (SRC_HEAD),a
    jr .n
.p: call SRC_MAP
    ld a,l
    ld (SRC_WIN),a
.n: ld a,l
    cp $FF
    jr nz,.nx
    ld a,h
    ld (SRC_TAIL),a
    jr .rel
.nx:
    call SRC_MAP
    ld a,h
    ld (SRC_WIN + 1),a
.rel:
    ld a,(SS_N2)
SRC_FREE1:                           ; A = a source bank: its signature goes first (P6.6), then the bank goes back. Every release passes here; it leaves the block shown (the callers map again or end in SRC_DONE)
    push af
    call SRC_MAP
    ld hl,0
    ld (SRC_WIN + 6),hl
    pop af
    call FARCALL
    DB 0
    DW MGR_E_RELEASE_ONE
    or a
    ret

; SRC_PAIR: A = a block X -> carry = it has a next block Y and used(X) + used(Y) <= C - 258.
SRC_PAIR:
    call SRC_MAP
    ld a,(SRC_WIN)
    cp $FF
    ret z
    ld hl,(SRC_WIN + 4)
    ld (SS_TMP),hl
    call SRC_MAP
    ld hl,(SRC_WIN + 4)
    ld de,(SS_TMP)
    add hl,de
    ld de,SRC_MERGE_MAX + 1
    or a
    sbc hl,de
    ret

; SRC_CLAIM: a source block from the manager (bank 0). Carry = refused; else A = the bank.
SRC_CLAIM:
    call FARCALL
    DB 0
    DW MGR_E_CLAIM_SRC
    ret
; SRC_HDR: A = a bank, C = its previous bank ($FF = none) -> shown over slot 3 and SS_BLK, an empty header (next $FF). HL = SRC_REC.
SRC_HDR:
    ld (SS_BLK),a
    call SRC_MAP
    ld hl,SRC_WIN
    ld (hl),$FF
    inc hl
    ld (hl),c
    inc hl
    xor a
    ld b,6
.z: ld (hl),a
    inc hl
    djnz .z
    ld a,(SS_BLK)
    call SRC_SIGN
    ld hl,SRC_REC
    ret
; SRC_SIGN: A = the bank shown over slot 3: sign it (P6.6 2.1). Destroys AF, HL.
SRC_SIGN:
    ld h,a
    ld a,(SRC_LOADING)
    or a
    jr z,.sign
    ld a,(SRC_HEAD)
    cp h
    jr nz,.sign
    ld hl,0                          ; the head while a LOAD is open: unsigned (2.1)
    jr .put
.sign:
    ld a,h
    xor SRC_SIG_XOR
    ld h,a
    ld l,SRC_SIG
.put:
    ld (SRC_WIN + 6),hl
    ret
; SRC_X_LOADED: a LOAD that started storing has ended, well or not (a failed one has emptied the program first): the mark goes and the head is signed.
SRC_X_LOADED:
    xor a
    ld (SRC_LOADING),a
    call SRC_SIGN_HEAD
    jp SRC_DONE
; SRC_FIRST: the first block (D4: lazily): head = tail. Carry = refused.
SRC_FIRST:
    call SRC_CLAIM
    ret c
    ld (SRC_HEAD),a
    ld (SRC_TAIL),a
    ld c,$FF
    jr SRC_HDR
; SRC_NEWTAIL: a block after the tail (shown, empty, SS_BLK, SS_P). Carry = refused.
SRC_NEWTAIL:                         ; (P6.6: the new block's header is written first and linked last)
    call SRC_CLAIM
    ret c
    ld b,a
    ld a,(SRC_TAIL)
    ld c,a
    ld a,b
    call SRC_HDR                     ; SS_BLK = the new block
    ld a,(SRC_TAIL)
    call SRC_MAP
    ld a,(SS_BLK)
    ld (SRC_WIN),a
    ld (SRC_TAIL),a
    call SRC_MAP
    ld hl,SRC_REC
    ld (SS_P),hl
    or a
    ret
; SRC_TLEN: HL = a text -> BC = its characters (up to a NUL or CR). Keeps HL.
SRC_TLEN:
    ld bc,0
    push hl
.l: ld a,(hl)
    or a
    jr z,.d
    cp $0D
    jr z,.d
    inc hl
    inc bc
    jr .l
.d: pop hl
    ret
; SRC_WREC: HL = a window address: the record [text + CR : 2][text][CR] from SS_TXT, SS_S bytes.
SRC_WREC:
    ld bc,(SS_S)
    dec bc
    dec bc
    ld (hl),c
    inc hl
    ld (hl),b
    inc hl
    ex de,hl
    ld hl,(SS_TXT)
    dec bc
    ld a,b
    or c
    jr z,.cr
    ldir
.cr:
    ld a,$0D
    ld (de),a
    ret

SRC_X_FREE:                          ; every block back to the manager (NEW, the start of a LOAD): the floor falls with the last
    ld a,(SRC_NBLK)
    or a
    ret z
    ld a,(SRC_HEAD)
.l: ld (SS_BLK),a
    call SRC_MAP
    ld a,(SRC_WIN)
    ld (SS_N2),a
    ld a,(SS_BLK)
    call SRC_FREE1
    ld a,(SS_N2)
    cp $FF
    jr nz,.l
    ld hl,0
    ld (SRC_LINES),hl
    dec hl
    ld (SRC_CUR_IDX),hl              ; the reader's cursor is stale
    jp SRC_DONE
