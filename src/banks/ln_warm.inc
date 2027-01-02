; LeapNext P6.6 (step 11a; docs/parts/P6.6.md 2.2, 2.3; docs/parts/two-programs.md): the program comes back after Reset. Included by bank 2 after ln_src.inc (it shares SRC_MAP, SRC_DONE and the SS_ scratch).
; Two programs (docs/parts/two-programs.md): each language signs its source blocks with its own mark (SRC_SIG; the other's is SRC_SIG_OTHER). A start takes back its own chain and RESERVES the other's: those banks are marked taken
; in the manager's map (not counted as source blocks) and left signed; the ROM never reads, writes or frees them.
; SRC_X_RECOVER: the far entry called once by V2_SHELL_ENTRY before anything can claim a bank (after MGR_INIT: exactly the usable banks are free). N held: nothing of this ROM's own is taken back.
; SRC_X_RESERVE: the app build's far entry, after the loader has copied the exporter's cells over the map: the other language's chain only.
; One scan notes the first candidate head (SB_PREV = $FF) of each mark; the search for a good chain goes on from there in bank order. The first chain of a mark that passes every check and has a line is the one. Then the signature of
; every bank still free that carries either mark is cleared. Nothing is said about a chain that fails. A check never reads past the block's window.
SS_MARK     EQU SS_IDX               ; 1: the mark a chain is being checked for
SS_OWN      EQU SS_TXT               ; 1: the first own candidate head ($FF none) ...
SS_OTHER    EQU SS_TXT + 1           ; 1: ... and the first of the other language's
    DS 9, $FF                        ; P6.6: keeps this file off the watched $2AAD / $2AB0 (t1:p33-banks-watched)
SRC_X_RESERVE:
    xor a
    jr SRC_WARM
SRC_X_RECOVER:
    ld a,$7F
    in a,($FE)                       ; port $7FFE, the row SPACE SYM M N B
    and 8                            ; Z = N held: start empty
SRC_WARM:                            ; Z = take back nothing of this ROM's own
    push af
    ld hl,$FFFF
    ld (SS_OWN),hl                   ; and SS_OTHER
    xor a
    ld (SS_N2),a                     ; no signed bank seen yet
    ld b,a                           ; B = the bank in hand
.scan:
    ld a,b
    call SRC_SIGNED
    jr c,.sn
    ld hl,SS_N2
    ld (hl),h                        ; (H is not 0: a signed bank was seen)
    ld hl,SS_OWN
    cp SRC_SIG
    jr z,.mine
    inc hl
.mine:
    ld a,(SRC_WIN + 1)
    inc a                            ; SB_PREV = $FF: a head
    jr nz,.sn
    ld a,(hl)
    inc a
    jr nz,.sn                        ; not the first
    ld (hl),b
.sn:
    inc b
    ld a,b
    cp MGR_MAX_BANKS
    jr c,.scan
    ld a,(SS_N2)
    or a
    jr z,.out                        ; nothing is signed (every ordinary start): no second pass (the boot's 90 frames)
    pop af
    push af
    jr z,.other
    ld a,(SS_OWN)
    ld c,SRC_SIG
    call SRC_FIND
    call nc,SRC_ADOPT
.other:
    ld a,(SS_OTHER)
    ld c,SRC_SIG_OTHER
    call SRC_FIND
    call nc,SRC_RESERVE
    ld b,0                           ; the chains taken are no longer free, so they keep their signatures
.c: ld a,b
    call SRC_SIGNED
    jr c,.cn
    ld hl,0
    ld (SRC_WIN + 6),hl
.cn:
    inc b
    ld a,b
    cp MGR_MAX_BANKS
    jr c,.c
.out:
    pop af
    jp SRC_DONE

; SRC_FIND: A = the first bank to try as a head ($FF none), C = the mark -> carry = no good chain with lines; else A = its head and SS_TMP = its lines.
SRC_FIND:
    ld b,a
    ld a,c
    ld (SS_MARK),a
.n: ld a,b
    cp MGR_MAX_BANKS
    ccf
    ret c
    call SRC_SIGNED
    jr c,.skip
    ld hl,SS_MARK
    cp (hl)
    jr nz,.skip
    ld a,(SRC_WIN + 1)
    inc a                            ; SB_PREV = $FF: a head
    jr nz,.skip
    push bc
    ld a,b
    call SRC_CHECK
    pop bc
    jr c,.skip
    ld hl,(SS_TMP)                   ; the lines of the chain: none is no program
    ld a,h
    or l                             ; (carry clear)
    ld a,b
    ret nz
.skip:
    inc b
    jr .n

; SRC_SIGNED: A = a bank -> carry = it is taken in the manager's map or carries neither mark; else A = its mark (SRC_SIG or SRC_SIG_OTHER) and it is shown over slot 3. Keeps B.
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
    ld hl,SRC_WIN + 7
    cp (hl)
    jr nz,.no
    dec l
    ld a,(hl)
    cp SRC_SIG
    ret z                            ; (carry clear)
    cp SRC_SIG_OTHER
    ret z
.no:
    scf
    ret

; SRC_CHECK: A = a head -> carry = the chain is bad; else SS_TMP = its lines. SS_BLK = the block in hand, SS_X = the one before it ($FF), SS_CNT = the records still to come.
; The other language's chain (SS_MARK = SRC_SIG_OTHER): headers only, no record walk (the start time), and SB_LINES below 3,072; this ROM never reads those records.
; Every block: free and signed with the mark SS_MARK; SB_PREV = the block we came from (so a chain cannot loop); SB_USED <= SRC_CAP; records of 1-256 B after their length, the last a CR, walking exactly to SB_USED, SB_LINES of them; in a chain of two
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
    jp c,.bad
    ld hl,SS_MARK
    cp (hl)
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
    ld a,(SS_MARK)
    cp SRC_SIG
    jr z,.walk
    ld a,(SRC_WIN + 3)               ; SB_LINES: below 3,072 (the sum below then cannot carry)
    cp 12
    jp nc,.bad
    jr .sum
.walk:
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
.sum:
    ld hl,(SRC_WIN + 2)
    ld de,(SS_TMP)
    add hl,de                        ; (SB_LINES is at most 3,071 here: no carry)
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

; SRC_RESERVE: A = the head of the other language's checked chain: each bank is marked taken in the map (MGR_TAKE: not counted as a source block, the floor unchanged). No cell records it: the next start finds it again.
SRC_RESERVE:
    ld (SS_BLK),a
    call SRC_MAP
    ld a,(SRC_WIN)
    ld (SS_X),a
    ld a,(SS_BLK)
    call FARCALL
    DB 0
    DW MGR_E_TAKE
    ld a,(SS_X)
    cp $FF
    jr nz,SRC_RESERVE
    ret
