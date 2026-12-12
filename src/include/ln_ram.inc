; LeapNext P4.2 (docs/parts/P4.2.md 1.2, 1.3): THE place where every fixed RAM cell group is put. Every moved cell's address is `<cluster base> + <offset>`
; in its source file; the offsets are Leap's (the cluster's internal layout, gaps and adjacency are kept byte for byte, so no `LOW`/`HIGH`/`inc l`/`ld hl,(cell+1)` trick can change);
; only the cluster BASES live here. The census (tools/census.mjs, tools/census-planned.json) and t2:p42-layout read this file's values through the build's symbols.
; Included first by rom/v2_home.asm and rom/v2_exrom.asm (HOME and EXROM), so every name is known before the first use.
    IFNDEF LN_RAM_INC
    DEFINE LN_RAM_INC

; ---- the pool side: NOT moved by Part A (docs/parts/P4.2.md section 3) ----
PROG_AREA_START     EQU $825A     ; the first pool byte (was the label after the sysvars block). FREE(), PEEK 33370 and the crash.* checks stay equal.
SYSVARS_SIZE        EQU 602       ; the sysvars block $8000-$8259 of Leap, as built (P2.1 changed no address)
UDG_RUN_END         EQU $F228     ; the end of the 21 user characters at $F180 (UDG_COUNT 21)
UDG_RESERVED_END    EQU $F500     ; the end of the span PLAN 1.4 reserves for user characters ($F180-$F4FF); no cell of this part lives in it
MACHINE_STACK_FLOOR EQU $F800     ; the lowest address the machine stack may reach (PLAN 1.4: stack $F800-$FFFF; Leap's guard was $F600)

; ---- the cluster bases (step 2 of the build order: today's values; the moves change these EQUs only) ----
SYSVARS_BASE        EQU $E000     ; system variables, ISR state, float/string/array/session cells (602 B)
RAM_VM              EQU $EC00     ; VM cells incl. the operand stack (238 B; page-sensitive: VM_SP/VM_STACK_FLOOR/VM_STACK_TOP share one page, L <= $80)
RAM_VM_SIZE         EQU 238
RAM_VM2             EQU $EBB7     ; VM FOR/CALL/array scratch (22 B)
RAM_VM2_SIZE        EQU 22
RAM_SYM             EQU $ED00     ; symbol, run-table, array-store and session cells + the compile zone (382 B; SYM_COUNTS..SESS_SAVE+22 share a page)
RAM_SYM_SIZE        EQU 382
RAM_FOR             EQU $EBA0     ; FOR_FRAME_ADDR_TMP (2 B; 23 kept)
RAM_FOR_SIZE        EQU 23
RAM_CMP             EQU $F072     ; compiler cells (61 B)
RAM_CMP_SIZE        EQU 61
RAM_DEC             EQU $F0AF     ; the decompiler end cell and the array-size scratch (66 B)
RAM_DEC_SIZE        EQU 66
RAM_SHELL           EQU $F010     ; shell, file-command, redraw and status cells, VM_RUN_SP (98 B)
RAM_SHELL_SIZE      EQU 98
RAM_BUFS            EQU $EE7E     ; EDIT_LINE_BUF, DETOK_BUF, STR_FUNC_POOL (3 x 128 B, contiguous; Leap: $F228, inside the user-character run). P4.2 step 5
RAM_BUFS_SIZE       EQU 384
RAM_FN              EQU $EB80     ; DEF FN cells, INSTR_POS, EXTENSION_ARG0-3 (32 B; Leap: $F3A8). P4.2 step 5
RAM_FN_SIZE         EQU 32

; ---- the whole-block checks (the names below are all this file defines) ----
    ASSERT SYSVARS_SIZE == 602
    ; P4.2 code review L1: the clusters are disjoint, in this order, inside $E000-$F0FF (the label table starts at $F100), and RAM_VM sits on a page
    ASSERT SYSVARS_BASE == $E000
    ASSERT SYSVARS_BASE + SYSVARS_SIZE <= RAM_FN
    ASSERT RAM_FN + RAM_FN_SIZE <= RAM_FOR
    ASSERT RAM_FOR + RAM_FOR_SIZE <= RAM_VM2
    ASSERT RAM_VM2 + RAM_VM2_SIZE <= RAM_VM
    ASSERT RAM_VM + RAM_VM_SIZE <= RAM_SYM
    ASSERT RAM_SYM + RAM_SYM_SIZE <= RAM_BUFS
    ASSERT RAM_BUFS + RAM_BUFS_SIZE <= RAM_SHELL
    ASSERT RAM_SHELL + RAM_SHELL_SIZE <= RAM_CMP
    ASSERT RAM_CMP + RAM_CMP_SIZE <= RAM_DEC
    ASSERT RAM_DEC + RAM_DEC_SIZE <= $F100
    ASSERT (RAM_VM & $FF) == 0
    ASSERT RAM_FN >= $EB80          ; the descriptor cache $EB00-$EB7F and everything below is reserved
    ASSERT $F100 < UDG_TABLE        ; the label table sits below the user characters
    ASSERT ATTR_ADDR == $E800 && (ATTR_ADDR & $3FF) == 0   ; P3.6: the 768 B attribute copy, 1K-aligned (hardware.inc has the same check)
    ASSERT UDG_RUN_END == UDG_TABLE + UDG_COUNT * 8
    ENDIF
