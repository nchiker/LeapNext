; P12.5b pick 6: what the symbol table's two banks share (bank 3: rom/exrom_v2_symtab.asm; bank 2: banks/ln_symadd.inc).
    IFNDEF LN_SYMHASH_INC
    DEFINE LN_SYMHASH_INC
CS_TOP:         equ $6000
HASH_MASK:      equ HASH_BUCKETS - 1
HASH_MIN:       equ 48                  ; the index is built when the log reaches this many records

; The body of CS_HASH: one text, assembled into both banks. A name of length B at HL, kind C.
        MACRO CS_HASH_BODY
        push bc
        ld a,c
        rrca
        rrca
        rrca
.l:
        rlca
        rlca
        rlca
        ld e,a
        ld a,(hl)
        or $20
        xor e
        inc hl
        djnz .l
        pop bc
        and HASH_MASK
        ld e,a
        ld d,0
        ld l,a
        ld h,d
        add hl,hl
        add hl,de
        ld de,CS_LOWIN
        add hl,de
        ret
        ENDM
    ENDIF
