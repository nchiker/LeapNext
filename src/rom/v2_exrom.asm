; P4.4-2: the EXROM is retired. Everything it held is HOME code (the shell, the files front, the float core) or a command bank (the compiler, the editor).
; leapnext-1.rom stays as an 8K version stamp so that HW's three-file ROM choice needs no edit (owner ruling Q4). Nothing maps it.
    DEVICE NOSLOT64K
    ORG $C000
    DB "LeapNext EXROM stamp", 0, BUILD_ID_HI, BUILD_ID_LO
    DS $E000 - $, $FF
    SAVEBIN "v2_exrom.bin", $C000, $2000
