; P2.4: the bank-6 entries that HOME and the EXROM far-call by address (the entry table is $2010 + 3k; bank 6 ASSERTs these two, T0 crossbank checks the form).
FS_E_UNWIND     EQU $2022        ; entry 6, FS_UNWIND: called by GATE_ERR (R6 step 8)
FS_E_RESET      EQU $2025        ; entry 7, FS_RESET: called by NEW (PLAN 1.9)
; P2.5: the file command's entries in the pad after P2.4's table (entries 10 and 11).
FS_E_FILE       EQU $202E        ; entry 10, FS_FILE: A = word (0 SAVE, 1 LOAD, 2 VERIFY), HL -> the opening quote
FS_E_PARSE      EQU $2031        ; entry 11, FS_PARSE: the name rules only, no file access
; P8.1: the file words' one entry (docs/parts/P8.1.md 1): A = the operation, HOME calls it by far call. Out: NC, or carry and A = the BASIC run-time code (21-31, 14, 66).
FS_E_WORD       EQU $2034        ; entry 12, FS_WORD
FW_O_DELETE     EQU 0            ; the quoted name at DETOK_BUF + 128
FW_O_COPY       EQU 1            ; the quoted names at DETOK_BUF + 128 (from) and + 192 (to)
FW_O_RAMDISK    EQU 2            ; DE = kilobytes
FW_O_DIR        EQU 3            ; B = volume, DE = first entry; out B = entries (0-16) in CHUNK_BUF, C = 1 when more follow
FW_O_FMT        EQU 4            ; B = entry 0-15 of CHUNK_BUF -> its line at DETOK_BUF
FW_O_PICSAVE    EQU 6            ; P8.2: SAVE s$ PICTURE (the quoted name at DETOK_BUF + 128)
FW_O_PICL1      EQU 7            ; P8.2: LOAD s$ PICTURE part 1: out B = the file's mode, C = the drawn picture, D = the chip's mode
FW_O_PICL2      EQU 8            ; P8.2: part 2, after HOME has switched the mode when it differs
FW_O_OPEN       EQU 9            ; P8.3: OPEN(s$, m$): B = 1 r / 2 w / 3 a, the quoted name at DETOK_BUF + 128; out C = the handle
FW_O_CLOSE      EQU 10           ; C = the handle
FW_O_FPRINT     EQU 11           ; C = the handle, DE = the length, the text in CHUNK_BUF
FW_O_FLINE      EQU 12           ; C = the handle; out B = the length, the text in CHUNK_BUF
FW_O_FEOF       EQU 13           ; C = the handle; out C = 1 at the end of the file
FW_O_CLOSEALL   EQU 14           ; every user handle closed (RUN, the end of a program)
FW_O_NETID      EQU 15           ; P9.2: C = the number (255 when over 255): NETID k
FW_O_FREE       EQU 5            ; B = volume -> the free-bytes line at DETOK_BUF
