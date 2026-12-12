; R9 production HOME image. The V1 interpreter is held in Git at cd2f1df.
    INCLUDE "include/hardware.inc"
    INCLUDE "include/ln_ram.inc"         ; P4.2: where every fixed RAM cell group lives
    DEFINE V2_COMPACT_SYSVARS   ; R10.7 P5: drop V1-only sysvars (see include/sysvars.inc)
    INCLUDE "include/sysvars.inc"
    INCLUDE "include/v2_layout.inc"
    INCLUDE "include/ln_names.inc"
    DEFINE V2_PRODUCTION
    DEFINE V2_KTAB_HOME
    INCLUDE "include/v2_ktab.inc"
    INCLUDE "include/ln_gate.inc"
    INCLUDE "include/ln_fs.inc"           ; P2.4: bank 6 entry addresses that HOME names (FS_E_UNWIND)
    INCLUDE "include/ln_fs_cells.inc"     ; P2.4: the storage driver's RAM cells (HOME only)
    INCLUDE "include/ln_keys.inc"         ; P3.2: the native keys' RAM cells (HOME only)
    DEVICE NOSLOT64K
    ORG $0000
    di
    jp SHIM_START               ; P1.1: the boot shim (rom/ln_shim.asm), which ends with jp V2_COLD_START
    INCLUDE "rom/v2_rst_vectors.inc"
    jp V2_CALC_ENTRY
    INCLUDE "rom/v2_rst30.inc"
V2_RST_38:
    call KBD_ISR_TICK
    ei
    reti
    ORG V2_KTAB_BASE
; P2.1: the tape CRC routines (SAVE ... ALL) and the package service table that filled $0040-$00FF are gone.
; Nothing runs here: the zone is $FF (no instruction at $0055, PLAN 1.3 R9) except the HOME/EXROM pairing byte.
    DS V2_KTAB_MAGIC_ADDR - $, $FF
    DB V2_KTAB_MAGIC
    INCLUDE "rom/ln_gate.asm"      ; P2.2: the gate, room 1
    ASSERT $ <= $0100
    DS $0100 - $, $FF

V2_COLD_START:
    ld sp, V2_MACHINE_STACK_TOP
    call MEM_COLD_INIT
    xor a
    ld (PORT_FF_SHADOW), a
    out (PORT_SCLD), a
    call MEM_INIT
    ld hl, V2_SOURCE_END
    ld (VARS_START), hl
    call NK_INIT                     ; P3.2: the native keys (kernel/interrupt/ln_keys.asm): the cells, and $24 bit 0 when the keyboard part is fitted; then KBD_ISR_INIT (same size as the call it replaces)
    im 1
    ei
    ld a,2
    ld (V2_VER_FLAG),a               ; VER: the version stays for the boot draw and the editor's first redraw
    call BANK_PAGE_EXROM_IN
    jp V2_EXROM_ENTRY_ADDR           ; EXROM resident production shell

V2_CALC_ENTRY:
    call BANK_PAGE_EXROM_IN
    jp V2_EXROM_CALCULATE_ADDR       ; calculator entry, EXROM
CALC_EXIT_TRAMPOLINE:
    jp BANK_PAGE_EXROM_OUT

; The source ceiling comes from the integrated R8.9 ledger. The line store
; checks VARS_START before growing; this is its first production setting.
; VM helper references formerly resolved inside standalone single-bank
; harnesses. These fixed EXROM entries preserve the same call contracts.
CALC_INT_TO_FP EQU V2_EXROM_INT_TO_FP_ADDR
CALC_FP_TO_INT EQU V2_EXROM_FP_TO_INT_ADDR
CALC_PUSH_PI EQU V2_EXROM_PUSH_PI_ADDR
CALC_PUSH_FP_RAW EQU V2_EXROM_PUSH_FP_RAW_ADDR
CALC_SP_TO_NEXT_FREE_PTR EQU V2_EXROM_SP_TO_PTR_ADDR
    IFNDEF V2_MAINT_AY_HOME
SOUND_EXROM EQU V2_EXROM_SOUND_ADDR
    ENDIF
BASIC_NUM_TO_STRING_EXROM EQU V2_EXROM_NUM_TO_STRING_ADDR
BASIC_FLOAT_TO_STRING_EXROM EQU V2_EXROM_FLOAT_TO_STRING_ADDR
DECOMP_END_ADDR EQU V2_DECOMP_END_ADDR
MEM_CLEAR_V2 EQU V2_EXROM_CLEAR_ADDR
COMPILE_FUSE_ADD EQU V2_EXROM_FUSE_ADD_ADDR     ; 5.4 (rom/exrom_v2_fuse.asm)
COMPILE_FUSE_CMP EQU V2_EXROM_FUSE_CMP_ADDR
COMPILE_FUSE_GOTO EQU V2_EXROM_FUSE_GOTO_ADDR
BUILTIN_FN_SIN EQU V2_EXROM_FN_SIN_ADDR         ; 5.9 (rom/exrom_v2_float_fn.asm)
BUILTIN_FN_COS EQU V2_EXROM_FN_COS_ADDR
BUILTIN_FN_TAN EQU V2_EXROM_FN_TAN_ADDR
    IFDEF V2_MAINT_AY_BEEP
    IFNDEF V2_MAINT_AY_HOME
AY_BEEP EQU V2_EXROM_AY_BEEP_ADDR        ; MAINT (AY BEEP)
    ENDIF
    ENDIF

    INCLUDE "kernel/memory/memory.asm"
    INCLUDE "kernel/io/io.asm"
    INCLUDE "kernel/graphics/graphics.asm"
    INCLUDE "kernel/graphics/ln_text.asm"      ; P3.1: the text driver's slot-0 half (the old text bodies left graphics.asm)
    INCLUDE "kernel/graphics/ln_scr.asm"       ; P3.5: the slot mapper of FILL's scratch banks
; P2.1 room 2 (slot 0): the cell-sprite code, GFX_SPRITE_INVALIDATE's calls and MODE 1's code left graphics.asm; math.asm
; resumes at its Leap address, so everything from here to $2007 stays where it was and the freed bytes are one free run.
    ASSERT $ <= $0CD5
    DS $0CD5 - $, $FF
    INCLUDE "kernel/math/math.asm"
    IFNDEF V2_MAINT_AY_BEEP              ; MAINT (AY BEEP): the port-$FE beeper is not used
    INCLUDE "kernel/sound/sound.asm"
    ENDIF
    INCLUDE "kernel/interrupt/interrupt.asm"
    INCLUDE "kernel/bank/bank.asm"
; P2.1 room 3 (slot 0): the package registry (ext_registry.asm, $0EDB-$1012 in Leap) is gone; the VM resumes at its Leap address.
    INCLUDE "kernel/interrupt/ln_keys.asm"      ; P3.2: the native keys in the interrupt (room 3)
    ASSERT $ <= $1013
    DS $1013 - $, $FF
    INCLUDE "rom/exrom_v2_vm_core.asm"
    IFDEF V2_MAINT_AY_BEEP
    INCLUDE "rom/v2_ay_beep.asm"            ; MAINT (AY BEEP): the HOME pieces
    ENDIF
    IFDEF V2_MAINT_AY_HOME
    INCLUDE "rom/exrom_sound.asm"           ; v2.1.2 (G2): SOUND_EXROM is HOME code (the name kept)
    ENDIF
    INCLUDE "rom/exrom_v2_compiler.asm"
    INCLUDE "rom/v2_session_undo.asm"
    INCLUDE "rom/v2_version.asm"            ; VER: the ROM's version on the status row at power-on
    INCLUDE "rom/v2_lowrom_fill.asm"        ; RC shrink: small routines in the RST-slot padding
    INCLUDE "rom/ln_modes.asm"              ; P3.3: MODE, PALETTE, the second opcode table and the colour and width hooks (HOME chunk 1)
    INCLUDE "rom/ln_shim.asm"               ; P1.1: LeapNext's boot shim in the free run at $3EF2 (PLAN 1.3)
    DS V2_HOME_IMAGE_END - $, $FF
    SAVEBIN "v2_home.bin", $0000, V2_HOME_IMAGE_END
