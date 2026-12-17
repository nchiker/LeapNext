; P5.3b: the float formatter, moved from HOME (size review H2; was rom/exrom_format.asm). RAM only; FMT_BUF stays a HOME name.
B0_FMT_BUF EQU CALC_STACK + 20
    DS 14,0                       ; P6.1: a pad, 1 B, then 13 B more at P6.2b stage B (never executed: the routine before ends in a RET) so that no instruction of the integer-digit loop starts at the watched $2AB0 (t1:p33-banks-watched)
B0_FLOAT_TO_STRING:
    ld   a, (CALC_SP)
    dec  a
    ld   (CALC_SP), a            ; pop x (its bytes stay)
    ld   l, a
    ld   h, 0
    ld   d, h
    ld   e, l
    add  hl, hl
    add  hl, hl
    add  hl, de
    ld   de, CALC_STACK
    add  hl, de                  ; HL -> x
    push hl
    ld   hl, B0_FMT_BUF
    ld   b, 20
.clr:
    ld   (hl), 0
    inc  hl
    djnz .clr
    pop  hl
    ld   a, (hl)                 ; exponent byte
    inc  hl
    or   a
    jr   nz, .general
    inc  hl                      ; the small-integer form: bytes 2-3 are the value
    ld   a, (hl)
    ld   (B0_FMT_BUF+4), a
    inc  hl
    ld   a, (hl)
    ld   (B0_FMT_BUF+5), a
    jr   .round
.general:
    ld   c, a                    ; C = exponent byte
    ld   de, B0_FMT_BUF+3
    ld   a, (hl)
    or   $80                     ; the implicit top bit (x >= 0)
    ld   (de), a
    ld   b, 3
.m:
    dec  de
    inc  hl
    ld   a, (hl)
    ld   (de), a
    djnz .m                      ; B0_FMT_BUF[0..3] = the mantissa: the value 0.m
    ld   a, c
    sub  128                     ; e (value = 0.m * 2^e)
    jr   z, .round
    jr   c, .right
    ld   b, a                    ; shift left e bits (1..127)
.sl:
    ld   hl, B0_FMT_BUF
    ld   c, 20
    or   a
.sl1:
    rl   (hl)
    inc  hl
    dec  c
    jr   nz, .sl1
    djnz .sl
    jr   .round
.right:
    neg                          ; -e
    cp   33
    jr   nc, .round              ; below 2^-32: nothing left in the fraction
    ld   b, a
.sr:
    ld   hl, B0_FMT_BUF+3
    ld   c, 4
    or   a
.sr1:
    rr   (hl)
    dec  hl
    dec  c
    jr   nz, .sr1
    djnz .sr
.round:                          ; + 0.00005 * 2^32 = $000346DC, carried through all 20 bytes
    ld   hl, B0_FMT_BUF
    ld   a, (hl)
    add  a, $DC
    ld   (hl), a
    inc  hl
    ld   a, (hl)
    adc  a, $46
    ld   (hl), a
    inc  hl
    ld   a, (hl)
    adc  a, $03
    ld   (hl), a
    ld   b, 17
.rc:
    inc  hl
    ld   a, (hl)
    adc  a, 0
    ld   (hl), a
    djnz .rc
    ld   de, PRINT_BUF+40
    ld   a, "."
    ld   (de), a
    ld   a, 4                    ; four decimals: fraction * 10, the carry out is the digit
.fd:
    push af
    inc  de
    push de
    ld   hl, B0_FMT_BUF
    ld   bc, $0400               ; B = 4 bytes, C = carry
.fm:
    ld   a, (hl)
    push hl
    ld   l, a
    ld   h, 0
    ld   d, h
    ld   e, l
    add  hl, hl
    add  hl, hl
    add  hl, de
    add  hl, hl                  ; byte * 10
    ld   e, c
    add  hl, de                  ; + carry
    ld   c, h
    ld   a, l
    pop  hl
    ld   (hl), a
    inc  hl
    djnz .fm
    pop  de
    ld   a, c
    add  a, "0"
    ld   (de), a
    pop  af
    dec  a
    jr   nz, .fd
    inc  de
    xor  a
    ld   (de), a                 ; NUL
    ld   de, PRINT_BUF+39        ; integer digits, right to left
.id:
    push de
    ld   hl, B0_FMT_BUF+19
    ld   b, 16
    xor  a                       ; remainder
.ib:
    ld   c, (hl)
    push bc
    ld   b, 8
.ibit:
    sla  c
    rla
    cp   10
    jr   c, .ins
    sub  10
    inc  c
.ins:
    djnz .ibit
    ld   (hl), c
    pop  bc
    dec  hl
    djnz .ib
    pop  de
    add  a, "0"
    ld   (de), a
    ld   hl, B0_FMT_BUF+4
    ld   b, 16
    xor  a
.iz:
    or   (hl)
    inc  hl
    djnz .iz
    jr   z, .idone
    dec  de
    jr   .id
.idone:
    ex   de, hl                  ; HL -> the first digit
    ld   de, PRINT_BUF+44        ; P6.5c (OD21): trim the trailing zeros of the fraction, then a bare '.'
.tz:
    ld   a, (de)
    cp   "0"
    jr   nz, .tn
    dec  de
    jr   .tz                     ; stops at the '.' at PRINT_BUF+40
.tn:
    cp   "."
    jr   z, .td
    inc  de
.td:
    xor  a
    ld   (de), a                 ; NUL after the last kept digit (over the '.' if none)
    ld   a, (hl)
    cp   "0"
    ret  nz
    inc  hl
    ld   a, (hl)
    dec  hl
    or   a
    ret  nz                      ; not exactly "0"
    ld   (RAM_VM+$CD), a       ; = VM_PRINT_SIGN_TMP (HOME names are not visible here); the text is "0": no minus sign (-0.00001 prints 0)
    ret
