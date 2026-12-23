; LeapNext P6.6 (step 11a; docs/parts/P6.6.md 2.2, 2.3): the program comes back after Reset. Included by bank 2 after ln_src.inc (it shares SRC_MAP, SRC_DONE and the SS_ scratch).
; SRC_X_RECOVER: the one far entry, called once by V2_SHELL_ENTRY before anything can claim a bank (after MGR_INIT: exactly the usable banks are free). N held: no search. The first chain in bank order that passes every check, and has a line,
; is taken back through the manager; then every signature in a bank still free is cleared, so only one chain stays signed. Nothing is said about a chain that fails. A check never reads past the block's window.
    DS 2, $FF                        ; P6.6: keeps this file off the watched $2AAD / $2AB0 (t1:p33-banks-watched)
SRC_X_RECOVER:
    ld a,$7F
    in a,($FE)                       ; port $7FFE, the row SPACE SYM M N B
    bit 3,a
    jr z,.clear                      ; N held: start empty
    xor a
    ld (SS_N2),a                     ; no signed bank seen yet
    ld b,0                           ; B = the bank tried as a head
.next:
    ld a,b
    call SRC_SIGNED
    jr nz,.skip
    ld a,1
    ld (SS_N2),a
    ld a,(SRC_WIN + 1)
    inc a                            ; SB_PREV = $FF: a head
    jr nz,.skip
    push bc
    ld a,b
    call SRC_CHECK
    pop bc
    jr c,.skip
    ld a,(SS_TMP)                    ; the lines of the chain
    ld hl,SS_TMP + 1
    or (hl)
    jr z,.clear                      ; a good chain with no lines: no program, nothing taken
    ld a,b
    call SRC_ADOPT
    jr .clear
.skip:
    inc b
    ld a,b
    cp MGR_MAX_BANKS
    jr c,.next
    ld a,(SS_N2)
    or a
    jp z,SRC_DONE                    ; nothing is signed (every ordinary start): no second pass (the boot's 90 frames)
.clear:                              ; the chain taken is no longer free, so it keeps its signatures
    ld b,0
.c: ld a,b
    call SRC_SIGNED
    jr nz,.cn
    ld hl,0
    ld (SRC_WIN + 6),hl
.cn:
    inc b
    ld a,b
    cp MGR_MAX_BANKS
    jr c,.c
    jp SRC_DONE

; SRC_SIGNED: A = a bank -> Z = it is free in the manager's map and signed (and is shown over slot 3); NZ else. Keeps B.
SRC_SIGNED:
    cp MGR_MAX_BANKS
    jr nc,.no
    ld c,a
    rrca
    rrca
    rrca
    and $1F
    add a,LOW MGR_BITMAP
    ld l,a
    ld h,HIGH MGR_BITMAP
    ld a,c
    and 7
    ld d,a
    inc d
    ld a,(hl)
    jr .t
.s: rrca
.t: dec d
    jr nz,.s
    rrca                             ; carry = the bank's bit
    jr nc,.no
    ld a,c
    call SRC_MAP
    ld a,c
    xor SRC_SIG_XOR
    ld h,a
    ld l,SRC_SIG
    ld de,(SRC_WIN + 6)
    or a
    sbc hl,de
    ret
.no:
    or $FF
    ret

; SRC_CHECK: A = a head -> carry = the chain is bad; else SS_TMP = its lines. SS_BLK = the block in hand, SS_X = the one before it ($FF), SS_CNT = the records still to come.
; Every block: free and signed; SB_PREV = the block we came from (so a chain cannot loop); SB_USED <= SRC_CAP; records of 1-256 B after their length, the last a CR, walking exactly to SB_USED, SB_LINES of them; in a chain of two
; or more, at least one. At most SRC_MAX_LINES in all.
SRC_CHECK:
    ld (SS_BLK),a
    ld hl,0
    ld (SS_TMP),hl
    ld a,$FF
    ld (SS_X),a
.blk:
    ld a,(SS_BLK)
    call SRC_SIGNED
    jp nz,.bad
    ld a,(SS_X)
    ld hl,SRC_WIN + 1
    cp (hl)
    jp nz,.bad
    ld hl,(SRC_WIN + 2)              ; SB_LINES
    ld (SS_CNT),hl
    ld a,h
    or l
    jr nz,.used
    ld hl,(SRC_WIN)                  ; an empty block is good only alone: no next and no previous
    ld a,h
    and l
    inc a
    jp nz,.bad
.used:
    ld de,(SRC_WIN + 4)              ; DE = the bytes still to walk
    ld hl,SRC_CAP
    or a
    sbc hl,de
    jp c,.bad
    ld hl,SRC_REC
.rec:
    ld a,d
    or e
    jr z,.end
    dec de                           ; the two length bytes
    ld a,d
    or e
    jp z,.bad
    dec de
    ld c,(hl)
    inc hl
    ld b,(hl)
    inc hl                           ; BC = the record's length: 1-256
    ld a,b
    or a
    jr nz,.high
    or c
    jp z,.bad
    jr .len
.high:
    dec a
    or c
    jp nz,.bad
.len:
    ex de,hl
    or a
    sbc hl,bc
    ex de,hl
    jp c,.bad                        ; it runs past SB_USED
    add hl,bc
    dec hl
    ld a,(hl)
    inc hl
    cp $0D
    jp nz,.bad
    push hl
    ld hl,(SS_CNT)
    dec hl
    ld (SS_CNT),hl
    pop hl
    jr .rec
.end:
    ld hl,(SS_CNT)
    ld a,h
    or l
    jp nz,.bad
    ld hl,(SRC_WIN + 2)
    ld de,(SS_TMP)
    add hl,de                        ; (SB_LINES is at most 2,728 here: no carry)
    bit 7,h
    jp nz,.bad                       ; past 32,767
    ld (SS_TMP),hl
    ld a,(SRC_WIN)
    cp $FF
    ret z                            ; (carry clear)
    ld hl,SS_BLK
    ld c,(hl)
    ld (hl),a
    ld a,c
    ld (SS_X),a
    jp .blk
.bad:
    scf
    ret

; SRC_ADOPT: A = the head of a checked chain, SS_TMP = its lines: each bank is taken through bank 0 (which counts it and raises the floor as a first claim does), and the chain's cells are set. The reader's cursor stays invalid (MGR_INIT).
SRC_ADOPT:
    ld (SRC_HEAD),a
.t: ld (SS_BLK),a
    call SRC_MAP
    ld a,(SRC_WIN)
    ld (SS_X),a
    ld a,(SS_BLK)
    call FARCALL
    DB 0
    DW MGR_E_SRC_TAKE
    ld a,(SS_BLK)
    ld (SRC_TAIL),a
    ld a,(SS_X)
    cp $FF
    jr nz,.t
    ld hl,(SS_TMP)
    ld (SRC_LINES),hl
    ret
