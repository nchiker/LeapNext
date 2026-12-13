; R9 HOME/EXROM contract. Both images include this list and magic byte.
    IFNDEF V2_KTAB_INC
    DEFINE V2_KTAB_INC
; v2.1.2 (owner decision G2): with AY BEEP's period and play loop both in HOME, all the AY sound code is
; HOME code (BEEP via AY_BEEP, SOUND via SOUND_EXROM, rom/v2_ay_beep.asm / rom/exrom_sound.asm): their two
; EXROM entry slots are gone. V2_MAINT_AY_HOME marks that build.
    IFDEF V2_MAINT_AY_BEEP
    IFDEF V2_MAINT_AYB_PERIOD_HOME
    IFDEF V2_MAINT_AYB_PLAY_HOME
    DEFINE V2_MAINT_AY_HOME
    ENDIF
    ENDIF
    ENDIF
V2_KTAB_BASE EQU $0040
V2_EXROM_ENTRY_ADDR EQU $C000
V2_EXROM_IMAGE_END EQU $E000
V2_EXROM_IMAGE_SIZE EQU V2_EXROM_IMAGE_END - V2_EXROM_ENTRY_ADDR
; RC: the fixed EXROM entry slots HOME calls, packed (6 bytes each: `call V2_VERIFY_KTAB` +
; `jp target`; rom/v2_exrom.asm ASSERTs every one). The V1-era SAVE/LOAD/EDITOR_* slots, which
; nothing called, and the padding between slots are gone (was $C000-$C0E5).
; P4.4 (docs/parts/P4.4.md step 3): the calculator, number text, float built-ins, array service are HOME (chunk 1) code and the fuse is in the compile bank, so their slots are gone.
; One slot is left until the shell moves (P4.4-2): MEM_CLEAR_V2, which HOME's OP_CLEAR calls.
V2_EXROM_CLEAR_ADDR EQU V2_EXROM_ENTRY_ADDR + 9
    IFDEF V2_MAINT_AY_BEEP
AY_BEEP_FPS EQU 60              ; display frames per second of the TS2068 (NTSC)
    ENDIF
    IFDEF V2_KTAB_HOME
    MACRO V2_KTAB_ENTRY realname, ktabname
        jp realname
    ENDM
    ELSE
    IFDEF V2_PRODUCTION
; RC: the production EXROM is linked against the exact HOME build (build/v2_crossbank.inc), so a
; KTAB name is simply its HOME routine and HOME emits no table (81 bytes freed); the magic byte
; at V2_KTAB_MAGIC_ADDR still guards the HOME/EXROM pairing (V2_VERIFY_KTAB). The standalone
; test harnesses keep the jump table.
    MACRO V2_KTAB_ENTRY realname, ktabname
ktabname EQU realname
    ENDM
    ELSE
V2_KTAB_INDEX: DEFL 0
    MACRO V2_KTAB_ENTRY realname, ktabname
ktabname EQU V2_KTAB_BASE + 3*V2_KTAB_INDEX
V2_KTAB_INDEX: DEFL V2_KTAB_INDEX + 1
    ENDM
    ENDIF
    ENDIF

    MACRO V2_KTAB_LIST
    V2_KTAB_ENTRY MEM_FILL_ZERO, KTAB_MEM_FILL_ZERO
    V2_KTAB_ENTRY MEM_SHIFT_UP, KTAB_MEM_SHIFT_UP
    V2_KTAB_ENTRY MEM_SHIFT_DOWN, KTAB_MEM_SHIFT_DOWN
    V2_KTAB_ENTRY MEM_LINE_DELETE_RANGE, KTAB_MEM_LINE_DELETE_RANGE
    V2_KTAB_ENTRY MEM_LINE_FIRST, KTAB_MEM_LINE_FIRST
    V2_KTAB_ENTRY MEM_LINE_NEXT, KTAB_MEM_LINE_NEXT
    V2_KTAB_ENTRY MEM_LINE_STORE, KTAB_MEM_LINE_STORE
    V2_KTAB_ENTRY MEM_LINE_INSERT, KTAB_MEM_LINE_INSERT
    V2_KTAB_ENTRY IO_READ_KEY, KTAB_IO_READ_KEY
    V2_KTAB_ENTRY GFX_CLS, KTAB_GFX_CLS
    V2_KTAB_ENTRY GFX_PRINT_STRING, KTAB_GFX_PRINT_STRING
    V2_KTAB_ENTRY GFX_INVERT_ATTR, KTAB_GFX_INVERT_ATTR
    V2_KTAB_ENTRY GFX_PUTCHAR, KTAB_GFX_PUTCHAR
    V2_KTAB_ENTRY GFX_CLEAR_ROW, KTAB_GFX_CLEAR_ROW
    V2_KTAB_ENTRY GFX_SET_BORDER, KTAB_GFX_SET_BORDER
    V2_KTAB_ENTRY GFX_SET_MODE, KTAB_GFX_SET_MODE
    V2_KTAB_ENTRY COMPILER_INIT, KTAB_COMPILER_INIT
    V2_KTAB_ENTRY COMPILE_PROGRAM, KTAB_COMPILE_PROGRAM
    V2_KTAB_ENTRY VM_INIT, KTAB_VM_INIT
    V2_KTAB_ENTRY VM_RUN, KTAB_VM_RUN
    IFNDEF V2_PRODUCTION        ; P4.4: the production calculator is HOME code and returns by itself
    V2_KTAB_ENTRY CALC_EXIT_TRAMPOLINE, KTAB_CALC_EXIT_TRAMPOLINE
    ENDIF
    V2_KTAB_ENTRY GFX_PUTCHAR_BOLD, KTAB_GFX_PUTCHAR_BOLD
    V2_KTAB_ENTRY GFX_CLS_ATTR, KTAB_GFX_CLS_ATTR           ; P3.1: the text driver's new entries replace GFX_SET_ATTR and GFX_CLEAR_ROW_TEXT
    V2_KTAB_ENTRY GFX_STATUS_BAR, KTAB_GFX_STATUS_BAR
    V2_KTAB_ENTRY GFX_CELL_DEFAULT, KTAB_GFX_CELL_DEFAULT
    V2_KTAB_ENTRY CHUNK_REFILL, KTAB_CHUNK_REFILL
    ENDM
V2_KTAB_COUNT EQU 26
V2_KTAB_END EQU V2_KTAB_BASE + 3*V2_KTAB_COUNT
    IFDEF V2_PRODUCTION
V2_KTAB_MAGIC_ADDR EQU $0055    ; P2.1 (plan review finding 10): the pairing byte is the data that holds $0055 for good (PLAN 1.3: no instruction there)
    ELSE
V2_KTAB_MAGIC_ADDR EQU V2_KTAB_END
    ENDIF
    IFDEF V2_MAINT_AY_HOME
V2_KTAB_MAGIC EQU $23           ; P4.4: one slot left of 20 (was $22); P2.1: the EXT2_CLEAR_ALL slot gone (was $20); v2.1.2 (G2): the SOUND and AY_BEEP slots gone (was $1E)
    ELSE
    IFDEF V2_MAINT_AY_BEEP
V2_KTAB_MAGIC EQU $1E           ; 5.9: the float built-ins' slots (was $1C, 5.4; $1B, MAINT AY BEEP)
    ELSE
V2_KTAB_MAGIC EQU $1F           ; 5.9 (was $1D, 5.4; $1A)
    ENDIF
    ENDIF
    ENDIF
