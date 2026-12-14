; ============================================================================
; kernel/interrupt/ln_keys.asm -- P3.2: the native keys ($20-$23 of the SCLD 2 keyboard part) in the frame interrupt.
; Slot 0, room 3 (everything that runs from the interrupt must be in slot 0: the interrupt can fire while slot 1 shows any bank).
; Design choice [G] unless marked: each frame NK_SAMPLE reads the four key registers (level, one bit a key, 1 = held, no latch [D HW HARDWARE_CONTROL.md]);
; a native key is then one more "row" (B = 8 + register index, C = bit) of the interrupt's single tracked key, with the same debounce and repeat as a matrix key.
; R1 (PLAN 1.8): NK_SAMPLE reads $27, uses it, and writes the same value back. It calls nothing, writes no stock memory, no $32, no alternate register.
; ============================================================================

; ----------------------------------------------------------------------------
; NK_TICK: the interrupt's first call: FRAMES + 1 (as Leap's three instructions), then NK_SAMPLE. In: -  Out: -  Destroys: AF, B, D, E, HL (the interrupt saved them).
; ----------------------------------------------------------------------------
NK_TICK:
    ld   hl, (FRAMES)
    inc  hl
    ld   (FRAMES), hl
    ; falls into NK_SAMPLE

; ----------------------------------------------------------------------------
; NK_SAMPLE: the four registers into NK_NOW (masked to the keys Leap uses), NK_ANY = their OR, NK_SS from key 17.
; Mask by register: $20 = keys 0-7 (LEFT RIGHT UP DOWN F1-F4) $FF; $21 = keys 8-10 (F5 EDIT DELETE) $07; $22 = keys 18-23 (- = [ ] \ ;) $FC (P4.7b: every key with a code;
; CAPS LOCK, the video keys, EXTEND and the spares have none and would latch code 0 and block other keys); this mask is also NK_KDEC's range guard; $23 = keys 24-27 (" , . /) $0F.
; Key 17 (SYMBOL SHIFT right = right Ctrl on the HW page) is not "the key": it is SYMBOL SHIFT, merged into row 7 by NK_KSCAN.
; In: -  Out: -  Destroys: AF, B, D, E (the interrupt saved them). Nothing at all when the part is absent (NK_PRESENT = 0).
; ----------------------------------------------------------------------------
NK_SAMPLE:
    ld   a, (NK_PRESENT)
    or   a
    ret  z
    in   a, (CH_SEL)                   ; R1: the register the interrupted code had selected (A = $FF here: the port's high byte)
    ld   b, a
    ld   a, NK_REG_FIRST
    out  (CH_SEL), a
    in   a, (CH_DAT)
    and  $FF
    ld   (NK_NOW), a
    ld   e, a
    ld   a, NK_REG_FIRST + 1
    out  (CH_SEL), a
    in   a, (CH_DAT)
    and  $07
    ld   (NK_NOW + 1), a
    or   e
    ld   e, a
    ld   a, NK_REG_FIRST + 2
    out  (CH_SEL), a
    in   a, (CH_DAT)
    ld   d, a
    and  $FC
    ld   (NK_NOW + 2), a
    or   e
    ld   e, a
    ld   a, d                          ; key 17 = bit 1: $FD when held, else $FF
    cpl
    or   $FD
    ld   (NK_SS), a
    ld   a, NK_REG_FIRST + 3
    out  (CH_SEL), a
    in   a, (CH_DAT)
    and  $0F
    ld   (NK_NOW + 3), a
    or   e
    ld   (NK_ANY), a
    ld   a, b
    out  (CH_SEL), a                   ; R1: put it back
    ret

; ----------------------------------------------------------------------------
; NK_IDLE: Z = nothing held: no matrix key (the ULA port read with every row selected: bits 0-4 all set) and no mapped native key (NK_ANY = 0). Destroys AF.
; ----------------------------------------------------------------------------
NK_IDLE:
    in   a, (PORT_ULA)
    or   $E0
    inc  a
    ret  nz
    ld   a, (NK_ANY)
    or   a
    ret

; ----------------------------------------------------------------------------
; The interrupt's key path calls these instead of IO_KEY_SCAN_ALL, IO_FIND_KEY, IO_KEY_STILL_DOWN and IO_DECODE_KEY (which stay as Leap has them).
; ----------------------------------------------------------------------------
NK_KSCAN:                              ; IO_KEY_SCAN_ALL, then right Ctrl as SYMBOL SHIFT (row 7 bit 1 low). Out: HL = IO_SCAN_TABLE + 7 (the callers do not use it)
    call IO_KEY_SCAN_ALL
    ld   a, (NK_SS)
    ld   hl, IO_SCAN_TABLE + 7
    and  (hl)
    ld   (hl), a
    ret

NK_KFIND:                              ; IO_FIND_KEY; when the matrix gives no single key, the lowest native key held
    call IO_FIND_KEY
    ret  c
    ld   hl, NK_NOW
    ld   b, 8
.by:
    ld   a, (hl)
    or   a
    jr   nz, .got
    inc  hl
    inc  b
    ld   a, b
    cp   12
    jr   nz, .by
    or   a                             ; NC: none
    ret
.got:
    ld   c, 0
.nb:
    rrca
    jr   c, .hit
    inc  c
    jr   .nb
.hit:
    scf
    ret

NK_KSTILL:                             ; IO_KEY_STILL_DOWN; B >= 8 = a native key (B = 8 + register index, C = bit). B, C unchanged. Carry = still held
    ld   a, b
    cp   8
    jp   c, IO_KEY_STILL_DOWN
    ld   hl, NK_NOW - 8
    ld   e, b
    ld   d, 0
    add  hl, de
    ld   a, (hl)
    ld   e, c
    inc  e
.r:
    rrca
    dec  e
    jr   nz, .r
    ret

NK_KDEC:                               ; IO_DECODE_KEY; B >= 8 = a native key -> the editor's code (0 = none). P4.7b: one table by key number, a second while CAPS SHIFT is held (read here, at acceptance)
    ld   a, b
    cp   8
    jp   c, IO_DECODE_KEY
    sub  8
    add  a, a
    add  a, a
    add  a, a
    add  a, c                          ; A = key number 0-27
    ld   e, a
    ld   d, 0
    ld   hl, NK_PLAIN
    ld   a, (IO_SCAN_TABLE)            ; row 0 bit 0 = CAPS SHIFT (0 = held)
    rrca
    jr   c, .plain
    ld   hl, NK_SHIFTED
.plain:
    add  hl, de
    ld   a, (hl)
    ret
; keys 0-10, 11-17 (not sampled: never read), 18-27
NK_PLAIN:   DB KEY_CURSOR_LEFT, KEY_CURSOR_RIGHT, KEY_CURSOR_UP, KEY_CURSOR_DOWN, KEY_F1, KEY_F2, KEY_F3, KEY_F4, KEY_F5, KEY_EDIT, KEY_DELETE
            DB 0, 0, 0, 0, 0, 0, 0
            DB "-", "=", "[", "]", $5C, ";", "'", ",", ".", "/"
NK_SHIFTED: DB KEY_HOME, KEY_END, KEY_PAGE_UP, KEY_PAGE_DOWN, KEY_DEF, KEY_F2, KEY_F3, KEY_F4, KEY_F5, KEY_UNDO, KEY_DELETE_FWD
            DB 0, 0, 0, 0, 0, 0, 0
            DB "_", "+", "[", "]", $5C, ":", 34, "<", ">", "?"

; ----------------------------------------------------------------------------
; NK_INIT: cold start (called from V2_COLD_START in place of KBD_ISR_INIT, which it ends by jumping to, interrupts off). Clears the cells; when the keyboard part is fitted ($04 bit 3) sets NK_PRESENT and $24 bit 0
; (the new keys then press no stock key: PLAN 1.9). Leaves $27 = 0. Destroys AF, HL.
; ----------------------------------------------------------------------------
NK_INIT:
    xor  a
    ld   hl, NK_NOW
    ld   (hl), a
    inc  hl
    ld   (hl), a
    inc  hl
    ld   (hl), a
    inc  hl
    ld   (hl), a
    ld   (NK_ANY), a
    ld   (NK_PRESENT), a
    ld   a, $FF
    ld   (NK_SS), a
    ld   a, NK_REG_PARTS
    out  (CH_SEL), a
    in   a, (CH_DAT)
    and  8                             ; the keyboard part is fitted
    jr   z, .out
    ld   a, $FF
    ld   (NK_PRESENT), a
    ld   a, NK_REG_QUIET
    out  (CH_SEL), a
    ld   a, 1
    out  (CH_DAT), a                   ; $24 bit 0
.out:
    xor  a
    out  (CH_SEL), a
    jp   KBD_ISR_INIT                  ; the stock init (a ret in Leap) so that V2_COLD_START keeps its size
