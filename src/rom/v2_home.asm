; R9 production HOME image. The V1 interpreter is held in Git at cd2f1df.
    INCLUDE "include/hardware.inc"
    INCLUDE "include/ln_ram.inc"         ; P4.2: where every fixed RAM cell group lives
    DEFINE V2_COMPACT_SYSVARS   ; R10.7 P5: drop V1-only sysvars (see include/sysvars.inc)
    DEFINE V2_FAST_REDRAW       ; STUDY: selective redraw of the active line while typing (P4.4: the shell is HOME code)
    INCLUDE "include/sysvars.inc"
    INCLUDE "include/v2_layout.inc"
    INCLUDE "include/ln_names.inc"
    DEFINE V2_PRODUCTION
    DEFINE V2_KTAB_HOME
    INCLUDE "include/v2_ktab.inc"
    INCLUDE "include/ln_gate.inc"
    INCLUDE "include/ln_compile.inc"      ; P4.4: the compile bank and its entry table
    INCLUDE "include/ln_fs.inc"           ; P2.4: bank 6 entry addresses that HOME names (FS_E_UNWIND)
    INCLUDE "include/ln_fs_cells.inc"     ; P2.4: the storage driver's RAM cells (HOME only)
    INCLUDE "include/ln_keys.inc"         ; P3.2: the native keys' RAM cells (HOME only)
    INCLUDE "include/keys.inc"
    INCLUDE "include/ln_cmpcells.inc"     ; P4.4-2: the compiler's cells the shell names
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
    ld hl, RT_FLOOR                   ; P12.4: above the music's strings and cells (rom/ln_ram.inc)
    ld (RT_LIMIT), hl                ; P4.4b: the floor of the run tables and control stack
    call PL_BOOT                     ; P12.4: PL_ON = 0, then NK_INIT. P3.2: the native keys (kernel/interrupt/ln_keys.asm): the cells, and $24 bit 0 when the keyboard part is fitted; then KBD_ISR_INIT (same size as the call it replaces)
    im 1
    ei
    ld a,2
    ld (V2_VER_FLAG),a               ; VER: the version stays for the boot draw and the editor's first redraw
    jp V2_SHELL_ENTRY                ; P4.4: the shell is HOME chunk 1 code (no EXROM)

V2_CALC_ENTRY       EQU CALC_EXROM_ENTRY   ; P4.4: the calculator is HOME chunk 1 code (RST $28 jumps straight in; END-CALC is `ei`/`ret`, rom/exrom_calc.asm)

; The source ceiling comes from the integrated R8.9 ledger. The line store
; checks VARS_START before growing; this is its first production setting.
; VM helper references formerly resolved inside standalone single-bank
; harnesses. These fixed EXROM entries preserve the same call contracts.
DECOMP_END_ADDR EQU V2_DECOMP_END_ADDR

    INCLUDE "kernel/memory/memory.asm"
    INCLUDE "kernel/io/io.asm"
    INCLUDE "kernel/graphics/graphics.asm"
    INCLUDE "kernel/graphics/ln_text.asm"      ; P3.1: the text driver's slot-0 half (the old text bodies left graphics.asm)
    INCLUDE "kernel/graphics/ln_scr.asm"       ; P3.5: the slot mapper of FILL's scratch banks
    INCLUDE "kernel/memory/ln_stack.asm"       ; P4.4b: the paged operand stack's out-of-line paths
    INCLUDE "kernel/graphics/ln_view.asm"      ; P4.5: the address view (stock RAM under the windows)
; P2.1 room 2 (slot 0): the cell-sprite code, GFX_SPRITE_INVALIDATE's calls and MODE 1's code left graphics.asm; math.asm
; resumes at its Leap address, so everything from here to $2007 stays where it was and the freed bytes are one free run.
    INCLUDE "kernel/math/math.asm"
    IFNDEF V2_MAINT_AY_BEEP              ; MAINT (AY BEEP): the port-$FE beeper is not used
    INCLUDE "kernel/sound/sound.asm"
    ENDIF
    INCLUDE "kernel/interrupt/interrupt.asm"
; P2.1 room 3 (slot 0): the package registry (ext_registry.asm, $0EDB-$1012 in Leap) is gone; the VM resumes at its Leap address.
    INCLUDE "kernel/interrupt/ln_keys.asm"      ; P3.2: the native keys in the interrupt (room 3)
    INCLUDE "rom/exrom_v2_vm_core.asm"
    IFDEF V2_MAINT_AY_BEEP
    INCLUDE "rom/v2_ay_beep.asm"            ; MAINT (AY BEEP): the HOME pieces
    ENDIF
    IFDEF V2_MAINT_AY_HOME
    INCLUDE "rom/exrom_sound.asm"           ; v2.1.2 (G2): SOUND_EXROM is HOME code (the name kept)
    ENDIF
    INCLUDE "rom/ln_numguard.asm"           ; P4.4: the compiler is bank 3 (banks/bank3-compile.asm); this is the one HOME piece it needs for literals
    INCLUDE "rom/v2_session_undo.asm"
    INCLUDE "rom/v2_version.asm"            ; VER: the ROM's version on the status row at power-on
    INCLUDE "rom/v2_lowrom_fill.asm"        ; RC shrink: small routines in the RST-slot padding
    INCLUDE "rom/ln_modes.asm"              ; P3.3: MODE, PALETTE, the second opcode table and the colour and width hooks (HOME chunk 1)
; P4.4 step 3: what was the EXROM's hot half. The KTAB_ names are these files' own (they stay buildable for the standalone harnesses).
KTAB_MEM_FILL_ZERO  EQU MEM_FILL_ZERO
    INCLUDE "rom/exrom_calc.asm"
    INCLUDE "rom/exrom_format.asm"
    INCLUDE "rom/exrom_v2_float_fn.asm"    ; 5.9: the float built-ins
    INCLUDE "rom/ln_arr.asm"                 ; P5.2: arrays in the data space (the chunk 1 half; the 1-D paths are in the VM core)
    INCLUDE "rom/ln_str.asm"                 ; P5.4: strings: the heap's address layer, STR_STORE, INSTR (chunk 1; bank 0 has the allocator)
; P4.4 step 4: the shell and the typed file commands (were the EXROM). The KTAB_ names are these files' own, as above.
    IFNDEF V2_PRODUCTION            ; P6.1 (D10): the pool line store is not in the production build
KTAB_MEM_LINE_DELETE_RANGE EQU MEM_LINE_DELETE_RANGE
KTAB_MEM_LINE_FIRST  EQU MEM_LINE_FIRST
KTAB_MEM_LINE_NEXT   EQU MEM_LINE_NEXT
KTAB_MEM_LINE_STORE  EQU MEM_LINE_STORE
KTAB_MEM_LINE_INSERT EQU MEM_LINE_INSERT
    ENDIF
KTAB_IO_READ_KEY     EQU IO_READ_KEY
KTAB_GFX_CLS         EQU GFX_CLS
KTAB_GFX_CLS_ATTR    EQU GFX_CLS_ATTR
KTAB_GFX_INVERT_ATTR EQU GFX_INVERT_ATTR
KTAB_GFX_PUTCHAR     EQU GFX_PUTCHAR
KTAB_GFX_PUTCHAR_BOLD EQU GFX_PUTCHAR_BOLD
KTAB_GFX_CLEAR_ROW   EQU GFX_CLEAR_ROW
KTAB_GFX_SET_BORDER  EQU GFX_SET_BORDER
KTAB_GFX_SET_MODE    EQU GFX_SET_MODE
KTAB_GFX_STATUS_BAR  EQU GFX_STATUS_BAR
KTAB_GFX_CELL_DEFAULT EQU GFX_CELL_DEFAULT
KTAB_VM_INIT         EQU VM_INIT
KTAB_VM_RUN          EQU VM_RUN
KTAB_COMPILER_INIT   EQU B3_E_COMPILER_INIT
KTAB_COMPILE_PROGRAM EQU B3_E_COMPILE_PROGRAM
KTAB_CHUNK_REFILL    EQU B3_E_CHUNK_REFILL
; P5.1: a statement claim still held is released (M4: VM_ERR_COMMON and the command loop call it). The count is the test: 0 on zeroed RAM, so nothing is far-called before MGR_INIT. Destroys AF.
MGR_STMT_DROP:
    ld a,(MGR_STMT_N)
    or a
    ret z
    ld a,MGR_H_STMT
    rst $30
    DB 0
    DW MGR_E_RELEASE
    ret
; the cold start's end (was the EXROM's entry)
V2_SHELL_ENTRY:
    rst $30                      ; P6.6: warm start. FIRST, before anything can claim a bank: the program kept over Reset is taken back (bank 2)
    DB BANK_SRC
    DW SRC_E_RECOVER
    call ARR_RESET               ; P5.2: the data space and the descriptor cache (RAM holds noise on hardware)
    call HW_RESET                ; P10.1: the banks are checked by now: CB_SAVED = $FF, AY 2 silent, DMA STOP
    jp V2_COMMAND_LOOP
    INCLUDE "rom/exrom_v2_shell.asm"
    INCLUDE "rom/exrom_files.asm"            ; P2.5: SAVE / LOAD / VERIFY
    INCLUDE "rom/ln_codebank.asm"            ; P6.3: the VM's code-bank bodies (the last HOME code: D-N8)
    INCLUDE "rom/ln_when.asm"                ; P12.3: WHEN ERROR's HOME side
    INCLUDE "rom/ln_play.asm"                ; P12.4: PLAY's HOME side
    INCLUDE "rom/ln_shim.asm"               ; P1.1: LeapNext's boot shim in the free run at $3EF2 (PLAN 1.3)
    IF $ < V2_HOME_IMAGE_END
    DS V2_HOME_IMAGE_END - $, $FF
    ENDIF
    SAVEBIN "v2_home.bin", $0000, V2_HOME_IMAGE_END
