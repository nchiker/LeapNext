; LeapNext P5.4 (docs/parts/P5.4.md 1.2): bank 0's half of the string heap. Blocks of 16, 32, 64, 128 and 256 B (class 1-5; content up to 15, 31, 63, 127, 255), each aligned to its own size,
; in 1 KB pages taken from DS_NEXT (banks claimed with MGR_CLAIM_DATA, never into the floor). A class's free list is a chain through the free blocks' first 3 bytes; its head is in HEAP_FREE.
; A block never shrinks or moves: a variable allocates at most 5 times in a run. Bump padding (a block of a bigger class after smaller ones) is not lost: it is cut into 16-128 B blocks on their lists.
; A data address is A:HL (A = bits 16-23). ARR_B_SHOW (banks/ln_arr.inc) maps one and gives its window address. The cells are RAM_HEAP's (include/ln_ram.inc); ARR_B_RESET zeroes them.
HEAP_BLK            EQU RAM_HEAP + 19       ; 3: the block being handled (a data address)
HEAP_PTR            EQU RAM_HEAP + 22       ; 2: a list head's cell
HEAP_CLS            EQU RAM_HEAP + 24       ; 1: the class being allocated
    ASSERT RAM_HEAP_SIZE == 25

    ASSERT E_STR_GROW == STR_E_GROW && E_STR_INSTR == STR_E_INSTR   ; (the entries are in ln_mgr.inc's table)

; B0_STR_CLASS: A = a content length -> A = its class (1-5). Destroys B.
B0_STR_CLASS:
    rrca
    rrca
    rrca
    and $1F                     ; length / 8: under 2 = class 1, then one class a doubling
    ld b,1
.l:
    cp 2
    jr c,.d
    srl a
    inc b
    jr .l
.d:
    ld a,b
    ret

; B0_STR_HEAD: A = a class -> HL = its list head's cell. Destroys AF, DE.
B0_STR_HEAD:
    dec a
    ld e,a
    add a,a
    add a,e
    ld e,a
    ld d,0
    ld hl,HEAP_FREE
    add hl,de
    ret

; B0_STR_FREE: HEAP_BLK = a block, A = its class: it becomes the head of the class's list. Destroys AF, BC, DE, HL.
B0_STR_FREE:
    call B0_STR_HEAD
    ld (HEAP_PTR),hl
    ld hl,(HEAP_BLK)
    ld a,(HEAP_BLK+2)
    call ARR_B_SHOW             ; HL = the block's window address
    ex de,hl
    ld hl,(HEAP_PTR)
    ldi
    ldi
    ldi                         ; the block's first 3 bytes = the old head
    ld hl,HEAP_BLK
    ld de,(HEAP_PTR)
    ldi
    ldi
    ldi                         ; the head = the block
    ret

; B0_STR_TAKE: A = a class -> HEAP_BLK = the head of its list, the list one shorter; carry set = the list is empty. Destroys AF, BC, DE, HL.
B0_STR_TAKE:
    call B0_STR_HEAD
    ld (HEAP_PTR),hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld a,(hl)
    ld c,a
    or d
    or e
    scf
    ret z
    ex de,hl
    ld (HEAP_BLK),hl
    ld a,c
    ld (HEAP_BLK+2),a
    call ARR_B_SHOW
    ld de,(HEAP_PTR)
    ldi
    ldi
    ldi                         ; the head = the block's link
    or a
    ret

; B0_STR_ADV: DE = bytes: the bump pointer moves up; reaching the end of the 1 KB page empties it (0 = no page). Destroys AF, C, HL.
B0_STR_ADV:
    ld hl,(HEAP_BUMP)
    add hl,de
    ld a,(HEAP_BUMP+2)
    adc a,0
    ld c,a
    ld a,h
    and 3
    or l
    jr nz,.set
    ld hl,0
    ld c,0
.set:
    ld (HEAP_BUMP),hl
    ld a,c
    ld (HEAP_BUMP+2),a
    ret

; B0_STR_PAGE: a new page: the next 1 KB boundary of DS_NEXT, DS_NEXT above it, the banks claimed. Carry set = no room (nothing changed). HEAP_BUMP = the page.
B0_STR_PAGE:
    ld hl,(DS_NEXT)
    ld a,(DS_NEXT+2)
    ld de,1023
    add hl,de
    adc a,0
    ld b,a
    ld a,h
    and $FC
    ld h,a
    ld l,0                      ; B:HL = the page
    push bc
    push hl
    ld de,1024
    add hl,de
    ld a,b
    adc a,0
    push af
    push hl                     ; A:HL = the new DS_NEXT
    call ARR_B_BANKS            ; A = banks; carry = 256 or more
    jr c,.full
    ld hl,MGR_DATA_BASE
    sub (hl)
    ld hl,MGR_DATA_N
    sub (hl)                    ; the banks still needed
    jr z,.have
    jr c,.have                  ; P12.5b: a released local array leaves claimed banks above DS_NEXT
    ld b,a
    call MGR_CLAIM_DATA         ; counts first, never takes the floor
    jr c,.full
.have:
    pop hl
    pop af
    ld (DS_NEXT),hl
    ld (DS_NEXT+2),a
    pop hl
    pop bc
    ld (HEAP_BUMP),hl
    ld a,b
    ld (HEAP_BUMP+2),a
    or a
    ret
.full:
    pop hl
    pop hl
    pop hl
    pop hl
    scf
    ret

; B0_STR_BUMP: HEAP_CLS = a class: HEAP_BLK = a new block from the bump pointer (a new page when there is none); carry set = no room.
B0_STR_BUMP:
.again:
    ld hl,(HEAP_BUMP)
    ld a,(HEAP_BUMP+2)
    ld c,a
    or h
    or l
    jr nz,.have
    call B0_STR_PAGE
    ret c
    jr .again
.have:                          ; HL = the bump pointer
    ld a,(HEAP_CLS)
    ld b,a
    ld a,7
.m:
    add a,a
    inc a
    djnz .m                     ; A = the class's size - 1 (15, 31, 63, 127, 255)
    and l
    jr z,.take
    ld (HEAP_BLK),hl            ; not aligned: the bump pointer's lowest set bit is a block of a smaller class
    ld a,c
    ld (HEAP_BLK+2),a
    ld a,l
    ld b,a
    neg
    and b                       ; A = 16, 32, 64 or 128
    ld c,1
.c:
    cp 16
    jr z,.cd
    srl a
    inc c
    jr .c
.cd:
    ld a,c
    call B0_STR_FREE
    ld a,(HEAP_BUMP)
    ld b,a
    neg
    and b
    ld e,a
    ld d,0
    call B0_STR_ADV
    jr .again
.take:
    ld (HEAP_BLK),hl
    ld a,c
    ld (HEAP_BLK+2),a
    ld a,(HEAP_CLS)
    ld b,a
    ld hl,8
.s:
    add hl,hl
    djnz .s                     ; HL = 8 << class: 16 .. 256
    ex de,hl
    call B0_STR_ADV
    or a
    ret

; B0_STR_ALLOC: A = a class -> HEAP_BLK = a block of it (a free one, else a new one); carry set = no room.
B0_STR_ALLOC:
    ld (HEAP_CLS),a
    call B0_STR_TAKE
    ret nc
    jr B0_STR_BUMP

; B0_STR_PUBLISH: HL = a locator: it is set to HEAP_BLK, class HEAP_CLS. Destroys AF, B, HL.
B0_STR_PUBLISH:
    ld a,(HEAP_BLK)
    ld (hl),a
    inc hl
    ld a,(HEAP_BLK+1)
    and $1F
    ld b,a
    ld a,(HEAP_CLS)
    rrca
    rrca
    rrca                        ; class << 5
    or b
    ld (hl),a
    inc hl
    ld a,(HEAP_BLK+1)
    rlca
    rlca
    rlca
    and 7                       ; bits 13-15
    ld b,a
    ld a,(HEAP_BLK+2)
    add a,a
    add a,a
    add a,a
    or b
    ld (hl),a                   ; the logical bank
    ret

; STR_E_GROW: HL = a variable's locator, A = the length its value needs (more than its block holds, or it has none): it gets a block of the class that fits and its old block is freed.
; Carry set = no block (nothing changed). The caller copies the value afterwards. Destroys AF, BC, DE, HL.
B0_STR_GROW:
    push hl
    call B0_STR_CLASS
    call B0_STR_ALLOC           ; HEAP_BLK = the new block, HEAP_CLS = its class
    jr c,.full
    pop hl
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl
    ld c,(hl)                   ; the old locator: E, D, C
    dec hl
    dec hl
    push de
    push bc
    call B0_STR_PUBLISH
    pop bc
    pop de
    ld a,d
    and $E0
    jr z,.done                  ; there was no block
    ld a,c
    and 7
    rrca
    rrca
    rrca                        ; bits 13-15
    ld b,a
    ld a,d
    and $1F
    or b
    ld (HEAP_BLK+1),a
    ld a,e
    ld (HEAP_BLK),a
    ld a,c
    rrca
    rrca
    rrca
    and $1F
    ld (HEAP_BLK+2),a
    ld a,d
    and $E0
    rlca
    rlca
    rlca                        ; the old class
    call B0_STR_FREE
.done:
    or a
    ret
.full:
    pop hl
    scf
    ret

; STR_E_INSTR: HL = the haystack record, DE = the needle record -> HL = the position (from 1) of its first match, 0 = none; 1 for an empty needle. Bytewise, case matters. Destroys AF, BC, DE.
B0_STR_INSTR:
    ld a,(de)
    ld c,a                      ; C = the needle's length
    or a
    jr z,.one
    ld a,(hl)
    sub c
    jr c,.none                  ; the needle is longer
    inc a                       ; the start places: 1-255
    ld (HEAP_BLK),a
    ld (HEAP_BLK+1),a
    inc hl
    inc de
.cand:
    push hl
    push de
    ld b,c
.cmp:
    ld a,(de)
    cp (hl)
    jr nz,.no
    inc hl
    inc de
    djnz .cmp
    pop de
    pop hl
    ld a,(HEAP_BLK)
    ld hl,HEAP_BLK+1
    sub (hl)
    inc a
    ld l,a
    ld h,0
    ret                         ; the position = places - places left + 1
.no:
    pop de
    pop hl
    inc hl
    ld a,(HEAP_BLK+1)
    dec a
    ld (HEAP_BLK+1),a
    jr nz,.cand
.none:
    ld hl,0
    ret
.one:
    ld hl,1
    ret
