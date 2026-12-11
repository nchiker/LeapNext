; P2.4: the bank-6 entries that HOME and the EXROM far-call by address (the entry table is $2010 + 3k; bank 6 ASSERTs these two, T0 crossbank checks the form).
FS_E_UNWIND     EQU $2022        ; entry 6, FS_UNWIND: called by GATE_ERR (R6 step 8)
FS_E_RESET      EQU $2025        ; entry 7, FS_RESET: called by NEW (PLAN 1.9)
; P2.5: the file command's entries in the pad after P2.4's table (entries 10 and 11).
FS_E_FILE       EQU $202E        ; entry 10, FS_FILE: A = word (0 SAVE, 1 LOAD, 2 VERIFY), HL -> the opening quote
FS_E_PARSE      EQU $2031        ; entry 11, FS_PARSE: the name rules only, no file access
