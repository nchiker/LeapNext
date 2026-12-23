; Integrated R9 source, compiler input, and bytecode regions.
    IFNDEF V2_LAYOUT_INC
    DEFINE V2_LAYOUT_INC
; RAM efficiency (docs/RAM_EFFICIENCY_RESULTS.md): the pool now runs straight into the bytecode
; area (V2_SOURCE_END = V2_CODE_BASE). The compile zone -- the chunk buffer, its state and the
; identifier buffer, compile-only scratch (the run-only overflow tiers that once overlaid it are
; gone since R10.7 P3) -- lives in dead space of the fixed V2 area at V2_ZONE_BASE, and the
; bytecode area ends at $B600: $B400-$B5FF held nothing a production build or package touches
; (static census + a canary over the whole qualification corpus). Pool 8397 -> 9211 bytes; the
; bytecode area keeps its 4011 bytes.
; P4.3: V2_CODE_LIMIT, V2_CODE_SIZE, V2_CODE_BASE, V2_SOURCE_END, ARR2_BASE, ARR2_LIMIT and PROG_AREA_MAX are named in ln_ram.inc (the pool geometry)
CHUNK_SIZE      EQU 264
IDENT_MAX_LEN   EQU 31                    ; R10.7 P2: significant identifier characters
STMT_IDENT_NAME_BUF_LEN EQU IDENT_MAX_LEN + 1
V2_ZONE_SIZE    EQU CHUNK_SIZE + 6 + STMT_IDENT_NAME_BUF_LEN ; chunk + 3 state words + ident buf = 302
V2_ZONE_BASE    EQU RAM_SYM + $50                 ; after the session cells, below FOR_FRAME_ADDR_TMP (RAM_FOR)
V2_SOURCE_STAGE EQU V2_ZONE_BASE

; R10.7 source-staging-architecture change (docs/R10_7_SOURCE_STAGING_
; ARCHITECTURE_AUDIT.md): V2_SOURCE_STAGE no longer holds a full flattened
; copy of the whole program. It now holds a small CHUNK_SIZE-byte rolling
; window, refilled one authoritative line-store record at a time by
; CHUNK_REFILL (rom/exrom_v2_compiler.asm), as the lexer consumes it.
; CHUNK_SIZE derivation: EDIT_LINE_BUF_LEN=128 hard-caps every stored
; record's content at 127 bytes (ASSERTed in include/sysvars.inc), so one
; "record unit" (content + its own CR separator) is at most 128 bytes.
; CHUNK_MARGIN=128 guarantees at least one full fresh record unit of
; lookahead is available whenever a new token starts (checked once, at
; the top of LEX_NEXT_TOKEN) -- proven bound: right before the refill
; loop's last append, buffered-so-far < CHUNK_MARGIN (128); that append
; adds <=128 more; so buffered-so-far after <= 255, plus <=1 byte for the
; true-EOF $00 sentinel on the final record = <=256. CHUNK_SIZE=264 keeps
; 8 bytes of margin past that exact proof, not an arbitrary round number.
; This buffer is compiler scratch, not another persistent representation
; of the program: it is rebuilt from authoritative source every RUN and
; never written back. The three CHUNK_* state cells immediately follow
; the data region, inside the same vacated V2_SOURCE_STAGE window, so no
; other RAM region's address changes.
; P6.1 (plan review H2, D1): the refill threshold is 4, not 128. Records are appended whole and a string never spans a record (R10.9 2D), so every byte up to the end of the token's own record is
; in the buffer at a token start; the only read across a record end is LEX_SKIP_SPACES over the LF after a ':', which leaves a remainder of 1-2 (< 4: a refill). A record is at most 255 characters
; + its terminator = 256 B (a longer one is compile error 70, CHUNK_APPEND_ONE_RECORD). Proof of CHUNK_SIZE 264: before the last append the buffer holds at most 3 bytes; one record adds at most 256;
; the EOF NUL 1: 260 <= 264. (The old margin of 128 was for 127-character lines.)
CHUNK_MARGIN        EQU 4
    ASSERT CHUNK_MARGIN - 1 + 256 + 1 <= CHUNK_SIZE
CHUNK_BUF           EQU V2_SOURCE_STAGE
CHUNK_NEXT_REC      EQU CHUNK_BUF + CHUNK_SIZE        ; 2B: next record to
                                                       ; pull in, or 0
CHUNK_FILL_PTR      EQU CHUNK_NEXT_REC + 2             ; 2B: buffer addr up
                                                       ; to which data is
                                                       ; currently valid
LEX_LINE            EQU CHUNK_FILL_PTR + 2             ; 2B: R10.9 2D -- zero-based
                                                       ; count of source-line
                                                       ; terminators the lexer
                                                       ; has consumed (a CR
                                                       ; token or an LF
                                                       ; continuation marker);
                                                       ; reset by COMPILER_INIT
                                                       ; (error-line lookup).
                                                       ; Replaces R10.7's
                                                       ; CHUNK_CUR_REC_PTR, which
                                                       ; named the look-ahead
                                                       ; record (defect D4)

; STASH_IDENT_AND_PEEK (rom/exrom_v2_compiler.asm) used to stash only a
; POINTER into the live buffer (STMT_IDENT_NAME_PTR). That pointer could
; go stale the instant its own "call LEX_NEXT_TOKEN" (peeking the token
; immediately after the identifier -- '(' for an array/PROC/DEF-FN name,
; '=' for a plain assignment) triggers a refill: the identifier's own
; bytes are BEHIND SRC_PTR by then, outside the region CHUNK_REFILL
; preserves, and get overwritten by the very next appended record. Found
; live (an array assignment failed "never DIM'd" even though DIM had
; already run) via ts2068-debug single-stepping, not by inspection.
; STMT_IDENT_NAME_BUF is a copy destination immune to this -- now
; STMT_IDENT_NAME_BUF_LEN (32) bytes since R10.7 P2 (originally 8, matching
; CLAMP_LEN8's "identifiers significant to 8 characters" convention used by every symbol-table FIND_OR_CREATE/
; LOOKUP call site), so no behavior beyond this bug fix changes.
STMT_IDENT_NAME_BUF EQU LEX_LINE + 2          ; STMT_IDENT_NAME_BUF_LEN (32) B: see above
    ASSERT STMT_IDENT_NAME_BUF + STMT_IDENT_NAME_BUF_LEN == V2_ZONE_BASE + V2_ZONE_SIZE
    ASSERT V2_ZONE_BASE + V2_ZONE_SIZE <= RAM_SYM + RAM_SYM_SIZE   ; P4.2: was $B9E9 (FOR_FRAME_ADDR_TMP): the zone ends the symbol/zone cluster

; R10.7 P2 -- tagged compile symbol table state (see rom/exrom_v2_symtab.asm).
SYM_K_NUM       equ 0
SYM_K_STR       equ 1
SYM_K_ARR       equ 2
SYM_K_SARR      equ 3
SYM_K_LAB       equ 4

SYM_NAME_OFS:   equ 8                 ; P6.2b: the name's offset in a record [rec_len][kind][namelen][index:2][next:3][name][extra] (bank 0's walker reads it as a literal: rom/ln_arr.asm asserts it)
SYM_COUNTS:     equ RAM_SYM   ; 5 bytes, one count per kind (the LOW byte; the high bytes are SYM_COUNTS_H below)
SYM_NREC:       equ RAM_SYM + $05   ; 2: records in the log (P6.2: the compile space, rom/exrom_v2_symtab.asm)
SYM_END_V:      equ RAM_SYM + $07   ; 3: [lo][hi][L] -> the log's terminating 0 byte (L = map index of its compile bank)
SYM_HASHON:     equ RAM_SYM + $0A   ; 1: nonzero = the hash index is built (inside the 23-B SESS_SAVE block)
SS_NAME:        equ RAM_SYM + $0B   ; 2: name pointer of the lookup in progress
; R10.7 P3 -- run-time table bases, set by VM_CARVE_TABLES (rom/exrom_v2_vm_core.asm)
RT_SYMTAB_PTR:    equ RAM_SYM + $0D   ; 2 each: base of the exactly-sized run-time tables
RT_FLOATTAB_PTR:  equ RAM_SYM + $0F
RT_STRTAB_PTR:    equ RAM_SYM + $11
RT_ARRPTR_PTR:    equ RAM_SYM + $13
RT_STRARRPTR_PTR: equ RAM_SYM + $15
RT_NUM_COUNT:     equ RAM_SYM + $17   ; 1: numeric symbols (float temp slots follow them)
RT_STR_COUNT:     equ RAM_SYM + $18   ; 1: string symbols (string temp slots follow them)
VM_CSP:           equ RAM_SYM + $19   ; 2: control stack pointer (lowest used byte); R10.7 P4
; R10.7 P5.4 -- second array segment. When an array does not fit in the main pool
; (ARRAYS_END .. V2_SOURCE_END), OP_DIM / array LOAD place it in segment 2. v2.1.2 (item C, owner
; decision G1): $5B00-$77FF (7424 bytes; was $E000-$E7FF, 2048 bytes, now idle), the RAM between
; the screen and $7800 that nothing else in the ROM uses; $7800-$7FFF stays free for machine code.
; MODE 1's attribute file is $6000-$77FF (SECOND_DISPLAY_ADDR): GFX_SET_MODE refuses MODE 1
; (error 64) while segment 2 reaches above $6000, and while MODE 1 is on, ARR2_TOP gives $6000 as
; the segment's top (VM_ARENA_FIT, FREE(1)). The segment lies BELOW the program pool (the
; SAVE ... ALL chain and pointer checks rely on it). The array pointer tables hold absolute
; descriptor addresses, so element access is unchanged. FREE(1) reports ARR2_TOP - ARR2_END.
ARR2_END:         equ RAM_SYM + $1B   ; 2: next free byte of segment 2 (reset by VM_INIT)
ARR2_SWAPPED:     equ RAM_SYM + $1D   ; 1: (P6.2b: now WIDE_H / ARR_IDH, the h of a wide INPUT target or wide array id in hand; was: nonzero while ARRAYS_END/ARR2_END are exchanged)
; R10.9 Phase 2C -- persistent Array Store (rom/exrom_v2_arrstore.asm). The store occupies
; ARR2_BASE .. PAS_END; entry = [len:2][kind:1 (2 numeric | 3 string)][namelen:1][name][descriptor].
; PAS_END is set at cold start (V2_EXROM_ENTRY) and by NEW only -- never by MEM_INIT_V2, which
; is also the failed-program-LOAD recovery. ARR2_END is always >= PAS_END.
PAS_END:          equ RAM_SYM + $1E   ; 2: first byte past the Array Store (ARR2_BASE = empty)
ASV_KIND:         equ RAM_SYM + $20   ; 1: DIM kind (SYM_K_ARR / SYM_K_SARR)
ASV_IDX:          equ RAM_SYM + $21   ; 1: array index
ASV_ENT:          equ RAM_SYM + $22   ; 2: store entry being built
ASV_DESC:         equ RAM_SYM + $24   ; 2: its descriptor
ASV_NL:           equ RAM_SYM + $26   ; 2: its total length
ASV_EL:           equ RAM_SYM + $28   ; 2: length of the entry being replaced
; RC -- session variables (owner decision 2026-10-11). The variables of the last RUN stay valid after the
; program stops; immediate ':' statements compile after the program's code against its symbol table.
; Any edit, LOAD or NEW (V2_CLEAR_ARRAYS) ends the session.
SESS_VALID:       equ RAM_SYM + $2A   ; 1: nonzero while a session exists
SESS_CODE_END:    equ RAM_SYM + $2B   ; 2: first byte after the session program's bytecode
CSTK_SP:          equ RAM_SYM + $2D   ; 2: P6.2 the compile stack pointer (was SESS_ARENA_BASE); empty = V2_SOURCE_END
; ($B82F-$B830 were SA_AE, SAVE ... ALL's ARRAYS_END cell: unused since P2.1, not reused)
; P6.2b stage A (docs/parts/P6.2b.md 3.1, Q12): the count HIGH bytes, one per kind, are the 5 bytes just BEFORE RAM_SYM (the tail of RAM_VM, which grew to 256 B), so that the block copied to SESS_SAVE is ONE
; contiguous 28 B run [SYM_COUNTS_H (5) | SYM_COUNTS .. RT_STRARRPTR_PTR (23)] and the three block copies (shell x2, v2_session_undo) change only their operands (23 -> 28, 0 HOME bytes).
; Numbers and strings: the count is (lo, h) with lo wrapping at 252 (the id is h x 256 + lo, lo 0..251); arrays, string arrays and labels: a plain 16-bit count (lo, h). The label kind's high byte is written but never read.
SYM_COUNTS_H:     equ RAM_SYM - 5     ; 5: one count high byte per kind (SYM_COUNTS_H + kind)
SYM_ID_NEW:       equ RAM_VM + 238     ; 2: [lo][h] of the id SYM_ADD has just assigned (the compiler only; RAM_VM's tail, P6.2b)
SESS_SAVE_H:      equ RAM_SYM + $2F   ; 5: the saved copy of SYM_COUNTS_H (the 2 spare bytes at $2F-$30 and 3 of the old tail spare)
SESS_SAVE:        equ RAM_SYM + $34   ; 23: copy of SYM_COUNTS..RT_STRARRPTR_PTR taken before an
                              ; immediate statement is compiled (old counts at +kind, old bases at +$0D..); SESS_SAVE_H..SESS_SAVE+22 is one 28 B run
SESS_SAVE_OFS     equ SESS_SAVE - SYM_COUNTS
SYM_BLOCK_LEN     equ 28              ; the length of the block copy (SYM_COUNTS_H -> SESS_SAVE_H)
    ASSERT SESS_SAVE_H + 5 == SESS_SAVE && SYM_COUNTS_H + 5 == SYM_COUNTS && SYM_COUNTS_H + 5 == RAM_VM + RAM_VM_SIZE
    ASSERT SESS_SAVE_H >= CSTK_SP + 2 && (SYM_COUNTS & $FF) == 0 && (SYM_COUNTS_H >> 8) == (RAM_VM >> 8)
HASH_N:           equ SESS_SAVE + 23   ; 2: P6.2 records linked into the hash (outside the block: a stale index is HASH_N != SYM_NREC)
ASV_CHECK:        equ HASH_N + 2           ; 1: nonzero = ARR_RUN_CHECK (compare only)
; ($B84B was SA_BUILT, SAVE/VERIFY's session-laid-out flag: unused since P2.1, not reused)
    ASSERT ASV_CHECK + 1 <= V2_ZONE_BASE
    ; P4.3 (docs/parts/P4.3.md 1.5 item 1): the window form of the geometry asserts (Leap's "past the screen" and SECOND_DISPLAY_ADDR checks are gone: the screen is gone, P3.6; hi-colour MODE 1 is gone, P3.3)
    ASSERT ARR2_BASE == $4000                          ; the start of window slot 2
    ASSERT ARR2_LIMIT <= PROG_AREA_START               ; below the pool (SA_CHAIN, SA_RESTORE's pointer check)
    ASSERT (ARR2_BASE & $FF) == 0 && (ARR2_LIMIT & $FF) == 0
    ASSERT ARR2_LIMIT == PROG_AREA_START               ; the pair holds segment 2 then the pool, nothing between
    ASSERT PROG_AREA_START + 9216 == V2_SOURCE_END     ; pool 9,216 B (Leap's 9,211 B + 5); from P4.4b the run tables and control stack are outside it
    ASSERT V2_SOURCE_END == $8000                      ; the pool ends where the pair ends
    ASSERT ARR2_LIMIT - ARR2_BASE + (V2_SOURCE_END - PROG_AREA_START) == 16384   ; segment 2 + pool = the 16K pair
    ASSERT PROG_AREA_MAX == V2_SOURCE_END
    ASSERT V2_CODE_BASE == V2_SOURCE_END && V2_CODE_LIMIT == $A000 && V2_CODE_SIZE == 8192   ; P4.3b: the bytecode fills slot 4 (one whole bank), straight after the pool
CSYM_COUNT:     equ SYM_COUNTS + SYM_K_NUM
STRSYM_COUNT:   equ SYM_COUNTS + SYM_K_STR
ARRSYM_COUNT:   equ SYM_COUNTS + SYM_K_ARR
STRARRSYM_COUNT: equ SYM_COUNTS + SYM_K_SARR


; Editor cells the boot version (rom/v2_version.asm, in bank 4 from P6.6) shares with the EXROM shell (rom/exrom_v2_shell.asm).
; P4.7c: the redraw cells, shared by HOME and bank 4 (from the heads of the shell and v2_home.asm)
V2_DRAW_PTR EQU RAM_SHELL + $04
V2_DRAW_ROW EQU RAM_SHELL + $06
V2_DRAW_SUBROW EQU RAM_SHELL + $07
V2_DRAW_LEN EQU RAM_SHELL + $08
V2_DRAW_COL EQU RAM_SHELL + $09
V2_CMD_PTR EQU RAM_SHELL + $0A
V2_ACTIVE_ROW EQU BASIC_ACTIVE_ROW
V2_DRAW_BOLD_ENABLE EQU RAM_SHELL + $19
V2_LINE_COUNT EQU RAM_SHELL + $36
V2_RD_WRAPS     EQU RAM_SHELL + $51       ; STUDY: wrap-row count of the active line at the last full/selective redraw
V2_RD_INDEX     EQU RAM_SHELL + $52       ; STUDY: CUR_EDIT_INDEX at the last redraw (2 bytes)
V2_RD_NEWROW    EQU RAM_SHELL + $54       ; STUDY: scratch of the two-line path
V2_RD_NEWH      EQU RAM_SHELL + $55
; P4.7c: colouring and scroll cells, in the spare bytes of the shell's cluster.
V2_ED_QUOTE     EQU RAM_SHELL + $57       ; bank 4's row drawer: inside a string
V2_SCR_OK       EQU RAM_SHELL + $58       ; rows 0-22 hold the last editor redraw of this line list
V2_SCR_TOP      EQU RAM_SHELL + $59       ; 2: the view's top before this redraw
V2_SCR_ROW      EQU RAM_SHELL + $5B       ; the active line's row before this redraw
V2_SCR_D        EQU RAM_SHELL + $5C       ; an UP scroll: the new rows at the top (0: draw every line)
V2_SCR_NEXT     EQU RAM_SHELL + $5D       ; an UP scroll: the next line is the old active line
V2_SCR_WAS      EQU RAM_SHELL + $5E       ; V2_SCR_OK as this redraw found it
V2_ED_INK       EQU RAM_SHELL + $5F       ; the ink of the character being drawn
V2_STATUS_BUF   EQU RAM_SHELL + $38     ; R10: the status row's text, 20 bytes
V2_MSG_LINE     EQU RAM_SHELL + $4C     ; P4.10: 1 = a RUN from the editor is compiling: an error redraws the view and its message shows "LINE n"
V2_INDENT_N     EQU RAM_SHELL + $4D     ; P4.12: the leading spaces taken off the entered line while it is matched as a command
V2_REDRAW_SCOPE EQU RAM_SHELL + $50     ; STUDY: 1 = only the active line changed (set by EDITOR_LOOP, cleared by V2_REDRAW)
V2_VER_FLAG     EQU RAM_SHELL + $56     ; VER: redraws left before the status row stops showing the version (2 at power-on)

V2_DECOMP_END_ADDR EQU RAM_DEC
V2_MACHINE_STACK_TOP EQU $FF00
V2_HOME_IMAGE_END EQU $4000
    ENDIF
