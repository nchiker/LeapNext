; P4.4-2: compiler names that both the compile bank (which defines the code) and HOME's shell use. One place, included by both.
    IFNDEF LN_CMPCELLS_INC
    DEFINE LN_CMPCELLS_INC
SRC_PTR:            equ RAM_CMP   ; pointer into source text being compiled
EMIT_PTR:           equ RAM_CMP + $02   ; pointer into bytecode output buffer
COMPILE_ERROR_CODE: equ RAM_CMP + $0A   ; 0 = no error; see exrom_v2_compiler.asm's header for nonzero codes
TOK_KW_REM:         equ 42       ; the keyword highlighter stops at REM
    ENDIF
