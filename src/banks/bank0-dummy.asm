; LeapNext P0.5: the one placeholder command bank (PLAN 1.2), file name bankN-name.asm with N = its bank number. Built by tools/build.mjs, which defines
; BANK_NUMBER (the N of the file name, checked against the index) and BUILD_ID_HI / BUILD_ID_LO (the first two bytes of the
; build id, the first 12 hex digits of the HOME image's SHA-256).
    DEVICE NOSLOT64K
    ORG $2000
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO   ; bank header: signature, format 1, bank number, build id (2 bytes)
    DS $2010 - $, $FF                                    ; reserved up to the JP entry table
    DS $4000 - $, $FF                                    ; no entries yet: the rest of the 8K bank is $FF
    ASSERT $ <= $4000                                    ; code past $3FFF would be cut off by SAVEBIN if the trailing DS were dropped (bank template rule)
    SAVEBIN "bank.bin", $2000, $2000
