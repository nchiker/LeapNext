; LeapNext P12.4 (docs/parts/P12.4.md 4.4): the music's slot-0 code, in the gap after the gate. It runs from the interrupt, so it must be in slot 0.
; Cold start: PL_ON = 0 before the first EI (RAM holds noise), then the keys' cold start.
PL_BOOT:
    xor a
    ld (PL_ON),a
    jp NK_INIT
PL_END:
