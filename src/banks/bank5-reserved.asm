; LeapNext P2.4: header-only placeholder for command bank 5 (PLAN 1.2: banks 3-5 are filled by P4/P5 and later parts). The build needs bank numbers 0..N-1 with no gap,
; and N = 7 from P2.4 (bank 6 is the storage driver). A header, then $FF: not a copy of bank0-dummy.asm (that one holds P2.2's test routines). File name bankN-name.asm, N = bank number.
    DEVICE NOSLOT64K
    ORG $2000
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO   ; bank header: signature, format 1, bank number, build id (2 bytes)
    ASSERT BANK_NUMBER == 5
    DS $4000 - $, $FF                                    ; the rest of the 8K bank is $FF
    SAVEBIN "bank.bin", $2000, $2000
