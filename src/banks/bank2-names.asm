; LeapNext P2.3: command bank 2 = the name tables (PLAN 1.2; docs/parts/P2.3.md). File name bankN-name.asm with N = its bank number.
; Built by tools/build.mjs, which defines BANK_NUMBER and BUILD_ID_HI / BUILD_ID_LO. Two pure entry points (no call, no memory write, no RST: G2b, G7):
;   NAME_KW $2010   In HL = word text, B = length. Out: carry + A = token ($FF = reserved, not built yet); carry clear = not a keyword
;   NAME_FN $2013   In HL = word text, B = length. Out: carry + A = fn_index ($FF = not built yet), B = argc, E = argtype; carry clear = not a function
; The rows are generated (tools/make-names.mjs from tools/names.json). Code starts at $2030, above every watched fetch address.
    DEVICE NOSLOT64K
    INCLUDE "include/ln_names.inc"
    ORG $2000
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO   ; bank header: signature, format 1, bank number, build id (2 bytes)
    ASSERT BANK_NUMBER == BANK_NAMES                    ; HOME's far calls name this bank by BANK_NAMES
    DS $2010 - $, $FF
E_KW:
    jp NAME_KW                                           ; $2010 = NAME_KW_ADDR
E_FN:
    jp NAME_FN                                           ; $2013 = NAME_FN_ADDR
    ASSERT E_KW == NAME_KW_ADDR && E_FN == NAME_FN_ADDR
    DS $2030 - $, $FF
    INCLUDE "banks/ln_names_code.inc"
    INCLUDE "banks/ln_names_rows.inc"
    ASSERT $ <= $4000
    DS $4000 - $, $FF                                    ; the rest of the 8K bank is $FF
    SAVEBIN "bank.bin", $2000, $2000
