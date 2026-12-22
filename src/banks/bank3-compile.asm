; LeapNext P4.4-1: command bank 3 = the compiler (docs/parts/P4.4.md 1.3). File name bankN-name.asm, N = bank number; built by tools/build.mjs right after HOME
; (the EXROM needs the compiler's RAM cell names from this bank's symbol file). Compiler + symbol table + the argtype helper, behind the entry table at $2010.
; HOME names it needs come from build/v2_bank3.inc (generated from home.sym). Only this bank may use RST $08/$20 (T0 'compile bank' counts them): they reach the
; slot-0 vectors, which jump back to this table. Slot 1 shows this bank while compiling, so nothing here may CALL/JP into HOME $2000-$3FFF except through the gate.
    INCLUDE "include/hardware.inc"
    INCLUDE "include/ln_ram.inc"
    DEFINE V2_COMPACT_SYSVARS
    INCLUDE "include/sysvars.inc"
    INCLUDE "include/v2_layout.inc"
    INCLUDE "include/ln_names.inc"
    DEFINE V2_PRODUCTION
    DEFINE V2_KTAB_HOME
    INCLUDE "include/v2_ktab.inc"
    INCLUDE "include/ln_gate.inc"
    INCLUDE "include/ln_compile.inc"
    INCLUDE "include/ln_cmpcells.inc"
    INCLUDE "build/v2_bank3.inc"
    DEVICE NOSLOT64K
    ORG $2000
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO   ; bank header: signature, format 1, bank number, build id (2 bytes)
    ASSERT BANK_NUMBER == BANK_COMPILE
    DS B3_E_BASE - $, $FF
    jp LEX_NEXT_TOKEN           ; B3_E_LEX
    jp EMIT_BYTE                ; B3_E_EMIT
    jp COMPILE_1ARG_STMT        ; B3_E_1ARG
    jp COMPILER_INIT            ; B3_E_COMPILER_INIT
    jp COMPILER_INIT_SESSION_X  ; B3_E_INIT_SESSION (P6.2: the exit stub puts the pool back into slot 2)
    jp COMPILE_PROGRAM_X        ; B3_E_COMPILE_PROGRAM (same)
    jp CHUNK_REFILL             ; B3_E_CHUNK_REFILL
    jp SYM_RESET_RELEASE        ; B3_E_SYM_RESET (P6.2: the reset, then the compile banks go back)
    jp NAME_CMP_FOLD            ; B3_E_NAME_CMP_FOLD
    jp B3_ERRLINE               ; B3_E_ERRLINE (P4.8)
    ASSERT $ == B3_E_END
    DS B3_CODE - $, $FF
    INCLUDE "rom/exrom_v2_compiler.asm"      ; includes rom/exrom_v2_symtab.asm
    INCLUDE "rom/exrom_v2_fuse.asm"        ; 5.4: the combined-opcode peepholes (step 3: compile-only, so with the compiler)
    INCLUDE "rom/ln_whencomp.asm"          ; P12.3: COMPILE_WHEN

; VM_TEST_ARGTYPE_BIT -- moved here from the VM core (P4.4, plan review L2): the compiler is its only caller.
; Input: A = argtypes bitmask, B = argument index (0-7). Output: Z flag set if that bit is clear (numeric), NZ if set (string). Destroys: AF, B, D.
VM_TEST_ARGTYPE_BIT:
        ld d,b                  ; D = index (rotation count)
        ld b,a                  ; B = mask (rotated in place)
.rot_loop:
        ld a,d
        or a
        jr z,.done
        ld a,b
        srl a
        ld b,a
        dec d
        jr .rot_loop
.done:
        ld a,b
        bit 0,a
        ret
    ASSERT $ <= $4000
    DS $4000 - $, $FF
    SAVEBIN "bank.bin", $2000, $2000
