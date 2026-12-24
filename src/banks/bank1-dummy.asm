; LeapNext P2.2: placeholder command bank 1 with the T1/T4 test routines (same as bank 0 but for OTHER).
    DEVICE NOSLOT64K
    INCLUDE "include/hardware.inc"
    INCLUDE "include/ln_ram.inc"                         ; P5.5: B1_E_NUM, CALC_STACK and the scratch cells
    DEFINE V2_COMPACT_SYSVARS
    INCLUDE "include/sysvars.inc"
OTHER EQU 0
    ORG $2000
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO
    DS $2010 - $, $FF
    INCLUDE "banks/ln_t4.inc"
    ASSERT $ == B1_E_SPRS                                ; P12.8b: the sprites entry, in the 3 B after ln_t4.inc's routines
    JP B1_SPRS
                                                         ; P5.5: the entry at B1_E_NUM ($207F, a JP: T0 requires it)
    ASSERT $ == B1_E_NUM
    JP B1_NUM
    INCLUDE "banks/ln_num.inc"                           ; P5.5: EXP LN ASN ACS ATN (docs/parts/P5.5.md)
    ASSERT $ <= B1_E_NUM + 1400                             ; P5.5 limit (owner decision D1): 1.4K of bank 1
    INCLUDE "include/ln_text.inc"                        ; CH_SEL, CH_DAT
    INCLUDE "banks/ln_play.inc"                          ; P12.4: PLAY (docs/parts/P12.4.md)
    INCLUDE "banks/ln_sprs.inc"                          ; P12.8b: MOVE s(,) (after PLAY: nothing of it shifts)
    ASSERT $ <= $4000
    DS $4000 - $, $FF
    SAVEBIN "bank.bin", $2000, $2000
