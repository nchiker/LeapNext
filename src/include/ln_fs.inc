; P2.4: the bank-6 entries that HOME and the EXROM far-call by address (the entry table is $2010 + 3k; bank 6 ASSERTs these two, T0 crossbank checks the form).
FS_E_UNWIND     EQU $2022        ; entry 6, FS_UNWIND: called by GATE_ERR (R6 step 8)
FS_E_RESET      EQU $2025        ; entry 7, FS_RESET: called by NEW (PLAN 1.9)
