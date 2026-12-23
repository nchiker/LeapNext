; LeapNext P4.4: the compile bank (bank 3) and its entry table (docs/parts/P4.4.md 1.3). Slot-0 vectors and the shell reach the compiler ONLY by these addresses:
; the slot-0 vectors jump to them while bank 3 is shown (they were called from the compiler itself, G2b exception), the shell and the array service call them through the gate.
BANK_COMPILE            EQU 3
B3_E_BASE               EQU $2010
B3_E_LEX                EQU B3_E_BASE + 0     ; LEX_NEXT_TOKEN (RST $08)
B3_E_EMIT               EQU B3_E_BASE + 3     ; EMIT_BYTE (RST $20)
B3_E_1ARG               EQU B3_E_BASE + 6     ; COMPILE_1ARG_STMT (COMPILE_PAUSE at $001B)
B3_E_COMPILER_INIT      EQU B3_E_BASE + 9     ; COMPILER_INIT
B3_E_INIT_SESSION       EQU B3_E_BASE + 12    ; COMPILER_INIT_SESSION
B3_E_COMPILE_PROGRAM    EQU B3_E_BASE + 15    ; COMPILE_PROGRAM
B3_E_CHUNK_REFILL       EQU B3_E_BASE + 18    ; CHUNK_REFILL
B3_E_SYM_RESET          EQU B3_E_BASE + 21    ; SYM_RESET
B3_E_NAME_CMP_FOLD      EQU B3_E_BASE + 24    ; NAME_CMP_FOLD (the array service's ARR_FIND)
B3_E_ERRLINE            EQU B3_E_BASE + 27     ; P4.8: B3_ERRLINE
B3_E_END                EQU B3_E_BASE + 30
B3_GATE_STACK           EQU 4                 ; bytes a CALL FARCALL into bank 3 leaves on the stack above a direct CALL (old bank word, FARCALL_BACK); COMPILE_STACK_CHECK adds them back
B3_CODE                 EQU $2030             ; above the watched addresses $2000-$202D (header, table)
; P6.2b stage A (docs/parts/P6.2b.md 3.2): the cold WIDE opcodes the compiler emits for an id with h >= 1 (operand id16 = [lo][h]). They are NOT in a VM table yet (stage B): a program that reaches one stops with the illegal-opcode error.
; Not OPC_*: the registry (tools/names.json, t2:p23-registry) allocates OPC_ numbers; these are 109-119 by the plan review's ruling (D-W5), counted by name there.
OPW_LOAD_N              EQU 109   ; id16 (narrow twin LOAD_VAR 3)
OPW_STORE_N             EQU 110   ; id16 (STORE_VAR 4)
OPW_LOAD_S              EQU 111   ; id16 (PUSH_I16 id of a string variable)
OPW_STORE_S             EQU 112   ; id16 (STORE_STR_VAR 18)
OPW_FOR_INIT            EQU 113   ; id16, skip:3 (FOR_INIT 13)
OPW_FOR_NEXT            EQU 114   ; id16, branch:3 (FOR_NEXT 14)
OPW_PARAM_BIND          EQU 115   ; id16 (PARAM_BIND 56)
OPW_PARAM_UNBIND        EQU 116   ; id16 (PARAM_UNBIND 57)
OPW_INPUT_N             EQU 117   ; id16 (INPUT_NUM 50)
OPW_INPUT_S             EQU 118   ; id16 (INPUT_STR 51)
OPC_SFRAME              EQU 125   ; P12.5b: [125][sub[, id lo, h]]: 0 UNBIND, 1 COPY a string argument, sub >= 4 BIND (4 string, 6 / 7 array, + 16 local); bank 0 (W_SAVEOP)
OPW_ARR                 EQU 119   ; sub, id16 [, dims | width]: sub 0..8 = ARR_LOAD, ARR_STORE, STRARR_LOAD, STRARR_STORE, DIM (dims), DIM_STR (width), ARR_LOADN (dims), ARR_STOREN (dims), DIMN
