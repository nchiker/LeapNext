; LeapNext P2.3: command bank 2 = the name tables (PLAN 1.2; docs/parts/P2.3.md). File name bankN-name.asm with N = its bank number.
; Built by tools/build.mjs, which defines BANK_NUMBER and BUILD_ID_HI / BUILD_ID_LO. Two pure entry points (no call, no memory write, no RST: G2b, G7):
;   NAME_KW $2010   In HL = word text, B = length. Out: carry + A = token ($FF = reserved, not built yet); carry clear = not a keyword
;   NAME_FN $2013   In HL = word text, B = length. Out: carry + A = fn_index ($FF = not built yet), B = argc, E = argtype; carry clear = not a function
; The rows are generated (tools/make-names.mjs from tools/names.json). Code starts at $2030, above every watched fetch address.
    DEVICE NOSLOT64K
    INCLUDE "build/v2_crossbank.inc"                    ; P6.1: FARCALL, MAP_S3, MAP_P3, CHIP_IDLE (the line store, banks/ln_src.inc)
    INCLUDE "include/hardware.inc"
    INCLUDE "include/ln_ram.inc"
    DEFINE V2_COMPACT_SYSVARS
    INCLUDE "include/sysvars.inc"                       ; UDG_TABLE (ln_ram.inc checks it)
    INCLUDE "include/ln_names.inc"
    INCLUDE "include/v2_layout.inc"                     ; P6.5 e: SESS_VALID, SESS_CODE_END (B3_ERRLINE_X)
    ORG $2000
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO   ; bank header: signature, format 1, bank number, build id (2 bytes)
    ASSERT BANK_NUMBER == BANK_NAMES                    ; HOME's far calls name this bank by BANK_NAMES
    ASSERT {b $2002} == 1                               ; P12.5b pick 6: SEL_NAME (bank 3) is this byte; SYM_ADD_X copies it from here
    DS $2010 - $, $FF
E_KW:
    jp NAME_KW                                           ; $2010 = NAME_KW_ADDR
E_FN:
    jp NAME_FN                                           ; $2013 = NAME_FN_ADDR
    ASSERT E_KW == NAME_KW_ADDR && E_FN == NAME_FN_ADDR
E_SRC_GET:  JP SRC_X_GET                                 ; P6.1: the source blocks (banks/ln_src.inc)
E_SRC_NEXT: JP SRC_X_NEXT
E_SRC_PUT:  JP SRC_X_PUT
E_SRC_INS:  JP SRC_X_INS
E_SRC_DEL:  JP SRC_X_DEL
E_SRC_FREE: JP SRC_X_FREE
E_ERRLINE: JP B3_ERRLINE_X                              ; P6.5 e: bank 3's B3_ERRLINE far-calls it
    ASSERT E_ERRLINE == ERRLINE_X_ADDR
    ASSERT E_SRC_GET == SRC_E_GET && E_SRC_NEXT == SRC_E_NEXT && E_SRC_PUT == SRC_E_PUT && E_SRC_INS == SRC_E_INS && E_SRC_DEL == SRC_E_DEL && E_SRC_FREE == SRC_E_FREE
    DS $2030 - $, $FF
    INCLUDE "banks/ln_names_code.inc"
    INCLUDE "banks/ln_names_rows.inc"
    ; (FONT: the 4 B pad that stood here, for the PLAY() row, is gone: its name row moved the code by 6 B; 2 B more came off the second pad in ln_src.inc; t1:p33-banks-watched)
    INCLUDE "banks/ln_src.inc"
    INCLUDE "banks/ln_warm.inc"                          ; P6.6: warm start
    INCLUDE "banks/ln_errline.inc"                       ; P6.5 e
    DS 1, $FF                                            ; P6.6: keeps compcold off the watched $2AAD / $2AB0
    INCLUDE "banks/ln_compcold.inc"                      ; P12.5b: the compiler's cold routines
    INCLUDE "banks/ln_fmsg.inc"                          ; P6.6b S0: the file commands' messages
    INCLUDE "banks/ln_sess.inc"                          ; P6.6b: the session file's variables
    INCLUDE "banks/ln_symadd.inc"                        ; P12.5b pick 6: adding a symbol
    ASSERT $ <= SRC_E_RESERVE
    DS SRC_E_RESERVE - $, $FF                            ; the free room is $FF
E_SRC_RESERVE: JP SRC_X_RESERVE                          ; two programs (the app build)
    ASSERT E_SRC_RESERVE == SRC_E_RESERVE && $ == CC_SYMADD_ADDR
E_CC_SYMADD: JP SYM_ADD_X                                ; P12.5b pick 6
    ASSERT E_CC_SYMADD == CC_SYMADD_ADDR && $ == CC_REPAIR_ADDR
E_CC_REPAIR: JP CS_REPAIR_X
    ASSERT E_CC_REPAIR == CC_REPAIR_ADDR && $ == SV_E_ADDR
E_SV:   JP SV_X                                          ; P6.6b
    ASSERT $ == FMSG_ADDR
E_FMSG: JP FMSG_X                                        ; P6.6b S0
    ASSERT $ == SRC_E_LOADED
E_SRC_LOADED: JP SRC_X_LOADED                            ; P6.6
    ASSERT E_SRC_LOADED == SRC_E_LOADED && $ == SRC_E_RECOVER
E_SRC_RECOVER: JP SRC_X_RECOVER                          ; P6.6
    ASSERT E_SRC_RECOVER == SRC_E_RECOVER && $ == $3FF0
E_CC_CHUNK:  JP CHUNK_REFILL_X
    ASSERT E_CC_CHUNK == CC_CHUNK_ADDR && $ == CC_SYMREL_ADDR
E_CC_SYMREL: JP SYMREL_X
E_CC_CINIT:  JP CINIT_X
    ASSERT E_CC_SYMREL == CC_SYMREL_ADDR && E_CC_CINIT == CC_CINIT_ADDR && $ == CC_CLOSE_ADDR
E_CC_CLOSE:  JP CODE_CLOSE_X
    ASSERT E_CC_CLOSE == CC_CLOSE_ADDR && $ == CC_LABCHK_ADDR
E_CC_LABCHK: JP LABEL_CHECK_ALL_X
    ASSERT E_CC_LABCHK == CC_LABCHK_ADDR
    DS $4000 - $, $FF
    SAVEBIN "bank.bin", $2000, $2000
