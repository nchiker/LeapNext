; P4.4-2: RST $30 is FARCALL (PLAN 1.6): `rst $30 / DB bank / DW target`, 4 bytes a site. RST pushes the address of the record, exactly what CALL FARCALL pushes, so the vector is one jp.
; HOME sites use it; a command bank keeps CALL FARCALL (T0 bans RST $30 there).
    ASSERT $ <= $0030
    DS $0030 - $, $FF
    jp FARCALL
    DS $0038 - $, $FF
