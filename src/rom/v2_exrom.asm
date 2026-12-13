; R9 production EXROM: retained platform services and V2 interactive shell.
    INCLUDE "include/hardware.inc"
    INCLUDE "include/ln_ram.inc"         ; P4.2: where every fixed RAM cell group lives
    DEFINE V2_COMPACT_SYSVARS   ; R10.7 P5: drop V1-only sysvars (see include/sysvars.inc)
    DEFINE V2_PRODUCTION        ; RC: leave out the legacy-only routines (as rom/v2_home.asm)
    DEFINE V2_FAST_REDRAW       ; STUDY: selective redraw of the active line while typing
V2_RD_WRAPS     EQU RAM_SHELL + $51       ; STUDY: wrap-row count of the active line at the last full/selective redraw
V2_RD_INDEX     EQU RAM_SHELL + $52       ; STUDY: CUR_EDIT_INDEX at the last redraw (2 bytes)
V2_RD_NEWROW    EQU RAM_SHELL + $54       ; STUDY: scratch of the two-line path
V2_RD_NEWH      EQU RAM_SHELL + $55
    INCLUDE "include/sysvars.inc"
    INCLUDE "include/v2_layout.inc"
    INCLUDE "include/ln_names.inc"
    INCLUDE "build/v2_crossbank.inc"
    INCLUDE "include/ln_fs.inc"          ; P2.4: FS_E_RESET (the NEW hook)
    INCLUDE "include/keys.inc"
    INCLUDE "include/ln_compile.inc"      ; P4.4: the compile bank's entry table
; P4.4: the KTAB names of the compiler's entry points are the bank-3 table addresses (the shell calls them through the gate only).
COMPILER_INIT   EQU B3_E_COMPILER_INIT
COMPILE_PROGRAM EQU B3_E_COMPILE_PROGRAM
CHUNK_REFILL    EQU B3_E_CHUNK_REFILL
    INCLUDE "include/v2_ktab.inc"
    V2_KTAB_LIST
    DEVICE NOSLOT64K
    ORG V2_EXROM_ENTRY_ADDR
V2_EXROM_ENTRY:
    ld hl,ARR2_BASE
    ld (PAS_END),hl              ; cold start: the Array Store is empty
    jp V2_COMMAND_LOOP

; RC: the packed entry slots (include/v2_ktab.inc). Each checks the HOME/EXROM contract first.
    MACRO V2_EXROM_SLOT slotaddr, target
    ASSERT $ == slotaddr
    call V2_VERIFY_KTAB
    jp target
    ENDM
    V2_EXROM_SLOT V2_EXROM_CLEAR_ADDR, MEM_CLEAR_V2   ; P4.4: the other slots are gone with their code (HOME chunk 1, bank 3)
; V2_VERIFY_KTAB -- the HOME/EXROM contract check every entry slot makes first.
V2_VERIFY_KTAB:
    ld a, (V2_KTAB_MAGIC_ADDR)
    cp V2_KTAB_MAGIC
    ret z
.mismatch:
    jr .mismatch

    IFDEF V2_MAINT_AY_BEEP
    INCLUDE "rom/v2_ay_beep.asm"            ; MAINT (AY BEEP): the EXROM pieces
    ENDIF
    INCLUDE "rom/exrom_editor.asm"
    INCLUDE "rom/exrom_v2_shell.asm"
    INCLUDE "rom/exrom_files.asm"            ; P2.5: SAVE / LOAD / VERIFY (last: no earlier EXROM address moves)
    DS V2_EXROM_IMAGE_END - $, $FF
    SAVEBIN "v2_exrom.bin", V2_EXROM_ENTRY_ADDR, V2_EXROM_IMAGE_SIZE
