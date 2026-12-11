; LeapNext P3.2: the native-key part's RAM cells (docs/parts/P3.2.md). HOME only. Design choice [G]: PLAN 1.4's spare run $F500-$F7FF, after P3.1's $F510-$F51A.
; CH_SEL ($27) and CH_DAT ($2F) come from include/ln_text.inc; they are not defined again.
NK_NOW      EQU $F520        ; 4: the mapped native keys held at this frame, registers $20-$23 in order (masked)
NK_ANY      EQU $F524        ; 1: the OR of the four (not zero = a mapped native key is held)
NK_PRESENT  EQU $F525        ; 1: $FF = the keyboard part is fitted ($04 bit 3 at cold start), 0 = not (the high byte of the port address is A, so $FF is used, not 8)
NK_SS       EQU $F526        ; 1: $FD while right Ctrl (key 17, SYMBOL SHIFT right) is held, else $FF: ANDed into IO_SCAN_TABLE row 7
NK_REG_FIRST EQU $20         ; the part's key registers: $20-$23
NK_REG_QUIET EQU $24         ; bit 0: the new keys press no stock key
NK_REG_PARTS EQU $04         ; bit 3: the keyboard part is fitted
