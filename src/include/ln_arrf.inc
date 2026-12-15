; LeapNext P5.3 (docs/parts/P5.3.md): the Array Store and the array files: cells, limits and bank 0's entries. Self-contained literals, included by ln_ram.inc and bank 6;
; rom/ln_arr.asm ASSERTs them against the layout's names.
    IFNDEF LN_ARRF_INC
    DEFINE LN_ARRF_INC
STR_MAX_CONTENT     EQU 255             ; a string value's most content bytes (the one limit; P5.4: 255, was 31)
MGR_ST_N            EQU $E265           ; RAM_MGR + 11: the Array Store's banks, logical 0 .. MGR_ST_N-1 (0 = empty)
ST_NEXT             EQU $EC40           ; 3: the store's end (valid when MGR_ST_N is not 0)
ARR_NAME            EQU $EC43           ; 31: an array's name (bind, SAVE, LOAD)
AS_KIND             EQU $EC62           ; 2 numeric, 3 string
AS_NLEN             EQU $EC63
AS_DIMS             EQU $EC64           ; bind: the program's dimension count
AS_WIDTH            EQU $EC65           ; bind: the program's string width
AS_IDX              EQU $EC66
AS_BAD              EQU $EC67           ; 1 = a stored array's shape differs
ST_NEW              EQU $EC68           ; 3: LOAD's staged entry
ST_CUR              EQU $EC6B           ; 3: the walk's entry
ST_LIM              EQU $EC6E           ; 3: the walk's end
; four of the array scratch cells bank 6 also uses (RAM_VM + $20 / $34 / $37 / $3A, ASSERTed in rom/ln_arr.asm)
ARR_DESC            EQU $EC20           ; 16: the descriptor DIM is building: +0 kind|dims-1<<4, +1 dims (4 x 2), +9 element bytes, +10 data address (3), +13 count (3)
ARR_LIN             EQU $EC34           ; 3: linear element index
ARR_STRIDE          EQU $EC37           ; 3
ARR_MA              EQU $EC3A           ; 3: the multiplicand of ARR_MUL / ARR_B_MUL
AF_NAME_CMP         EQU $2028           ; B3_E_NAME_CMP_FOLD
ST_HDR              EQU 48              ; an entry: 16 B descriptor, name length, 31 B name, then the data
ARR_E_RESET         EQU $209D
ARR_E_BIND          EQU $20A0
ARR_E_CLEAR         EQU $20A3
ARR_E_NEW           EQU $20A6
ARR_E_FIND          EQU $20A9
ARR_E_COUNT         EQU $20AC
ARR_E_STAGE         EQU $20AF
ARR_E_COMMIT        EQU $20B2
ARR_E_CHECK         EQU $20B5
FMT_E_FLOAT         EQU $20B8           ; P5.3b: the float formatter (banks/ln_fmt.inc)
CHIME_E             EQU $20BB           ; P5.3b: the boot chime (banks/ln_chime.inc)
STR_E_GROW          EQU $20BE           ; P5.4: a string variable's block grows (banks/ln_heap.inc)
STR_E_INSTR         EQU $20C1           ; P5.4: INSTR (banks/ln_heap.inc)
AS_CHECK            EQU $EC71           ; 1 = the bind walk only checks
    ENDIF
