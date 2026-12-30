; LeapNext boot shim (PLAN 1.3, part P1.1). Reached by the JP at $0001. Interrupts are off (the DI at $0000). No stack use. P2.2: also writes the three gate bytes GATE_SHOWN and GATE_JP.
; Exits: only the final JP (T0 shim containment and shim wiring). SHIM_START, SHIM_HALT, SHIM_COPY_START/END, SHIM_GO and SHIM_END are read by
; T0 and the tests. Order (P1.1 plan review, finding 3): $19 is written before $10, so slot 0 is never writable RAM.
    ASSERT $ <= $4000 - SHIM_LEN           ; P2.1: HOME now ends short of $3EF2; the shim stays where P1.1 put it (PLAN 1.1)
    DS $4000 - SHIM_LEN - $, $FF           ; the free run P2.1 made, below the shim
SHIM_START:
    xor a
    out ($27),a              ; select register 0: the only write before the check (HARDWARE_CONTROL.md:41)
    in a,($2F)
    cp $4C                   ; signature "L"
    jr nz,SHIM_HALT          ; no register pair: halt (P2.3: the names are in bank 2, so plain Leap cannot run)
    in a,($27)               ; the selected register reads back 0
    or a
    jr nz,SHIM_HALT
    ld c,$A5                 ; scratch test, values $A5 then $5A ($5A = $A5 xor $FF)
SHIM_SCRATCH:
    ld a,2
    out ($27),a
    ld a,c
    out ($2F),a              ; scratch := C
    in a,($2F)
    cp c
    jr nz,SHIM_HALT
    ld a,3
    out ($27),a
    in a,($2F)               ; register 3 = scratch inverted
    xor c
    inc a                    ; A = 0 only if (inverted xor C) = $FF
    jr nz,SHIM_HALT
    ld a,c
    cpl
    ld c,a
    cp $A5
    jr nz,SHIM_SCRATCH       ; second pass with $5A; after it C = $A5 again
    ld a,$35
    out ($27),a
    in a,($2F)               ; P2.3: command banks fitted (mapper.romBanks, a documented read-only register)
    IFDEF LN_APP
APP_BANKS_NEEDED EQU BANKS_NEEDED + 1   ; the app set has bank 7 (docs/parts/APP.md)
    cp APP_BANKS_NEEDED
    ELSE
    cp BANKS_NEEDED          ; HOME's far calls name bank 2 (the names): fewer than BANKS_NEEDED banks cannot run
    ENDIF
    jr c,SHIM_HALT
    cp 9
    jr nc,SHIM_HALT          ; more than 8: not a bank count (an unclaimed register that reads high)
    ld a,$18
    out ($27),a
    in a,($2F)               ; banks fitted (at most 224)
    or a
    jr nz,SHIM_BANKS
SHIM_HALT:
    halt                     ; no pair, too few command banks, or no added RAM: unsupported, doors would be live (P1.1 review finding 4; P2.3)
SHIM_BANKS:
    dec a                    ; the copy bank = the last fitted bank
    ex af,af'                ; park it in A' (no stack, and BC is needed for the LDIR)
    ld a,$12
    out ($27),a
    ex af,af'
    out ($2F),a              ; slot 2 shows the copy bank
    ex af,af'
    ld hl,0
    ld de,$4000
    ld bc,$2000
SHIM_COPY_START:
    ldir                     ; ED B0: HOME $0000-$1FFF -> copy bank
SHIM_COPY_END:
    ex af,af'                ; A = copy bank
    ld c,a
    ld a,$19
    out ($27),a
    ld a,1
    out ($2F),a              ; slot 0 write-protected (dormant: slot 0 is still stock)
    ld a,$10
    out ($27),a
    ld a,c
    out ($2F),a              ; slot 0 := the RAM copy, already protected
    ld a,$12
    out ($27),a
    ld a,$FF
    out ($2F),a              ; slot 2 stock again
    ld (GATE_SHOWN),a        ; P2.2: A = $FF = bank H shown over slot 1 (register $32 resets to stock): the gate's shadow
    ld a,$C3
    ld (GATE_JP),a           ; P2.2: the JP opcode of the gate's RAM stub
SHIM_GO:
    xor a
    out ($27),a              ; leave register 0 selected, as Reset does (review finding 9)
    jp V2_COLD_START
SHIM_END EQU $ - 1
SHIM_LEN EQU SHIM_END + 1 - SHIM_START
