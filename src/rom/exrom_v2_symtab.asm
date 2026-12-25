; ============================================================================
; rom/exrom_v2_symtab.asm -- R10.7 P2: the tagged compile symbol table.
;
; Replaces CSYMTAB, STRSYMTAB, ARRSYMTAB and STRARRSYMTAB (four fixed-size,
; fixed-address, partly tiered tables and ~600 bytes of near-identical scan /
; find-or-create code) with ONE append-only table of variable-length records
; that lives in the pool's free space (a "compile arena"), not in the dense
; table bank. Spike: tools/spikes/tagged_symtab_spike.asm (docs/R10_7_
; WORKSPACE_MANAGER_FEASIBILITY.md s15).
;
;   record = [rec_len:1][kind:1][namelen:1][index:2][next:3][name:namelen][extra:n]   (P6.2b: index = [lo][h]; name at +SYM_NAME_OFS = 8)
;   table  = records..., terminated by a 0 byte; SYM_END_V -> that 0 byte
;   kind   : 0 numeric scalar, 1 string scalar, 2 numeric array,
;            3 string array, 4 label/PROC/FN (P2b)
;   index  : per-kind running count -- exactly the 1-byte operand the VM and
;            bytecode already use, so the bytecode format is unchanged
;   extra  : numeric array = size(2); string array = size(2)+width(1)
;
; P6.2: the table starts in compile bank 255 (the pool-low bank, CS_LOG0) and grows through compile banks 254, 253, ... that
; the manager claims (MGR_H_CSP) when a record would cross a bank edge; SYM_END_V = [lo][hi][L] (L = the map index of its
; bank). It persists after the compile until the next compile or edit, because SAVE/LOAD ... ARRAY look array names up here
; after a RUN (the bank-0 walker, bounded by SYM_END_V). The array arena no longer follows it (ARRAYS_END = PROG_AREA_START);
; any line-store change resets it (V2_CLEAR_ARRAYS). After an undo the 0 byte at SYM_END_V is rewritten only by the next
; compile (CS_REPAIR): a reader outside a compile stops at SYM_END_V, not at a 0 byte.
;
; P6.2b: ids are 16-bit. Numbers and strings: the k-th name is (h = k div 252, lo = k mod 252), id16 = h x 256 + lo, at most 4,032 (cap = count (0,16)); arrays and string arrays: id = k, at most 4,095
; (cap = count (255,15)). SYM_CAPS (banks/ln_symadd.inc) holds [cap lo][cap h][error code] per kind, compared with the kind's count (lo in SYM_COUNTS, h in SYM_COUNTS_H); a 0 cap h means "memory-limited only".
; ============================================================================
; (SYM_K_*, SYM_COUNTS, SYM_BASE_V, SYM_END_V, SYM_LIMIT_V, SS_NAME and the
; *_COUNT aliases are defined in include/v2_layout.inc so vm_core can see them.)

; ---------------------------------------------------------------------------
; P6.2 stage A: the compile space (docs/parts/P6.2.md). The records live in compile banks shown in
; slot 2 ONE AT A TIME (slot 3 and the pool are never touched by a table routine). A record never
; crosses a bank edge. A reference is [lo][hi][L]: L = the map index of the bank (255 = the pool-low
; bank, claims below it); a record pointer (HL) is valid only until the next CS_SHOW to another bank.
; Bank 255: $4000-$417F the hash index (HASH_BUCKETS x 3 B), the log from CS_LOG0; later banks hold log
; only from $4000. The log is 0-terminated at SYM_END_V; a 0 byte in another bank continues at ($4000,
; L-1). Record = [rec_len][kind][namelen][index][next:3][name][extra] (name at +7).
; ---------------------------------------------------------------------------
; (CS_L0, CS_LOWIN, HASH_BUCKETS and CS_LOG0 are in include/ln_ram.inc: bank 0's walker needs them too.)
    INCLUDE "include/ln_symhash.inc"
CSTK_LIMIT:     equ $6000               ; the compile stack's lowest byte (D3: the pool's slot-3 half; 819 frames of 10 B since P6.2b)
    ASSERT CS_LOG0 == $4180 && (CSTK_LIMIT & $FF) == 0

; P6.5 e: the eight watched-address pads of bank 3, in address order (PADV_1..PADV_8; PADV_6..8 are in exrom_v2_compiler.asm). Overridable by -DPADV_n=k for the offline search; these are the built values, found by one offline search over all eight (docs/parts/P6.5.md, As built (e); 119 B of pads before, 12 B now, searched again after the EXPECT error-path fix; HOME VM_CALL3 ($35CA) is avoided too (t2:p64-exhaust watches its fetches from before the compile)).
    IFNDEF PADV_1
    DEFINE PADV_1 0
    ENDIF
    IFNDEF PADV_2
    DEFINE PADV_2 0
    ENDIF
    IFNDEF PADV_3
    DEFINE PADV_3 0
    ENDIF
    IFNDEF PADV_4
    DEFINE PADV_4 1
    ENDIF
    IFNDEF PADV_5
    DEFINE PADV_5 0
    ENDIF
    IFNDEF PADV_6
    DEFINE PADV_6 3
    ENDIF
    IFNDEF PADV_7
    DEFINE PADV_7 0
    ENDIF
    IFNDEF PADV_8
    DEFINE PADV_8 1
    ENDIF
    IFNDEF PADV_10
    DEFINE PADV_10 0
    ENDIF
    IFNDEF PADV_11              ; P12.5b pick 6: searched again (4: 1, before COMPILE_HERE; 6: 3; 8: 1; the rest 0; with the 1 B before COMPILE_STATEMENT_LIST, P12.8b: 6 B in all)
    DEFINE PADV_11 0
    ENDIF
    IFNDEF PADV_12
    DEFINE PADV_12 1          ; FONT: its STMT_TABLE word moved the code by 2 B (was 0)
    ENDIF
CS_PAD: equ PADV_1
CS_PAD2: equ PADV_3
CS_PAD3: equ PADV_5
        IF CS_PAD > 0
        DS CS_PAD, 0
        ENDIF
        ;           ; P6.2: a pad (never executed) so that no instruction starts at a watched fetch address (t1:p33-banks-watched; retuned like P6.1's)

; SYM_RESET_RELEASE -- the edit/LOAD/NEW entry (B3_E_SYM_RESET): the empty table, then the compile banks go back (carry kept, M3). The work is bank 2's (P12.5b pick 4; the gate passes AF both ways).
SYM_RESET_RELEASE:
        call FARCALL
        DB BANK_NAMES
        DW CC_SYMREL_ADDR
        ret

; CS_SHOW -- A = L: slot 2 shows the bank of L (a hit writes nothing; a miss polls the chip, then MAP_S2). Keeps BC, DE, HL; destroys AF.
CS_SHOW:
        push hl
        ld h,HIGH RAM_MAP
        ld l,a
        ld a,(hl)
        ld hl,WIN_SH
        cp (hl)
        jr z,.hit
        push de
        ld e,a
        call CHIP_IDLE
        call MAP_S2
        pop de
.hit:
        pop hl
        ret

; CS_LEAVE -- the exit of every compile entry that can leave slot 2 on a compile bank: the pool bank comes back; and a compile that failed with no session gives the compile banks back (M5). Keeps AF, BC, DE, HL.
CS_LEAVE:
        push af
        push de
        ld a,(WIN_POOL_LO)
        ld e,a
        ld a,(WIN_SH)
        cp e
        jr z,.back
        call CHIP_IDLE
        call MAP_P2
.back:
        ld a,(COMPILE_ERROR_CODE)
        or a
        jr z,.out
        ld a,(SESS_VALID)
        or a
        jr nz,.out
        ld a,(MGR_CSP_N)
        or a
        jr z,.out
        push bc
        push hl
        ld a,MGR_H_CSP
        call FARCALL
        DB 0
        DW MGR_E_RELEASE
        pop hl
        pop bc
.out:
        pop de
        pop af
        ret
; The two entries that can show a compile bank (their B3_E_ jp goes here).
COMPILE_PROGRAM_X:
        call COMPILE_PROGRAM
        call CODE_SHOW_HEAD      ; P6.3: the compile is over: slot 4 shows the first code bank (a compile error leaves F-8 shown)
        jr CS_LEAVE
COMPILER_INIT_SESSION_X:
        call COMPILER_INIT_SESSION
        jr CS_LEAVE

; CS_HASH -- HL = name, B = length, C = kind. Out: HL = the bucket's address in bank 255. Keeps BC; destroys AF, DE.
; h = rotl3(h) XOR (c OR $20) per character, from kind << 5 (M1: rotating by 3 keeps all 128 buckets in use).
CS_HASH:
        CS_HASH_BODY
CS_HASH_END:

; SYM_MATCH -- HL = a record (slot 2 shows it, D = its L), B = name length, C = kind. Z = the record is that name (case folded). Keeps BC, DE, HL. (The chain walk and bank 0 use it; the linear walk is inline in SYM_FIND.)
SYM_MATCH:
        inc hl
        ld a,(hl)
        cp c
        jr nz,.no
        inc hl
        ld a,(hl)
        cp b
        jr nz,.no2
        call SYM_NAME_AT
        dec hl                  ; 16-bit DEC keeps Z
        dec hl
        ret
.no2:
        dec hl
.no:
        dec hl                  ; flags still NZ from the CP
        ret

; SYM_NAME_AT -- HL = a record + 2 (its name length byte), B = name length. Z = the name is SS_NAME (case folded). Keeps BC, DE, HL.
SYM_NAME_AT:
        push hl
        push de
        ld de,SYM_NAME_OFS-2
        add hl,de
        ld de,(SS_NAME)
        push bc
        call NAME_CMP_FOLD
        pop bc
        pop de
        pop hl
        ret

; SYM_FIND -- HL = name, B = length, C = kind.
;   found    : carry clear, A = index, HL = record start (slot 2 shows its bank)
;   not found: carry set,   A = next index for this kind
; Preserves B and C. Destroys: DE.
        IF PADV_2 > 0
         DS PADV_2,$FF       ; P6.5: keeps later instructions off watched fetch addresses in bank 3 (t1:p33-banks-watched)
        ENDIF
SYM_FIND:
        ld (SS_NAME),hl
        ld a,b
        call CLAMP_IDENT_LEN    ; R10.7: >31 characters is error 61, never truncated silently
        ld b,a
        ld hl,(SYM_NREC)
        ld a,h
        or l
        jp z,.nf
        ld a,(SYM_HASHON)
        or a
        jr nz,.hashed
        ld d,CS_L0
        ld a,(RAM_MAP + CS_L0)
        ld hl,WIN_SH
        cp (hl)
        ld a,d
        call nz,CS_SHOW
        ld hl,CS_LOG0
.lin:
        ld a,(hl)               ; rec_len; 0 = this bank's end
        or a
        jr z,.lend
        ld e,a
        inc hl
        ld a,(hl)               ; kind
        cp c
        jr nz,.sk1
        inc hl
        ld a,(hl)               ; name length
        cp b
        jr nz,.sk2
        push hl                 ; rec+2 (P6.2 L1: the compare inline, no call/ret of SYM_NAME_AT)
        push de                 ; D = logical bank, E = rec_len
        push bc
        ld de,SYM_NAME_OFS-2
        add hl,de               ; rec+8: the name
        ld de,(SS_NAME)
        call NAME_CMP_FOLD
        pop bc
        pop de
        pop hl                  ; POPs keep the flags
        jr z,.hit
.sk2:
        dec hl
.sk1:
        dec hl
        ld a,l
        add a,e
        ld l,a
        jr nc,.lin
        inc h
        jr .lin
.hit:   inc hl                  ; P6.2 L2: direct hit exit; rec+3 = the index [lo][h] (P6.2b: D = h)
        ld a,(hl)
        inc hl
        ld d,(hl)
        dec hl
        dec hl
        dec hl
        dec hl                  ; HL = record start
        or a                    ; carry clear
        ret
.lend:                          ; CR L5: the linear walk runs only below 48 records, which always fit in bank 255, so this bank change cannot run; kept for the fall-back ladder's step 3 (a higher hash threshold)
        ld a,(SYM_END_V+2)
        cp d
        jr z,.nf
        dec d
        ld a,d
        call CS_SHOW
        ld hl,CS_LOWIN
        jr .lin
.hashed:
        ld hl,(SS_NAME)
        call CS_HASH
        ld a,CS_L0
        call CS_SHOW
        ld e,(hl)
        inc hl
        ld d,(hl)
        inc hl
        ld a,(hl)
.chain:
        or a
        jr z,.nf
        ld h,d
        ld l,e
        ld d,a
        call CS_SHOW
        call SYM_MATCH
        jr z,.found
        inc hl
        inc hl
        inc hl
        inc hl
        inc hl                  ; next (P6.2b: the index is 2 bytes)
        ld e,(hl)
        inc hl
        ld d,(hl)
        inc hl
        ld a,(hl)
        jr .chain
.found:
        push hl
        inc hl
        inc hl
        inc hl
        ld a,(hl)               ; index lo
        inc hl
        ld d,(hl)               ; P6.2b: D = the index's h
        pop hl
        or a                    ; carry clear
        ret
.nf:
        ld hl,SYM_COUNTS
        ld e,c
        ld d,0
        add hl,de
        ld a,(hl)
        scf
        ret

        IF CS_PAD2 > 0
        DS CS_PAD2, 0           ; P6.2 pad (never executed: the routine before ends in a RET)
        ENDIF
; SYM_ADD -- after a not-found SYM_FIND: A = next index, C = kind, B = name length, E = size of the extra fields (zero-filled); the name pointer is still in SS_NAME.
;   success: carry clear, A = index, HL -> the extra bytes (slot 2 shows the record's bank); DE = the id
;   failure: carry set,   A = the compile error code to raise (the kind's cap error, or 62 = compile memory exhausted); nothing changed
; The work is bank 2's (P12.5b pick 6, banks/ln_symadd.inc; the gate passes AF, BC, DE and HL both ways).
SYM_ADD:
        call FARCALL
        DB BANK_NAMES
        DW CC_SYMADD_ADDR
        ret

        IF CS_PAD3 > 0
        DS CS_PAD3, 0           ; P6.2 pad (never executed: the routine before ends in a RET)
        ENDIF
; SYM_FOC -- find-or-create a symbol with no extra fields. HL = name, B =
; length, C = kind. Out: A = the id's lo, B = its h (0 for a one-byte id), CARRY SET iff h >= 1 (a WIDE id: the caller emits a wide opcode; P6.2b).
; Table full: the error is raised and A = 0 (the contract CSYM/STRSYM_FIND_OR_CREATE always had), carry clear.
SYM_FOC:
        call SYM_FIND
        jr nc,.have
        ld e,0
        call SYM_ADD
        jr c,.full
.have:
        ld b,d                  ; B = h
        inc d
        dec d
        ret z                   ; h = 0: carry is still clear (SYM_FIND / SYM_ADD return it clear)
        scf
        ret
.full:
        call COMPILE_RAISE_ERROR
        xor a
        ld b,a
        ret

; CSYM_FIND_OR_CREATE / STRSYM_FIND_OR_CREATE -- HL = name pointer, B = name
; length (already clamped to IDENT_MAX_LEN by the caller). Out: A = index.
CSYM_FIND_OR_CREATE:
        ld c,SYM_K_NUM
        jr SYM_FOC
STRSYM_FIND_OR_CREATE:
        ld c,SYM_K_STR
        jr SYM_FOC

; ARRSYM_GET -- P12.5b: HL = name, B = length, C = SYM_K_ARR or SYM_K_SARR: the array symbol, added with zero extra fields when there is none (DIM and a PROC head).
; Out: A = the id's lo, D = its h, HL -> the extra fields: [dimensions, 0 = just added][bit 0 = has a DIM in the text] and, for a string array, [width]. Table full: its error is raised, carry set.
ARRSYM_GET:
        call SYM_FIND
        jr c,.nf
        ld e,a
        ld a,SYM_NAME_OFS
        add a,b
        add a,l
        ld l,a
        jr nc,.at
        inc h
.at:
        ld a,e
        or a
        ret
.nf:
        ld e,c                  ; the extra size is the kind's number: 2 or 3
        ASSERT SYM_K_ARR == 2 && SYM_K_SARR == 3
        call SYM_ADD
        ret nc
        jp COMPILE_RAISE_ERROR

; ARRSYM_LOOKUP -- HL = name, B = length. Not found: carry set. Found:
; carry clear, A = index lo, DE = ARR_SIZE_TMP = its size, C = SYM_K_ARR + 16 x the id's h (P6.2b: the h rides in C's high nibble; the callers' subscript loop keeps BC and E).
ARRSYM_LOOKUP:
        ld c,SYM_K_ARR
.kind:                          ; P12.5b: C = SYM_K_ARR or SYM_K_SARR (E = the dimensions either way)
        call SYM_FIND
        ret c
        call SYM_HI_TO_C        ; C = kind | h << 4 (A kept)
        push af
        ld de,SYM_NAME_OFS
        add hl,de
        ld e,b
        ld d,0
        add hl,de               ; -> extra bytes
        ld e,(hl)
        inc hl
        ld d,(hl)
        ld (ARR_SIZE_TMP),de
        pop af
        or a
        ret

; SYM_HI_TO_C -- after a found SYM_FIND: C = kind, D = the id's h (0..15): C := C | h << 4. Keeps A, B; destroys DE, F. (An array id's h is at most 15.)
SYM_HI_TO_C:
        ld e,a
        ld a,d
        rlca
        rlca
        rlca
        rlca
        or c
        ld c,a
        ld a,e
        ret

        IF PADV_11 > 0
        DS PADV_11,$FF       ; P12.5b: keeps later instructions off watched fetch addresses in bank 3 (t1:p33-banks-watched)
        ENDIF
; STRARRSYM_LOOKUP -- as ARRSYM_LOOKUP for a string array. Found: carry clear, A = index,
; DE = STRARR_SIZE_TMP = its size, STRARR_WIDTH_TMP = its width.
STRARRSYM_LOOKUP:
        ld c,SYM_K_SARR
        call SYM_FIND
        ret c
        call SYM_HI_TO_C        ; P6.2b: C = SYM_K_SARR | h << 4
        push af
        ld de,SYM_NAME_OFS
        add hl,de
        ld e,b
        ld d,0
        add hl,de
        ld e,(hl)
        inc hl
        ld d,(hl)
        ld (STRARR_SIZE_TMP),de
        inc hl
        ld a,(hl)
        ld (STRARR_WIDTH_TMP),a
        pop af
        or a
        ret

; ---------------------------------------------------------------------------
; Labels, PROCs and DEF FNs (kind 4): extra = [value:3][signature:2][flags:1] (P12.5). flags: bit 0 = defined, bits 4-7 = the parameter count + 1 (0 = none seen yet). The signature (P12.5b): 2 bits a parameter, 0 number, 1 string, 2 number array, 3 string array; parameter 1 is in the highest used pair.
; Forward references need NO table: an unresolved operand slot holds the
; previous unresolved slot's address (0 ends the chain) and the label record
; holds the chain head; LABEL_DEFINE walks the chain once and patches it.
; Replaces LABELTAB (8 entries) and FIXUPTAB (8 entries) and their ~260 bytes
; of code; a program may now define as many labels/PROCs/FNs as memory allows.
; ---------------------------------------------------------------------------

; LABEL_REF -- HL = name, B = length (<= IDENT_MAX_LEN), DE = address of the
; 24-bit operand slot to fill (already emitted, in EMIT_BANK, which slot 4 shows). P6.3: a code address is [lo][hi][bank].
;   defined label : slot = its address
;   undefined     : slot = previous chain head, record head = this slot
LABEL_REF:
        push de
        ld c,SYM_K_LAB
        call SYM_FIND
        jr nc,.have
        ld e,LABEL_EXTRA_LEN
        call SYM_ADD
        jr nc,.have2
        pop de
        jp COMPILE_RAISE_ERROR                 ; QUAL shrink: rst $30  ; A = the error code
.have:
        call LABEL_EXTRA        ; -> extra bytes
.have2:
        pop de                  ; DE = slot
        call LABEL_DEFINED
        jr z,.fwd
        ld a,(hl)               ; defined: slot = its address and bank
        ld (de),a
        inc hl
        inc de
        ld a,(hl)
        ld (de),a
        inc hl
        inc de
        ld a,(hl)
        ld (de),a
        ret
.fwd:
        ld a,(hl)               ; slot = old head; head = this slot
        ld (de),a
        ld (hl),e
        inc hl
        ld a,(hl)
        ld (hl),d
        inc de
        ld (de),a
        inc hl
        inc de
        ld a,(hl)
        ld (de),a
        ld a,(EMIT_BANK)
        ld (hl),a
        ret

; LABEL_DEFINE -- HL = name, B = length: defines the label at the CURRENT code position and patches every pending forward reference. A label that is
; already defined keeps its address here; its second definition site is compile error 57.
LABEL_DEFINE:
        push hl
        push bc
        call COMPILE_HERE
        ex de,hl                ; DE = address, A = bank
        pop bc
        pop hl
        push de
        push af                 ; the value: address, bank
        ld c,SYM_K_LAB
        call SYM_FIND
        jr nc,.have
        ld e,LABEL_EXTRA_LEN
        call SYM_ADD
        jr c,.full
        jr .set
.have:
        call LABEL_EXTRA
        call LABEL_DEFINED
        jr z,.set
        pop af                  ; already defined
        pop de
        ld a,57                 ; QUAL (Q-12): a duplicate label is a compile error (it used to be
        jp COMPILE_RAISE_ERROR                 ; ignored silently: the first definition won, GOTO went there)
.set:                           ; HL -> the record's value field
        pop af
        ld c,a                  ; C = the value's bank
        pop de                  ; DE = its address
        push hl
        push de
        push bc
        call CHAIN_PATCH        ; every pending forward reference takes it
        pop bc
        pop de
        pop hl
        ld (hl),e
        inc hl
        ld (hl),d
        inc hl
        ld (hl),c
        inc hl
        inc hl
        inc hl                  ; past the signature
        set 0,(hl)              ; defined (the count in bits 4-7 stays)
        ret
.full:
        ld c,a                  ; C = the error code (the value's bank is on the stack under it)
        pop af
        pop de
        ld a,c
        jp COMPILE_RAISE_ERROR                 ; QUAL shrink: rst $30  ; A = the error code

LABEL_EXTRA_LEN: equ 6

; LABEL_EXTRA -- HL = a label record, B = its name length -> HL = its extra bytes. Destroys DE, F.
LABEL_EXTRA:
        ld de,SYM_NAME_OFS
        add hl,de
        ld e,b
        ld d,0
        add hl,de
        ret

; LABEL_DEFINED -- HL = the extra bytes: Z = not defined. Keeps HL and DE.
LABEL_DEFINED:
        push hl
        push de
        ld de,LABEL_EXTRA_LEN-1
        add hl,de
        bit 0,(hl)
        pop de
        pop hl
        ret

; LABEL_ARITY -- P12.5: A = an argument or parameter count (0-8) of the stashed name, DE = their types (P12.5b: the signature, 2 bits each: 0 number, 1 string, 2 number array, 3 string array): stored in the label's flags (count + 1 in bits 4-7) and its two signature
; bytes, or compared with those there: a different count or type = error 26. A name with no record (the table was full): nothing.
LABEL_ARITY:
        inc a
        add a,a
        add a,a
        add a,a
        add a,a
        push de
        push af
        call STMT_NAME_LOAD
        ld c,SYM_K_LAB
        call SYM_FIND
        jr c,.none
        call LABEL_EXTRA
        ld de,LABEL_EXTRA_LEN-1
        add hl,de               ; -> flags (the signature is in the two bytes before)
        pop bc                  ; B = the count, coded
        pop de                  ; DE = the signature
        ld a,(hl)
        and $F0
        jr z,.set
        cp b
        jr nz,.differ
        dec hl
        ld a,(hl)
        cp d
        jr nz,.differ
        dec hl
        ld a,(hl)
        cp e
        ret z
.differ:
        ld a,26
        jp COMPILE_RAISE_ERROR
.set:
        ld a,(hl)
        or b
        ld (hl),a
        dec hl
        ld (hl),d
        dec hl
        ld (hl),e
        ret
.none:
        pop af
        pop de
        ret

; ---------------------------------------------------------------------------
; Compile stack: 10-byte frames (P6.2b) that grow DOWN from V2_SOURCE_END in the pool's slot-3 half (never a
; compile bank: no window is involved). The innermost frame is at (CSTK_SP); no frame is open when
; CSTK_SP == V2_SOURCE_END. P6.2 (D3): the cap is CSTK_LIMIT = $6000, 1,170 frames. Used for the FOR
; loops currently being compiled:
;   frame = [var_index:1][top:3][exit_chain_head:3][source line:2]   (P6.3: a code address is [lo][hi][bank])
; ---------------------------------------------------------------------------
CSTK_FRAME_LEN: equ 10          ; P6.3: [var][top:3][exit chain head:3][source line:2]; the line is at frame+7. P6.2b: + [var h] at frame+9 (10 B, 819 frames)

; CSTK_PUSH -- open a frame. Out: carry clear, HL = the new frame; carry set
; (error 62 raised) when the stack is full.
CSTK_PUSH:
        ld hl,(CSTK_SP)
        ld de,CSTK_FRAME_LEN
        or a
        sbc hl,de
        ld a,h
        cp HIGH CSTK_LIMIT
        jr c,.full
        ld (CSTK_SP),hl
        or a
        ret
.full:
        ld a,62
        call COMPILE_RAISE_ERROR
        scf
        ret

; CSTK_TOP -- Out: Z set if no frame is open, else NZ and HL = innermost frame. Destroys DE;
; preserves A and BC.
CSTK_TOP:
        ld hl,(CSTK_SP)
        ld de,V2_SOURCE_END
        or a
        sbc hl,de
        ret z
        ld hl,(CSTK_SP)
        ret                     ; NZ from the sbc
