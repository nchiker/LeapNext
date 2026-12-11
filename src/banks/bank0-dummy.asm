; LeapNext P0.5 / P2.2: placeholder command bank 0 (P2.2 adds bank 1 and the T1/T4 test routines, src/banks/ln_t4.inc) (PLAN 1.2), file name bankN-name.asm with N = its bank number. Built by tools/build.mjs, which defines
; BANK_NUMBER (the N of the file name, checked against the index) and BUILD_ID_HI / BUILD_ID_LO (the first two bytes of the
; build id, the first 12 hex digits of the HOME image's SHA-256).
    DEVICE NOSLOT64K
OTHER EQU 1                                              ; the other test bank (P2.2)
    ORG $2000
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO   ; bank header: signature, format 1, bank number, build id (2 bytes)
    DS $2010 - $, $FF                                    ; reserved up to the JP entry table
    INCLUDE "banks/ln_t4.inc"                            ; P2.2: 8-entry test table and routines ($2010-$207B)
    DS $4000 - $, $FF                                    ; the rest of the 8K bank is $FF
    ASSERT $ <= $4000                                    ; code past $3FFF would be cut off by SAVEBIN if the trailing DS were dropped (bank template rule)
    SAVEBIN "bank.bin", $2000, $2000
