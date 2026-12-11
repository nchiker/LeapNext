; LeapNext P2.2: placeholder command bank 1 with the T1/T4 test routines (same as bank 0 but for OTHER).
    DEVICE NOSLOT64K
OTHER EQU 0
    ORG $2000
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO
    DS $2010 - $, $FF
    INCLUDE "banks/ln_t4.inc"
    ASSERT $ <= $4000
    DS $4000 - $, $FF
    SAVEBIN "bank.bin", $2000, $2000
