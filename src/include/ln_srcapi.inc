; LeapNext P6.1 (docs/parts/P6.1.md; bank-2 ruling): the source blocks' far entries (bank 2, banks/ln_src.inc) and the line count cell, as self-contained literals (the pattern of ln_arrf.inc): included by ln_ram.inc, which
; ASSERTs them against its layout, and by bank 6 (the file commands), which has no other need of ln_ram.inc.
    IFNDEF LN_SRCAPI_INC
    DEFINE LN_SRCAPI_INC
BANK_SRC            EQU 2
SRC_E_GET           EQU $2016             ; DE = index, HL = buffer -> the text, NUL-ended, A = its length; carry = no such record (the buffer holds ""). The reader's cursor goes on to the next record
SRC_E_NEXT          EQU $2019             ; HL = buffer -> the record after the last one returned; carry = past the last
SRC_E_PUT           EQU $201C             ; DE = index (SRC_LINES = append), HL = text (NUL or CR ended, at most 255 characters) -> replace or append; carry = refused (PROGRAM FULL), nothing changed
SRC_E_INS           EQU $201F             ; DE = index (SRC_LINES = append), HL = text -> insert before it; carry = refused
SRC_E_DEL           EQU $2022             ; DE = index -> carry = no such record
SRC_E_FREE          EQU $2025             ; every block back to the manager (NEW, the start of a LOAD)
SRC_E_RESERVE       EQU $3FDB             ; two programs: the app build, after its cell copy: reserve the other language's program (banks/ln_warm.inc); below CC_SYMADD_ADDR
SRC_E_LOADED        EQU $3FEA             ; P6.6: a LOAD that started storing has ended (bank 6): the mark goes, the head is signed; in bank 2's top entry block
SRC_E_RECOVER       EQU $3FED             ; P6.6: warm start, once at cold start before anything claims (banks/ln_warm.inc); in bank 2's top entry block
ERRLINE_X_ADDR      EQU $2028             ; P6.5 e: bank 2's entry to B3_ERRLINE_X (banks/ln_errline.inc), the run-time error line search moved out of bank 3; bank 3's B3_ERRLINE far-calls it
CC_LABCHK_ADDR      EQU $3FFC             ; P12.5b: bank 2's entries for the compiler's cold routines (banks/ln_compcold.inc), at the top of the bank, growing down ($2010 + 3k, T0 cross-bank (b))
CC_CLOSE_ADDR       EQU $3FF9
CC_CINIT_ADDR       EQU $3FF6
CC_SYMREL_ADDR      EQU $3FF3
CC_CHUNK_ADDR       EQU $3FF0
CC_REPAIR_ADDR      EQU $3FE1             ; P12.5b pick 6: CS_REPAIR_X and SYM_ADD_X (banks/ln_symadd.inc), below SV_E_ADDR
CC_SYMADD_ADDR      EQU $3FDE
FMSG_ADDR           EQU $3FE7             ; P6.6b S0: the file commands' message texts (banks/ln_fmsg.inc)
SV_E_ADDR           EQU $3FE4             ; P6.6b: the session file's per-variable code (banks/ln_sess.inc): A = the operation
SV_SAVE_OP          EQU 0
SV_STORE_OP         EQU 1                 ; the file's Array Store entries, up to $FF
SV_VARS_OP          EQU 2                 ; the file's variables, up to $FF, into the session just started
SF_OP_READ          EQU 0                 ; bank 6's services for it (banks/ln_sfile.inc SF_OPS): exactly DE bytes into HL
SF_OP_IMAGE         EQU 1                 ; the .ARR image of ARR_DESC / ARR_STRIDE (its data mapped) to the file
SF_OP_HEAD          EQU 2                 ; read and check an image's header (AS_KIND = the kind wanted)
SF_OP_BODY          EQU 3                 ; read its records into ARR_DESC's data
SF_OP_SKIP          EQU 4                 ; read past its records
SF_OP_CHECK         EQU 5                 ; DE = a number's element: carry = not one a program could have stored
FS_E_WRITE          EQU $201C             ; bank 6: FS_WRITE (include/ln_fs.inc names the entries HOME and the EXROM use)
FS_E_SF             EQU $2037             ; bank 6: SF_OPS
SRC_LOADING         EQU $E273             ; 1: P6.6: a LOAD is storing lines (RAM_MGR + 25; 0 at cold start): while it is set the head block is not signed, so a Reset gives the empty program
SRC_LINES           EQU $E269             ; 2: records in all blocks (RAM_MGR + 15; at most 32,767)
    ENDIF
