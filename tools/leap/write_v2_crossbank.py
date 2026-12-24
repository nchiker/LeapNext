#!/usr/bin/env python3
"""Emit the small RAM ABI consumed by the separately assembled V2 EXROM."""

import re
import sys
from pathlib import Path


NAMES = (
    "MAP_DATA",            # P5.2: bank 0 (banks/ln_arr.inc), slot 0
    "MAP_POOL",            # P5.3: banks 0 and 6 leave the pool pair shown
    "CHIP_IDLE",
    "BASIC_NUM_TO_STRING_EXROM",             # P4.4 step 3: moved from the EXROM into HOME
    "FARCALL",
    "GATE_ERR",
    "GATE_SHOWN",
    "SRC_PTR",
    "EMIT_PTR",
    "CMP_END",              # 5.4: the compiler's combined-opcode peepholes (rom/exrom_v2_fuse.asm)
    "IF_SKIP_PATCH_TMP",
    "COMPILE_ERROR_CODE",
    "VM_CODE_BASE",
    "VM_IP",
    "VM_ERROR_CODE",
    "VM_HALTED",
    "GFX_SET_MODE",
    "GFX_CHAR_TO_FONT_OFFSET",
    "MATH_MULTIPLY16",
    "MATH_NEGATE16",
    "VM_NUM_TO_TEXT",
    "VM_STR_ADDR",
    "TAG_INT",
    "VM_COMPUTE_PRINT_ATTR",
    # Dynamic Data Phase 2 -- array SAVE/LOAD (rom/exrom_v2_shell.asm).
    # ARRSYM_LOOKUP/STRARRSYM_LOOKUP are the SAME compile-time name
    # tables COMPILE_DIM/COMPILE_FACTOR already use (real RAM, not
    # reset between the program's own last compile/RUN and a later
    # SAVE/LOAD typed at the command line); ARENA_ALLOC_NUMERIC/STRING
    # are OP_DIM/OP_DIM_STR's own extracted allocation cores (see their
    # shared header comment in rom/exrom_v2_vm_core.asm); VM_ARR_ADDR/
    # VM_STRARR_ADDR resolve an already-allocated element's own address
    # the same way OP_ARR_LOAD/STORE do.
    "VM_ARR_INDEX_TMP",
    "VM_ARR_ELEM_TMP",
    "VM_STRARR_INDEX_TMP",
    "ARR_SIZE_TMP",
    "STRARR_SIZE_TMP",
    "STRARR_WIDTH_TMP",
    "ARR_DESC_DATA_OFF",
    "STRARR_DESC_DATA_OFF",
    "STRARR_DESC_WIDTH_OFF",
    # R10.7 keyword rendering: V2_KW_DETECT_SPANS stops at REM.
    "TOK_KW_REM",
    # R10.7 P2: tagged compile symbol table (rom/exrom_v2_symtab.asm).
    "HOME_RET",                 # P4.4: the bare RET the gate test banks far-call
    "VM_DIM_COUNT_TMP",
    "VM_STRARR_ADDR_TMP",
    "VM_RUN_LOOP",
    "VM_ERR_COMMON",
    "VM_ERR_ARRAY_SPACE",       # QUAL (Q-04): ARR_DIM size cap
    "VM_INIT_SESSION",
    "V2_SESSION_UNDO",
    "MEM_FILL_ZERO",   # RC: the production EXROM calls the KTAB targets directly
    "MEM_SHIFT_UP",
    "MEM_SHIFT_DOWN",
    "IO_READ_KEY",
    "GFX_CLS",
    "GFX_PRINT_STRING",
    "GFX_INVERT_ATTR",
    "GFX_PUTCHAR",
    "GFX_CLEAR_ROW",
    "GFX_SET_BORDER",
    "VM_INIT",
    "VM_RUN",
    "GFX_PUTCHAR_BOLD",
    "GFX_CLS_ATTR",              # P3.1: the text driver (replaces GFX_SET_ATTR and GFX_CLEAR_ROW_TEXT)
    "GFX_STATUS_BAR",
    "GFX_CELL_DEFAULT",
    "TXT_CELL_B",                # P3.1: bank 4 draws cells through the slot-0 drawer
    "GFX_PRINT_STRING_ATTR",     # P3.3: bank 4 puts the narrow print path in TXT_PVEC
    "VM_PRINT_WIDE",             # P3.3: the wide path's far-call stub (HOME chunk 1), also put in TXT_PVEC
    "MAP_S2",                    # P4.3: the shadow-checked window mappers FILL uses (slot 0); they replace LN_SCRMAP
    "MAP_S3",
    "MAP_S4",                    # P6.3: bank 0 walks the code-bank chain (slot 4)
    "MAP_P2",
    "MAP_P3",
    "MAP_STOCK3",               # P4.5: bank 6 ... CODE: the address view
    "VIEW_RESHOW",
    "GFX_SCROLL_OUTPUT_UP",      # P3.3: bank 5's wide print scrolls through this slot-0 stub
    "TXT_GLYPH",
    # 5.9: the float built-ins in the EXROM (rom/exrom_v2_float_fn.asm)
    "TAG_FLOAT",
    "BFN_ABS_IDX_TMP",
    "VM_FLOAT_A_TAG",
    "VM_FLOAT_A_VAL",
    "VM_PUSH",
    "VM_PREPARE_BINARY_OPERANDS",
    "VM_FLOAT_PUSH_FIRST",
    "VM_FLOAT_STORE_RESULT",
    "VM_FLOAT_TEST_ZERO",
    "VM_CALC_PUSH_AB",
    "VM_CALC_ADD_STUB",
    "VM_CALC_SUB_STUB",
    "VM_CALC_MUL_STUB",
    "VM_CALC_DIV_STUB",
    "VM_ERR_RANGE",
    "VM_ERR_DIVIDE_BY_ZERO",
    "FP_TRUNC",
    "FP_TRUNC_ZERO",
    "MATH_MOD16",
    # P2.4: the storage driver's RAM cells (include/ln_fs_cells.inc, HOME only) and its BREAK flag
    "FS_OWN",
    "FS_WR",
    "FS_H",
    "FS_G",
    "FS_T0",
    "FS_USER",      # P8.1: the user handles' open bits, COPY's destination handle (include/ln_fs_cells.inc)
    "FS_DH",
    "FS_PBF",       # P8.3: the read-ahead byte of FLINE$ (bit n, byte n)
    "FS_PB",
    "FS_NETU",      # P9.1: the network cells (include/ln_fs_cells.inc)
    "FS_NETL",
    "FN_P",
    # P2.5: the file command's parse cells (include/ln_fs_cells.inc, HOME only)
    "FS_KIND",
    "FS_VOLN",
    "FS_CSTART",
    "FS_CLEN",
    "FS_TOUCH",
    # P4.4-2: bank 4's editor: the key wait and the shell's two hooks, reached through the gate
    "V2_STATUS_NUM",
    "V2_NAV",
    # P4.7b: bank 4's editor pages through the shell's own routines, and its key poll reads the repeat period
    "V2_NAV_COMMIT",
    "KBD_REPPER",
    # P6.2b stage B: bank 0's wide-id code (banks/ln_wide.inc) calls HOME below $2000 directly, and the rest through a nested far call
    "VM_POP",
    "VM_POP_ADDR",               # P12.8b: bank 0's MOVE s(,) pops n as MOVE does (chunk 1: by gate call)
    "VM_SYM_ADDR16",
    "VM_FLOAT_ADDR",
    "VM_FLOAT_ADDR16",
    "VM_CS_ALLOC",
    "MATH_COMPARE16",
    "VM_FOR_POP5_AT",
    "VM_FLOAT_PUSH_RAW",
    "VM_CALC_CLASSIFY",
    "CALC_INT_TO_FP",
    "VM_STR_ALLOC_TEMP",
    "STR_TO_TEMP",
    "STR_VAR_W",
    "ARR_MULTI_GO",
    "VM_INPUT_TARGET_TMP",
    "TAG_STR",
    # P6.6b: bank 6's LOAD ... ALL (banks/ln_sfile.inc) refreshes the editor and starts the session before it loads the variables
    "V2_FILE_REFRESH",
    "V2_ENSURE_SESSION",
    "VM_OUTPUT_ROW",             # P12.7: bank 5's windows save and load the print position (VM_OUTPUT_COL is the byte after it)
)
# P2.4: names exported under another name. FRAMES is a sysvars.inc label that the EXROM defines itself, so exporting it as FRAMES would be a duplicate label there.
# P2.5: the program store and the three scratch buffers, for bank 6 (the same names are sysvars.inc labels in the EXROM, so they go out under LN_).
ALIASES = (("LN_FRAMES", "FRAMES"), ("LN_FONT_TABLE", "FONT_TABLE"), ("LN_PROG_END", "PROG_END"), ("LN_PROG_AREA_START", "PROG_AREA_START"), ("LN_VARS_START", "VARS_START"),
           ("LN_SOURCE_END", "V2_SOURCE_END"), ("LN_TOKEN_BUF", "TOKEN_BUF"), ("LN_CHUNK_BUF", "CHUNK_BUF"), ("LN_DETOK_BUF", "DETOK_BUF"), ("LN_INVERSE", "CURRENT_INVERSE"),   # P3.3: INVERSE for the 8-bit colour swap in banks 4 and 5
           ("LN_LINE_X0", "GFX_LINE_X0"), ("LN_LINE_Y0", "GFX_LINE_Y0"), ("LN_LINE_X1", "GFX_LINE_X1"), ("LN_LINE_Y1", "GFX_LINE_Y1"), ("LN_LINE_ATTR", "GFX_LINE_ATTR"), ("LN_LINE_OVER", "GFX_LINE_OVER"),
           ("LN_SYSVARS_BASE", "SYSVARS_BASE"), ("LN_UDG_TABLE", "UDG_TABLE"), ("LN_UDG_RUN_END", "UDG_RUN_END"), ("LN_RUN_BASE", "RUN_BASE"))   # P4.2 H1: FP_RANGE's bounds come from the layout, not from literals   # P3.4: GFX_LINE's cells for bank 4 (by symbol, so P4.2 moving them cannot leave a stale copy)
# MAINT (AY BEEP): exported only when the HOME build has them as HOME code (rom/v2_ay_beep.asm placement;
# v2.1.2 G2: SOUND_EXROM is HOME code in the V2_MAINT_AY_HOME build, else an EQU of its EXROM slot).
OPTIONAL = ("AY_BEEP_PERIOD", "AY_BEEP_PLAY", "AY_WAIT_FRAMES", "SOUND_EXROM")


def main() -> None:
    symbols = {}
    # P4.4: argv[1] = home.sym, argv[3] (optional) = the compile bank's bank.sym, for the compiler's RAM cell names; HOME wins.
    for source in [sys.argv[1]] + sys.argv[3:]:
        for line in Path(source).read_text().splitlines():
            match = re.fullmatch(r"([A-Za-z_][A-Za-z0-9_.]*): EQU 0x([0-9A-Fa-f]+)", line)
            if match:
                symbols.setdefault(match.group(1), int(match.group(2), 16))
    missing = (set(NAMES) | {src for _, src in ALIASES}) - symbols.keys()
    if missing:
        raise SystemExit(f"missing HOME exports: {sorted(missing)}")
    out = Path(sys.argv[2])
    out.write_text("; Generated from assembled V2 HOME symbols. Do not edit.\n" + "".join(
        f"{name} EQU ${symbols[name]:04X}\n" for name in NAMES + tuple(n for n in OPTIONAL
                                                                    if n in symbols and symbols[n] < 0x4000)
    ) + "".join(f"{alias} EQU ${symbols[src]:04X}\n" for alias, src in ALIASES))


if __name__ == "__main__":
    main()
