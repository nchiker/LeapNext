; P6.3 (docs/parts/P6.3.md): the code banks. The owner list is the chain (F-8 -> trailer next -> ...), CODE_NB the authority (0 = none held).
; MGR_CLAIM_CODE: -> A = the lowest free bank above the floor, carry clear; carry (nothing changed) when no bank is free above it. Destroys BC, DE, HL.
MGR_CLAIM_CODE:
    call MGR_FREE
    or a
    scf
    ret z
    call MGR_LOWEST
    or a
    ret
; MGR_RELEASE_CODE: walks the chain from CODE_HEAD for CODE_NB links, gives each bank back, and leaves the first bank's trailer "no next" with slot 4 showing it.
; Destroys AF, BC, DE, HL.
MGR_RELEASE_CODE:
    ld a,(CODE_NB)
    or a
    ret z
    ld b,a
    ld a,(CODE_HEAD)
.l:
    ld e,a
    call CHIP_IDLE
    call MAP_S4
    ld a,(CODE_TRAILER)             ; the next bank (the bank is read before it is given back)
    push af
    call MGR_GIVE                   ; ($FF is no bank: ignored)
    pop af
    djnz .l
    ld a,(CODE_HEAD)
    ld e,a
    call CHIP_IDLE
    call MAP_S4
    ld a,CODE_NONE
    ld (CODE_TRAILER),a
    xor a
    ld (CODE_NB),a
    ret

