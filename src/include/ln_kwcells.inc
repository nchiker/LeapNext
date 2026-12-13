; P4.4-2: the keyword highlighter's RAM cells. Bank 4 (banks/ln_kwspans.inc) writes them; HOME's shell (V2_KW_OFFSET_BOLD) reads them. One place, included by both.
V2_KW_LINE_BASE     EQU RAM_SHELL + $1A
V2_KW_WORD_START    EQU RAM_SHELL + $1F
V2_KW_SCAN_RESUME   EQU RAM_SHELL + $21
V2_KW_WORD_LEN      EQU RAM_SHELL + $23
V2_KW_TMP_OFFSET    EQU RAM_SHELL + $24
KW_SPAN_COUNT       EQU RAM_SHELL + $25
KW_SPAN_TABLE       EQU RAM_SHELL + $26
KW_SPAN_MAX:        equ 8
