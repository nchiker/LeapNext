; LeapNext P0.5 / P2.2 / P5.1: command bank 0: the test routines and, from P5.1, the memory manager. (P0.5: placeholder bank; P2.2 adds bank 1 and the T1/T4 test routines, src/banks/ln_t4.inc) (PLAN 1.2), file name bankN-name.asm with N = its bank number. Built by tools/build.mjs, which defines
; BANK_NUMBER (the N of the file name, checked against the index) and BUILD_ID_HI / BUILD_ID_LO (the first two bytes of the
; build id, the first 12 hex digits of the HOME image's SHA-256).
    DEVICE NOSLOT64K
    INCLUDE "include/hardware.inc"                       ; ATTR_ADDR (ln_ram.inc checks it)
    INCLUDE "include/ln_ram.inc"                         ; P5.1: the manager's cells and entry addresses
    DEFINE V2_COMPACT_SYSVARS
    INCLUDE "include/sysvars.inc"                        ; UDG_TABLE (ln_ram.inc checks it)
    INCLUDE "include/ln_text.inc"                        ; P5.1: TXT_MODE, B5_E_FILL
OTHER EQU 1                                              ; the other test bank (P2.2)
    ORG $2000
    DB "LN", 1, BANK_NUMBER, BUILD_ID_HI, BUILD_ID_LO   ; bank header: signature, format 1, bank number, build id (2 bytes)
    DS $2010 - $, $FF                                    ; reserved up to the JP entry table
    INCLUDE "banks/ln_t4.inc"                            ; P2.2: 8-entry test table and routines ($2010-$207B)
    INCLUDE "banks/ln_mgr.inc"                           ; P5.1: the memory manager (entry table at $207F)
    INCLUDE "banks/ln_arr.inc"                           ; P5.2: DIM's commit and the descriptor cache load
    INCLUDE "banks/ln_fmt.inc"                           ; P5.3b: the float formatter (moved from HOME)
    INCLUDE "banks/ln_chime.inc"                         ; P5.3b: the boot chime (moved from HOME)
    INCLUDE "banks/ln_heap.inc"                          ; P5.4: the string heap and INSTR
    INCLUDE "banks/ln_codechain.inc"                     ; P6.3: the code banks (claim; release walk), after all other code so that nothing shifts
    INCLUDE "banks/ln_spill.inc"                         ; P6.4: the control stack's spill engine
    INCLUDE "banks/ln_wide.inc"                          ; P6.2b: the wide-id code (carve, session move, the eleven cold opcodes)
    INCLUDE "banks/ln_when.inc"                          ; P12.3: WHEN ERROR's frames and the trap's unwind
    INCLUDE "banks/ln_frames.inc"                        ; P12.5b: opcode 125 (string and array frames)
    INCLUDE "banks/ln_entries.inc"                       ; the entries HOME names, at fixed addresses, last
    DS $4000 - $, $FF                                    ; the rest of the 8K bank is $FF
    ASSERT $ <= $4000                                    ; code past $3FFF would be cut off by SAVEBIN if the trailing DS were dropped (bank template rule)
    SAVEBIN "bank.bin", $2000, $2000
