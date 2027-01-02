; LeapNext P4.2 (docs/parts/P4.2.md 1.2, 1.3): THE place where every fixed RAM cell group is put. Every moved cell's address is `<cluster base> + <offset>`
; in its source file; the offsets are Leap's (the cluster's internal layout, gaps and adjacency are kept byte for byte, so no `LOW`/`HIGH`/`inc l`/`ld hl,(cell+1)` trick can change);
; only the cluster BASES live here. The census (tools/census.mjs, tools/census-planned.json) and t2:p42-layout read this file's values through the build's symbols.
; Included first by rom/v2_home.asm and rom/v2_exrom.asm (HOME and EXROM), so every name is known before the first use.
    IFNDEF LN_RAM_INC
    DEFINE LN_RAM_INC

; ---- the pool side: NOT moved by Part A (docs/parts/P4.2.md section 3); P4.3 step 2 names the whole geometry here, today's values (docs/parts/P4.3.md 1.2) ----
; P4.3b (docs/parts/P4.3.md 1.2): the three window banks hold, in this order, segment 2 and the Array Store, the pool, and (slot 4) the bytecode.
ARR2_BASE           EQU $4000     ; the start of slot 2: the Array Store and second array segment (Leap: $5B00, after the stock screen)
ARR2_LIMIT          EQU $5C00     ; the end of segment 2 (7,168 B; page aligned; the largest limit that keeps the pool at least Leap's 9,211 B)
PROG_AREA_START     EQU ARR2_LIMIT   ; the first pool byte (Leap $825A): the segment lies below the pool (SA_CHAIN, SA_RESTORE's pointer check)
V2_SOURCE_END       EQU $8000     ; the pool top: the end of the pair (Leap: the start of the bytecode area, $A655)
V2_CODE_LIMIT       EQU $A000     ; the end of the bytecode area: one whole slot-4 bank (8,192 B; Leap: $B600, 4,011 B)
V2_CODE_SIZE        EQU 8192
V2_CODE_BASE        EQU V2_CODE_LIMIT - V2_CODE_SIZE   ; = $8000 = V2_SOURCE_END: the pool runs straight into the bytecode area
PROG_AREA_MAX       EQU V2_SOURCE_END   ; the scalar ceiling and the cold-clear bound (Leap $C000)
SYSVARS_SIZE        EQU 602       ; the sysvars block $8000-$8259 of Leap, as built (P2.1 changed no address)
UDG_RUN_END         EQU $F228     ; the end of the 21 user characters at $F180 (UDG_COUNT 21)
UDG_RESERVED_END    EQU $F500     ; the end of the span PLAN 1.4 reserves for user characters ($F180-$F4FF); no cell of this part lives in it
MACHINE_STACK_FLOOR EQU $F800     ; the lowest address the machine stack may reach (PLAN 1.4: stack $F800-$FFFF; Leap's guard was $F600)

; ---- the cluster bases (step 2 of the build order: today's values; the moves change these EQUs only) ----
SYSVARS_BASE        EQU $E000     ; system variables, ISR state, float/string/array/session cells (602 B)
RAM_VM              EQU $EC00     ; VM cells (256 B since P6.2b: +$FB..+$FF are SYM_COUNTS_H, the count high bytes of v2_layout.inc; 238 B before; on a page. The operand stack left it at P4.4b: +$04..+$07 are RT_BOT and RT_LIMIT, +$0D..+$0F and +$1B..+$1F are the code cells below; +$10..+$1A are DS_NEXT and ACACHE_ORDER, +$20.. the array scratch)
RAM_VM_SIZE         EQU 256
; P4.8 (docs/parts/P4.8.md): the line map of the stored program's bytecode, one byte a line, growing down from V2_CODE_LIMIT.
LM_PTR              EQU RAM_VM + $08     ; 2: the map's lowest byte = the bytecode's limit
LM_START            EQU RAM_VM + $0A     ; 2: where the line being compiled starts
LM_OK               EQU RAM_VM + $0C     ; 1: the map matches the stored program (cleared by delete line and insert line)
; P6.3 (docs/parts/P6.3.md): code banks. The bytecode is a chain of banks over slot 4; each bank ends [line map ... | trailer $9FFC: next bank ($FF = none), chain index, first line:2].
; A code address is [lo][hi][bank], lo/hi a slot-4 address. WIN_CODE is the bank the VM runs in while a program runs (plan review H1); CODE_HEAD is the first bank (F-8).
EMIT_BANK           EQU RAM_VM + $0D     ; 1: the bank the compiler emits into (slot 4 shows it between patches)
EMIT_IDX            EQU RAM_VM + $0E     ; 1: its chain index (0 = the first bank)
CODE_NB             EQU RAM_VM + $0F     ; 1: the banks held beyond the first = the chain length (the authority; 0 = none)
SESS_CODE_BANK      EQU RAM_VM + $1B     ; 1: the bank of SESS_CODE_END
SESS_CODE_IDX       EQU RAM_VM + $1C     ; 1: its chain index (the "never ran" test compares chain positions, plan review M6)
CODE_NONE           EQU $FF              ; the trailer's "no next bank" (a physical bank is below 224)
CODE_TRAILER        EQU $9FFC            ; [next][index][first line lo][first line hi]
CODE_MAP_TOP        EQU $9FFC            ; the line map grows down from here
CODE_FAR_JMP        EQU 4                ; the far jump at a bank's end: JMP [$8000][next] = 4 B
CODE_CLOSE_HI       EQU 5                ; a bank closes at a line end when LM_PTR - EMIT_PTR < $0500 (plan review M4)
; P4.4b (docs/parts/P4.4b.md 1.2, 1.3): the run region. The run tables and the control stack grow down from RUN_TOP to the limit in RT_LIMIT (RUN_BASE); the
; paged operand stack is RUN_TOP..$DFFF. RT_BOT = the bottom of the tables (the empty control stack), in the room the old operand stack left in RAM_VM.
RUN_BASE            EQU $A000     ; slots 5-6, stock RAM: straight after the bytecode
; P12.4 (docs/parts/P12.4.md 4.2): the music. Three strings, a page each ([len][chars]), then the player's state. The run tables and control stack stop above it (RT_FLOOR).
PL_BUF              EQU $A000     ; 768 B: 3 x 256
PL_ON               EQU $A300     ; 1: a tune is playing (cleared before the first EI: RAM holds noise)
PL_LOOP             EQU $A301     ; 1: a voice of the tune ends in ))
PL_TEMPO            EQU $A302     ; quarter notes a minute
PL_SUM              EQU $A303     ; the clock: + PL_TEMPO each frame, a unit for every 150
PL_W                EQU $A304     ; 7: PLAY's reader: pos, -, length, octave, volume, flags, accidental
PL_WR               EQU $A30B     ; PLAY's compile: where the next event goes
PL_LL               EQU $A30C     ;   the length, volume and tempo last written
PL_LV               EQU $A30D
PL_LT               EQU $A30E
PL_E                EQU $A30F     ; the units of this frame
PL_VOICES           EQU $A310     ; 15 B: 3 x 5: flags, units left (signed), position, volume, length
RT_FLOOR            EQU $A320     ; the floor of the run tables and control stack
    ASSERT PL_BUF == RUN_BASE && PL_VOICES + 3 * 5 <= RT_FLOOR
RUN_TOP             EQU $DC00     ; the end of the run tables = the start of the operand stack
RT_BOT              EQU RAM_VM + $04   ; 2
RT_LIMIT            EQU RAM_VM + $06   ; 2: the lowest address the control stack may use (PLAN 1.4; P6.4's spill can move it); written at cold start
RAM_VM2             EQU $EBB7     ; VM FOR/CALL/array scratch (22 B)
RAM_VM2_SIZE        EQU 22
; P7.1 (docs/parts/P7.1.md 3): motion cells, in the unused run after RAM_VM2 (P7.2: MOT_TOUCH, 16 B). Zeroed by B4_INIT and by every mode write.
RAM_MOT             EQU $EBD0
RAM_MOT_SIZE        EQU 18
MOT_USED            EQU RAM_MOT          ; 1: a motion word ran since the last mode write
MOT_WIDE            EQU RAM_MOT + 1      ; 1: a picture file was loaded in modes 1-2: TXT_X stays set (the colour rule is off until the next MODE)
MOT_TOUCH           EQU RAM_MOT + 2      ; 16: the touch bits not yet told (TOUCH), 8 "a sprite" then 8 "the picture"
    ASSERT RAM_VM2 + RAM_VM2_SIZE <= RAM_MOT && RAM_MOT + RAM_MOT_SIZE <= RAM_VM
; P10.1 (docs/parts/P10.1.md 7): the hardware words' cells. CB_SAVED = the speed ($08) CBEEP took away, to be put back at a VM exit ($FF = nothing to put back; set by HW_RESET at cold start and NEW). 3 B: CB_SAVED, WH_LIVE, MOT_SPRTOP.
RAM_HW              EQU $EBE2
RAM_HW_SIZE         EQU 3
CB_SAVED            EQU RAM_HW
; P12.8b: the last MOVE s(,)'s n + rows. No clearing needed: with no update waiting it is set afresh.
MOT_SPRTOP          EQU RAM_HW + 2
; P12.7 (docs/parts/P12.7.md 5.1): user windows. UW_CUR: the current window 0-6 (0 = the screen). UW_OPEN: bit n-1 = window n is open. PR_COLS, PR_ROWS: the PRINT size (the current window's, else TXT_COLS/TXT_ROWS).
RAM_UW              EQU $EBE5
RAM_UW_SIZE         EQU 5
UW_CUR              EQU RAM_UW
UW_OPEN             EQU RAM_UW + 1
PR_COLS             EQU RAM_UW + 2
PR_ROWS             EQU RAM_UW + 3
; FONT (docs/parts/font.md): 1 = PRINT takes the codes 32-127 from RAM_FONT. A named cell of RAM_UW, so the T3 canary leaves it alone.
TXT_FONT            EQU RAM_UW + 4
    ASSERT RAM_HW + RAM_HW_SIZE <= RAM_UW && RAM_UW + RAM_UW_SIZE <= RAM_VM
; P12.3 (docs/parts/P12.3.md 7): WHEN ERROR. WH_LIVE: 1 = a WHEN_ON ran in this program run, the error trap searches the control stack. Cleared by VM_INIT_REGS, every VM exit and HW_RESET.
WH_LIVE             EQU RAM_HW + 1
    ASSERT RAM_MOT + RAM_MOT_SIZE <= RAM_HW && RAM_HW + RAM_HW_SIZE <= RAM_VM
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
RAM_BUFS            EQU $F228     ; P6.1 (plan review H3): EDIT_LINE_BUF 256, DETOK_BUF 256, STR_FUNC_POOL 128 (640 B, contiguous, Leap's own $F228 span; was $EE7E x 384 B at P4.2 step 5). $F4A8-$F4D7 SRC_SCR, $F4D8-$F4F7 KW_SPANS, $F4F8-$F4FF spare
RAM_BUFS_SIZE       EQU 640
RAM_TOKEN           EQU $EE7E     ; P6.1: TOKEN_BUF (the record LOAD builds: 2 + 255 + CR = 258 B), where the three 128 B buffers were
TOKEN_BUF           EQU RAM_TOKEN
TOKEN_BUF_LEN       EQU 258
RAM_FN              EQU $EB80     ; DEF FN cells, INSTR_POS, EXTENSION_ARG0-3 (32 B; Leap: $F3A8). P4.2 step 5
RAM_FN_SIZE         EQU 32

; ---- P5.1: the memory manager (docs/parts/P5.1.md 1.2, 1.4): NAMED blocks, so the canary's CLUSTERS (tests/lib/t3.mjs) knows them ----
; Cold start zeroes them (a count of 0 = nothing held, a clear bit = not free, so zeroed cells release and claim nothing); MGR_INIT (bank 0) fills the unused map entries with $FF.
RAM_MGR             EQU $E25A             ; the manager's cells (32 B) and its bitmap (28 B), straight after the system variables
RAM_MGR_SIZE        EQU 60
MGR_FREE_CNT        EQU RAM_MGR + 0       ; 1: bits set in the bitmap (free banks, the floor included)
MGR_FLOOR           EQU RAM_MGR + 1       ; 1: banks data, compile and code claims may not take (P13.D 6b: the editor's share, 1 while a source block is held)
MGR_DATA_N          EQU RAM_MGR + 2       ; 1: data banks, map entries MGR_DATA_BASE upward
MGR_CSP_N           EQU RAM_MGR + 3       ; 1: compile-space banks, map entries MGR_CSP_BASE downward
MGR_DATA_BASE       EQU RAM_MGR + 9       ; 1: the first map index of the data end
MGR_CSP_BASE        EQU RAM_MGR + 10      ; 1: the first map index of the compile end
MGR_BITMAP          EQU RAM_MGR + 32      ; 28: one bit a bank (0-223), 1 = free
MGR_BITMAP_SIZE     EQU 28
RAM_MAP             EQU $E300             ; 256: the logical map: entry L = the bank of logical bank L, $FF = none
RAM_MAP_SIZE        EQU 256
MGR_MAX_BANKS       EQU 224               ; $18 reads at most 224
MGR_FLOOR_BANKS     EQU 0                 ; P13.D 6b: the floor at boot (4 until then, for FILL's claim)
; the holders MGR_RELEASE takes in A
MGR_H_DATA          EQU 1
MGR_H_CSP           EQU 2
CS_L0               EQU 255               ; P6.2: the first compile bank = the pool-low bank (RAM_MAP[255], D13); claims start at MGR_CSP_BASE = $FE
CS_LOWIN            EQU $4000             ; a compile bank is shown in slot 2
HASH_BUCKETS        EQU 128               ; P6.2: buckets x 3 B at the start of bank 255 (a power of two)
CS_LOG0             EQU CS_LOWIN + 3 * HASH_BUCKETS   ; where the log starts in bank 255
; bank 0's entry table (src/banks/ln_mgr.inc)
MGR_E_INIT          EQU $207F
MGR_E_TAKE          EQU $2082             ; A = a bank: taken in the map, counted in no holder (warm start reserves the other language's source blocks)
MGR_E_CLAIM_DATA    EQU $2085
MGR_E_CLAIM_CSP     EQU $2088
MGR_E_RELEASE       EQU $208B
MGR_E_FREE          EQU $208E
MGR_E_FILL          EQU $2091
; ---- P6.1 (docs/parts/P6.1.md; plan review H3, L1, L2): the source blocks. The cells sit in RAM_MGR's spare run $E266-$E279 (the manager's init clears them: 0 blocks = nothing held; a bank number is read only while SRC_NBLK is not 0).
; The chain is the owner list of a source bank (holder 3): SRC_NBLK is the authority (P5.1 H1), the manager's claim raises it and its release lowers it.
SRC_NBLK            EQU RAM_MGR + 12      ; 1: source blocks held (the first claim raises MGR_FLOOR by the editor's share, the last release lowers it)
SRC_HEAD            EQU RAM_MGR + 13      ; 1: the first block's bank (read only when SRC_NBLK is not 0)
SRC_TAIL            EQU RAM_MGR + 14      ; 1: the last block's bank
    ; SRC_LINES (RAM_MGR + 15, 2 B: records in all blocks, at most 32,767) is in ln_srcapi.inc
CHUNK_BLK           EQU RAM_MGR + 17      ; 1: the compile reader's block
SRC_CUR_BLK         EQU RAM_MGR + 18      ; 1: the iterator's block ...
SRC_CUR_PTR         EQU RAM_MGR + 19      ; 2: ... the window address of the record it returns next ($6008 up)
SRC_CUR_LEFT        EQU RAM_MGR + 21      ; 2: RESERVED, unused (code review L6): the records left in that block
SRC_CUR_IDX         EQU RAM_MGR + 23      ; 2: ... the index of that record
SRC_MAX_LINES       EQU 32767             ; LEX_LINE is 15 bits (plan review L3)
SRC_WIN             EQU $6000             ; slot 3: the block shown over it; the 8-byte header, then the records from SRC_REC
SRC_REC             EQU $6008
; P6.6 (docs/parts/P6.6.md 2.1): header bytes 6-7 are the block's signature: SRC_SIG, bank XOR SRC_SIG_XOR (the bank stops a copied block passing). SRC_SIG is also the block format's version: a later change of the format must use another value.
SRC_SIG             EQU $4C
SRC_SIG_OTHER       EQU $43               ; docs/parts/two-programs.md: LeapNext-C's mark (same block layout): its chain is reserved, never read as a program. A new format takes a new value for each language.
SRC_SIG_XOR         EQU $A5
SRC_CAP             EQU 8184              ; the record area of a block
SRC_MERGE_MAX       EQU SRC_CAP - 258     ; plan review H1: adjacent blocks never sum to this or less
MGR_H_SRC           EQU 3
MGR_E_CLAIM_SRC     EQU $20C4             ; A = the bank, carry = refused (no free bank)
MGR_E_RELEASE_ONE   EQU $20C7             ; A = a source bank: free it; the last one lowers the floor
MGR_E_CLAIM_CODE    EQU $20CA             ; P6.3: A = the bank, carry = refused (no free bank above the floor)
MGR_E_RELEASE_CODE  EQU $20CD             ; P6.3: every code bank beyond the first goes back (walks the chain; CODE_NB is the authority)
; the line store's entries, in bank 2 (the names bank): bank 4's gap held 1,126 B, the store is about 1,300 B (docs/parts/P6.1.md section 4, "As built"): the overflow rule of P6_first_question Q2.
    INCLUDE "include/ln_srcapi.inc"           ; BANK_SRC and the SRC_E_ entries (self-contained, shared with bank 6)
SRC_SCR             EQU $F4A8             ; 48: the line store's scratch (slot 7, of the plan review H3's run $F4A8-$F4FF; only $F4F8-$F4FF is still spare, P12.9)
SRC_SCR_SIZE        EQU 48
KW_SPANS            EQU $F4D8             ; P12.9: the keyword highlighter's span table, 16 [start][length] pairs
KW_SPANS_SIZE       EQU 32
    ASSERT KW_SPANS >= SRC_SCR + SRC_SCR_SIZE && KW_SPANS + KW_SPANS_SIZE <= UDG_RESERVED_END
    ASSERT SRC_LINES == RAM_MGR + 15
    ASSERT SRC_LOADING == RAM_MGR + 25 && SRC_LOADING < MGR_BITMAP
    ASSERT SRC_CUR_IDX + 2 <= MGR_BITMAP && SRC_SCR + SRC_SCR_SIZE <= UDG_RESERVED_END && SRC_SCR == RAM_BUFS + RAM_BUFS_SIZE

; ---- P5.4 (docs/parts/P5.4.md 1.1, 1.2): strings. RAM_STRTMP: the four string temporaries (4 x 256 B: [len][content], reserved since P4.2). RAM_HEAP: the string heap's cells (bank 0 and HOME): the bump pointer
; (a data address, 0 = no page), the free list heads of the five classes (16, 32, 64, 128, 256 B; a data address each, 0 = empty) and STR_EMPTY, the one zero byte an empty string reads as. ARR_B_RESET zeroes them.
RAM_STRTMP          EQU $E400             ; 1024 B: four 256 B string temporaries
RAM_STRTMP_SIZE     EQU 1024
; P12.5b: RAM_GEN (bank 0): the CLEAR generation of the data space's strings and arrays [0..1], for the T_SAVE frames; bytes 2..7 are the local arrays' hole (start 3, end 3).
RAM_GEN             EQU $E2AF           ; 8 B: the CLEAR generation (2) and the local arrays' hole (6)
RAM_GEN_SIZE        EQU 8
    ASSERT RAM_GEN == $E296 + 25 && RAM_GEN + RAM_GEN_SIZE <= $E2F8
RAM_HEAP            EQU $E296
RAM_HEAP_SIZE       EQU 25
HEAP_BUMP           EQU RAM_HEAP          ; 3
HEAP_FREE           EQU RAM_HEAP + 3      ; 15: class 1 at +0, class 5 at +12
STR_EMPTY           EQU RAM_HEAP + 18     ; 1: always 0
; +19..+24: bank 0's scratch (HEAP_BLK, HEAP_PTR, HEAP_CLS: banks/ln_heap.inc)
    ASSERT RAM_HEAP == RAM_MGR + RAM_MGR_SIZE && RAM_HEAP + RAM_HEAP_SIZE <= RAM_WIN && RAM_STRTMP + RAM_STRTMP_SIZE == RAM_FONT
; FONT: the user font's copy, codes 32-127 in that order, 8 B each (the old attribute copy, free since P13.D 6a). B5_GLYPH builds an address as ($1D00 + code - 32) * 8.
RAM_FONT            EQU $E800             ; 768: codes 32-127
RAM_FONT_SIZE       EQU 768
    ASSERT RAM_FONT + RAM_FONT_SIZE <= RAM_ACACHE && RAM_FONT + RAM_FONT_SIZE == $EB00 && RAM_FONT == $1D00 * 8
; ---- P5.2 (docs/parts/P5.2.md 1.2-1.4): arrays in the data space. A locator is the 24-bit data address of an array's descriptor (0 = not DIM'd); L = address >> 13.
; The descriptor cache: 8 entries of 16 B. +0 id, +1 flags (bits 0-1 kind 2/3, bits 4-5 dimensions-1, bit 7 = data of at most 8,192 B; 0 = empty), +2 dim 0,
; +4 L of the data, +5 the data's window address ($4000 + (address & $1FFF); large arrays too), +7 element bytes, +8 dims 1-3.
RAM_ACACHE          EQU $EB00             ; 128: the 8 entries
RAM_ACACHE_SIZE     EQU 128
ACACHE_NUM1         EQU $82               ; flags: numeric, 1-D, small (the slot-0 hit)
ACACHE_STR1         EQU $83               ; flags: string, small
DS_NEXT             EQU RAM_VM + $10      ; 3: the data space's bump pointer (16-aligned; starts at 16, so address 0 = "not DIM'd")
ACACHE_ORDER        EQU RAM_VM + $13      ; 8: the entries' low bytes, most recently used first
ARR_BYTES           EQU RAM_VM + $30      ; 3: its data bytes
ARR_ID              EQU RAM_VM + $33      ; 1
ARR_ENT             EQU RAM_VM + $3D      ; 2: the cache entry of a multi-dimension access
ARR_N               EQU RAM_VM + $3F      ; 1: subscripts left
; bank 0's three array entries (src/banks/ln_arr.inc)
ARR_E_DIM           EQU $2094
ARR_E_LOAD          EQU $2097
ARR_E_FREE          EQU $209A

    INCLUDE "include/ln_arrf.inc"          ; P5.3

; ---- the whole-block checks (the names below are all this file defines) ----
; ---- P4.3: the window cells (docs/parts/P4.3.md 1.3, plan review H1): a NAMED block, so the canary's CLUSTERS (tests/lib/t3.mjs) and the layout unit know it ----
; WIN_SH = what slots 2, 3, 4 show ($FE = unknown, never a bank number: $E6-$FE read $FF); WIN_POOL_LO/HI/CODE = the fixed banks F-6, F-7, F-8 ($FF = stock RAM, while WIN_LIVE is 0); WIN_FIT = banks fitted (P5.1 reads it).
; P4.7b (docs/parts/P4.7b.md 3.1, 2.2): the editor's key ring and command history, in two spare runs of $F500-$F7FF. Both are named clusters of the canary.
RAM_KQ              EQU $F531     ; read count, write count (free running, mod 256), 8 bytes of ring
RAM_KQ_SIZE         EQU 10
KQ_R                EQU RAM_KQ
KQ_W                EQU RAM_KQ + 1
KQ_BUF              EQU RAM_KQ + 2
KQ_LEN              EQU 8
RAM_HIST            EQU $F740     ; used length, recall position ($FF = not recalling), the entries (newest first, each "text",0)
RAM_HIST_SIZE       EQU 192
HIST_LEN            EQU RAM_HIST
HIST_POS            EQU RAM_HIST + 1
HIST_BUF            EQU RAM_HIST + 2
HIST_SIZE           EQU RAM_HIST_SIZE - 2
    ASSERT (KQ_BUF & $FF) + KQ_LEN <= $100 && (HIST_BUF & $FF) + HIST_SIZE <= $100 && RAM_HIST + RAM_HIST_SIZE <= MACHINE_STACK_FLOOR

RAM_WIN             EQU $E2F8
RAM_WIN_SIZE        EQU 8
WIN_SH              EQU RAM_WIN       ; 3 B: slots 2, 3, 4
WIN_POOL_LO         EQU RAM_WIN + 3   ; 1 B: the bank shown over slot 2 (pool low half; from P4.3b also segment 2)
WIN_POOL_HI         EQU RAM_WIN + 4   ; 1 B: the bank shown over slot 3
WIN_CODE            EQU RAM_WIN + 5   ; 1 B: the bank shown over slot 4 (the bytecode)
WIN_FIT             EQU RAM_WIN + 6   ; 1 B: banks fitted ($18), 0 until WIN_BOOT has run
CODE_HEAD           EQU RAM_WIN + 7   ; 1 B: the first code bank (F-8): WIN_CODE goes back to it at every VM exit (P6.3 H1)
WIN_CODE_LIVE       EQU 1             ; 0 = the bytecode area is still stock RAM (slot 4 not mapped: P4.3 step 4a); 1 = bank F-8 over slot 4 (step 4b)
WIN_LIVE            EQU 1             ; 0 = P4.3a (dormant: the windows stay stock, WIN_BOOT maps nothing); 1 = P4.3b (the geometry move: the three windows are fixed banks)
    ASSERT RAM_WIN + RAM_WIN_SIZE == $E300 && RAM_WIN >= SYSVARS_BASE + SYSVARS_SIZE + 28   ; above the sysvars and the 28 B allocator bitmap span; the last 8 B of the page
    ASSERT WIN_FIT < RAM_WIN + RAM_WIN_SIZE
    ASSERT RUN_BASE == V2_CODE_LIMIT && RUN_TOP + $400 == SYSVARS_BASE && (RUN_TOP & $FF) == 0   ; P4.4b
    ASSERT SYSVARS_SIZE == 602
    ASSERT RAM_MGR == SYSVARS_BASE + SYSVARS_SIZE && MGR_BITMAP == $E27A && MGR_BITMAP + MGR_BITMAP_SIZE == RAM_MGR + RAM_MGR_SIZE && RAM_MGR + RAM_MGR_SIZE <= RAM_WIN   ; P5.1
    ASSERT RAM_MAP == RAM_WIN + RAM_WIN_SIZE && (RAM_MAP & $FF) == 0 && RAM_MAP + RAM_MAP_SIZE <= RAM_FN
    ASSERT MGR_BITMAP_SIZE * 8 == MGR_MAX_BANKS && (MGR_BITMAP & $FF) + MGR_BITMAP_SIZE <= $100
    ; P4.2 code review L1: the clusters are disjoint, in this order, inside $E000-$F0FF (the label table starts at $F100), and RAM_VM sits on a page
    ASSERT SYSVARS_BASE == $E000
    ASSERT SYSVARS_BASE + SYSVARS_SIZE <= RAM_FN
    ASSERT RAM_FN + RAM_FN_SIZE <= RAM_FOR
    ASSERT RAM_FOR + RAM_FOR_SIZE <= RAM_VM2
    ASSERT RAM_VM2 + RAM_VM2_SIZE <= RAM_VM
    ASSERT RAM_VM + RAM_VM_SIZE <= RAM_SYM
    ASSERT RAM_SYM + RAM_SYM_SIZE <= RAM_TOKEN
    ASSERT RAM_TOKEN + TOKEN_BUF_LEN <= RAM_SHELL
    ASSERT RAM_BUFS == UDG_RUN_END && RAM_BUFS + RAM_BUFS_SIZE <= UDG_RESERVED_END   ; P6.1: the line buffers sit in Leap's own span, after the 21 user characters
    ASSERT RAM_SHELL + RAM_SHELL_SIZE <= RAM_CMP
    ASSERT RAM_CMP + RAM_CMP_SIZE <= RAM_DEC
    ASSERT RAM_DEC + RAM_DEC_SIZE <= $F100
    ASSERT (RAM_VM & $FF) == 0
    ASSERT RAM_FN >= RAM_ACACHE + RAM_ACACHE_SIZE && (RAM_ACACHE & $FF) == 0   ; the descriptor cache $EB00-$EB7F
    ASSERT ARR_N < RAM_VM + $80 && (ACACHE_ORDER & $FF) + 8 <= $100
    ASSERT $F100 < UDG_TABLE        ; the label table sits below the user characters
    ASSERT UDG_RUN_END == UDG_TABLE + UDG_COUNT * 8
; ---- P6.4 (docs/parts/P6.4.md; plan review D-N1..D-N8): the control stack spills to claimed banks. Two cells in RAM_VM's free run (+$1D..+$1F; the cold clear covers them: no init). SPILL_NB is the authority (0 = none held).
SPILL_TOP           EQU RAM_VM + $1D      ; 1: the newest block's bank (read only while SPILL_NB is not 0)
SPILL_NB            EQU RAM_VM + $1E      ; 1: the blocks held (at most SPILL_MAX); released at the VM exit
SPILL_MAX           EQU 16                ; PLAN 11 item 7, ruled by the plan review (D3): a runaway holds at most 16 banks (about 9H bytes of frames)
SPILL_MAGIC         EQU $FE               ; the return bank of a stub frame (never a bank number; WIN_CODE never holds it)
SPILL_WIN           EQU $6000             ; slot 3: the block shown while it is written or read; header [prev:1][len:2][real return:3], the frames from SPILL_WIN + SPILL_HDR
SPILL_HDR           EQU 6
T_FOR_LEN           EQU 12                ; the frame sizes (VM_FOR_FRAME_LEN, T_CALL, T_PARAM); bank 0's engine reads them
T_CALL_LEN          EQU 4
T_PARAM_LEN         EQU 9
T_SAVE_LEN          EQU 9                 ; P12.5b: [5][kind][id lo][id h][saved locator 3][generation 2]
SPILL_E_BASE        EQU $3FF6             ; the three bank-0 entries (JP SPILL_OUT / SPILL_IN / SPILL_FREE): a top-down block at the top of bank 0 (P6.4 review M-3, P6.2b stage 0). $3FF6 not the review's $3FF7: t0's cross-bank rule wants an entry address = $2010 + 3k, and $3FF6 is the highest such start with room for three (last byte $3FFE, one $FF after). HOME names them; later HOME-visible entries go below ($3FF3, $3FF0, ...)
SPILL_E_OUT         EQU SPILL_E_BASE
SPILL_E_IN          EQU SPILL_E_BASE + 3
SPILL_E_FREE        EQU SPILL_E_BASE + 6
; P6.2b stage B (docs/parts/P6.2b.md 3.2; plan review L7): the wide-id entries, a top-down block below the spill's three ($2010 + 3k each). HOME names them.
WIDE_E_SESSION      EQU $3FF3             ; VM_INIT_SESSION's carve and move (carry = refused)
WIDE_E_CARVE        EQU $3FF0             ; VM_CARVE_PTRS (carry = refused)
WIDE_E_WIDE         EQU $3FED             ; OP_WIDE: the eleven wide opcodes (carry set = HOME finishes, A = what)
WIDE_E_IN           EQU $3FEA             ; INPUT's store into a wide target (C = 0 number, 1 string)
WIDE_E_BASE         EQU WIDE_E_IN
; P12.3: bank 0's WHEN entries, below the wide ones
WHEN_E_OP           EQU $3FE7             ; WHEN_ON / WHEN_OFF (A = 3 / 4)
WHEN_E_FORDROP      EQU $3FE4             ; FOR's re-entry: HL = the loop's old frame, DE = its length
WHEN_E_FORPOP       EQU $3FE1             ; FOR_POP with T_WHEN frames on top
WHEN_E_CLEAR        EQU $3FDE             ; CLEAR's removal of the FOR frames
WHEN_E_TRAP         EQU $3FDB             ; the error trap: carry = no handler; else HL = its address, A = its bank
WHEN_E_BASE         EQU WHEN_E_TRAP
MGR_E_CSW_FIRST     EQU $3FD2             ; P6.6b: CSW_FIRST / CSW_NEXT (banks/ln_arr.inc) for bank 2's session file
MGR_E_CSW_NEXT      EQU $3FD5
MGR_E_SRC_TAKE      EQU $3FD8             ; P6.6: A = a free bank holding a recovered source block: taken and counted (bank 2's SRC_X_RECOVER)
H_MIN               EQU 1100              ; P6.2b (plan review D4): the carve refuses (error 64) when RT_BOT - RT_LIMIT would be below it, so every runnable program keeps 755 levels or more
W_ID                EQU $EBA2             ; 2: the wide id16 of the opcode in hand [lo][h] (RAM_FOR's spare tail: nothing at run time reads it)
W_P                 EQU $EBA4             ; 2: a saved value
W_Q                 EQU $EBA6             ; 1: its tag
W_C                 EQU $EBA7             ; 1: the array op's class (bit 0 store, bit 1 string)
WIDE_H              EQU RAM_SYM + $1D     ; 1: the dead P5.2 cell ARR2_SWAPPED: h of a wide INPUT target / a wide array DIM or locator in hand (0 = none); cleared by VM_INIT_REGS
ARR_IDH             EQU WIDE_H            ; (the same cell: a wide DIM never overlaps a wide INPUT)
; HOME's run-table cells and counts as bank 0 sees them (include/v2_layout.inc, which bank 0 does not include; rom/exrom_v2_vm_core.asm ASSERTs every one)
WC_CNT              EQU RAM_SYM           ; the count low bytes (+ kind); the high bytes are 5 below
WC_SYMTAB           EQU RAM_SYM + $0D
WC_FLOATTAB         EQU RAM_SYM + $0F
WC_STRTAB           EQU RAM_SYM + $11
WC_ARRPTR           EQU RAM_SYM + $13
WC_STRARRPTR        EQU RAM_SYM + $15
WC_NUMCNT           EQU RAM_SYM + $17
WC_STRCNT           EQU RAM_SYM + $18
WC_CSP              EQU RAM_SYM + $19
WC_SAVE             EQU RAM_SYM + $34     ; SESS_SAVE
WC_SAVE_OFS         EQU $34
WARR_ENT            EQU $EBA8             ; 14 B: the scratch descriptor entry of a wide array access (RAM_FOR's spare tail: FOR_FRAME_ADDR_TMP is $EBA0-$EBA1, the tail $EBA2-$EBB6 is 21 B); 8-aligned, as ARR_ELEMADDR's `or 7` needs
    ASSERT SPILL_NB == SPILL_TOP + 1 && SPILL_NB < RAM_VM + $20 && (RUN_TOP - RUN_BASE) / 2 + SPILL_HDR <= $2000   ; S_max = H / 2 always fits one block, so the engine needs no 8,176 clamp
    ENDIF

B1_E_NUM EQU $207F
B1_E_SPRS EQU $207C          ; P12.8b: bank 1's MOVE s(,) (banks/ln_sprs.inc), a JP just below the P5.5 entry
; P12.4: bank 1's PLAY entries ($2010 + 3k, after ln_num.inc's limit): the frame's tick, stop, and check-and-start
B1_E_PL         EQU $2601
B1_E_PLSTOP     EQU B1_E_PL + 3
B1_E_PLSTART    EQU B1_E_PL + 6
