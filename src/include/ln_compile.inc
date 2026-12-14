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
