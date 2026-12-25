; ============================================================================
; rom/exrom_v2_compiler.asm — Architecture B, R2+R3: production compiler
; (tokenizer/lexer + expression compiler + assignment/GOTO/IF/FOR/NEXT
; statement compilers + a real label table and forward-reference fixup
; mechanism), targeting R1's real, hardware-validated VM
; (rom/exrom_v2_vm_core.asm, 17 integer-domain opcodes, 731 real bytes).
;
; 2068-Leap V2 rewrite. R2 (assignment-only) is real-hardware-validated —
; see docs/ARCHITECTURE_B_IMPLEMENTATION_PLAN.md's R2 section. This
; revision adds R3's scope: GOTO, IF...THEN GOTO, FOR/NEXT, and the label/
; fixup mechanism GOTO's forward references need. Promotes
; spikes/v2_vm_sizing/statement_compiler_spike.asm's branch/loop/fixup
; architecture to production quality (that spike's fixup routines were
; explicitly stubbed — count-only, no real label table or patch-writing —
; per docs/STATEMENT_COMPILER_SPIKE.md's own "honest residual
; uncertainty" section; this file's `LABEL_DEFINE`/`LABEL_LOOKUP`/
; `FIXUP_RECORD`/`RESOLVE_ALL_FIXUPS` are real). Procedures (`CALL`/`RET`)
; remain R4's scope, per the implementation plan's own staging, even
; though R1's VM already supports them — R3 is scoped narrower on purpose.
;
; What is genuinely NEW here versus the two sizing spikes (not merely
; copied): a REAL compile-time symbol table with REAL name storage and REAL
; byte-by-byte name comparison (the spikes' `CSYM_FIND_OR_CREATE` was an
; increment-and-return stub, explicitly flagged as such in
; docs/STATEMENT_COMPILER_SPIKE.md's own "honest residual uncertainty"
; section) — this is what makes multi-character identifiers real rather
; than assumed. Record shape: `[name_len:1][name:8]`, 9 bytes/entry,
; compile-time-only (discarded once compilation finishes — never touches
; the VM's own runtime symbol table, `rom/exrom_v2_vm_core.asm`'s
; `SYMTAB_BASE`, which stores only `[tag][value_lo][value_hi]`, no name at
; all, per `docs/REWRITE_RAM_BUDGET.md`'s compiled-index design).
;
; STATUS: NOT wired into the shipping EXROM build or the editor/RUN path.
; Exercised only by the standalone smoke ROM
; rom/test_v2_compiler_r2.asm, which compiles real source text to real
; bytecode and then executes that bytecode on R1's real VM core — the
; "compile-then-execute round-trip" R2's own success gate requires.
;
; Design reference: docs/REWRITE_VM_DESIGN.md, docs/
; STATEMENT_COMPILER_SPIKE.md, docs/ARCHITECTURE_B_IMPLEMENTATION_PLAN.md
; (R2).
;
; ============================================================================
; *** STANDING CONVENTION — READ THIS BEFORE ADDING OR EDITING ANY CODE ***
;
;   NEVER KEEP A VALUE LIVE IN A REGISTER ACROSS A `call`.
;   Save it to a dedicated memory scratch cell FIRST, reload it AFTER.
;
; This is not a style preference — it is the single most-repeated real bug
; class in this entire rewrite, found via actual ZEsarUX execution FIVE
; separate times across R2/R3/R5/R6 (see docs/
; ARCHITECTURE_B_IMPLEMENTATION_PLAN.md's R2/R3/R5/R6 sections for the full
; account of each: R2's assignment-target-in-C, R2's load-opcode-clobbering-
; the-index, R3's RESOLVE_ALL_FIXUPS counter, R3's COMPILE_NEXT offset, R5's
; FOUR string-op instances, R6's THREE float instances — this file and its
; VM-core counterpart, rom/exrom_v2_vm_core.asm, share this exact history).
; Every instance had the same shape: a routine that "looks safe" to call —
; nothing about its name or call site hints otherwise — turns out to use
; HL/DE/BC/AF as its OWN internal scratch, silently destroying whatever the
; caller was holding there (e.g. EMIT_BYTE uses HL as EMIT_PTR internally;
; VM_STR_ADDR/VM_POP use DE internally; VM_FLOAT_ADDR/CALC_SP_TO_NEXT_
; FREE_PTR use DE/HL internally).
;
; Before writing `call SOMETHING` with a value you still need afterward in
; a register: (1) check that callee's own header comment for a "Destroys:"
; line — if it doesn't have one, read its body before trusting it; (2) if
; in ANY doubt, save the value to memory first regardless. This matters
; MORE, not less, in R7 onward: platform routines (graphics/sprite/sound/
; input) are exactly this kind of register-heavy helper this bug class
; thrives on, and most of them predate this rewrite and were never audited
; for it.
; ============================================================================
;
; Grammar this compiler accepts (R2+R3 scope):
;   program    := statement (':' statement)* EOF
;   statement  := IDENT ':'                          (label definition)
;               | IDENT '=' expr                     (assignment)
;               | 'GOTO' IDENT                        (branch, R3)
;               | 'IF' expr 'THEN' 'GOTO' IDENT        (conditional branch, R3
;                 — block IF/ENDIF is deferred, per the implementation
;                 plan's own staging)
;               | 'FOR' IDENT '=' expr 'TO' expr       (loop start, R3 —
;                 fixed STEP=1, matching R1's VM's own FOR_NEXT opcode;
;                 SINGLE ACTIVE LOOP ONLY, matching R1's VM's own single
;                 VM_FOR_LIMIT slot — nested FOR/NEXT is a documented
;                 limitation, not a silent gap, see the loop-compiler
;                 section's own header note below)
;               | 'NEXT' IDENT                         (loop end, R3)
;               | 'PROC' IDENT '(' IDENT ')' ':' statement (':' statement)*
;                 'ENDP'                               (procedure decl, R4 —
;                 one by-value parameter, no separate local-variable frame;
;                 see the procedure-compiler section's own header note)
;               | 'CALL' IDENT '(' expr ')'             (procedure call, R4)
;   expr       := term (('+' | '-') term)*
;   term       := factor (('*' | '/') factor)*
;   factor     := NUMBER | IDENT | '(' expr ')'
;   IDENT      := letter+ (up to 8 characters; longer names are truncated,
;                 not rejected — a documented limitation, not a crash;
;                 GOTO/IF/THEN/FOR/TO/NEXT/PROC/ENDP/CALL are reserved and
;                 cannot be used as variable/label names, per
;                 LEX_CLASSIFY_KEYWORD)
;   NUMBER     := digit+ (encoded PUSH_I8 if 0-255, else PUSH_I16)
;
; Compile-time error codes (COMPILE_ERROR_CODE, set on any compile failure):
;   0  = no error
;   1  = symbol table full (more than CSYMTAB_MAX_ENTRIES distinct names)
;   2  = expected '=' after identifier in a statement
;   3  = unexpected character (factor could not start an expression)
;   5  = label table full (more than LABELTAB_MAX_ENTRIES distinct labels)
;   6  = fixup table full (more than FIXUPTAB_MAX_ENTRIES outstanding
;        forward references at once — all resolved in one pass at the end,
;        so this is a "how many distinct forward-referenced labels can be
;        outstanding simultaneously" bound, not a total-GOTO-count bound)
;   7  = undefined label (a GOTO/IF...THEN GOTO/CALL referenced a name that
;        was never defined as a label or procedure anywhere in the program)
;   8  = expected THEN after an IF condition
;   9  = expected ELSE or ENDIF to close a block IF's own THEN/ELSE body
;        (R8.5 Group 3 -- was "expected GOTO after THEN" before block IF
;        existed; "THEN GOTO" is still supported unchanged, but anything
;        else after THEN now starts a block IF body instead of failing)
;   10 = expected a loop variable after FOR or NEXT
;   11 = expected TO after a FOR loop's initial value
;   12 = expected a label name after GOTO (or after IF...THEN GOTO)
;   13 = expected a procedure name after CALL
;   14 = expected '(' after a CALL's procedure name
;   15 = expected ')' after a CALL's argument
;   16 = unterminated PROC (hit EOF instead of ENDP)
;   17 = expected a procedure name after PROC
;   18 = expected '(' after a PROC's procedure name
;   19 = expected a parameter name after PROC's '('
;   20 = expected ')' after a PROC's parameter name
;   21 = expected ':' before a PROC's body
;   22 = expected ',' between PLOT's x and y
;   23 = expected ',' after LINE's x0
;   24 = expected TO in LINE
;   25 = expected ',' after LINE's x1
;   26 = retired (was "expected ',' in BEEP/SOUND/POKE" -- unified into
;        code 22, COMPILE_EXPECT_COMMA_EXPR's own code, once BEEP/
;        SOUND/POKE/PLOT/PALETTE all switched to that shared helper as
;        part of this milestone's own R10-class consolidation)
;   28 = expected ',' between an extension call's own arguments
;   29 = expected '(' after a built-in function name (R8.5 Group 1)
;   30 = expected ',' between a built-in function's own arguments
;   31 = expected ')' to close a built-in function call
;   32 = expected an identifier after DIM (R8.5 Group 4)
;   33 = expected '(' after a DIM array name
;   34 = DIM size must be a literal integer (a compile-time constant —
;        this dialect's arrays are statically sized, unlike V1's runtime-
;        evaluated DIM expression; a real, deliberate V2 simplification)
;   35 = DIM size must be >= 1
;   36 = DIM size exceeds ARRAY_MAX_ELEMS (the fixed runtime pool's own
;        per-array cap)
;   37 = expected ')' to close a DIM declaration
;   38 = array already DIM'd (redeclaring an existing array name is an
;        error, unlike a scalar, which is silently auto-vivified)
;   39 = array symbol table full (more than ARRSYMTAB_MAX_ENTRIES distinct
;        arrays declared)
;   40 = expected '(' after an array name used as a value
;   41 = expected ')' to close an array index
;   42 = array assignment target was never DIM'd
;   43 = expected an identifier or string identifier after INPUT
;   44 = expected FOR after EXIT
;   45 = too many EXIT FOR statements in one loop (more than
;        EXITFOR_MAX outstanding at once)
;   46 = expected '(' after DIMN (R8.5 Group 6)
;   47 = DIMN's argument is not a DIM'd array name
;   48 = expected ')' to close DIMN
;   (50-63: see the individual COMPILE_RAISE_ERROR sites; 55, 60-62 are the
;    capacity/nesting/name-length classes shown by V2_COMPILE_MSG)
;   64 = unexpected token (R10.9 2D): something that is neither a statement nor
;        the ':' / end of line / closer that must follow one -- stray ENDIF/
;        ELSE/ENDP/THEN/TO/')', trailing junk, a missing ':', an unterminated
;        string literal. Message UNEXPECTED TOKEN.
;   65 = FOR without NEXT (R10.9 2D): a FOR frame was still open at end of source
;   66 = expected ')' to close a parenthesised expression (R10.9 2D)
; ============================================================================

; ---------------------------------------------------------------------------
; Compiler state. Placed by the including driver
; (rom/test_v2_compiler_r2.asm for now).
; ---------------------------------------------------------------------------
; SRC_PTR: include/ln_cmpcells.inc (the shell names it too)
; EMIT_PTR: include/ln_cmpcells.inc (the shell names it too)
TOK_TYPE:           equ RAM_CMP + $04   ; current token type (1 byte)
TOK_VAL:            equ RAM_CMP + $05   ; current token numeric value (2 bytes)
TOK_NAME:           equ RAM_CMP + $07   ; current token identifier text pointer (2B)
TOK_LEN:            equ RAM_CMP + $09   ; current token identifier length (1 byte)
IF_HEAD:            equ RAM_CMP + $0B   ; P6.5: the innermost open block-IF slot, [lo][hi][bank] (3 bytes, 0 = none). A slot holds the open slot before it; bit 6 of
                                        ; its high byte marks the first slot of an IF (slot-4 addresses are $80-$9F there, so bits 6-5 are free). Cleared by COMPILER_INIT_COMMON
; COMPILE_ERROR_CODE: include/ln_cmpcells.inc (the shell names it too)

                                  ; 0-15 (unchanged address/size from R2)
; R10.7 item 7 overflow tiers: 144 contiguous extra bytes (16 more entries
; * 9B) do not fit in any single genuinely-free gap in this densely-packed
; bank (the largest, $B890-$B900, is only 112 bytes), so entries 16-31 are
; split across two confirmed-free, always-unused gaps instead of relocating
; CSYMTAB_BASE itself (which would cascade-shift LABELTAB/FIXUPTAB/CFOR_
; STACK/SRC_PTR and everything after them — out of scope for this change;
; see the audit's own Option-D reasoning). CSYM_ENTRY_ADDR below picks the
; right tier; this is a compile-time-only lookup, so the extra branch has
; no runtime-performance cost (the audit's performance constraint is about
; RUNTIME variable access, not compile-time identifier resolution).
                                  ; free gap between CSYMTAB_BASE's own
                                  ; real end ($B890) and LABELTAB_BASE
                                  ; ($B900), confirmed free by direct
                                  ; address-collision grep across every
                                  ; v2 file's own equ's before placing this
                                  ; gap between STRSYMTAB_BASE's own real
                                  ; end ($BA84) and DECOMP_FRAG_BASE
                                  ; ($BB00), same confirmed-free discipline

; --- R3 additions: labels, forward-reference fixups, FOR/NEXT loop state ---


                                  ; register-or-inline-data" discipline as
                                  ; CSYM_FIND_NAME_PTR/LEN above
                                  ; offset if found
FOR_LOOP_TOP_OFFSET: equ RAM_CMP + $1C  ; COMPILE_FOR/COMPILE_NEXT scratch (2 bytes):
                                  ; the INNERMOST currently-open loop's own
                                  ; body-starting bytecode offset — i.e. the
                                  ; top-of-FOR_STACK's own cached copy, kept
                                  ; as a plain cell (not re-read from the
                                  ; stack on every use) purely because
                                  ; COMPILE_NEXT/COMPILE_EXIT_FOR already
                                  ; read it this way; COMPILE_FOR/COMPILE_NEXT
                                  ; keep it synchronized with FOR_STACK on
                                  ; every push/pop (see CFOR_STACK_BASE below).
                                  ; Post-R9 nested-FOR/NEXT correction: real
                                  ; nesting up to FOR_NEST_MAX deep is now
                                  ; supported (was a KNOWN, DOCUMENTED single-
                                  ; active-loop limitation before this
                                  ; milestone; see docs/
                                  ; V2_SEMANTIC_CAPABILITY_AUDIT.md S9).
FOR_LOOP_VAR_INDEX: equ RAM_CMP + $1E    ; COMPILE_FOR/COMPILE_NEXT scratch (1 byte):
                                  ; same "innermost loop's own cached copy"
                                  ; role as FOR_LOOP_TOP_OFFSET above.
FOR_FRAME_ADDR_TMP:   equ RAM_FOR  ; COMPILE_FOR/COMPILE_NEXT scratch (2 bytes): a frame
                                   ; address parked across a call that would clobber it
    ASSERT V2_ZONE_BASE + V2_ZONE_SIZE <= RAM_SYM + RAM_SYM_SIZE   ; P4.2 (was <= FOR_FRAME_ADDR_TMP): the compile zone ends the symbol/zone cluster; it sits below
BRANCH_PATCH_TMP:   equ RAM_CMP + $1F   ; COMPILE_BRANCH_TARGET scratch (2 bytes): unused since R10; P6.3 reuses the two bytes as the banks below
RESOLVE_PATCH_TMP:  equ RAM_CMP + $26   ; RESOLVE_ALL_FIXUPS scratch (2 bytes): unused since R10; P6.3 reuses the first byte below
IF_SKIP_BANK:       equ BRANCH_PATCH_TMP      ; P6.3: the bank of IF_SKIP_PATCH_TMP's slot (a code address is [lo][hi][bank])
FOR_TOP_BANK:       equ BRANCH_PATCH_TMP + 1  ; P6.3: the bank of FOR_LOOP_TOP_OFFSET
PROC_SKIP_BANK:     equ RESOLVE_PATCH_TMP     ; P6.3: the bank of PROC_SKIP_PATCH_TMP's slot
STMT_IDENT_NAME_PTR: equ RAM_CMP + $28  ; COMPILE_PROGRAM scratch (2 bytes): the
                                  ; current statement's leading identifier
                                  ; name, saved BEFORE the one-token
                                  ; lookahead that decides label-def vs.
                                  ; assignment overwrites TOK_NAME
STMT_IDENT_NAME_LEN: equ RAM_CMP + $2A   ; (1 byte)
                                  ; see that routine's own comment for why
                                  ; this must be memory, not just C
IF_SKIP_PATCH_TMP:   equ RAM_CMP + $2D   ; COMPILE_IF scratch (2 bytes): the
                                   ; false-branch's own patch address,
                                   ; distinct from BRANCH_PATCH_TMP (the
                                   ; true-branch's target)
PROC_SKIP_PATCH_TMP: equ RAM_CMP + $2F   ; COMPILE_PROC scratch (2 bytes): the
                                   ; skip-over-the-body JMP's patch address
PROC_PARAM_INDEX_TMP: equ RAM_CMP + $31  ; COMPILE_PROC / COMPILE_DEF_FN scratch (2 bytes): the
                                   ; parameter list block's address (on the Z80 stack),
                                   ; saved across the body compile

; --- R5 addition: string variables. A SEPARATE compile-time name table
; from CSYMTAB above — "A" (numeric) and "A$" (string) are different
; identifiers with independent index spaces, matching the runtime VM's
; own separate SYMTAB/STRTAB split (rom/exrom_v2_vm_core.asm). ---
                                  ; entries 0-3 (unchanged address/size)

; --- R6 addition: decimal literals ($BA39-$BA3A were the divisor scratch until 5.1) ---
CMP_END:            equ RAM_CMP + $39   ; 5.4: EMIT_PTR just after the last relational operator emitted (2 bytes);
                                ; 0 at the start of every compile (a stale value could equal EMIT_PTR)
LEX_NUM_START:      equ RAM_CMP + $3B   ; LEX_SCAN_NUMBER: the literal's first character (2 bytes)
; $BA3D-$BA3F: free (6.1: COMPILE_EXT_CALL keeps the slot, count and signature in registers)
STR_ARG:            equ RAM_CMP + $27   ; P12.5b: 1 = the CALL / FN argument being compiled starts a string; 2 = it was a string (no relation followed); 4 / 6 = a number / string array. 1 byte (RESOLVE_PATCH_TMP's second)
; R8.5 Group 4 -- DIM/array grammar. Arrays are a SEPARATE compile-time
; name table from CSYMTAB/STRSYMTAB (own lexical namespace, like strings
; are) because "already DIM'd" is checked, unlike a scalar's silent
; auto-vivification. Sizes are compile-time-constant literals only (a
; real, deliberate V2 simplification vs. V1's runtime-evaluated DIM
; expression) — this is what makes a fixed-stride runtime pool
; (rom/exrom_v2_vm_core.asm's ARRTAB) possible with no allocator at all,
; the same "resolve to a small index at compile time" philosophy this
; whole rewrite already uses for scalars/strings/labels.
                                    ; real RAM" discipline as CSYM_FIND_
                                    ; NAME_PTR/LEN above
; R10.7: widened to 2 bytes (was 1); relocated to the old, now-abandoned
; CSYMTAB_BASE address ($B800, freed by that table's own R10.7
; relocation above) rather than widening in place, which would collide
; with CARR_INDEX/CINPUT_INDEX_TMP immediately following at the old
; $BA4C/$BA4E. Placed right after STRARRSYMTAB_BASE's own end
; ($BD70+96=$BDD0) -- CSYMTAB_BASE reverted to its original $B800 (item
; 7's scalar/string/recursion capacity increases were reverted after a
; real regression was found and not safely isolated in time; see docs/
; v2/R10_7_CAPABILITY_RESTORATION.md), so $B800 is no longer free.
ARR_SIZE_TMP:        equ RAM_DEC + $31   ; COMPILE_DIM's own validated size /
                                    ; ARRSYM_LOOKUP's found-array size
                                    ; output (2 bytes)
                                    ; EXIT FOR patch addresses for the
                                    ; loop CURRENTLY being compiled. Post-
                                    ; R9 nested-FOR/NEXT correction: this
                                    ; remains a SINGLE cell (only one loop
                                    ; is ever "currently compiling" at a
                                    ; time in this single-pass compiler),
                                    ; but its value is now saved into the
                                    ; new FOR_STACK frame on entry to a
                                    ; nested FOR and restored from there
                                    ; once that nested loop's own NEXT
                                    ; closes — see CFOR_STACK_BASE below.
; R10.7 dynamic-array redesign: relocated right after the also-relocated
; CSYMTAB_BASE ($BBA0+32*9=$BCC0); the old $B890 free-gap placement no
; longer fits once CSYMTAB itself grew (item 7). REC_LEN widened 10->11
; ([name_len:1][name:8][size_lo:1][size_hi:1] -- size is now 16-bit,
; arena-bounded, not a fixed 16-element ceiling) and MAX_ENTRIES raised
; 4->16 -- an array's compile-time creation order is still its runtime
; ARR_PTR_TABLE slot index (rom/exrom_v2_vm_core.asm), just no longer
; ALSO its fixed runtime-pool slot (that pool no longer exists).

; R10.7 item 3 -- string arrays. Same shape as ARRSYMTAB, plus a 1-byte
; per-element width field (DIM A$(n,w)'s own "w"). Placed right after
; ARRSYMTAB ($BCC0+16*11=$BD70).
; ARRAY_MAX_ELEMS itself is NOT redefined here -- rom/exrom_v2_vm_core.asm
; already defines it, and every v2 test file includes that module before
; this one (the same established cross-file equ-sharing convention this
; compiler already relies on for VM_CODE_BASE); a second `equ` with the
; same name is a real duplicate-label build error, not a style choice.

; Dynamic Data Phase 2 -- string-array compiler scratch. Placed in the
; real free span confirmed by direct address-collision grep: DIMN_
; SIZE_TMP (above) ends at $BDD6; rom/exrom_v2_decompiler.asm's own next
; cell starts at $BE00 -- $BDD6-$BDFF (42 bytes) is genuinely free.
                                       ; DIM'd so far (1 byte)
                                       ; ARRSYM_FIND_NAME_PTR/LEN above
STRARR_SIZE_TMP:         equ RAM_DEC + $3B  ; COMPILE_DIM_STR's own validated
                                       ; count / STRARRSYM_LOOKUP's found
                                       ; count output (2 bytes)
STRARR_WIDTH_TMP:        equ RAM_DEC + $3D  ; COMPILE_DIM_STR's own validated
                                       ; width / STRARRSYM_LOOKUP's found
                                       ; width output (1 byte)
; ($BDDD-$BDDF deliberately left unused here -- string-array reads and
; assignments keep their index+count in B/DE, exactly as the numeric
; path does; see COMPILE_ARR_READ_COMMON/COMPILE_ARR_ASSIGN_COMMON below.)
COMPILE_ARR_ASSIGN_IS_STR: equ RAM_DEC + $41 ; COMPILE_ARR_ASSIGN_COMMON's own
                                       ; selector (1 byte): 0 = numeric
                                       ; (COMPILE_EXPR/EMIT_OP_ARR_STORE),
                                       ; nonzero = string (COMPILE_STR_
                                       ; EXPR/EMIT_OP_STRARR_STORE) --
                                       ; shared tail factored out of
                                       ; COMPILE_ARRAY_ASSIGN/COMPILE_
                                       ; STRARR_ASSIGN during the Dynamic
                                       ; Data Phase 2 HOME-budget shrink
                                       ; pass (identical skeletons, only
                                       ; the value-expression compiler and
                                       ; emitted opcode differ)

; every one of the scratch cells above is real RAM (not a register
; held across a call, not inline ROM data) — the two bug classes this
; module has already found and fixed once each (docs/
; ARCHITECTURE_B_IMPLEMENTATION_PLAN.md's R2 section) are treated as a
; standing discipline for every routine added in R3, not just the ones
; that already broke

; token types
TOK_EOF:            equ 0
TOK_IDENT:          equ 1
TOK_NUMBER:         equ 2
TOK_COLON:          equ 3
TOK_ASSIGN:         equ 4
TOK_PLUS:           equ 5
TOK_MINUS:          equ 6
TOK_STAR:           equ 7
TOK_SLASH:          equ 8
TOK_LPAREN:         equ 9
TOK_RPAREN:         equ 10
TOK_UNKNOWN:        equ 11
; token 12 intentionally unused: an earlier version had a TOK_LABEL_DEF
; here, produced by the lexer via character-adjacency guessing. Removed —
; see LEX_SCAN_IDENT's and COMPILE_PROGRAM's own comments for why (a real
; bug, caught by a real ZEsarUX run). Label detection is now done purely
; by COMPILE_PROGRAM's one-token lookahead, using ordinary TOK_IDENT/
; TOK_COLON tokens.
TOK_KW_GOTO:        equ 13
TOK_KW_IF:          equ 14
TOK_KW_THEN:        equ 15
TOK_KW_FOR:         equ 16
TOK_KW_TO:          equ 17
TOK_KW_NEXT:        equ 18
TOK_LT:             equ 19   ; '<' — comparison operator (R3 addition)
TOK_KW_PROC:        equ 20   ; R4 addition
TOK_KW_ENDP:        equ 21
TOK_KW_CALL:        equ 22
TOK_STRING:         equ 23   ; a "quoted" string literal (R5 addition)
TOK_STR_IDENT:      equ 24   ; a NAME$ string-variable identifier (R5)
TOK_CARET:          equ 25   ; OD21-c: '^' (power). Was TOK_FLOAT_NUMBER (decimal literals are TOK_FLOAT5 since 5.1)
TOK_COMMA:          equ 26   ; ',' — argument separator (R7 addition,
                               ; needed for PLOT x,y; nothing before R7
                               ; had a multi-argument statement)
TOK_KW_CLS:         equ 27   ; R7 additions below: the graphics/system
TOK_KW_BORDER:      equ 28    ; command family
TOK_KW_INK:         equ 29
TOK_KW_PAPER:       equ 30
TOK_KW_MODE:        equ 68   ; P3.3: built (the row of tools/names.json has ny false; ln_names.inc keeps only the NY rows' EQUs)
TOK_KW_PALETTE:     equ 69
TOK_KW_CIRCLE:      equ 70   ; P3.5: built (ny false in tools/names.json)
TOK_KW_FILL:        equ 71
TOK_KW_BLOCK:       equ 72
TOK_KW_FRAME:       equ 73
TOK_KW_INVERT:      equ 74
TOK_KW_CPLOT:       equ 75
TOK_KW_COPY:        equ 76
TOK_KW_REPEAT:      equ 96   ; P12.1: built (ny false in tools/names.json)
TOK_KW_SELECT:      equ 97   ; P12.2: built (ny false in tools/names.json)
TOK_KW_WHEN:        equ 98   ; P12.3: built (ny false in tools/names.json)
TOK_KW_PLAY:        equ 99   ; P12.4: PLAY (statement) and PLAY() (function): the second dual word
TOK_KW_WINDOW:      equ 102  ; P12.7: built
TOK_KW_FONT:        equ 103  ; FONT (docs/parts/font.md)
TOK_KW_PLOT:        equ 31
TOK_KW_LINE:        equ 32   ; R7 Phase 2: the REAL remainder of this
TOK_KW_BEEP:        equ 33    ; ROM's own graphics/system statement set
TOK_KW_SOUND:       equ 34    ; (checked against include/checker_
TOK_KW_POKE:        equ 35    ; keywords.inc, V1's own real, current
TOK_KW_PAUSE:       equ 36    ; dialect -- CIRCLE/FILL were removed from
TOK_KW_RANDOMISE:   equ 37    ; this ROM 2026-09-19 (ROM budget), DRAW/OUT
                               ; never existed here, and the real
                               ; keyword is RANDOMISE, not RANDOMIZE --
                               ; ARCHITECTURE_B_IMPLEMENTATION_PLAN.md's
                               ; own R7 planning text, written before
                               ; this investigation, named the wrong set)
TOK_KW_PRINT:       equ 38   ; R8.5 additions below: the text I/O
TOK_KW_LPRINT:      equ 39    ; system, plus END/STOP/REM (see docs/
TOK_KW_END:         equ 40     ; ARCHITECTURE_B_IMPLEMENTATION_PLAN.md's
TOK_KW_STOP:        equ 41      ; own R8.5 section for the real capability
; TOK_KW_REM: include/ln_cmpcells.inc (the shell names it too)
; R8.5 Group 3 -- the full relop set (this dialect only ever had '<' and
; '=' before) plus AND/OR/NOT.
TOK_GT:             equ 43   ; '>'
TOK_LE:             equ 44   ; '<='
TOK_GE:             equ 45   ; '>='
TOK_NE:             equ 46   ; '<>'
TOK_KW_AND:         equ 47
TOK_KW_OR:          equ 48
TOK_KW_NOT:         equ 49
TOK_KW_ELSE:        equ 50   ; block IF's own ELSE
TOK_KW_ELSEIF:      equ 77   ; P6.5: ELSEIF (an arm of a block IF; the same bytecode as ELSE IF ... ENDIF ENDIF)
TOK_KW_ENDIF:       equ 51
TOK_KW_DIM:         equ 52   ; R8.5 Group 4 -- array declaration
TOK_KW_INPUT:       equ 53   ; R8.5 Group 2 -- closed out late (see the
                               ; implementation plan's own status note)
TOK_KW_STEP:        equ 54   ; R8.5 Group 5 -- FOR...STEP
TOK_KW_EXIT:        equ 55   ; R8.5 Group 5 -- EXIT FOR (V1's own real
                               ; grammar is "EXIT FOR", not bare EXIT --
                               ; confirmed against basic.asm's own
                               ; BASIC_STMT_EXIT header)
; TOK_KW_MODE/ULAPLUS/PALETTE (56-58) removed -- these are no longer
; resident statement keywords (product decision, same principle as the
; earlier SPRITE-to-loadable-module move). Token value 58 stays
; unassigned; 56-57 are reused below by DEF FN reintegration (post-R9,
; docs/deffn_design/README.md) -- confirmed free by this same removal.
TOK_KW_DEF:         equ 56   ; DEF FN name(param) = expr
TOK_KW_FN:          equ 57   ; FN name(arg), as an expression factor
TOK_KW_SPEED:       equ 92   ; P10.2: SPEED (statement) and SPEED() (function): the one dual word (names row class $40)
TOK_KW_FLASH:       equ 58   ; R10.7 attribute setters (R10.25 class B)
TOK_KW_BRIGHT:      equ 59
TOK_KW_OVER:        equ 60
TOK_KW_INVERSE:     equ 61
TOK_KW_AT:          equ 62   ; R10.7 standalone cursor statements
TOK_KW_TAB:         equ 63
TOK_KW_CLEAR:       equ 64   ; R10.7
TOK_KW_OUT:         equ 65   ; STUDY
TOK_FLOAT5:         equ 67   ; RC: a literal held as a 5-byte value (TOK_FLOAT5_BUF)
TOK_FLOAT5_BUF:     equ CALC_STACK + 35   ; calculator slot 7 (unused at compile time)
TOK_SEMI:           equ 66   ; STUDY: ';' (PRINT/INPUT separator)

; ---------------------------------------------------------------------------
; COMPILER_INIT — call once before COMPILE_PROGRAM.
; ---------------------------------------------------------------------------
COMPILER_INIT:
        call FARCALL             ; P12.5b pick 4: the empty table, the first code bank, the empty line map are bank 2's (banks/ln_compcold.inc)
        DB BANK_NAMES
        DW CC_CINIT_ADDR
        jr COMPILER_INIT_SBASE
; RC (session variables): an immediate statement in a session keeps the symbol table (so it sees the
; program's variables, labels, procedures and functions); its new symbols go on the log (P6.2: the log's
; terminator and a stale hash index are repaired first, D5; the entry B3_E_INIT_SESSION is the exit stub).
COMPILER_INIT_SESSION:
        call FARCALL             ; P12.5b pick 6: CS_REPAIR is bank 2's (banks/ln_symadd.inc)
        DB BANK_NAMES
        DW CC_REPAIR_ADDR
        call CODE_SESSION        ; P6.3: slot 4 shows the bank the program's code ends in
COMPILER_INIT_SBASE:
        ld hl,V2_SOURCE_END
COMPILER_INIT_BASE:
        ld (CSTK_SP),hl          ; P6.2: the compile stack is empty (D3, M2)
COMPILER_INIT_COMMON:
        xor a
        ld (COMPILE_ERROR_CODE),a
        ld h,a                   ; R10.9 2D: restart the source-line counter
        ld l,a
        ld (LEX_LINE),hl
        ld (CMP_END),hl          ; 5.4: no relational operator emitted yet
        ld (IF_HEAD),hl          ; P6.5: no open IF slot
        ld (IF_HEAD+2),a
        ld (STR_ARG),a           ; P12.5b: a failed compile can leave it set
        ld (PROC_PARAM_INDEX_TMP),hl ; P12.5b: 0 = no PROC body is being compiled (HEAD_ROLE)
        ret

; ===========================================================================
; LEXER
; ===========================================================================
; LEX_SKIP_SPACES -- skips spaces and LF ($0A). R10.9 2D (defect D4): CHUNK_APPEND_ONE_RECORD
; writes an LF where a record that ends in ':' would have had its CR; it is white space to the
; lexer but it still ends a source line, so it raises LEX_NEWLINE_PENDING.
;
; LEX_LINE (bits 0-14) is the zero-based index of the source line the lexer is on, which is the
; line-store index of the line responsible for an error raised while the current token is on it
; (V2_JUMP_TO_ERROR_LINE). Bit 15, LEX_NEWLINE_PENDING, means "a line end was consumed and not
; yet counted": a CR token sets it, LEX_NEXT_TOKEN_CORE applies it when the NEXT token is
; fetched. So while the CR itself is the current token -- "x = 1 +" cut off at its end of line --
; LEX_LINE still names its own line. (A CR and an LF can never be adjacent, so one flag is enough.)
LEX_NEWLINE_PENDING: equ 7       ; bit number, in the high byte of LEX_LINE
LEX_SKIP_SPACES:
        ld hl,(SRC_PTR)
.loop:
        ld a,(hl)
        cp ' '
        jr z,.next
        cp $0A
        jr nz,.done
        push hl
        ld hl,LEX_LINE+1
        set LEX_NEWLINE_PENDING,(hl)
        pop hl
.next:
        inc hl
        jr .loop
.done:
        ld (SRC_PTR),hl
        ret

; HL_OUTSIDE_CHUNK_BUF -- shared bounds check (R10.7 source-staging-
; architecture change), used by both LEX_NEXT_TOKEN's refill gate and
; LEX_SCAN_STRING's mid-scan guard. A single unsigned range test serves
; both "HL < CHUNK_BUF" and "HL >= CHUNK_BUF+CHUNK_SIZE": when HL <
; CHUNK_BUF, HL-CHUNK_BUF wraps to a large value that the second
; subtraction also correctly rejects, so no separate short-circuit check
; is needed for that case.
; In:  HL = pointer to test
; Out: carry SET if HL is outside [CHUNK_BUF, CHUNK_BUF+CHUNK_SIZE);
;      carry CLEAR if inside. HL preserved.
; Destroys: AF, DE.
HL_OUTSIDE_CHUNK_BUF:
        push hl
        ld de,CHUNK_BUF
        or a
        sbc hl,de
        ld de,CHUNK_SIZE
        or a
        sbc hl,de               ; carry set here means (HL-CHUNK_BUF) <
                                ; CHUNK_SIZE, i.e. INSIDE -- flip it
        ccf
        pop hl
        ret

; Deliberately NOT gated on V2_RUN_IS_STORED (an exrom_v2_shell.asm flag
; the real shell always sets, but every rom/test_v2_*.asm standalone
; harness does not -- they call COMPILER_INIT/set SRC_PTR directly, so
; that flag would be whatever uninitialized RAM happens to hold). Instead
; this checks where SRC_PTR itself actually points: only inside the chunk
; buffer does refill logic apply -- immediate-mode compiles (SRC_PTR=
; EDIT_LINE_BUF+1) and every standalone test's own SOURCE_TEXT buffer
; fall outside that range and skip this unconditionally, correctly, with
; no dependency on any other flag.
; LEX_NEXT_TOKEN -- fetch the next token into TOK_*. Preserves BC and DE.
; R10.7 P3: the chunk-buffer refill gate in the core below always loads DE
; (CHUNK_MARGIN) and a refill clobbers BC, but callers keep live values in
; BC/DE across this call -- COMPILE_ARR_READ_COMMON holds the array INDEX in B
; and the declared COUNT in DE while it consumes the closing ')'. Without this
; wrapper every array READ emitted count = 128 (the VM validates indices
; against that operand, so out-of-range reads of indices up to 127 went
; unchecked) and, when the ')' sat on a refill boundary, index 0 (the read
; silently returned array 0's element).
LEX_NEXT_TOKEN:
        push bc
        push de
        call LEX_NEXT_TOKEN_CORE
        pop de
        pop bc
        ret

LEX_NEXT_TOKEN_CORE:
        ld hl,(SRC_PTR)
        call HL_OUTSIDE_CHUNK_BUF
        jr c,.no_refill_check
        ld hl,(CHUNK_FILL_PTR)
        ld de,(SRC_PTR)
        or a
        sbc hl,de
        ld de,CHUNK_MARGIN
        or a
        sbc hl,de
        jr nc,.no_refill_check
        call CHUNK_REFILL
.no_refill_check:
        call LEX_SKIP_SPACES
        ld hl,(LEX_LINE)         ; R10.9 2D: count the line end (CR token or LF) just consumed
        bit LEX_NEWLINE_PENDING,h
        jr z,.no_pending
        res LEX_NEWLINE_PENDING,h
        inc hl
        ld (LEX_LINE),hl
        IFDEF V2_PRODUCTION
        call LM_NOTE             ; P4.8: the line's bytecode is all emitted
        ENDIF
.no_pending:
        ld hl,(SRC_PTR)
        ld a,(hl)
        or a
        jr z,.eof
        cp ':'
        jr z,.single1
        cp $0D
        jr z,.newline
        cp '='
        jr z,.single2
        cp '+'
        jr z,.single3
        cp '-'
        jr z,.single4
        cp '*'
        jr z,.single5
        cp '/'
        jr z,.single6
        cp '('
        jr z,.single7
        cp ')'
        jr z,.single8
        cp '<'
        jr z,.single9
        cp '>'
        jr z,.gt_start
        cp ','
        jr z,.single10
        cp ';'
        jr z,.semi
        cp '^'                   ; OD21-c
        jr z,.caret
        cp '"'
        jr z,.string_lit
        cp '0'
        jr c,.ident_start
        cp '9'+1
        jr c,.number
        jr .ident_start          ; letters and anything else above '9'
                                   ; fall through here — an earlier version
                                   ; had NO explicit jump here at all and
                                   ; instead relied on `.ident_start:`
                                   ; textually following these digit checks
                                   ; (true before this R5 addition), but
                                   ; inserting `.string_lit`'s own label
                                   ; between the digit checks and
                                   ; `.ident_start` silently redirected
                                   ; every letter into the string-literal
                                   ; scanner instead. Caught by a real
                                   ; ZEsarUX run: the very first identifier
                                   ; in the test program ("A$") was
                                   ; misread as a string literal starting
                                   ; mid-token. Fixed with an explicit jump
                                   ; rather than relying on adjacency again.
.ident_start:
        and $DF                  ; case-insensitivity: fold a COPY of A
                                  ; for this routing test only -- purely a
                                  ; "does this byte start an identifier?"
                                  ; range check, not an equality compare,
                                  ; so the blind fold is safe here (see
                                  ; FOLD_UPPER's own header for why that
                                  ; distinction matters); LEX_SCAN_IDENT
                                  ; re-reads the real, unfolded byte from
                                  ; (SRC_PTR) itself, so nothing here
                                  ; leaks into stored/compared text. This
                                  ; gate was the ACTUAL reason lowercase
                                  ; BASIC failed end to end (found by this
                                  ; session's own dedicated case-
                                  ; insensitivity test): LEX_SCAN_IDENT's
                                  ; own internal loop already accepted
                                  ; lowercase, but execution never reached
                                  ; it for a lowercase-led token, because
                                  ; THIS gate rejected it first.
        cp 'A'
        jr c,.unknown
        cp 'Z'+1
        jr nc,.unknown
        jp LEX_SCAN_IDENT
.string_lit:
        jp LEX_SCAN_STRING
.eof:
        ld a,TOK_EOF
        ld (TOK_TYPE),a
        ret
.newline:
        ld hl,LEX_LINE+1         ; R10.9 2D: a CR is a ':' token that also ends a line
        set LEX_NEWLINE_PENDING,(hl)
.single1:
        ld a,TOK_COLON
        jr .advance1
.single2:
        ld a,TOK_ASSIGN
        jr .advance1
.single3:
        ld a,TOK_PLUS
        jr .advance1
.single4:
        ld a,TOK_MINUS
        jr .advance1
.single5:
        ld a,TOK_STAR
        jr .advance1
.single6:
        ld a,TOK_SLASH
        jr .advance1
.single7:
        ld a,TOK_LPAREN
        jr .advance1
.single8:
        ld a,TOK_RPAREN
        jr .advance1
.single9:
        ; R8.5 Group 3 -- '<' now needs one character of lookahead: '<='
        ; and '<>' are both real relops this dialect never supported
        ; before (only bare '<' and '=' existed). Bare '<' remains the
        ; fallback, unchanged.
        ld hl,(SRC_PTR)
        inc hl
        ld a,(hl)
        cp '='
        jr z,.lt_eq
        cp '>'
        jr z,.lt_gt
        ld a,TOK_LT
        jr .advance1
.lt_eq:
        ld a,TOK_LE
        jr .advance2
.lt_gt:
        ld a,TOK_NE
        jr .advance2
.gt_start:
        ; R8.5 Group 3 -- '>' didn't exist as a token at all before this;
        ; '>=' is the only two-character form.
        ld hl,(SRC_PTR)
        inc hl
        ld a,(hl)
        cp '='
        jr z,.gt_eq
        ld a,TOK_GT
        jr .advance1
.gt_eq:
        ld a,TOK_GE
        jr .advance2
.single10:
        ld a,TOK_COMMA
        jr .advance1
.semi:
        ld a,TOK_SEMI
        jr .advance1
.caret:
        ld a,TOK_CARET
        jr .advance1
.number:
        jr LEX_SCAN_NUMBER
.unknown:
        ld a,TOK_UNKNOWN
        ; RC shrink: falls through to .advance1 (was jp)
.advance1:
        ld (TOK_TYPE),a
        ld hl,(SRC_PTR)
        inc hl
        ld (SRC_PTR),hl
        ret
.advance2:
        ld (TOK_TYPE),a
        ld hl,(SRC_PTR)
        inc hl
        inc hl
        ld (SRC_PTR),hl
        ret

; LEX_SCAN_NUMBER -- an integer literal 0..65535 accumulates into TOK_VAL (TOK_NUMBER).
; 5.1: a '.' and a digit (a decimal literal) or a value above 65535 hands the whole literal, from
; LEX_NUM_START, to LEX_NUMBER_TOO_BIG, which parses it once at compile time into its 5-byte
; value (TOK_FLOAT5): a decimal literal costs a 5-byte copy at run time, not a division.
; A '.' without a digit after it ends the literal: "5." is the INT 5, as before 5.1.
LEX_SCAN_NUMBER:
        ld hl,(SRC_PTR)
        ld (LEX_NUM_START),hl
        ld de,0
.int_digit_loop:
        ld hl,(SRC_PTR)
        ld a,(hl)
        cp '.'
        jr z,.dot
        sub '0'
        cp 10
        jr nc,.done
        inc hl
        ld (SRC_PTR),hl
        call LEX_ACCUM_DIGIT     ; STUDY (D11): shared, range-checked accumulate
        jr nc,.int_digit_loop
        jr LEX_NUMBER_TOO_BIG
.dot:
        inc hl
        ld a,(hl)
        sub '0'
        cp 10
        jr c,LEX_NUMBER_TOO_BIG
        ld (SRC_PTR),hl          ; consume the '.'
.done:
        ld (TOK_VAL),de
        ld a,TOK_NUMBER
        ld (TOK_TYPE),a
        ret

; The oversized literal is reported where it is: an unexpected token, error 64, on its own line.
; RC (literal rule L-C, completed): a literal above 65535 or with a '.' (5.1: every decimal) is
; parsed whole by the shared number parser into a 5-byte value (was error 64): 0.5, 1000.25,
; 3.14159265, 100000 are literals.
LEX_NUMBER_TOO_BIG:
        ld hl,(LEX_NUM_START)
        ld b,255
        call FARCALL             ; P4.4: the number parser and its unwind stay in bank H (rom/ln_numguard.asm)
        DB $FF
        DW NUM_PARSE_GUARD
        jr c,.ovf
        ld (SRC_PTR),hl
        ld hl,CALC_STACK
        ld de,TOK_FLOAT5_BUF
        ld bc,5
        ldir
        ld a,TOK_FLOAT5
        ld (TOK_TYPE),a
        ret
.ovf:
        call CMAP_E              ; P6.3 (code review H-1): the calculator's error unwind remapped slot 4 to WIN_CODE (F-8): show the bank being emitted into again (3 B)
        xor a
        ld (TOK_TYPE),a          ; TOK_EOF: nothing more is read
        ld a,64                  ; number too big (as the other literal-range errors)
        jp COMPILE_RAISE_ERROR

; R8 identifier cleanup: a leading letter, then any mix of letters and
; DIGITS (classic BASIC's own convention -- "A1", "TOTAL2", "P3" are
; all valid identifiers; a digit still can't START one, since the
; lexer's own caller only reaches LEX_SCAN_IDENT after already deciding
; the current character looks like an identifier start). Previously
; letters-only -- first surfaced as a real, load-bearing gap during
; R7.5 (this compiler's own decompiler synthesizes names like "V0"/"L25"
; that were NOT re-lexable by this SAME compiler without this fix,
; breaking R8's own decompile-then-recompile round-trip claim) and
; again this session (a PROC named "ADD1" failed to compile at all).
; NOTE on case-insensitivity (R10.7 phase 2b): an earlier version of this
; fix canonicalized TOK_NAME here (uppercasing into a single shared fixed
; buffer and repointing TOK_NAME at it). That broke real-ZEsarUX-tested
; nested-compile recursion (PROC/CALL, DEF FN): several call sites save
; TOK_NAME's own POINTER value across a later LEX_NEXT_TOKEN call (e.g.
; STMT_IDENT_NAME_PTR, parked across COMPILE_EXPR for nested "FN other(
; ...)" calls) and expect the pointed-to BYTES to remain stable in the
; meantime -- true when TOK_NAME points into the immutable source text
; (the original, pre-this-fix design), false once it points into one
; shared buffer that the very next identifier/keyword scan overwrites.
; Fix instead applied at the narrower, genuinely-safe point: every
; identifier/keyword NAME COMPARISON folds case on the fly (mirroring
; this project's own already-proven V2_MATCH_PREFIX/V2_MATCH_EXACT
; pattern in rom/exrom_v2_shell.asm), while TOK_NAME keeps pointing at
; real source text throughout, exactly as before. See LEX_CLASSIFY_
; KEYWORD and each symbol table's own FIND_OR_CREATE/LOOKUP compare loop.
;
; FOLD_UPPER -- A -> A folded to uppercase if (and only if) it is
; currently a lowercase letter ('a'-'z'); every other byte (digits, '$',
; punctuation) passes through completely UNCHANGED. A blind "and $DF" is
; UNSAFE wherever the result is compared for exact equality against a
; second byte: '$' (0x24) and every decimal digit (0x30-0x39) each have
; bit 5 set, so an unconditional AND $DF silently corrupts them (a real
; regression found by this session's own regression suite: ext_registry.
; asm's EXT2_LOOKUP (gone in P2.1; the lesson stands) used "LPRINT$" as an internal registration name, and
; a blind fold turned its own '$' into 0x04, permanently failing to
; match its own stored copy; the same blind mistake would have broken
; any symbol name containing a digit, e.g. the decompiler's own
; generated "V0"/"L25" style names). Safe to use a blind "and $DF" only
; for a pure range-MEMBERSHIP test ("is this inside 'A'-'Z'?") where the
; folded result is never itself compared for equality against another
; byte -- LEX_SCAN_IDENT's own `.loop` classification fold above
; qualifies; this routine is for every other case. Destroys: F.
FOLD_UPPER:
        cp 'a'
        ret c
        cp 'z'+1
        ret nc
        and $DF
        ret
; CLAMP_IDENT_LEN -- A = an identifier's length -> A clamped to IDENT_MAX_LEN
; (31). R10.7: a longer name is an explicit compile error (61), never silently
; truncated (two long names sharing a prefix used to merge into one variable).
; Compilation continues with the clamped length so exactly one error is
; reported. SYM_FIND applies it to every symbol lookup; STASH_IDENT_NAME needs
; it for its own bounded copy. Preserves every register but A and F.
CLAMP_IDENT_LEN:
        cp IDENT_MAX_LEN+1
        ret c
        ld a,61
        call COMPILE_RAISE_ERROR
        ld a,IDENT_MAX_LEN
        ret

; NAME_CMP_FOLD -- shared case-insensitive name-compare inner loop, used
; by CSYM/STRSYM/ARRSYM/STRARRSYM_FIND_OR_CREATE's own linear scans and
; LABEL_LOOKUP alike (identical ~16-17 byte loop body previously
; duplicated 5x; HOME-budget shrink pass). Input: HL/DE = the two name
; pointers to compare, B = remaining length (>=1, caller's own stack-
; saved copy -- this routine does not touch the hardware stack itself,
; just an ordinary call/ret, so the caller's surrounding push bc/pop bc
; is unaffected). Output: Z set if every byte matched after case-
; folding (HL/DE left one past the last compared byte); Z clear on the
; first mismatch (HL/DE left AT the mismatching pair, matching this
; loop's own prior in-place behavior, in case any caller ever wants it).
; Destroys: AF, BC, HL, DE (HL/DE are also outputs, advanced in place).
; P6.2 F1: equal raw bytes skip both folds. A and C on return are undefined
; (no caller reads them; callers: SYM_FIND, SYM_NAME_AT, AF_NAME_CMP via B3_E_NAME_CMP_FOLD); Z, HL, DE are as before.
NAME_CMP_FOLD:
.loop:
        ld a,(de)
        cp (hl)
        jr z,.same
        call FOLD_UPPER
        ld c,a
        ld a,(hl)
        call FOLD_UPPER
        cp c
        ret nz
.same:  inc hl
        inc de
        djnz .loop
        ret

LEX_SCAN_IDENT:
        ld hl,(SRC_PTR)
        ld (TOK_NAME),hl
        ld b,0
.loop:
        ld a,(hl)
        and $DF                  ; case-insensitivity: fold lowercase to
                                  ; uppercase for this A-Z classification
                                  ; test only (safe for digits/punctuation
                                  ; too -- they fall outside 'A'-'Z' either
                                  ; way); the source byte at (hl) itself is
                                  ; untouched, only this copy in A
        cp 'A'
        jr c,.maybe_digit
        cp 'Z'+1
        jr nc,.maybe_digit
        inc hl
        inc b
        jr .loop
.maybe_digit:
        ld a,b
        or a
        jr z,.done            ; a digit (or '_') can't START an identifier
        ld a,(hl)
        cp '_'                ; OD21-b: '_' continues a name (the raw byte: the fold above maps $7F and $FF to it too)
        jr z,.cont
        cp '0'
        jr c,.done
        cp '9'+1
        jr nc,.done
.cont:
        inc hl
        inc b
        jr .loop
.done:
        ; Label detection is NOT done here (an earlier version checked for
        ; an immediately-following ':' right in the lexer — a real bug: an
        ; expression-internal identifier reference that happens to be
        ; immediately followed by a statement-separator ':', e.g. the
        ; "COUNT" in "TOTAL+COUNT:COUNT=COUNT+1", was misclassified as a
        ; label definition, silently eating the ':' and corrupting
        ; compilation. Caught by a real ZEsarUX run: COMPILE_ERROR_CODE=3
        ; with the second operand of an ADD missing from the emitted
        ; bytecode. Label definitions are now detected exclusively by
        ; COMPILE_PROGRAM's own one-token lookahead at genuine statement
        ; boundaries — see that routine — never by the lexer guessing from
        ; character adjacency, which cannot distinguish "statement start"
        ; from "the middle of an expression" on its own.)
        ;
        ; R5 addition: a trailing '$' (no space, matching classic BASIC's
        ; own NAME$ string-variable convention) makes this a TOK_STR_IDENT
        ; instead of a plain TOK_IDENT — a distinct token type, not a flag
        ; on the same one, so every existing dispatch site that only
        ; expects TOK_IDENT is structurally unaffected by strings existing
        ; at all. Keyword classification is skipped for string identifiers
        ; (no keyword in this grammar ends in '$').
        ld a,(hl)
        cp '$'
        jr nz,.plain_ident
        inc hl
        ld (SRC_PTR),hl
        ld a,b
        ld (TOK_LEN),a
        ld a,TOK_STR_IDENT
        ld (TOK_TYPE),a
        ret
.plain_ident:
        ld (SRC_PTR),hl
        ld a,b
        ld (TOK_LEN),a
        ld a,TOK_IDENT
        ld (TOK_TYPE),a
        jp LEX_CLASSIFY_KEYWORD

; LEX_SCAN_STRING — a "quoted" string literal (R5 addition). No escape
; sequences (a documented happy-path gap, matching this project's own
; established scope discipline for every milestone so far).
;
; R10.9 Phase 2D (defect D3): a string never spans a source line. A control
; character (NUL = end of source, CR / LF = end of line) before the closing '"'
; makes the token TOK_UNKNOWN, left unconsumed, and raises error 64 at once, so an
; unterminated string is a compile error on its own line instead of silently
; swallowing the following lines (the pre-2D behaviour, which also made line
; counting impossible).
; Because a string now lies inside one record, and records are appended to the
; chunk buffer whole, the scan can never run off the loaded data: the mid-scan
; CHUNK_REFILL logic R10.7 needed for multi-record strings is gone.
LEX_SCAN_STRING:
        ld hl,(SRC_PTR)
        inc hl                   ; skip the opening '"'
        ld (TOK_NAME),hl
        ld b,0
.loop:
        ld a,(hl)
        cp '"'
        jr z,.closed
        cp ' '
        jr c,.unterminated
        inc hl
        inc b
        jr .loop
.closed:
        inc hl                   ; consume the closing quote
        ld (SRC_PTR),hl
        ld a,b
        ld (TOK_LEN),a
        ld a,TOK_STRING
        ld (TOK_TYPE),a
        ret
.unterminated:
        ld (SRC_PTR),hl
        ld a,TOK_UNKNOWN
        ld (TOK_TYPE),a
        jp ERR_UNEXPECTED_TOKEN

; ============================================================================
    IFDEF V2_PRODUCTION
; P12.5b pick 5: CHUNK_APPEND_ONE_RECORD and CHUNK_REFILL are bank 2's (banks/ln_compcold.inc); the lexer calls here only when under CHUNK_MARGIN bytes are left.
CHUNK_REFILL:
        call FARCALL
        DB BANK_NAMES
        DW CC_CHUNK_ADDR
        ret
    ELSE
; CHUNK_APPEND_ONE_RECORD -- R10.7 source-staging-architecture change
; (docs/R10_7_SOURCE_STAGING_ARCHITECTURE_AUDIT.md). Appends exactly one
; authoritative line-store record (CHUNK_NEXT_REC) to the chunk buffer at
; CHUNK_FILL_PTR: strips the record's 2-byte length header, copies content
; up to its own trailing $0D, then applies the SAME colon-continuation
; suppression the old whole-program V2_BUILD_SOURCE always used (append a
; real $0D unless the content just copied ends in ':', and unless nothing
; has been written yet at all -- this second case only arises for a
; genuinely empty-content record, not "is this chunk's first record",
; since CHUNK_FILL_PTR can equal CHUNK_BUF after a mid-program compaction
; too). R10.9 2D: a suppressed CR is replaced by an LF ($0A), which the
; lexer skips as white space but counts as a line end (LEX_LINE), so
; every record contributes exactly one terminator and the lexer's line
; count is the line-store index. Advances CHUNK_FILL_PTR and advances
; CHUNK_NEXT_REC to its successor. If that successor is 0 (no more
; records), appends the true EOF $00 sentinel immediately.
; In:  none (reads CHUNK_NEXT_REC/CHUNK_FILL_PTR)
; Out: none
; Destroys: AF, BC, DE, HL
; ============================================================================
CHUNK_APPEND_ONE_RECORD:
        ld hl,(CHUNK_NEXT_REC)
        push hl
        inc hl
        inc hl
        ld de,(CHUNK_FILL_PTR)
.copy:
        ld a,(hl)
        cp $0D
        jr z,.end_line
        ld (de),a
        inc de
        inc hl
        jr .copy
.end_line:
        ld a,e
        cp LOW CHUNK_BUF
        jr nz,.check_last
        ld a,d
        cp HIGH CHUNK_BUF
        jr z,.append_cr
.check_last:
        dec de
        ld a,(de)
        inc de
        cp ':'
        ld a,$0A                 ; a record ending in ':' continues the statement
        jr z,.store_end
.append_cr:
        ld a,$0D
.store_end:
        ld (de),a
        inc de
.next_record:
        ld (CHUNK_FILL_PTR),de
        pop hl
    IFDEF KERNEL_MEMORY_PRESENT
        call MEM_LINE_NEXT
    ELSE
        ; kernel/memory.asm isn't linked in this build (a compiler-only
        ; standalone test harness -- see KERNEL_MEMORY_PRESENT's own
        ; header comment). CHUNK_REFILL is bounds-checked and never
        ; actually called in that configuration; this exists only so the
        ; reference to MEM_LINE_NEXT doesn't become a hard link error.
        ld hl,0
    ENDIF
        ld (CHUNK_NEXT_REC),hl
        ld a,h
        or l
        ret nz
        ld de,(CHUNK_FILL_PTR)
        xor a
        ld (de),a
        ; R10.7 Phase 6 production-bug fix: the EOF terminator byte just
        ; written at CHUNK_FILL_PTR was never included in the buffer's
        ; own tracked [SRC_PTR, CHUNK_FILL_PTR) remainder range (this
        ; write doesn't advance CHUNK_FILL_PTR past it) -- so any LATER
        ; CHUNK_REFILL call (every LEX_NEXT_TOKEN does one) compacts the
        ; still-unread remainder down to CHUNK_BUF but leaves the NUL
        ; behind, uncopied, replaced at its new post-compaction position
        ; by whatever stale byte already sat there from an earlier fill.
        ; The lexer then reads that stale byte as if it were more source
        ; text instead of stopping at end-of-program -- found live via
        ; ts2068-debug on a real "FOR i = 1 TO 20 / PRINT i / NEXT i"
        ; three-line program: compiled correctly through FOR and up to
        ; PRINT, then spuriously failed with COMPILE_ERROR_CODE=2 after
        ; NEXT once the lexer ran into the lost terminator's garbage.
        ; Advancing CHUNK_FILL_PTR past the NUL here means it IS inside
        ; the remainder every subsequent compaction preserves.
        inc de
        ld (CHUNK_FILL_PTR),de
        ret


; ============================================================================
; CHUNK_REFILL -- shared refill core for both the between-token top-up
; (LEX_NEXT_TOKEN) and the mid-string-scan boundary case (LEX_SCAN_STRING).
; Compacts the buffer (discards bytes before the current anchor, which the
; caller has placed in SRC_PTR -- either the real SRC_PTR, or the string
; scan's own TOK_NAME, temporarily, per LEX_SCAN_STRING's own comment),
; shifting the still-needed remainder down to CHUNK_BUF, then appends
; records one at a time until at least CHUNK_MARGIN bytes are available or
; no more records remain. SRC_PTR always ends this call equal to CHUNK_BUF.
; KTAB entry (KTAB_CHUNK_REFILL) exists solely so EXROM-resident
; V2_BUILD_SOURCE can reach this HOME-resident routine for the initial
; priming fill; the lexer's own two call sites below are same-bank, direct.
; In:  SRC_PTR = anchor (earliest buffer byte that must survive)
; Out: SRC_PTR = CHUNK_BUF
; Destroys: AF, BC, DE, HL
; ============================================================================
CHUNK_REFILL:
        ld hl,(CHUNK_FILL_PTR)
        ld de,(SRC_PTR)
        or a
        sbc hl,de
        ld b,h
        ld c,l
        ld a,b
        or c
        jr z,.no_remainder
        push bc                  ; LDIR decrements BC to 0 as it completes
                                  ; -- save the remainder length across it,
                                  ; or the add hl,bc below silently uses 0
                                  ; instead of the real shifted length (the
                                  ; one real bug this mechanism's first
                                  ; implementation had: the next-appended
                                  ; record's own bytes ended up overwriting
                                  ; the just-shifted remainder at CHUNK_BUF
                                  ; instead of following it, since
                                  ; CHUNK_FILL_PTR came out equal to
                                  ; CHUNK_BUF; found live via ts2068-debug
                                  ; single-stepping, not by inspection).
        ld hl,(SRC_PTR)
        ld de,CHUNK_BUF
        ldir
        pop bc
.no_remainder:
        ld hl,CHUNK_BUF
        ld (SRC_PTR),hl
        add hl,bc
        ld (CHUNK_FILL_PTR),hl
.fill_loop:
        ld hl,(CHUNK_NEXT_REC)
        ld a,h
        or l
        jr z,.done
        ld hl,(CHUNK_FILL_PTR)
        ld de,CHUNK_BUF
        or a
        sbc hl,de
        ld de,CHUNK_MARGIN
        or a
        sbc hl,de
        jr nc,.done
        call CHUNK_APPEND_ONE_RECORD
        jr .fill_loop
.done:
        ret
    ENDIF

; LEX_CLASSIFY_KEYWORD — if TOK_NAME/TOK_LEN spell one of GOTO/IF/THEN/FOR/
; TO/NEXT exactly, overrides TOK_TYPE to that keyword's token type. Real
; table-driven match (length check + full byte-for-byte compare — never a
; first-letter shortcut, so e.g. "FOO" is never misclassified as FOR).
;
; An earlier version of this routine was an ad-hoc chain of length-guarded
; branches (try GOTO, then NEXT, then IF, then TO, then THEN, then FOR).
; It had a real, live bug: the length-4 branch tried GOTO, and on failure
; jumped straight to a NEXT check that unconditionally returned on its own
; failure — THEN (also length 4) was dead code, never reachable, for any
; input. Caught by a real ZEsarUX run: every "IF...THEN GOTO" in a real
; compiled program failed with COMPILE_ERROR_CODE=8 ("expected THEN"),
; because "THEN" was never actually recognized as a keyword at all — it
; lexed as a perfectly ordinary 4-letter identifier instead. Rewritten as a
; real table loop specifically so this class of "one candidate's failure
; path forgets to fall through to the next candidate" bug structurally
; cannot happen again — the loop tries every entry unconditionally.
; VARIABLE-STRIDE table (bounded ROM consolidation pass): each row is
; now exactly [len:1][text:len][token:1], no fixed-width zero padding
; -- the OLD fixed-11-byte-per-row layout (padded to fit "RANDOMISE",
; the longest keyword) wasted (9-real_len) bytes on every SHORTER
; keyword ("IF"/"TO"/"OR" each wasted 7 of their own 11 bytes), 169
; bytes of pure padding across all 34 rows, real-measured via a direct
; before/after size comparison. The scan below tracks each row's own
; real length in C throughout (both to compare text AND, on ANY
; mismatch -- wrong length or a failed char compare partway through --
; to skip however many text bytes remain unconsumed plus the trailing
; token byte, landing exactly on the next row). B remains the untouched
; OUTER row counter throughout (only C is used for the inner per-
; character work), same B/C separation this file's own COMPILE_EXT_
; CALL-family code already relies on elsewhere.
LEX_CLASSIFY_KEYWORD:
        call TOK_NAME_LOAD
        call FARCALL             ; P2.3: the one name table is in bank 2
        db BANK_NAMES
        dw NAME_KW_ADDR          ; In HL = text, B = length. Out: carry + A = token ($FF = NOT YET)
        ret nc                   ; not a keyword: TOK_TYPE stays TOK_IDENT
        inc a
        jr z,LEX_NOT_YET
        dec a
        ld (TOK_TYPE),a
        ret
LEX_NOT_YET:
        xor a
        ld (TOK_TYPE),a          ; TOK_EOF: nothing more is read (as LEX_NUMBER_TOO_BIG); carry clear
        ld a,NOT_YET_CODE
        jp COMPILE_RAISE_ERROR

; ===========================================================================
; COMPILE-TIME SYMBOL TABLE — real name storage, real comparison (the piece
; the sizing spikes explicitly stubbed out).
; ===========================================================================

; The tagged compile symbol table (CSYM/STRSYM/ARRSYM/STRARRSYM find-or-create,
; lookup and the SYM_FIND/SYM_ADD core) lives in rom/exrom_v2_symtab.asm.
    INCLUDE "rom/exrom_v2_symtab.asm"

; ===========================================================================
; BYTECODE EMITTER
; ===========================================================================
; RC shrink: CHK_ERR -- return from the CALLER when a compile error is pending (A = the code, NZ),
; exactly as the inline `ld a,(COMPILE_ERROR_CODE) / or a / ret nz` it replaces (15 sites).
CHK_ERR:
        ld a,(COMPILE_ERROR_CODE)
        or a
        ret z
        inc sp
        inc sp                  ; drop our own return address (A and the flags survive)
        ret

; P6.5 e: the two name loads (each was 7 B at 10 / 9 sites). Out: HL = the name, A = B = its length. Nothing else changes (no flags).
STMT_NAME_LOAD:
        ld hl,(STMT_IDENT_NAME_PTR)
        ld a,(STMT_IDENT_NAME_LEN)
        ld b,a
        ret
TOK_NAME_LOAD:
        ld hl,(TOK_NAME)
        ld a,(TOK_LEN)
        ld b,a
        ret

; P6.5 e: EXPECT -- "the current token must be X, else compile error N". Replaces the 5-instruction shape ld a,(TOK_TYPE) / cp X / jr z / ld a,N / jp COMPILE_RAISE_ERROR (and the rst $08 after it).
; Called as   CALL EXPECT / DB token, error | $80 (consume)   The record is the 2 bytes after the call. Keeps BC, DE and HL.
; Match: A = the token, Z set, carry clear (as the cp it replaces); returns after the record. With bit 7 of the error byte set the token is consumed (a tail jump to LEX_NEXT_TOKEN, as the rst $08 did).
; No match: A = N, the flags of the cp (NZ), and the error is raised from the CALLER's level: the jump to COMPILE_RAISE_ERROR returns to the caller's caller, as the jp it replaces did.
EXPECT:
        ex (sp),hl              ; HL = the record, the caller's HL on the stack top
        ld a,(TOK_TYPE)
        cp (hl)
        jr nz,.err
        inc hl
        bit 7,(hl)              ; Z = do not consume (the carry stays clear)
        inc hl
        ex (sp),hl              ; HL back, the stack top = the return address past the record
        ret z
        jp LEX_NEXT_TOKEN       ; (returns to the code after the record)
.err:
        inc hl
        ld a,(hl)
        res 7,a                 ; no flag change
        pop hl                  ; the caller's HL; the return address into the record is already gone (the ex (sp),hl above)
        jp COMPILE_RAISE_ERROR

        IF PADV_6 > 0
         DS PADV_6,$FF       ; P4.8 (12 -> 9 at P6.1): keeps later instructions off watched fetch addresses in bank 3 (t1:p33-banks-watched)
        ENDIF
; P4.8 LM_NOTE: record the bytes emitted since the last line end: one byte, 255 meaning "255 more, the same line". A record
; that would meet the code is compile error 55 and is not written. Destroys AF, DE, HL.
        IFDEF V2_PRODUCTION
LM_NOTE:
        ld hl,(EMIT_PTR)
        ld de,(LM_START)
        ld (LM_START),hl
        or a
        sbc hl,de                ; HL = the line's bytes
.more:
        ld de,255
        or a
        sbc hl,de
        jr c,.last
        ld a,255
        call .put
        jr .more
.last:
        add hl,de
        ld a,l
        call .put
        ld a,(LM_PTR + 1)        ; P6.3 (code review M-3): the close test on the high bytes only: LM_PTR - EMIT_PTR under $0600 (at least $0500 stays free
        ld hl,EMIT_PTR + 1       ; after a line that did not close) closes the bank at this line end; the error test is CODE_CLOSE's first step
        sub (hl)
        cp CODE_CLOSE_HI + 1
        ret nc
        call FARCALL             ; P12.5b pick 3: CODE_CLOSE is in bank 2 (banks/ln_compcold.inc)
        DB BANK_NAMES
        DW CC_CLOSE_ADDR
        ret
.put:
        push hl
        push af
        ld hl,(EMIT_PTR)
        ld de,(LM_PTR)
        or a
        sbc hl,de
        jr nc,.full              ; LM_PTR <= EMIT_PTR: no room
        dec de
        pop af
        ld (de),a
        ld (LM_PTR),de
        pop hl
        ret
.full:
        ld a,55
        ld (COMPILE_ERROR_CODE),a
        pop af
        pop hl
        ret
        ENDIF

; P4.8 B3_E_ERRLINE: after a run-time error. P6.5 e: the routine itself (B3_ERRLINE_X) lives in bank 2 (banks/ln_errline.inc, entry ERRLINE_X_ADDR); this is the fixed entry.
; FARCALL_BACK hands back AF and HL, so the carry and HL out are kept.
B3_ERRLINE:
        call FARCALL
        DB BANK_NAMES
        DW ERRLINE_X_ADDR
        ret

; EMIT_BYTE (rst $20) -- In: A = the byte. Preserves A, BC and DE (destroys HL, F); the
; compiler keeps indexes and counts in B/C/D/E across emits on the strength of this.
EMIT_BYTE:
        IFDEF V2_PRODUCTION
        ; Stop at the first byte beyond the reserved bytecode region.
        ; Once full, keep EMIT_PTR stationary so later emit attempts
        ; cannot corrupt resident VM state while the parser unwinds.
        push af
        push de
        ld hl,(EMIT_PTR)
        ld de,(LM_PTR)           ; P4.8: the line map's bottom (V2_CODE_LIMIT when empty)
        or a
        sbc hl,de
        jr c,.space
        pop de
        pop af
        push af
        ld a,55              ; production bytecode capacity exceeded
        ld (COMPILE_ERROR_CODE),a
        pop af
        ret
.space:
        pop de
        pop af
        ENDIF
        ld hl,(EMIT_PTR)
        ld (hl),a
        inc hl
        ld (EMIT_PTR),hl
        ret

EMIT_OP_HALT:              xor a   : jr EMIT_BYTE
                                             ; nested FOR/NEXT (52-54 stay
                                             ; reserved for DEF FN)
                                             ; PROC/DEF FN recursion safety
; DEF FN reintegration (post-R9, docs/deffn_design/README.md):
; opcodes 52/53/54 are runtime-IDENTICAL to JMP/CALL/RET (literally the
; same VM_OP_TABLE handler at those slots) -- purely a compile-time/
; decompile-time disambiguation, the same precedent OP_JMP_ELSE (47)
; already established.
                                                       ; -- COMPILE_IF_BLOCK's own
                                                       ; else-skip jump. Runtime-
                                                       ; identical to plain JMP (same
                                                       ; VM_OP_TABLE entry, rom/
                                                       ; exrom_v2_vm_core.asm's own
                                                       ; header explains why), but a
                                                       ; DISTINCT opcode number so the
                                                       ; decompiler can tell it apart
                                                       ; from a bare user GOTO
                                                       ; unambiguously -- no heuristic
                                                       ; byte-pattern guessing needed.

; COMPILE_HERE -- P6.3 (was COMPILE_RELATIVE_OFFSET): the current bytecode position as a code address. Out: HL = EMIT_PTR, A = EMIT_BANK. Keeps flags (none are set).
        IF PADV_4 > 0
        DS PADV_4,$FF        ; P12.5b pick 6: keeps later instructions off watched fetch addresses in bank 3 (t1:p33-banks-watched; searched again)
        ENDIF
COMPILE_HERE:
        ld hl,(EMIT_PTR)
        ld a,(EMIT_BANK)
        ret

; EMIT_PLACEHOLDER_24 -- P6.3 (was EMIT_PLACEHOLDER_16): writes three zero bytes (a forward target not yet known), returns the slot as a code address:
; HL = its address, A = its bank (EMIT_BANK).
EMIT_PLACEHOLDER_24:
        ld hl,(EMIT_PTR)
        push hl
        xor a
        rst $20
        rst $20
        rst $20
        pop hl
        ld a,(EMIT_BANK)
        ret

; PATCH24 -- P6.3: writes the code address (DE, C) into the slot (HL, A = its bank). A slot in another bank than EMIT_BANK is mapped over slot 4 and
; EMIT_BANK is mapped back (a not-busy poll before each map, R8). Out: HL = the slot + 2 (its last byte but one). Destroys AF, B; keeps DE, C.
PATCH24:
        ld b,a
        ld a,(EMIT_BANK)
        cp b
        jr nz,.far
.w:
        ld (hl),e
        inc hl
        ld (hl),d
        inc hl
        ld (hl),c
        ret
.far:
        call CMAP_B
        call .w
        ld a,(EMIT_BANK)
        ld b,a
; CMAP_B -- slot 4 shows bank B (a hit writes nothing). Keeps BC, DE, HL; destroys AF.
CMAP_B:
        ld a,(WIN_SH + 2)
        cp b
        ret z
        push de
        call CHIP_IDLE
        ld e,b
        call MAP_S4
        pop de
        ret

; CHAIN_PATCH -- P6.3: HL -> a chain head [lo][hi][bank] (a label record's value field, a FOR frame's exit chain head); DE, C = the code address every slot of the
; chain takes. A slot holds the previous slot's address; a high byte of 0 ends the chain (slot-4 addresses are $8000-$9FFF, so a real link never has one: M-L2).
; Slot 4 shows EMIT_BANK again at the end. Destroys AF, B, HL; keeps DE, C.
CHAIN_PATCH:
        push de
        ld e,(hl)
        inc hl
        ld d,(hl)
        inc hl
        ld b,(hl)               ; B = the head's bank
        ex de,hl                ; HL = the head's address
        pop de
.chain:
        ld a,h
        or a
        jr z,.done
        call CMAP_B
        ld a,(hl)
        ld (hl),e
        inc hl
        push af                 ; the next slot's low byte
        ld a,(hl)
        ld (hl),d
        inc hl
        push af                 ; its high byte
        ld b,(hl)               ; B = its bank
        ld (hl),c
        pop af
        ld h,a
        pop af
        ld l,a                  ; HL = the next slot
        jr .chain
.done:
        ld a,(EMIT_BANK)
        ld b,a
        jr CMAP_B

; CMAP_E -- slot 4 shows the bank EMIT_BANK. Destroys AF, B.
CMAP_E:
        ld a,(EMIT_BANK)
        ld b,a
        call CHIP_IDLE
        ld a,(WIN_SH + 2)
        cp b
        ret z
        push de
        ld e,b
        call MAP_S4
        pop de
        ret

; CODE_SESSION -- a session statement is compiled where the program's code ends. Destroys AF, B.
CODE_SESSION:
        ld a,(SESS_CODE_BANK)
        ld (EMIT_BANK),a
        ld a,(SESS_CODE_IDX)
        ld (EMIT_IDX),a
        jr CMAP_E
; CODE_SHOW_HEAD -- the compile is over: slot 4 shows the first code bank again (WIN_CODE). Keeps AF.
CODE_SHOW_HEAD:
        push af
        push de
        call CHIP_IDLE
        call MAP_P4
        pop de
        pop af
        ret

        IF PADV_7 > 0
         DS PADV_7,$FF        ; P4.4 (7 -> 4 at P6.1): keeps later instructions off watched fetch addresses in bank 3 (T1 t1:p33-banks-watched)
        ENDIF

; ===========================================================================
; EXPRESSION COMPILER (real symbol resolution via CSYM_FIND_OR_CREATE, not
; a stub — this is the load-bearing difference from the sizing spike)
;
; comparison := additive (('<' | '=') additive)?     (R3 addition — a single
;               optional trailing comparison, not chained/associative,
;               matching classic BASIC's own IF-condition shape; needed so
;               IF's condition can be more than "any nonzero integer")
; additive   := term (('+' | '-') term)*
; ===========================================================================
; ===========================================================================
; R8.5 Group 3 -- boolean-OR is now COMPILE_EXPR's own top level (was
; COMPILE_RELATIONAL, i.e. bare comparison, before this milestone).
; Precedence, loosest to tightest: OR, AND, NOT, relational, additive,
; term, factor -- the usual order (NOT binds tighter than AND/OR, a
; relational binds tighter than NOT so "NOT A<B" parses as "NOT (A<B)",
; matching every mainstream BASIC's own convention, not "(NOT A)<B").
; ===========================================================================
COMPILE_EXPR:
        call COMPILE_STACK_CHECK
        ret c
        call COMPILE_BOOL_AND
.loop:
        ld a,(TOK_TYPE)
        cp TOK_KW_OR
        ret nz
        ld a,73                  ; RC (L-SC): OR_SC
        call COMPILE_SC_HEAD
        call COMPILE_BOOL_AND
        call COMPILE_SC_TAIL
        jr .loop

COMPILE_BOOL_AND:
        call COMPILE_BOOL_NOT
.loop:
        ld a,(TOK_TYPE)
        cp TOK_KW_AND
        ret nz
        ld a,72                  ; RC (L-SC): AND_SC
        call COMPILE_SC_HEAD
        call COMPILE_BOOL_NOT
        call COMPILE_SC_TAIL
        jr .loop

; RC (L-SC): consume AND/OR, emit A (AND_SC/OR_SC) with a placeholder target, keep the
; placeholder's address on the stack across the right operand; COMPILE_SC_TAIL normalises the
; right operand (NOT NOT) and patches the target to land after it.
COMPILE_SC_HEAD:
        rst $20
        rst $08                  ; consume AND/OR
        call EMIT_PLACEHOLDER_24 ; HL = the operand, A = its bank
        ex (sp),hl               ; under our own return address (P6.3: the slot's address, then its bank, above it)
        push af
        jp (hl)
COMPILE_SC_TAIL:
        ld a,46
        rst $20
        ld a,46
        rst $20                  ; NOT NOT: the right operand as 0/1
        call COMPILE_HERE        ; HL = here, A = its bank
        ex de,hl
        ld c,a
        pop hl                   ; return address
        pop af                   ; the placeholder's bank
        ex (sp),hl               ; HL = the placeholder's address, the return address back on the stack
        jp PATCH24               ; (returns to the caller)

COMPILE_BOOL_NOT:
        ld a,(TOK_TYPE)
        cp TOK_KW_NOT
        jr nz,COMPILE_RELATIONAL
        rst $08
        call COMPILE_BOOL_NOT   ; recurses on itself, not COMPILE_RELATIONAL
                                  ; directly, so "NOT NOT X" (double
                                  ; negation) also parses, same reasoning
                                  ; COMPILE_FACTOR's own unary-minus
                                  ; recursion already uses
        ld a,46        ; QUAL shrink: inlined EMIT_OP_NOT (tail)
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)

; COMPILE_RELATIONAL — bare comparison (was COMPILE_EXPR's own whole body
; before this milestone). The full relop set: <, <=, =, >=, >, <>.
COMPILE_RELATIONAL:
        call COMPILE_ADDITIVE
        ld a,(TOK_TYPE)
        cp TOK_LT
        jr z,.do_lt
        cp TOK_LE
        jr z,.do_le
        cp TOK_ASSIGN            ; '=' doubles as equality inside an
                                  ; expression, same token classic BASIC
                                  ; reuses for assignment vs. comparison by
                                  ; context — COMPILE_ASSIGN/COMPILE_FOR
                                  ; already consume assignment's own '='
                                  ; themselves, before COMPILE_EXPR is ever
                                  ; called for their right-hand side, so any
                                  ; '=' COMPILE_EXPR itself sees is
                                  ; genuinely a comparison
        jr z,.do_eq
        cp TOK_GE
        jr z,.do_ge
        cp TOK_GT
        jr z,.do_gt
        cp TOK_NE
        jr z,.do_ne
        ret
        IF PADV_8 > 0
         DS PADV_8,$FF        ; P4.4, P4.8 (1 -> 4): keeps a later instruction off a watched fetch address (T1 t1:p33-banks-watched)
        ENDIF
.do_lt:
        ld a,10                  ; CMP_LT
        jr .emit
.do_le:
        ld a,40                  ; CMP_LE
        jr .emit
.do_eq:
        ld a,11                  ; CMP_EQ
        jr .emit
.do_ge:
        ld a,42                  ; CMP_GE
        jr .emit
.do_gt:
        ld a,41                  ; CMP_GT
        jr .emit
.do_ne:
        ld a,43                  ; CMP_NE
.emit:                           ; 5.4: one tail for the six (was six copies)
        push af
        rst $08
        call COMPILE_ADDITIVE
        pop af
        rst $20                  ; EMIT_BYTE: HL = EMIT_PTR after it
        ld (CMP_END),hl          ; 5.4: a JMPZ emitted right here fuses with it (COMPILE_FUSE_CMP)
        ret

COMPILE_ADDITIVE:
        call COMPILE_TERM
.loop:
        ld a,(TOK_TYPE)
        cp TOK_PLUS
        jr z,.do_add
        cp TOK_MINUS
        jr z,.do_sub
        ret
.do_add:
        rst $08
        call COMPILE_TERM
        ld a,5        ; QUAL shrink: inlined EMIT_OP_ADD
        rst $20
        jr .loop
.do_sub:
        rst $08
        call COMPILE_TERM
        ld a,7        ; QUAL shrink: inlined EMIT_OP_SUB
        rst $20
        jr .loop

COMPILE_TERM:
        call COMPILE_FACTOR
        call COMPILE_POW_TAIL
.loop:
        ld a,(TOK_TYPE)
        cp TOK_STAR
        jr z,.do_mul
        cp TOK_SLASH
        jr z,.do_div
        ret
.do_mul:
        rst $08
        call COMPILE_FACTOR
        call COMPILE_POW_TAIL
        ld a,8        ; QUAL shrink: inlined EMIT_OP_MUL
        rst $20
        jr .loop
.do_div:
        rst $08
        call COMPILE_FACTOR
        call COMPILE_POW_TAIL
        ld a,9        ; QUAL shrink: inlined EMIT_OP_DIV
        rst $20
        jr .loop

; COMPILE_POW_TAIL -- OD21-c: the powers on the factor just compiled (TERM and the unary minus call it after COMPILE_FACTOR, not through a routine of their own, so a bracket level costs no more Z80 stack
; than before). `^` binds tighter than * and / and is right-associative: 2^3^2 = 2^(3^2); the exponent is a factor and its own powers, so a unary minus may start it (2^-1) and -x^2 is -(x^2).
; `x ^ y` is the built-in call fn_index 49 (POW) on x then y (no name row, no new word).
COMPILE_POW_TAIL:
        ld a,(TOK_TYPE)
        cp TOK_CARET
        ret nz
        call COMPILE_STACK_CHECK ; a line of 127 carets is 127 levels of this call
        ret c
        rst $08                 ; consume '^'
        call COMPILE_FACTOR
        call COMPILE_POW_TAIL
        call CHK_ERR
        ld a,39                  ; OP_CALL_FN, fn_index 49
        rst $20
        ld a,49
        rst $20
        ret

; R8.5 addition: unary minus. Binds to the immediate FACTOR (recurses
; into itself, not COMPILE_EXPR/COMPILE_TERM), matching standard
; precedence -- "-2*3" compiles as "(-2)*3", not "-(2*3)". No new
; opcode: "-X" compiles as "PUSH_I8 0" then X's own bytecode then SUB
; (0-X = -X), reusing the existing, already-correct int/float-promoting
; OP_SUB wholesale -- the same "no opcode is more correct than one
; that's just a spelling of an existing one" reasoning this session's
; own PRINT float-negation already used (VM_NUM_TO_TEXT's own header).
COMPILE_FACTOR:
        ld a,(TOK_TYPE)
        cp TOK_MINUS
        jr z,.unary_minus
        cp TOK_LPAREN
        jr z,.paren
        cp TOK_NUMBER
        jr z,.number
        cp TOK_FLOAT5
        jr z,.float5
        cp TOK_IDENT
        jr z,.ident
        cp TOK_KW_SPEED          ; P10.2: SPEED is also a function: in an expression it is SPEED() (fn 46, found by its text as any built-in)
        jp z,.not_dimn
        cp TOK_KW_PLAY           ; P12.4: so is PLAY: PLAY() (fn 50)
        jp z,.not_dimn
        cp TOK_KW_FN
        jp z,.udf_call           ; post-R9 DEF FN reintegration
        cp TOK_STRING
        jp z,COMPILE_STR_RELATION
        cp TOK_STR_IDENT
        jp z,COMPILE_STR_RELATION
        ld a,3
        jp COMPILE_RAISE_ERROR
.unary_minus:
        rst $08                 ; consume '-'
        ld a,(TOK_TYPE)          ; QUAL (Q-05): -<integer literal> is folded at compile time. With
        cp TOK_NUMBER            ; literal rule L-A, `-32768` used to compile as 0 - $8000, which the
        jr nz,.neg_expr          ; D11 promotion turned into +32768.0000
        ld hl,(SRC_PTR)          ; OD21-c: -2^2 is -(2^2), not (-2)^2: a literal followed by '^' is not folded
.fold_sp:
        ld a,(hl)
        inc hl
        cp ' '
        jr z,.fold_sp
        cp '^'
        jr z,.neg_expr
        ld hl,(TOK_VAL)
        ld de,32769
        or a
        sbc hl,de
        jr nc,.neg_expr          ; QUAL (L-C): -32769 and below: 0 - <the FLOAT literal>
        add hl,de
        call MATH_NEGATE16       ; -1 .. -32768: an INT
        ex de,hl
        call COMPILE_INT_LITERAL
        rst $08
        ret                      ; RC shrink: tail call through the RST (was jp LEX_NEXT_TOKEN)
.neg_expr:
        call COMPILE_STACK_CHECK ; P6.1 (plan review M3, D17): a 255-character line is a chain of about 250 unary minuses (2 B a level): the chain is guarded now
        ret c
        ld a,1        ; QUAL shrink: inlined EMIT_BYTE_OP_PUSH_I8
        rst $20
        xor a
        rst $20                  ; push literal 0
        call COMPILE_FACTOR      ; the operand -X applies to (OD21-c: with its powers)
        call COMPILE_POW_TAIL
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        ld a,7        ; QUAL shrink: inlined EMIT_OP_SUB (tail)
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)
.paren:
        rst $08
        call COMPILE_EXPR
        call EXPECT             ; R10.9 2D (defect D3): ')' is now required
        DB TOK_RPAREN, 66|$80   ; consume ')'; else: expected ')' to close a parenthesised expression
        ret
.number:
        call COMPILE_NUMBER_LITERAL
        rst $08
        ret                      ; RC shrink: tail call through the RST (was jp LEX_NEXT_TOKEN)
.float5:
        call COMPILE_FLOAT5
        rst $08
        ret                      ; RC shrink: tail call through the RST (was jp LEX_NEXT_TOKEN)
.ident:
        ; R8.5 Group 6 (DIMN) -- DIMN(name) returns an array's declared
        ; size, a real COMPILE-TIME CONSTANT (an array's size is fully
        ; known the moment DIM runs it through ARRSYM_FIND_OR_CREATE,
        ; long before this reference is ever compiled). Checked here,
        ; before BUILTIN_FN_FIND, because its own argument is a bare
        ; ARRAY NAME, not a general expression -- BUILTIN_FN_TABLE's
        ; grammar has no way to express that. Costs zero VM_CORE
        ; growth: the result folds straight into a PUSH_I8, no runtime
        ; opcode needed at all (unlike LEN/CODE/VAL etc).
        ld a,(TOK_LEN)
        cp 4
        jr nz,.not_dimn
        ld de,(TOK_NAME)
        ld hl,DIMN_KEYWORD_TEXT
        ld b,4
.dimn_cmp:
        ld a,(de)
        call FOLD_UPPER           ; case-insensitivity fix (R10.7 dormant-
                                  ; ROM audit, docs/R10_7_DORMANT_ROM_
                                  ; CONSOLIDATION_AUDIT.md): this hand-
                                  ; rolled compare was missed when every
                                  ; other name-compare site in this file
                                  ; got FOLD_UPPER -- "dimn(x)"/"Dimn(x)"
                                  ; silently fell through to being parsed
                                  ; as a plain identifier instead of the
                                  ; DIMN builtin. DIMN_KEYWORD_TEXT is a
                                  ; constant, already uppercase (like
                                  ; KEYWORD_TABLE), so this single-side
                                  ; fold mirrors LEX_CLASSIFY_KEYWORD's
                                  ; own proven pattern exactly.
        cp (hl)
        jr nz,.not_dimn
        inc hl
        inc de
        djnz .dimn_cmp
        jp COMPILE_DIMN
.not_dimn:
        call BUILTIN_FN_FIND
        jr nc,.not_builtin_fn
        ; R8.5 Group 6 (string-result functions) -- BUILTIN_FN_FIND
        ; matches on name TEXT alone, and a string-result function's
        ; name text (e.g. "CHR", stored without its "$") can coincide
        ; with a plain NUMERIC variable of the same name (TOK_IDENT
        ; "CHR" and TOK_STR_IDENT "CHR$" are distinct, never-colliding
        ; tokens per LEX_SCAN_IDENT's own hard '$'-suffix split -- see
        ; its header). The argtype's bit 7 (E; set = this function's
        ; RESULT is a string) disambiguates: only a bit-7-clear (numeric-
        ; result) match is a real call here; a bit-7-set match just means
        ; a same-named ordinary numeric identifier was typed, and falls
        ; through to the plain-identifier path below like any other name.
        bit 7,e
        jr z,.fn_call
.not_builtin_fn:
        ld hl,(SRC_PTR)          ; RC (N-4): an array name is read as the array only when '(' follows;
.peek:                           ; otherwise it is the scalar of the same name (separate namespaces)
        ld a,(hl)
        inc hl
        cp ' '
        jr z,.peek
        cp '('
        jr nz,.scalar
        call TOK_NAME_LOAD
        call ARRSYM_LOOKUP
        jp nc,COMPILE_ARR_READ_COMMON
.scalar:
        call COMPILE_IDENT_LOAD
        rst $08
        ret                      ; RC shrink: tail call through the RST (was jp LEX_NEXT_TOKEN)
.fn_call:
        inc a                    ; P2.3 (M2): $FF = a function word reserved but not built yet. Both call sites jump here only after their own
        jp z,LEX_NOT_YET         ; bit-7 (result type) test, so only a real call is refused; the error returns to the caller of the factor routine
        dec a
        ; the call's whole state lives in registers (BUILTIN_FN_FIND's
        ; outputs): B = argcount, C = arguments remaining, D = fn_index,
        ; E = argtype. rst $08/$20 preserve BC/DE.
        ld d,a
        ld c,b
        rst $08                   ; consume the function name
        call EXPECT
        DB TOK_LPAREN, 29|$80   ; expected '(' after a built-in | consume '('
        ld a,d
        cp 25                        ; FREE: "FREE()" or "FREE(n)" (P5.5)
        jr nz,.fn_not_free
        ld a,(TOK_TYPE)
        cp TOK_RPAREN
        jr z,.fn_not_free
        ld d,29
        ld bc,$0101                  ; FREE(n): one argument
.fn_not_free:
        inc c
        dec c
        jr z,.fn_rparen              ; 0-arg function (PI(), INKEY$(), FREE())
.fn_arg_loop:
        ; R8.5 Group 6 -- a function call used AS an argument to another
        ; ("LEN(UPPER$(A$))") recurses back into this routine through the
        ; argument compile below, so this call's own state is pushed across
        ; it. (Real bug when the state lived in shared cells: the outer
        ; LEN's remaining count came back as the inner call's 0, error 30.)
        push bc
        push de
        ; this argument's own 0-based index = argcount - remaining (same
        ; technique COMPILE_EXT_CALL's own arg_loop uses) -- LEFT$/RIGHT$/
        ; MID$ mix string and numeric ARGUMENTS in one call
        ld a,b
        sub c
        ld b,a                      ; B = rotate count for the bit test
        ld a,e
        inc b                       ; P12.5b pick 1: bit B of the type mask into carry, in line (clear = numeric)
.fn_type:
        rrca
        djnz .fn_type
        jr nc,.fn_arg_num
        call COMPILE_STR_EXPR         ; LEN/CODE/VAL/UPPER$/LOWER$/LEFT$/
                                        ; RIGHT$ (Group 6): this argument
                                        ; is a string expression
        jr .fn_arg_restore
.fn_arg_num:
        call COMPILE_EXPR
.fn_arg_restore:
        pop de
        pop bc
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        dec c
        jr z,.fn_rparen
        call EXPECT
        DB TOK_COMMA, 30|$80   ; expected ',' between a built-in
        jr .fn_arg_loop
.fn_rparen:
        call EXPECT
        DB TOK_RPAREN, 31|$80   ; expected ')' to close a built-in | consume ')'
        ld a,39        ; QUAL shrink: inlined EMIT_OP_CALL_FN
        rst $20
        ld a,d
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)

; .udf_call — FN name(arg), as an expression factor (post-R9 DEF FN
; reintegration, docs/deffn_design/README.md). Resolved via the SAME
; LABEL_LOOKUP/FIXUP_RECORD forward-reference machinery GOTO/CALL
; already use (not a new mechanism) -- mirrors COMPILE_CALL_STMT's own
; resolve/fixup logic almost verbatim, differing only in what opcode it
; emits and that it's an expression factor, not a statement.
.udf_call:
        call IS_STR_START       ; P12.5b: FN name$ in a number's place is a string: only a comparison makes it a number (else error 3)
        jp z,COMPILE_STR_RELATION
        rst $08                 ; consume FN
; FN_CALL -- the call itself, FN consumed (also a string factor's).
FN_CALL:
        call FN_DOLLAR
        call EXPECT
        DB TOK_IDENT, 50   ; expected a function name (shared with DEF FN's own identical error)
        call STASH_IDENT_AND_PEEK
        call EXPECT
        DB TOK_LPAREN, 51|$80   ; expected '(' after a name | consume '('
        ; an argument can itself hold a NESTED "FN othername(...)", which re-stashes STMT_IDENT_NAME_*: CALL_COMMON
        ; parks the buffer's content round every argument (COMPILE_EXPR_KEEPNAME, R10.7)
        ld c,53                 ; the FN call opcode, and the ')' error
        jp CALL_COMMON

; ===========================================================================
; R8.5 Group 1 -- built-in (resident) function-call grammar. Compile-
; time name resolution, same "linear scan a fixed table" pattern
; LEX_CLASSIFY_KEYWORD already established for statement keywords, but
; against a SEPARATE table (a function name is never a statement
; keyword or vice versa in this dialect, so no ambiguity). Entry layout
; matches KEYWORD_TABLE's own shape: [len:1][text:8, zero-padded]
; [argcount:1][fn_index:1][argtype:1] = 12 bytes/row. argtype: bit N
; set = argument N is a string expression (COMPILE_STR_EXPR, tested via
; the shared VM_TEST_ARGTYPE_BIT), clear = numeric (COMPILE_EXPR); bit 7
; set = the function's RESULT is a string (CHR$/STR$/UPPER$/LOWER$/
; LEFT$/RIGHT$/MID$/INKEY$), clear = numeric.
; COMPILE_ARR_READ_COMMON — shared array-read skeleton for both numeric
; (A(expr)) and string (A$(expr)) array reads, factored out of
; COMPILE_FACTOR's own .arr_read branch and COMPILE_STR_FACTOR's
; .strarr_read branch during the Dynamic Data Phase 2 HOME-budget
; shrink pass (identical skeleton, differing only in which opcode gets
; emitted -- selected via C, set by the caller). Input: A = array index,
; DE = declared element count (as ARRSYM_LOOKUP/STRARRSYM_LOOKUP leave
; it), C = 1 for a string array, anything else numeric (COMPILE_FACTOR
; arrives with C = SYM_K_ARR from ARRSYM_LOOKUP); the array NAME token is
; still the CURRENT token (not yet consumed).
;
; BUG FOUND (real hardware, R8.5 Group 4): the index sub-expression
; compiled next can itself contain a NESTED array read (e.g.
; "A(B(0))") -- the shared cells this read's index/count then lived in
; were overwritten by that inner read before this outer read's own EMIT
; below gets to use it. Same "shared scratch clobbered by a nested
; compile call" bug class COMPILE_IF_BLOCK already hit and fixed with
; hardware-stack push/pop (see its own header) -- applying the
; identical fix here: park this read's own index (B) and count (DE)
; across the recursive COMPILE_EXPR call.
COMPILE_ARR_READ_COMMON:
        ld b,a
        rst $08                     ; consume the array name, fetch next
        call EXPECT
        DB TOK_LPAREN, 40
        call COMPILE_SUBSCRIPTS
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        rst $08                       ; consume ')'
        ld a,c
        and 3                         ; P6.2b: C = 1 (a string array) or 2, + 16 x the id's h
        dec a
        jr z,.emit_str
        dec e
        ld a,48        ; QUAL shrink: inlined EMIT_OP_ARR_LOAD
        jr z,EMIT_ARR_OPERAND
        ld a,106                      ; P5.2: 2-4 dimensions
        jr EMIT_ARRN_OPERAND
.emit_str:
        ld a,65        ; QUAL shrink: inlined EMIT_OP_STRARR_LOAD
; EMIT_ARR_OPERAND -- P5.2: A = the opcode (48/49/65/66), B = the array index lo, C's high nibble = its h (P6.2b: h >= 1 emits WARR).
EMIT_ARR_OPERAND:
        ld d,a
        ld a,c
        and $F0
        ld a,d
        jr nz,EMIT_WARR
        rst $20
        ld a,b
        rst $20
        ret
; EMIT_ARRN_OPERAND -- A = 106/107, B = the array index lo, C's high nibble = its h, E = dimensions - 1.
EMIT_ARRN_OPERAND:
        ld d,a
        ld a,c
        and $F0
        ld a,d
        jr z,.n
        call EMIT_WARR
        jr .dims
.n:
        rst $20
        ld a,b
        rst $20
.dims:
        ld a,e
        inc a
        rst $20
        ret
    ASSERT OPW_LOAD_N == 109 && OPW_ARR == 119   ; P6.2b code review M3: bank 0's W_WIDE subtracts the literal 109 and VM_OP_EXT_W bounds the opcode with 31 + 11

; EMIT_WARR -- P6.2b: A = a narrow array opcode (WARR_OPS), B = the id's lo, C's high nibble = its h: emits [OPW_ARR][sub][lo][h], sub = the opcode's place in WARR_OPS. Keeps B, C, E; destroys AF, D, HL.
EMIT_WARR:
        ld hl,WARR_OPS
        ld d,0
.find:
        cp (hl)
        inc hl
        jr z,.got
        inc d
        jr .find
.got:
        ld a,OPW_ARR
        rst $20
        ld a,d
        rst $20
        ld a,b
        rst $20
        ld a,c
        rrca
        rrca
        rrca
        rrca
        and $0F
        rst $20
        ret
WARR_OPS:
        db 48, 49, 65, 66, 63, 64, 106, 107, 108   ; WARR sub 0..8: ARR_LOAD, ARR_STORE, STRARR_LOAD, STRARR_STORE, DIM, DIM_STR, ARR_LOADN, ARR_STOREN, DIMN

; COMPILE_SUBSCRIPTS -- P5.2: TOK is '(' and E = the array's declared dimensions: compiles exactly that many subscripts, TOK left at ')'; else error 41.
; Keeps BC and E (the recursion through COMPILE_EXPR rides the stack). Destroys AF, D, HL.
COMPILE_SUBSCRIPTS:
        ld d,e
.next:
        rst $08                     ; consume '(' or ','
        push bc
        push de
        call COMPILE_EXPR
        pop de
        pop bc
        call CHK_ERR
        ld a,(TOK_TYPE)
        dec d
        jr z,.last
        cp TOK_COMMA
        jr z,.next
.bad:
        ld a,41
        jp COMPILE_RAISE_ERROR
.last:
        cp TOK_RPAREN
        jr nz,.bad
        ret

; ===========================================================================
; VARIABLE-STRIDE table (bounded ROM consolidation pass, same technique
; LEX_CLASSIFY_KEYWORD's own header explains in full): each row is now
; [len:1][text:len][argcount:1][fn_index:1][argtype:1], no fixed-8-byte
; zero-padded text field. 60 bytes of pure padding recovered, real-
; measured via a direct before/after size comparison.
BUILTIN_FN_FIND:               ; input: TOK_NAME/TOK_LEN. Output: carry + A = fn_index, B = argcount, E = argtype; carry clear = no
        call TOK_NAME_LOAD
        call FARCALL             ; P2.3: bank 2
        db BANK_NAMES
        dw NAME_FN_ADDR
        ret                      ; carry + A = fn_index ($FF = reserved, not built yet: NOT YET is raised at COMPILE_FACTOR.fn_call, after the
                                 ; call site's own bit-7 test, so a variable named like a reserved function still compiles: plan review M2)

; BUG FOUND (real hardware, R8.5 Group 5): a literal 128-255 has TOK_VAL
; high byte 0, so this used to take the PUSH_I8 path below -- but
; OP_PUSH_I8's own runtime handler sign-extends any byte with bit 7 set
; (a deliberate, correct trick for small negative values reached via
; unary minus's own "PUSH_I8 0, PUSH_I8 <magnitude>, SUB" pattern, where
; <magnitude> is always < 128). A DIRECTLY WRITTEN literal like "200"
; has no such sign context -- it silently became -56 at runtime. Caught
; via a real ZEsarUX run + a real decompile: "PALETTE 5,200" decompiled
; back as "PALETTE 5,-56". Pre-existing since R2 (affects PLOT/POKE/any
; byte-range literal >=128), not introduced by Group 5 -- just the
; first test in this session to happen to use one. Fixed by routing
; 128-255 through PUSH_I16 instead (3 bytes instead of 2, but always
; correct); 0-127 still uses PUSH_I8 unchanged.
COMPILE_NUMBER_LITERAL:
        ld de,(TOK_VAL)
        bit 7,d
        jr z,COMPILE_INT_LITERAL
        ld hl,TOK_FLOAT5_BUF               ; L-C: 32768..65535 is that number, a FLOAT: its exact
        ld (hl),$90                        ; value [$90][hi AND $7F][lo][0][0]
        inc hl
        ld a,d
        and $7F
        ld (hl),a
        inc hl
        ld (hl),e
        inc hl
        xor a
        ld (hl),a
        inc hl
        ld (hl),a
; COMPILE_FLOAT5 -- emit OP_PUSH_FLOAT5 with the 5 bytes at TOK_FLOAT5_BUF.
COMPILE_FLOAT5:
        ld a,70                            ; OP_PUSH_FLOAT5
        rst $20
        ld de,TOK_FLOAT5_BUF
        ld b,5
.f5:
        ld a,(de)
        rst $20
        inc de
        djnz .f5
        ret
COMPILE_INT_LITERAL:                       ; DE = a signed 16-bit value
        ld a,d
        or a
        jr nz,.wide
        ld a,e
        bit 7,a
        jr nz,.wide            ; 128-255 -- PUSH_I8 would sign-extend
        ld a,1        ; QUAL shrink: inlined EMIT_BYTE_OP_PUSH_I8
        rst $20
        ld a,e
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)
.wide:
        ld a,2        ; QUAL shrink: inlined EMIT_BYTE_OP_PUSH_I16
        rst $20
        ld a,e
        rst $20
        ld a,d
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)

COMPILE_IDENT_LOAD:
        ld hl,(TOK_NAME)
        ld a,(TOK_LEN)
.len_ok:
        ld b,a
        call CSYM_FIND_OR_CREATE
        ld c,a
        jr c,.wide               ; P6.2b: an id with h >= 1 (B = h): the wide opcode
        ld a,3        ; QUAL shrink: inlined EMIT_BYTE_OP_LOAD_VAR
        rst $20
        ld a,c
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)
.wide:
        ld a,OPW_LOAD_N
; EMIT_WIDE -- A = a wide opcode (109-118), C = the id's lo, B = its h: emits [op][lo][h] (P6.2b). Keeps BC, DE; destroys AF, HL.
EMIT_WIDE:
        rst $20
        ld a,c
        rst $20
        ld a,b
        rst $20
        ret

; STASH_IDENT_NAME -- copies the CURRENT identifier token (TOK_NAME/
; TOK_LEN) into the fixed STMT_IDENT_NAME_BUF/STMT_IDENT_NAME_PTR/LEN
; cells, clamped to 8 bytes (same clamp every FIND_OR_CREATE/LOOKUP call
; site already applies). Does NOT advance the lexer -- callers that also
; need the next token call LEX_NEXT_TOKEN themselves afterward (see
; STASH_IDENT_AND_PEEK below, and COMPILE_PROC/COMPILE_DEF_FN's own
; "have_name" labels, which used to inline this exact copy with a bare
; pointer instead of calling it -- see this routine's own R10.7 note).
;
; R10.7 source-staging-architecture change: this now COPIES the
; identifier's bytes into a fixed buffer rather than just storing a
; pointer into the live chunk buffer. Any subsequent LEX_NEXT_TOKEN call
; can trigger a refill; the identifier just scanned is already behind
; SRC_PTR by then (outside the region a refill preserves), so a bare
; pointer into the old buffer position would read wrong, overwritten
; content by the time a caller actually uses it for a symbol-table
; lookup (LABEL_DEFINE, CSYM_FIND_OR_CREATE, etc.). Found live (an array
; assignment failed "never DIM'd" even though DIM had already run, and
; separately a GOTO/PROC/DEF-FN label failed "undefined" even though it
; was defined) via ts2068-debug single-stepping, not by inspection.
; COMPILE_PROC and COMPILE_DEF_FN each had their OWN inline copy of the
; old, unsafe pattern (not routed through the shared helper at all) --
; both now call this routine instead, fixing all three sites at once and
; removing the duplication.
; Destroys: AF, BC, DE, HL.
STASH_IDENT_NAME:
        ld hl,(TOK_NAME)
        ld a,(TOK_LEN)
        call CLAMP_IDENT_LEN          ; R10.7 P2: an over-long name is error 61, never
        ld (STMT_IDENT_NAME_LEN),a ; silently truncated (the label/PROC/FN sites
                                   ; used to pass the UNclamped length)
        ld de,STMT_IDENT_NAME_BUF
        or a
        jr z,.copy_done
        ld b,a
.copy:
        ld a,(hl)
        ld (de),a
        inc hl
        inc de
        djnz .copy
.copy_done:
        ld hl,STMT_IDENT_NAME_BUF
        ld (STMT_IDENT_NAME_PTR),hl
        ret

; STASH_IDENT_AND_PEEK -- shared one-token-lookahead prologue: saves the
; CURRENT identifier token via STASH_IDENT_NAME above, consumes it, and
; returns A = the NEXT token's own TOK_TYPE (already fetched) for the
; caller to test -- identical logic previously duplicated across DEF FN/
; PROC/CALL name parsing and the numeric/string statement-identifier
; dispatch (HOME-budget shrink pass).
; Destroys: AF, BC, DE, HL.
STASH_IDENT_AND_PEEK:
        call STASH_IDENT_NAME
        rst $08
        ld a,(TOK_TYPE)
        ret

; ===========================================================================
; STATEMENT COMPILER (R2 scope: assignment only)
; ===========================================================================
; COMPILE_ASSIGN_CONTINUED — entry: STMT_IDENT_NAME_PTR/LEN describe the
; assignment target (saved by COMPILE_PROGRAM's dispatcher BEFORE its own
; one-token lookahead decided this statement isn't a label definition);
; TOK_TYPE is already the token immediately after the target identifier
; (typically TOK_ASSIGN) — the dispatcher's lookahead already fetched it,
; so this routine does NOT consume the identifier itself again. Splitting
; the routine this way (rather than having it re-read TOK_NAME/TOK_LEN and
; call LEX_NEXT_TOKEN itself, as an earlier version did) is what makes the
; label-vs-assignment lookahead unambiguous — see COMPILE_PROGRAM and
; LEX_SCAN_IDENT's own header comment for the real bug this replaced.
COMPILE_ASSIGN_CONTINUED:
        ; R8.5 Group 4 -- "IDENT(" at statement start is always an array
        ; assignment (a bare array READ can never be a whole statement,
        ; so there is no ambiguity), checked BEFORE the scalar CSYM_FIND_
        ; OR_CREATE call below — an array name must never be registered
        ; as a scalar symbol too.
        ld a,(TOK_TYPE)
        cp TOK_LPAREN
        jp z,COMPILE_ARRAY_ASSIGN
        ld hl,(STMT_IDENT_NAME_PTR)
        ld a,(STMT_IDENT_NAME_LEN)
.len_ok:
        ld b,a
        call CSYM_FIND_OR_CREATE
        ld c,a
        ld a,(TOK_TYPE)
        cp TOK_ASSIGN
        jr z,.have_assign
        jp ERR_EXPECTED_ASSIGN
.have_assign:
        rst $08                 ; consume '='
        push bc                 ; C = the target's index -- the expression's own
    IFDEF V2_PRODUCTION
        ld hl,(EMIT_PTR)
        push hl                 ; 5.4: where the expression starts
        call COMPILE_EXPR       ; symbol lookups use C, so it rides the stack
        pop hl
        pop bc
        inc b
        dec b
        jr nz,.wide_store       ; P6.2b: a wide target (B = h) is never fused
        call COMPILE_FUSE_ADD   ; 5.4 (EXROM): v = v + k / v - k / v + w, one opcode that stores (NC)
        ret nc
    ELSE
        call COMPILE_EXPR       ; symbol lookups use C, so it rides the stack
        pop bc
    ENDIF
        ld a,4        ; QUAL shrink: inlined EMIT_BYTE_OP_STORE_VAR
        rst $20
        ld a,c
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)
.wide_store:
        ld a,OPW_STORE_N
        jp EMIT_WIDE


; ===========================================================================
; R8.5 Group 4 -- DIM/array grammar.
;   dim_stmt   := 'DIM' IDENT '(' NUMBER ')'
;   array_read := IDENT '(' expr ')'                 (a COMPILE_FACTOR case)
;   array_asgn := IDENT '(' expr ')' '=' expr         (a statement)
; Arrays are integer-only (TAG_INT) in this milestone — the dominant real
; use case, and the one the runtime element-address opcode (VM core's
; OP_ARR_LOAD/OP_ARR_STORE) is scoped to; string arrays are not part of
; this group's scope (V1's own real DIM supported both, but archived its
; multi-dimensional support the same way — see rom/exrom_arrays.asm's own
; header — after measuring the real win wasn't worth its own budget cost;
; a future group can extend this table-driven shape to STRTAB-indexed
; arrays if the re-audit finds it's still missing).
; ===========================================================================

; COMPILE_DIM — entry: TOK_TYPE is TOK_KW_DIM (not yet consumed).
COMPILE_DIM:
        rst $08                   ; consume DIM, fetch the array name
        ld a,(TOK_TYPE)
        cp TOK_IDENT
        jr z,.have_ident
        cp TOK_STR_IDENT          ; Dynamic Data Phase 2 -- DIM A$(n[,w])
        jp z,COMPILE_DIM_STR
        ld a,32
        jp COMPILE_RAISE_ERROR
.have_ident:
        call BUILTIN_FN_FIND      ; class G (OD21, P12.1): a numeric-result function's name is no array name (COMPILE_FACTOR reads it as the function first): error 68
        jr nc,.name_ok
        bit 7,e
        jr nz,.name_ok            ; a string-result function's name (MID, LEFT ...) stays a free array name
        ld a,68
        jp COMPILE_RAISE_ERROR
.name_ok:
        ; R10.7 source-staging-architecture change: this used to stash
        ; TOK_NAME directly into ARRSYM_FIND_NAME_PTR (ARRSYM_FIND_OR_
        ; CREATE's own internal scratch cell, borrowed here as a
        ; premature cache) and read it back after the '('/size/')'
        ; tokens below were consumed -- a bare pointer into the live
        ; chunk buffer, exactly STMT_IDENT_NAME_PTR's own bug class (see
        ; STASH_IDENT_NAME's header). A refill during any of those
        ; intervening LEX_NEXT_TOKEN calls could relocate the array
        ; name's own bytes before ARRSYM_FIND_OR_CREATE ever read them.
        ; Found live: "DIM ARR(3):ARR(0)=11" failed "array assignment
        ; target was never DIM'd" even though DIM had just run, the
        ; exact symptom the original STMT_IDENT_NAME_PTR bug produced.
        ; STASH_IDENT_NAME copies into the same safe, fixed buffer that
        ; mechanism already uses.
        call STASH_IDENT_NAME
        rst $08                   ; consume the name, fetch next
        call EXPECT
        DB TOK_LPAREN, 33|$80   ; consume '('
        ; P5.2: 1-4 sizes, each an expression, pushed in order; OP_DIM pops them last first
        ld b,0                    ; dimensions compiled so far
.size:
        push bc
        call COMPILE_DIM_SIZE
        pop bc
        call CHK_ERR
        inc b
        ld a,(TOK_TYPE)
        cp TOK_COMMA
        jr nz,.close
        ld a,b
        cp 4
        jr nc,ERR_DIM_SEP_FAR
        push bc
        rst $08                   ; consume ','
        pop bc
        jr .size
.close:
        cp TOK_RPAREN
        jr nz,ERR_DIM_SEP_FAR
        push bc
        rst $08                   ; consume ')'
        pop bc
        ld e,b                    ; the dimensions
        ld c,SYM_K_ARR
        push bc
        call DIM_SYM              ; A = the index, D = its h; declared twice 38, table full 39
        pop bc
        ld c,a
        call CHK_ERR
        inc d                     ; P6.2b: D = the new array id's h
        dec d
        jr nz,.wide_dim
        ld a,63        ; QUAL shrink: inlined EMIT_OP_DIM
        rst $20
        ld a,c
        rst $20
        ld a,b
        rst $20
        ret
.wide_dim:
        ld a,OPW_ARR              ; [119][4][lo][h][dimensions]
        rst $20
        ld a,4
        rst $20
        ld a,c
        rst $20
        ld a,d
        rst $20
        ld a,b
        rst $20
        ret
ERR_DIM_SEP_FAR:
        jp ERR_DIM_EXPECTED_SEP

; COMPILE_DIM_SIZE -- one size expression (the stashed array name is kept across it: a "FN x(" in the size would reuse the buffer). A size written as the literal 0 is error 35.
COMPILE_DIM_SIZE:
        ld hl,(EMIT_PTR)
        push hl
        call COMPILE_EXPR_KEEPNAME
        pop de                    ; where its code starts
        ld hl,(EMIT_PTR)
        or a
        sbc hl,de
        ld a,h
        or a
        ret nz
        ld a,l
        cp 2
        ret nz
        ld a,(de)
        dec a                     ; OP_PUSH_I8
        ret nz
        inc de
        ld a,(de)
        or a
        ret nz
        ld a,35
        jp COMPILE_RAISE_ERROR

; COMPILE_DIM_STR -- DIM A$(n[,w]). Mirrors COMPILE_DIM exactly, plus an
; optional comma-width argument -- real, stock Sinclair BASIC syntax
; (DIM A$(n,w) declares n strings of w characters each on a real
; Spectrum, see docs/R10_7_ARRAY_ARCHITECTURE_AUDIT.md Part 2 item 2
; for why this syntax was chosen over inventing a new one). No width
; given defaults to STRARR_DEFAULT_WIDTH. Entry: TOK_TYPE is TOK_STR_
; IDENT (the array name, not yet consumed).
STRARR_DEFAULT_WIDTH: equ 16  ; [len:1][content:15] -- a deliberately
                                ; modest default (not the scalar STRTAB's
                                ; 31-byte cap): enough for a short label/
                                ; name, cheap enough that DIM A$(n) alone
                                ; doesn't silently commit n*31 bytes of
                                ; arena the program never asked for
COMPILE_DIM_STR:
        ; R10.7 source-staging-architecture change: see COMPILE_DIM's own
        ; ".have_ident" comment -- same bug, same fix (this routine has
        ; even more intervening LEX_NEXT_TOKEN calls than COMPILE_DIM,
        ; since it also parses an optional comma-width argument).
        call STASH_IDENT_NAME
        rst $08                   ; consume the array name, fetch next
        call EXPECT
        DB TOK_LPAREN, 33|$80   ; consume '('
        call COMPILE_DIM_SIZE     ; P5.2: the count is an expression
        call CHK_ERR
        ld a,STRARR_DEFAULT_WIDTH
        ld (STRARR_WIDTH_TMP),a
        ld a,(TOK_TYPE)
        cp TOK_COMMA
        jr z,.have_comma
        cp TOK_RPAREN
        jr z,.have_rparen
        jr ERR_DIM_EXPECTED_SEP
.have_comma:
        rst $08                   ; consume ',', fetch the width literal
        ld a,(TOK_TYPE)
        cp TOK_NUMBER
        jr z,.have_width
        jr ERR_DIM_EXPECTED_NUMBER
.have_width:
        ld hl,(TOK_VAL)
        ld a,h
        or a
        jr nz,.width_range_err    ; width must fit one byte
        ld a,l
        cp 2
        jr nc,.width_ok           ; a width<2 record has no room for any
                                     ; content at all (length byte only)
.width_range_err:
        jr ERR_DIM_EXPECTED_NUMBER
.width_ok:
        ld (STRARR_WIDTH_TMP),a
        rst $08                    ; consume the width literal, fetch next
        ld a,(TOK_TYPE)
        cp TOK_RPAREN
        jr z,.have_rparen
        jr ERR_DIM_EXPECTED_SEP
.have_rparen:
        rst $08                    ; consume ')'
        ld e,1                     ; one dimension
        ld c,SYM_K_SARR
        call DIM_SYM
        ld c,a                     ; the index, before the COMPILE_ERROR_CODE check
        call CHK_ERR
        inc d                      ; P6.2b: D = the new array id's h
        dec d
        jr nz,.wide_dim_str
        ld a,64        ; QUAL shrink: inlined EMIT_OP_DIM_STR
        rst $20
        ld a,c
        rst $20
        ld a,(STRARR_WIDTH_TMP)
        rst $20          ; width
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)
.wide_dim_str:
        ld a,OPW_ARR               ; [119][5][lo][h][width]
        rst $20
        ld a,5
        rst $20
        ld a,c
        rst $20
        ld a,d
        rst $20
        ld a,(STRARR_WIDTH_TMP)
        rst $20
        ret

; Shared one-error-code stubs -- each of these exact "ld a,N / jp
; COMPILE_RAISE_ERROR" pairs was duplicated 3-4 times across COMPILE_
; DIM/COMPILE_DIM_STR/COMPILE_ARR_ASSIGN_COMMON (identical literal
; error code, identical raise call); factored out during the Dynamic
; Data Phase 2 HOME-budget shrink pass.
ERR_DIM_EXPECTED_NUMBER: ld a,34 : jp COMPILE_RAISE_ERROR           
ERR_DIM_EXPECTED_SEP:    ld a,37 : jp COMPILE_RAISE_ERROR           
ERR_EXPECTED_ASSIGN:     ld a,2  : jp COMPILE_RAISE_ERROR           
ERR_UNEXPECTED_TOKEN:    ld a,64 : jp COMPILE_RAISE_ERROR              ; R10.9 2D

; COMPILE_ARRAY_ASSIGN — entry: STMT_IDENT_NAME_PTR/LEN describe the
; array name (already consumed); TOK_TYPE is already TOK_LPAREN (already
; fetched by COMPILE_ASSIGN_CONTINUED's own one-token lookahead) -- same
; "identifier already consumed, don't re-fetch" contract that routine
; itself follows.
COMPILE_ARRAY_ASSIGN:
        call STMT_NAME_LOAD
        call ARRSYM_LOOKUP
        jr nc,.found
        ld a,42
        jp COMPILE_RAISE_ERROR
.found:
        ld b,a                    ; B = index; DE = count (ARRSYM_LOOKUP)
        xor a
        ld (COMPILE_ARR_ASSIGN_IS_STR),a
        jr COMPILE_ARR_ASSIGN_COMMON

; COMPILE_ARR_ASSIGN_COMMON — shared array-assignment skeleton for both
; numeric (A(expr)=expr) and string (A$(expr)=str_expr) targets,
; factored out of COMPILE_ARRAY_ASSIGN/COMPILE_STRARR_ASSIGN during the
; Dynamic Data Phase 2 HOME-budget shrink pass (identical skeleton,
; differing only in which value-expression compiler and which opcode get
; emitted -- selected via COMPILE_ARR_ASSIGN_IS_STR, set by the caller).
; Input: B = array index, DE = declared element count, TOK_TYPE is
; already TOK_LPAREN (not yet consumed).
;
; BUG FOUND (real hardware, R8.5 Group 4), TWO layers deep: (1) both
; sub-expressions compiled below can contain their OWN array reads
; (e.g. "B(0)=A(1)+A(0)") -- COMPILE_FACTOR's own array read then
; reused the SAME shared index/size cells, silently overwriting this
; outer assignment's own target before EMIT_OP_ARR_STORE below got to
; use it. (2) A first attempt fixed that by parking the target in BC
; across EACH COMPILE_EXPR call separately (push immediately before,
; pop immediately after) -- but LEX_NEXT_TOKEN (called to consume ')'
; and '=' BETWEEN the two calls) turned out to ALSO destroy BC (it
; scans the next token via LEX_CLASSIFY_KEYWORD, which uses B/C as its
; own table-scan counters) -- so the SECOND push captured already-
; clobbered garbage, not the real target (caught via a real ZEsarUX
; run: B(0)=A(1)+A(0) wrote 30 into A(0) instead of B(0); single-
; stepping showed BC=0000, not 0005, already corrupted at the second
; `push bc`, before COMPILE_EXPR for the value even ran). Real fix: ONE
; push spanning the ENTIRE rest of this routine (every LEX_NEXT_TOKEN
; and both value-expr compiles), with exactly ONE pop, on EVERY exit
; path, right before the single point BC is actually used -- the same
; "balance every exit path" discipline COMPILE_IF_BLOCK's own header
; already documents, now proven to matter even when no further nested
; recursion is directly visible at the call site.
COMPILE_ARR_ASSIGN_COMMON:
        push bc                    ; B = array index (C unused/don't-care)
        push de                    ; E = declared dimensions
        call COMPILE_SUBSCRIPTS    ; consumes '('; error 41 on the wrong count
        ld a,(COMPILE_ERROR_CODE)
        or a
        jr nz,.err_pop
        rst $08                     ; consume ')'
        ld a,(TOK_TYPE)
        cp TOK_ASSIGN
        jr z,.have_assign
        ld a,2
        jr .raise_err
.have_assign:
        rst $08                      ; consume '='
        ld a,(COMPILE_ARR_ASSIGN_IS_STR)
        or a
        jr nz,.str_value
        call COMPILE_EXPR             ; value expr -- pushed ON TOP of the
        jr .value_done                 ; already-compiled index expr, the
.str_value:                             ; order OP_ARR_STORE/OP_STRARR_
        call COMPILE_STR_EXPR           ; STORE's own runtime handler
.value_done:                             ; expects (pops value first)
        ld a,(COMPILE_ERROR_CODE)
        or a
        jr nz,.err_pop
        pop de
        pop bc
        ld a,(COMPILE_ARR_ASSIGN_IS_STR)
        or a
        jr nz,.emit_str
        dec e
        ld a,49        ; QUAL shrink: inlined EMIT_OP_ARR_STORE
        jp z,EMIT_ARR_OPERAND
        ld a,107
        jp EMIT_ARRN_OPERAND
.emit_str:
        ld a,66        ; QUAL shrink: inlined EMIT_OP_STRARR_STORE
        jp EMIT_ARR_OPERAND
.raise_err:
        ld (COMPILE_ERROR_CODE),a
.err_pop:
        pop de
        pop bc
        ret

; COMPILE_DIMN — DIMN(name): entry point is COMPILE_FACTOR.ident's own
; "DIMN" text check above (not a BUILTIN_FN_TABLE entry -- see that
; check's own header for why). TOK_TYPE is TOK_IDENT holding "DIMN"
; itself, not yet consumed.
;
; Decompile-fidelity note (a real, deliberate scope limitation, not an
; oversight): because DIMN folds to a bare PUSH_I8 literal with no
; runtime opcode at all, the fact that this value came from "DIMN(name)"
; is genuinely gone from the bytecode -- decompiling a program that used
; DIMN() shows the equivalent literal integer instead, not the original
; call. The recompiled program is numerically identical and behaves
; the same; only the reconstructed SOURCE TEXT differs, matching this
; project's own established "valid, re-lexable, not necessarily byte-
; identical" decompile bar, just for a larger class of input than
; earlier examples (e.g. unary minus's own "(0-X)" rendering).
COMPILE_DIMN:
        rst $08                   ; consume DIMN
        call EXPECT
        DB TOK_LPAREN, 46|$80   ; expected '(' after DIMN | consume '('
        call EXPECT
        DB TOK_IDENT, 47   ; DIMN's argument must be a DIM'd array name
        call TOK_NAME_LOAD
        call ARRSYM_LOOKUP
        jr nc,.have_size
        ld a,47                     ; not a DIM'd array (same code --
        jp COMPILE_RAISE_ERROR                      ; same real failure either way)
.have_size:
        ld b,a                      ; the array index (ARRSYM_LOOKUP)
        rst $08                     ; consume the array name
        call EXPECT
        DB TOK_RPAREN, 48|$80   ; expected ')' to close DIMN | consume ')'
        ld a,108                      ; P5.2: the first dimension's size is a run-time value
        jp EMIT_ARR_OPERAND

DIMN_KEYWORD_TEXT: db "DIMN"

; ===========================================================================
; R8.5 Group 2 (closed out late) -- INPUT.
;   input_stmt := 'INPUT' (IDENT | STR_IDENT)
; A numeric target auto-vivifies via CSYM_FIND_OR_CREATE (same as a bare
; assignment); a string target via STRSYM_FIND_OR_CREATE (same as a
; string assignment) -- INPUT is not required to target an ALREADY-
; assigned variable, matching V1's own real behavior.
; ===========================================================================
COMPILE_INPUT:
        rst $08                   ; consume INPUT, fetch the target token
        ld a,(TOK_TYPE)
        cp TOK_STRING             ; STUDY: INPUT "prompt"; v  /  INPUT "prompt", v
        jr nz,.no_prompt
        call COMPILE_STR_EXPR
        ld a,36        ; QUAL shrink: inlined EMIT_OP_PRINT_STR
        rst $20
        ld a,(TOK_TYPE)
        cp TOK_SEMI
        jr z,.prompt_sep
        cp TOK_COMMA
        jr z,.prompt_sep
        ld a,22                   ; expected ';' or ',' after the prompt
        jp COMPILE_RAISE_ERROR
.prompt_sep:
        rst $08
.no_prompt:
        ld a,(TOK_TYPE)
        cp TOK_IDENT
        jr z,.numeric
        cp TOK_STR_IDENT
        jr z,.string
        ld a,43
        jp COMPILE_RAISE_ERROR
.numeric:
        ld hl,(SRC_PTR)            ; OD21-e: a '(' after the name makes the target an array element
.peek:
        ld a,(hl)
        inc hl
        cp ' '
        jr z,.peek
        cp '('
        jr z,.array
        ld hl,(TOK_NAME)
        ld a,(TOK_LEN)
.num_len_ok:
        ld b,a
        call CSYM_FIND_OR_CREATE
        ld c,a
        rst $08                    ; consume the target identifier
.num_emit:
        inc b
        dec b
        ld a,OPW_INPUT_N           ; P6.2b: B = the target's h
        jp nz,EMIT_WIDE
        ld a,50        ; QUAL shrink: inlined EMIT_OP_INPUT_NUM
        rst $20
        ld a,c
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)
; OD21-e: INPUT a(i, ...): the subscripts are pushed, the number is read into the hidden scalar SELECT uses (SEL_NAME: the selector is dead once an arm's body runs), loaded, and stored as a(i) = value.
.array:
        call TOK_NAME_LOAD
        call ARRSYM_LOOKUP         ; A = the array's index, C = kind + h, E = dimensions
        jr nc,.arr_found
        ld a,42                    ; not a DIM'd array
        jp COMPILE_RAISE_ERROR
.arr_found:
        ld b,a
        push bc
        push de
        rst $08                    ; consume the array name
        call EXPECT
        DB TOK_LPAREN, 40
        call COMPILE_SUBSCRIPTS
        ld a,(COMPILE_ERROR_CODE)
        or a
        jr nz,.arr_err
        rst $08                    ; consume ')'
        ld hl,SEL_NAME
        ld b,1
        call CSYM_FIND_OR_CREATE
        ld c,a
        call .num_emit             ; INPUT_NUM hidden
        ld a,3
        call SEL_REF               ; LOAD hidden
        pop de
        pop bc
        dec e
        ld a,49                    ; ARR_STORE
        jp z,EMIT_ARR_OPERAND
        ld a,107
        jp EMIT_ARRN_OPERAND
.arr_err:
        pop de
        pop bc
        ret
.string:
        ld hl,(TOK_NAME)
        ld a,(TOK_LEN)
.str_len_ok:
        ld b,a
        call STRSYM_FIND_OR_CREATE
        ld c,a
        rst $08                    ; consume the target identifier
        inc b
        dec b
        ld a,OPW_INPUT_S
        jp nz,EMIT_WIDE
        ld a,51        ; QUAL shrink: inlined EMIT_OP_INPUT_STR
        rst $20
        ld a,c
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)

; ===========================================================================
; STRING EXPRESSION/STATEMENT COMPILERS (R5 addition)
;
; str_expr   := str_factor ('+' str_factor)*      (concatenation chain —
;               only '+' for strings, no '-'/'*'/'/'
; str_factor := STRING | STR_IDENT
;
; A string "value" is always its STRTAB index, pushed as an ordinary
; TAG_INT 2-byte value via the existing PUSH_I16 opcode — see
; rom/exrom_v2_vm_core.asm's own R5 header note for why no new operand-
; stack tag was needed for this.
; ===========================================================================

; RC (L-STR, Q-25): a string relation `s$ <op> t$` is a numeric factor (1 = true, 0 = false), so it
; can be combined with AND/OR/NOT and used anywhere a number can: = < > (opcodes 21 20 71) and
; <> >= <= (the same followed by NOT).
; P12.5b: STR_ARG = 1 (a CALL / FN argument that starts a string) is read and cleared here: with no relation and ',' or ')' next the string is the argument (STR_ARG = 2). The first relation reached is the argument's own.
COMPILE_STR_RELATION:
        ld hl,STR_ARG
        ld a,(hl)
        ld (hl),0
        push af
        call COMPILE_STR_EXPR
        call COMPILE_STR_REL_TAIL
        jr nc,.rel
        pop af
        dec a
        jr nz,.no
        ld a,(TOK_TYPE)
        cp TOK_COMMA
        jr z,.arg
        cp TOK_RPAREN
        jr nz,.no
.arg:
        ld a,2
        ld (STR_ARG),a
        ret
.no:
        ld a,3                  ; a string where a number was expected
        jp COMPILE_RAISE_ERROR
.rel:
        pop af
        ret
; COMPILE_STR_REL_TAIL -- after a string expression: NC = a relation operator followed and the
; comparison was compiled (a number on the operand stack at run time); C = none followed.
COMPILE_STR_REL_TAIL:
        ld a,(TOK_TYPE)
        ld hl,STR_REL_TABLE
.find:
        cp (hl)
        inc hl
        jr z,.found
        inc hl
        bit 7,(hl)
        jr z,.find
        scf
        ret
.found:
        ld a,(hl)
        push af
        rst $08                 ; consume the operator
        call COMPILE_STR_EXPR
        pop af
        push af
        and $7F
        rst $20
        pop af
        rla
        ret nc
        ld a,46                 ; NOT
        rst $20
        or a
        ret
STR_REL_TABLE:                  ; token, opcode (+$80: append NOT); ends at $FF
        db TOK_ASSIGN, 21, TOK_NE, 21+$80, TOK_LT, 20, TOK_GE, 20+$80, TOK_GT, 71, TOK_LE, 71+$80, $FF

COMPILE_STR_EXPR:
        call COMPILE_STR_FACTOR
.loop:
        ld a,(TOK_TYPE)
        cp TOK_PLUS
        jr nz,.done
        rst $08
        call COMPILE_STR_FACTOR
        ld a,19        ; QUAL shrink: inlined EMIT_OP_STR_CONCAT
        rst $20
        jr .loop
.done:
        ret

COMPILE_STR_FACTOR:
        call IS_STR_START
        jr nz,.not_string
        cp TOK_STRING
        jr z,.literal
        cp TOK_STR_IDENT
        jr z,.ident
        rst $08                  ; P12.5b: FN name$(...): consume FN
        jp FN_CALL
.not_string:
        ld a,3                   ; unexpected character (factor could not
        jp COMPILE_RAISE_ERROR
.literal:
        ld a,(TOK_LEN)           ; P5.4: no length limit but the line's (255 characters from P6.1, so a literal is at most 253): a literal of any length is a string of that many characters (error 70 now only from CHUNK_APPEND_ONE_RECORD, a record over 255)
                                   ; (old: clamp to the runtime record's real cap —
                                   ; the VM's own OP_PUSH_STR_LIT assumes
                                   ; this invariant already holds, per its
                                   ; own header note
.lit_len_ok:
        ld b,a
        ld a,17        ; QUAL shrink: inlined EMIT_BYTE_OP_PUSH_STR_LIT
        rst $20
        ld a,b
        rst $20                   ; the length byte
        ld de,(TOK_NAME)          ; DE, not HL — EMIT_BYTE uses HL
                                    ; internally as the EMIT_PTR pointer,
                                    ; clobbering it; an earlier version kept
                                    ; the source content pointer in HL
                                    ; across the copy loop's own EMIT_BYTE
                                    ; calls, so only the literal's first
                                    ; byte ever made it into the bytecode
                                    ; correctly — caught by a real ZEsarUX
                                    ; run decoding the actual compiled
                                    ; bytes (the sixth real register-
                                    ; clobber-across-an-EMIT_BYTE-call bug
                                    ; found this way across R2-R5; see
                                    ; COMPILE_NUMBER_LITERAL's own use of DE
                                    ; for the exact same reason, already
                                    ; correct since R2 — this routine just
                                    ; didn't follow that existing example)
        or a                      ; A = the length still (EMIT_BYTE preserves A)
        jr z,.lit_no_content
.lit_copy_loop:
        ld a,(de)
        rst $20
        inc de
        djnz .lit_copy_loop
.lit_no_content:
        rst $08
        ret                      ; RC shrink: tail call through the RST (was jp LEX_NEXT_TOKEN)
.ident:
        ; R8.5 Group 6 (string-result functions) -- mirrors COMPILE_
        ; FACTOR.ident's own identical check (see its header for the
        ; full reasoning): BUILTIN_FN_FIND matches by name text alone,
        ; TOK_NAME/TOK_LEN already excludes this TOK_STR_IDENT's own
        ; trailing '$' (LEX_SCAN_IDENT's contract), so a match here is
        ; only a REAL string-function call if the argtype's bit 7 (E)
        ; is SET (result is a string) -- a bit-7-clear match means a
        ; same-named ordinary STRING VARIABLE was typed (e.g. "ABS$"),
        ; which falls through to the plain-string-identifier path below.
        call BUILTIN_FN_FIND
        jr nc,.plain_str_ident
        bit 7,e
        jp nz,COMPILE_FACTOR.fn_call   ; same grammar/emit COMPILE_FACTOR's
                                       ; own numeric-context call uses --
                                       ; OP_CALL_FN's result is always
                                       ; pushed as a plain TAG_INT value
                                       ; either way (a string RESULT is
                                       ; just a STRTAB index, per this
                                       ; VM's own established convention),
                                       ; so no separate string-context
                                       ; emit path is needed
.plain_str_ident:
        ; Dynamic Data Phase 2 -- a string-array NAME used as a value is
        ; a string-array read, "STR_IDENT(expr)". Checked by NAME lookup
        ; (STRARRSYMTAB is a separate lexical namespace from STRSYMTAB),
        ; same precedent as COMPILE_FACTOR.ident's own ARRSYM_LOOKUP
        ; check before its plain-scalar fallback.
        ld hl,(TOK_NAME)
        ld a,(TOK_LEN)
.plen_ok:
        ld b,a
        call STRARRSYM_LOOKUP     ; P6.2b: it returns C = kind | h << 4 (the push/pop of BC is gone: B is kept by SYM_FIND, C carries the h)
        jr nc,.strarr_read
        ld hl,(TOK_NAME)
.len_ok:
        call STRSYM_FIND_OR_CREATE
        ld c,a
        jr c,.wide_str            ; P6.2b: a wide string (B = h)
        ld a,2        ; QUAL shrink: inlined EMIT_BYTE_OP_PUSH_I16
        rst $20
        ld a,c
        rst $20
        xor a
        rst $20                   ; high byte: always 0, indices are small
        rst $08
        ret                      ; RC shrink: tail call through the RST (was jp LEX_NEXT_TOKEN)
.wide_str:
        ld a,OPW_LOAD_S
        call EMIT_WIDE
        rst $08
        ret
.strarr_read:
        ; thin wrapper around the shared COMPILE_ARR_READ_COMMON skeleton
        ; (see its own header) -- C = 1 selects the string opcode.
        ld d,a                    ; P6.2b: the index lo waits in D (the size's high byte is 0 and unused)
        ld a,c
        and $F0
        or 1
        ld c,a                    ; C = 1 + 16 x h
        ld a,d
        jp COMPILE_ARR_READ_COMMON

; COMPILE_STR_IDENT_STMT — entry: TOK_TYPE is TOK_STR_IDENT (the
; statement-starting string identifier, not yet consumed). Same one-
; token lookahead .ident_stmt already uses to disambiguate a numeric
; array assignment from a plain scalar one (Dynamic Data Phase 2,
; mirrored here for string targets): "STR_IDENT(" is always a string-
; array assignment. A separate CALLed routine (not inlined into .str_
; ident_stmt itself) so the two tail-jumps below return to the
; DISPATCHER's own call site, not to whichever of THIS routine's own
; callers happened to be on the stack -- same reasoning COMPILE_ASSIGN_
; CONTINUED's own existence already documents for the numeric case.
COMPILE_STR_IDENT_STMT:
        call STASH_IDENT_AND_PEEK
        cp TOK_LPAREN
        jr z,COMPILE_STRARR_ASSIGN
        jr COMPILE_STR_ASSIGN_CONTINUED

; COMPILE_STR_ASSIGN_CONTINUED — entry: STMT_IDENT_NAME_PTR/LEN describe
; the string-variable assignment target (already consumed by the
; dispatcher's own one-token lookahead, Dynamic Data Phase 2 addition --
; see .str_ident_stmt below); TOK_TYPE is already the token immediately
; after it (typically TOK_ASSIGN). Same split COMPILE_ASSIGN_CONTINUED
; already uses for numeric targets, needed here for the same reason:
; disambiguating a plain string assignment from a string-ARRAY assignment
; needs to see whether '(' follows the name, which only the dispatcher's
; existing lookahead already has in hand.
COMPILE_STR_ASSIGN_CONTINUED:
        call STMT_NAME_LOAD
        call STRSYM_FIND_OR_CREATE
        ld c,a
        ld a,(TOK_TYPE)
        cp TOK_ASSIGN
        jr z,.have_assign
        jp ERR_EXPECTED_ASSIGN
.have_assign:
        rst $08                   ; consume '='
        push bc                   ; C = the target's index, across the
        call COMPILE_STR_EXPR     ; expression (as COMPILE_ASSIGN_CONTINUED)
        pop bc
        inc b
        dec b
        jr nz,.wide_store         ; P6.2b: B = the target's h
        ld a,18        ; QUAL shrink: inlined EMIT_OP_STORE_STR_VAR
        rst $20
        ld a,c
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)
.wide_store:
        ld a,OPW_STORE_S
        jp EMIT_WIDE

; COMPILE_STRARR_ASSIGN — Dynamic Data Phase 2: A$(expr) = str_expr.
; Thin wrapper around the shared COMPILE_ARR_ASSIGN_COMMON skeleton (see
; its own header) -- STRARRSYM_LOOKUP in place of ARRSYM_LOOKUP, flag set
; to select the string value-compiler/opcode. Entry: STMT_IDENT_NAME_
; PTR/LEN describe the array name (already consumed); TOK_TYPE is
; already TOK_LPAREN.
COMPILE_STRARR_ASSIGN:
        call STMT_NAME_LOAD
        call STRARRSYM_LOOKUP
        jr nc,.found
        ld a,42
        jp COMPILE_RAISE_ERROR
.found:
        ld b,a                    ; B = index; DE = count (STRARRSYM_LOOKUP)
        ld a,1
        ld (COMPILE_ARR_ASSIGN_IS_STR),a
        jp COMPILE_ARR_ASSIGN_COMMON

; ===========================================================================
; LABEL TABLE + FORWARD-REFERENCE FIXUPS (R3 addition)
;
; Register discipline for every routine below matches CSYM_FIND_OR_CREATE's
; already-validated pattern exactly (R2's own two real bugs were both
; "a value needed after a call was left in a register instead of memory" —
; treated as a standing rule here, not just a lesson for the routines that
; already broke).
; ===========================================================================

; COMPILE_BRANCH_TARGET — shared by COMPILE_GOTO and COMPILE_IF. Input:
; HL = the branch opcode's placeholder patch address (from
; EMIT_PLACEHOLDER_16); current token must be TOK_IDENT (the label name).
; Resolves immediately if the label is already defined (backward
; reference), otherwise records a fixup for RESOLVE_ALL_FIXUPS to patch
; later (forward reference).
COMPILE_BRANCH_TARGET:
        ex de,hl                 ; DE = the operand slot just emitted
        call TOK_NAME_LOAD
        call LABEL_REF           ; defined: patched now; else threaded on the chain
        rst $08          ; consume the label identifier
        ret                      ; RC shrink: tail call through the RST (was jp LEX_NEXT_TOKEN)

; ===========================================================================
; PLATFORM INTEGRATION (R7 addition) — graphics/system command family.
; Each compiles "KEYWORD <expr>[,<expr>]" into: <expr bytecode>... then one
; native-call opcode, exactly the "parse N numeric args, emit one native-
; call opcode" shape docs/STATEMENT_COMPILER_SPIKE.md's own sizing
; already assumed for this family. No new expression grammar needed —
; COMPILE_EXPR (already real since R2) handles every argument.
; ===========================================================================

; COMPILE_CLS — CLS (no arguments)
    IFNDEF V2_PRODUCTION          ; RC: production places it in the low-ROM padding (rom/v2_lowrom_fill.asm)
COMPILE_CLS:
        rst $08                 ; consume CLS
        ld a,23        ; QUAL shrink: inlined EMIT_OP_CLS (tail)
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)
    ENDIF

; COMPILE_BORDER / COMPILE_INK / COMPILE_PAPER — KEYWORD <expr>, one
; numeric argument, identical shape, differing only in which opcode gets
; emitted — same "shared body, thin per-keyword stub" precedent
; BASIC_STMT_INK/PAPER's own V1 implementation already established
; (basic.asm), applied here to the V2 compiler instead.
; ===========================================================================
; R10-class consolidation, pulled forward once the real ROM budget went
; negative (see this milestone's own reconciliation-phase commits):
; COMPILE_1ARG_STMT is the shared body every "consume keyword, compile
; one expression, emit one opcode" statement compiler already had
; independently (found via this milestone's own deep consolidation
; audit). HL = the target EMIT_OP_<X> routine's address; tail-jumps
; into it via `jp (hl)` once the argument is compiled, so that
; routine's own `ret` returns straight to COMPILE_1ARG_STMT's caller.
; ===========================================================================
COMPILE_1ARG_STMT:
        push af                  ; QUAL shrink: A = the opcode (was HL = its emit stub)
        rst $08
        call COMPILE_EXPR
        pop af
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)

; COMPILE_FLASH/BRIGHT/OVER/INVERSE — same 1-arg shape as COMPILE_INK/
; PAPER above (R10.7 attribute setters, R10.25 class B).
; COMPILE_TAB — TAB <expr>, one numeric argument (R10.7).
; COMPILE_AT — AT <expr>,<expr>, same 2-arg comma shape as COMPILE_PLOT.
COMPILE_AT:
        rst $08                 ; consume AT
        call COMPILE_EXPR       ; row -> VM operand stack
        call COMPILE_EXPECT_COMMA_EXPR  ; col -> VM operand stack
        ld a,60        ; QUAL shrink: inlined EMIT_OP_AT (tail)
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)

; P3.3: MODE <n> (one argument) and PALETTE <c>,<r>,<g>,<b> (four, the 2-argument ULAplus form is a syntax error 22 at its missing comma).
COMPILE_PALETTE:
        rst $08                 ; consume PALETTE
        call COMPILE_EXPR       ; entry
        call COMPILE_EXPECT_COMMA_EXPR
        call COMPILE_EXPECT_COMMA_EXPR
        call COMPILE_EXPECT_COMMA_EXPR
        ld a,OPC_PALETTE
        rst $20
        ret

; P3.5 (docs/parts/P3.5.md): CIRCLE x,y,r  FILL x,y  BLOCK/FRAME/INVERT x0,y0,x1,y1  CPLOT x,y  COPY x0,y0,x1,y1 TO tx,ty. A missing comma is error 28, as Leap's package statements gave it.
; COMPILE_ARGS: B = the number of expressions, comma separated; the keyword (or TO) is already consumed. Returns with the token after the last one, or at once when an error is pending.
COMPILE_ARGS:
        push bc
        push de
        call COMPILE_EXPR
        pop de
        pop bc
        call CHK_ERR
        dec b
        ret z
        call EXPECT
        DB TOK_COMMA, 28|$80
        jr COMPILE_ARGS
; D = the opcode, B = the number of arguments: the whole statement.
COMPILE_NARG:
        rst $08                 ; consume the keyword
.in:
        push de
        call COMPILE_ARGS
        pop de
        call CHK_ERR
        ld a,d
        rst $20
        ret
; P6.5 e: BORDER INK PAPER FLASH BRIGHT OVER INVERSE TAB MODE CIRCLE FILL CPLOT BLOCK FRAME INVERT have no routine of their own: their STMT_TABLE words hold ($80 + argument count) << 8 | opcode, and the dispatch sends them to COMPILE_NARG.
COMPILE_COPY:
        rst $08                 ; consume COPY
        call IS_STR_START       ; COPY "a" TO "b": the file copy, P8.1
        jr nz,.box
.file:  call COMPILE_STR_EXPR
        call CHK_ERR
        call EXPECT
        DB TOK_KW_TO, 24|$80
        call COMPILE_STR_EXPR
        call CHK_ERR
        ld a,OPC_COPY_FILE
        rst $20
        ret
.box:   ld b,4
        call COMPILE_ARGS
        call CHK_ERR
        call EXPECT
        DB TOK_KW_TO, 24|$80   ; expected TO (LINE's code)
        ld b,2
        call COMPILE_ARGS
        call CHK_ERR
        ld a,(TOK_TYPE)
        cp TOK_COMMA            ; a 7th value: the picture the box is taken from (night fix H)
        jr z,.pic
        ld a,OPC_COPY_BOX
.emit:  rst $20
        ret
.pic:   rst $08                 ; consume ','
        call COMPILE_EXPR
        call CHK_ERR
        ld a,OPC_COPY_PIC
        jr .emit
OPC_COPY_PIC    EQU 127         ; outside the registry's table, as 120-126 (rom/ln_when.asm)

; P8.1: FILES ["volume"]: the opcode takes one string; a bare FILES pushes "" (OPC 17 = push string literal, length 0). DELETE s$.
COMPILE_FILES:
        rst $08                 ; consume FILES
        call IS_STR_START
        jr z,.arg
        ld a,17
        rst $20
        xor a
        rst $20
        jr .emit
.arg:   call COMPILE_STR_EXPR
        call CHK_ERR
.emit:  ld a,OPC_FILES
        rst $20
        ret
COMPILE_DELETE:
        rst $08                 ; consume DELETE
        call COMPILE_STR_EXPR
        call CHK_ERR
        ld a,OPC_DELETE
        rst $20
        ret

; P8.2: SAVE s$ PICTURE and LOAD s$ PICTURE (the opcodes are outside the registry's table: VM_OP_EXT_W). A word without PICTURE is compile error 24.
OPC_PICSAVE     EQU 120
OPC_PICLOAD     EQU 121
; P8.3: FPRINT h, a$ (the handle, a comma, the string; no comma is error 28).
COMPILE_FPRINT:
        rst $08                 ; consume FPRINT
        call COMPILE_EXPR
        call CHK_ERR
        call EXPECT
        DB TOK_COMMA,28|$80
        call COMPILE_STR_EXPR
        call CHK_ERR
        ld a,OPC_FPRINT
        rst $20
        ret
COMPILE_SAVE:
        rst $08                 ; consume SAVE
        call COMPILE_STR_EXPR
        call CHK_ERR
        call EXPECT
        DB 78,24|$80            ; PICTURE
        ld a,OPC_PICSAVE
        rst $20
        ret
COMPILE_LOAD:
        rst $08                 ; consume LOAD
        call COMPILE_STR_EXPR
        call CHK_ERR
        call EXPECT
        DB 78,24|$80
        ld a,OPC_PICLOAD
        rst $20
        ret

; P12.4: PLAY a$ [, b$ [, c$]] -> [OPC_PLAY][n] with the n strings on the stack. A fourth is refused by the statement's end.
OPC_PLAY        EQU 126
COMPILE_PLAY:
        ld b,0
.arg:   rst $08                 ; consume PLAY, or the comma
        push bc
        call COMPILE_STR_EXPR
        pop bc
        call CHK_ERR
        inc b
        ld a,b
        cp 3
        jr z,.emit
        ld a,(TOK_TYPE)
        cp TOK_COMMA
        jr z,.arg
.emit:  ld a,OPC_PLAY
        rst $20
        ld a,b
        rst $20
        ret

; P7.1: FLIP, no arguments.
COMPILE_FLIP:
        rst $08                 ; consume FLIP
        ld a,OPC_FLIP
        rst $20
        ret

; P7.2: SPRITE n,x,y,s[,f]. The opcode always takes five values: f left out is pushed as 0.
COMPILE_SPRITE:
        rst $08                 ; consume SPRITE
        ld b,4
        call COMPILE_ARGS
        call CHK_ERR
        call COMPILE_OPT_ARG
        call CHK_ERR
        ld a,OPC_SPRITE
        rst $20
        ret
; ", expr" if it is there, else a literal 0 (SPRITE's f, MOVE s(,)'s n).
COMPILE_OPT_ARG:
        ld a,(TOK_TYPE)
        cp TOK_COMMA
        jr z,.given
        ld de,0
        jp COMPILE_INT_LITERAL
.given:
        rst $08
        jp COMPILE_EXPR

; P12.8b: MOVE n,x,y (three values, as ever) or MOVE s(,) [, n]: rows of a two-dimension number array drive sprites ([125][$80]).
COMPILE_MOVE:
        rst $08                 ; consume MOVE
        call ARR_MARK
        jr c,.three
        ld a,b
        cp SYM_K_ARR
        jr nz,.three            ; a function's name (MOVE FRAMES(),x,y) or a string array: an expression
        ld a,c
        dec a
        ld a,41
        jp nz,COMPILE_RAISE_ERROR   ; exactly one comma
        call ARG_ARRAY          ; pushes the reference
        call CHK_ERR
        xor a
        ld (STR_ARG),a          ; ARG_ARRAY leaves it set: a later CALL or FN would take its first number for an array
        call COMPILE_OPT_ARG    ; n
        call CHK_ERR
        ld a,$80
        call EMIT_STR_OP        ; OPC_SFRAME (A kept)
        rst $20                 ; its sub-code
        ret
.three:
        ld b,3
        ld d,OPC_MOVE
        jp COMPILE_NARG.in

; COMPILE_CLEAR — CLEAR, no arguments (R10.7).
    IFNDEF V2_PRODUCTION          ; RC: production places it in the low-ROM padding (rom/v2_lowrom_fill.asm)
COMPILE_CLEAR:
        rst $08                 ; consume CLEAR
        ld a,62        ; QUAL shrink: inlined EMIT_OP_CLEAR (tail)
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)
    ENDIF

; COMPILE_EXPECT_COMMA_EXPR — expects the current token to be ',',
; consumes it, then compiles the following expression (tail-calls
; COMPILE_EXPR, so its own `ret` returns straight to THIS routine's
; caller). Shared by every 2-arg comma-separated statement compiler.
COMPILE_EXPECT_COMMA_EXPR:
        call EXPECT
        DB TOK_COMMA, 22|$80
        jp COMPILE_EXPR

; STUDY (shrink): <KEYWORD> <expr>,<expr>.  HL = the emit routine for the opcode (as COMPILE_1ARG_STMT).
COMPILE_2ARG_STMT:
        push af                 ; QUAL shrink: A = the opcode (was HL = its emit stub)
        rst $08                 ; consume the keyword
        call COMPILE_EXPR       ; first argument
        call COMPILE_EXPECT_COMMA_EXPR  ; second argument
        pop bc                  ; B = the opcode
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        ld a,b
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)

; COMPILE_PLOT — PLOT <expr>,<expr>  (x, then y — matches V1's own
; BASIC_STMT_PLOT reading order; OP_PLOT's own header note explains why
; it pops y before x)
COMPILE_PLOT:
        ld a,27        ; QUAL shrink: the opcode of EMIT_OP_PLOT
        jr COMPILE_2ARG_STMT

; R8.5 Group 5's own resident MODE/ULAPLUS/PALETTE removed (product
; decision, following the same principle that moved SPRITE off resident
; ROM): specialized/optional hardware facilities don't need to consume
; permanent ROM. MODE/ULAPLUS/PALETTE are now a loadable R7.5-style
; extension package (rom/ext_mode_module.asm) using the exact same
; EXT2_REGISTER/OP_CALL_EXT mechanism the sprite module already
; established -- see that module's own header for the architecture.

; ===========================================================================
; R7 PHASE 2 — the real remainder of this ROM's own graphics/system
; statement set (checked against include/checker_keywords.inc, not
; against ARCHITECTURE_B_IMPLEMENTATION_PLAN.md's own original R7
; planning text, which named CIRCLE/FILL/DRAW/OUT/RANDOMIZE — CIRCLE and
; FILL were removed from this ROM 2026-09-19 for ROM budget, DRAW/OUT
; never existed here, and the real keyword is RANDOMISE). Same shape as
; Phase 1's CLS/BORDER/INK/PAPER/PLOT throughout: parse N args via the
; already-real COMPILE_EXPR, emit one native-call opcode.
; ===========================================================================

; COMPILE_LINE — LINE <x0>,<y0> TO <x1>,<y1>  (matches V1's own
; BASIC_STMT_LINE/BASIC_PARSE_LINE_ARGS argument order and "TO" keyword)
COMPILE_LINE:
        rst $08                 ; consume LINE
        call COMPILE_EXPR       ; x0
        call EXPECT
        DB TOK_COMMA, 23|$80   ; expected ',' after LINE's x0 | consume ','
        call COMPILE_EXPR       ; y0
        call EXPECT
        DB TOK_KW_TO, 24|$80   ; expected TO in LINE | consume TO
        call COMPILE_EXPR       ; x1
        call EXPECT
        DB TOK_COMMA, 25|$80   ; expected ',' after LINE's x1 | consume ','
        call COMPILE_EXPR       ; y1
        ld a,28        ; QUAL shrink: inlined EMIT_OP_LINE (tail)
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)

; STUDY: OUT <port>,<value>.  The port is the FULL 16-bit address (BC), not just the low byte.
COMPILE_OUT:
        ld a,67        ; QUAL shrink: the opcode of EMIT_OP_OUT
        jr COMPILE_2ARG_STMT

; COMPILE_BEEP — BEEP <duration>,<pitch>  (matches V1's own
; BASIC_STMT_BEEP argument order). "Expected comma" now reports code
; 22 (COMPILE_EXPECT_COMMA_EXPR's own code) rather than its own former
; 26 -- both were always "expected comma between a statement's two
; args", the same real condition either way; unifying it is what lets
; this reuse the shared helper.
COMPILE_BEEP:
        ld a,29        ; QUAL shrink: the opcode of EMIT_OP_BEEP
        jr COMPILE_2ARG_STMT

; COMPILE_SOUND — SOUND <register>,<data>  (matches V1's own
; BASIC_STMT_SOUND argument order)
; P10.1: SOUND chip,register,data: a comma after the second argument starts a third and the opcode is 122 (outside the registry's table: VM_OP_EXT_W); two arguments compile as before (opcode 30).
COMPILE_SOUND:
        rst $08                 ; consume SOUND
        call COMPILE_EXPR
        call COMPILE_EXPECT_COMMA_EXPR
        call CHK_ERR
        ld b,30
        ld a,(TOK_TYPE)
        cp TOK_COMMA
        jr nz,.emit
        call COMPILE_EXPECT_COMMA_EXPR
        call CHK_ERR
        ld b,122
.emit:
        ld a,b
        rst $20
        ret

; COMPILE_POKE — POKE <address>,<value>  (matches V1's own
; BASIC_STMT_POKE argument order)
COMPILE_POKE:
        ld a,31        ; QUAL shrink: the opcode of EMIT_OP_POKE
        jr COMPILE_2ARG_STMT

; COMPILE_PAUSE — PAUSE <n>  (one argument, same shape as BORDER/INK/
; PAPER above)
    IFNDEF V2_PRODUCTION          ; RC: production places it in the low-ROM padding (rom/v2_lowrom_fill.asm)
COMPILE_PAUSE:
        ld a,32        ; QUAL shrink: the opcode of EMIT_OP_PAUSE
        jp COMPILE_1ARG_STMT
    ENDIF

; COMPILE_RANDOMISE — RANDOMISE <n>
COMPILE_RANDOMISE:
        ld a,33        ; QUAL shrink: the opcode of EMIT_OP_RANDOMISE
        jp COMPILE_1ARG_STMT

; ===========================================================================
; R8.5 -- PRINT/LPRINT <string-expr | numeric-expr>. ONE argument,
; auto-detected by peeking the first token exactly the way COMPILE_IF
; already does for its own condition -- matching basic/basic.asm's own
; real BASIC_EVAL_PRINT_ARG grammar (no comma/semicolon item list, no
; ";"-suppressed newline: this dialect's PRINT never had either).
; ===========================================================================
COMPILE_PRINT:
        rst $08                 ; consume PRINT
.item:
        ld a,(TOK_TYPE)
        or a
        jr z,.nl                ; end of source
        cp TOK_COLON
        jr z,.nl                ; end of statement / line
        cp TOK_KW_ENDP
        jr z,.nl
        cp TOK_KW_ELSEIF
        jr z,.nl
        sub TOK_KW_ELSE
        cp 2
        jr c,.nl                ; ELSE / ENDIF
        call IS_STR_START
        jr z,.str_arg
        call COMPILE_EXPR
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        ld a,35        ; QUAL shrink: inlined EMIT_OP_PRINT_NUM
        rst $20
        jr .sep
.str_arg:
        call COMPILE_STR_EXPR
        call COMPILE_STR_REL_TAIL   ; RC (L-STR): PRINT a$ = b$ prints the comparison (1/0)
        ld a,35                     ; PRINT_NUM
        jr nc,.str_emit
        ld a,36        ; QUAL shrink: inlined EMIT_OP_PRINT_STR
.str_emit:
        rst $20
.sep:
        ld a,(TOK_TYPE)
        cp TOK_COMMA
        jr z,.comma
        cp TOK_SEMI
        jr nz,.nl               ; no separator: the item ends the line
        rst $08
        jr .after_sep
.comma:
        rst $08
        ld a,69        ; QUAL shrink: inlined EMIT_OP_PRINT_COMMA
        rst $20
.after_sep:
        ld a,(TOK_TYPE)         ; a trailing separator ends the statement WITHOUT a newline
        or a
        ret z
        cp TOK_COLON
        ret z
        cp TOK_KW_ENDP
        ret z
        cp TOK_KW_ELSEIF
        ret z
        sub TOK_KW_ELSE
        cp 2
        ret c
        jr .item
.nl:
        ld a,68        ; QUAL shrink: inlined EMIT_OP_NL (tail)
        rst $20
        ret                      ; RC shrink: tail call through the RST (was jp EMIT_BYTE)

; COMPILE_LPRINT -- P2.1: the printer package is gone; LPRINT stays a keyword (until P2.3) that is a compile error 32.
COMPILE_LPRINT:
        ; P2.1: no printer package (the registry is gone): LPRINT is a compile error 32, exactly as
        ; before when no package was loaded. The word stays a keyword until P2.3 (PLAN 6).
        rst $08                 ; consume LPRINT
        ld a,32
        jp COMPILE_RAISE_ERROR

; COMPILE_GOTO — GOTO <label>
COMPILE_GOTO:
        rst $08                 ; consume GOTO
        ld a,6        ; QUAL shrink: inlined EMIT_OP_JMP
        rst $20
        call EMIT_PLACEHOLDER_24   ; HL = patch address
        call EXPECT
        DB TOK_IDENT, 12   ; expected a label name after GOTO
        jp COMPILE_BRANCH_TARGET

; COMPILE_IF — IF <expr> THEN GOTO <label>  (block IF/ENDIF is out of R3's
; scope, per the implementation plan's own staging)
; IF cond THEN GOTO label compiles as:
;   <cond>
;   JMPZ  <skip>          ; false -> skip over the GOTO entirely
;   JMP   <label>         ; true  -> take the branch
;   <skip>:               ; false fell through to here
; An earlier version emitted only the JMPZ, with the label's OWN resolved
; offset as its operand — backwards: JMPZ branches when the popped value
; IS zero, so that compiled "jump to label when the condition is FALSE",
; the opposite of "IF...THEN GOTO"'s meaning. Caught by decoding the real
; compiled bytecode after a real ZEsarUX run (VM_ERROR_CODE=1, illegal
; opcode, from branching to a nonsense address once the loop's inverted
; exit condition ran long enough) — not by inspection.
; COMPILE_IF's condition may be numeric (COMPILE_EXPR, unchanged) or a
; string comparison (R5 addition) — detected by peeking whether the
; condition's first token is a string-shaped factor (STRING or STR_IDENT);
; BASIC expressions are always either all-numeric or all-string, never
; mixed, so this one-token peek is sufficient and unambiguous.
; COMPILE_IF_COND -- P6.5: IF and ELSEIF. Consumes the word, the condition and THEN, emits the JMPZ (or a fused compare) and its placeholder
; (IF_SKIP_PATCH_TMP / IF_SKIP_BANK = the slot). Out: carry = error 8 raised (no THEN). TOK_TYPE is the token after THEN.
COMPILE_IF_COND:
        rst $08                 ; consume IF / ELSEIF
    IFDEF V2_PRODUCTION
        ld hl,(EMIT_PTR)
        push hl                 ; 5.12: the condition's start (a compile error returns, so it pops)
    ENDIF
        call COMPILE_EXPR       ; RC (L-STR): string relations are ordinary factors now
    IFDEF V2_PRODUCTION
        pop hl
        call COMPILE_FUSE_CMP   ; 5.4 (EXROM): A = 12 (JMPZ) or a CMP_JMPZ's mask (5.12: HL = the start)
    ELSE
        ld a,12        ; QUAL shrink: inlined EMIT_OP_JMPZ
    ENDIF
        rst $20
        call EMIT_PLACEHOLDER_24   ; HL = patch address for the "skip" target
        ld (IF_SKIP_PATCH_TMP),hl
        ld (IF_SKIP_BANK),a
        ld a,(TOK_TYPE)
        cp TOK_KW_THEN
        jr z,.have_then
        ld a,8                   ; expected THEN
        call COMPILE_RAISE_ERROR
        scf
        ret
.have_then:
        rst $08                 ; consume THEN
        or a                    ; NC
        ret

COMPILE_IF:
        call COMPILE_IF_COND
        ret c
        ld a,(TOK_TYPE)
        cp TOK_KW_GOTO
        jr z,.have_goto
        ld hl,(IF_SKIP_PATCH_TMP)   ; P6.5: a block IF: its JMPZ slot is the first of the IF's open slots
        ld a,(IF_SKIP_BANK)
        ld b,$40
        call IF_OPEN
        ld a,(TOK_TYPE)
        cp TOK_COLON
        jr z,.block
        cp TOK_KW_ELSEIF        ; IF c THEN ELSEIF d THEN ...: an empty THEN-body and a block IF (P6.5, as before OD21-a)
        jr nz,.oneline
.block:
        call ONELINE_TOP        ; a block IF straight inside a one-line IF's body: error 9 (design point 6; review finding 2)
        jr nz,COMPILE_IF_BLOCK  ; a line end or ':' straight after THEN: a block IF (R8.5 Group 3, see COMPILE_IF_BLOCK's header)
        ld a,9
        jp COMPILE_RAISE_ERROR
.oneline:
        ; OD21-a: anything else after THEN is a one-line IF: its body runs to the line end (or to an ELSE / ELSEIF / ENDIF on the line). The frame (kind $20) tells
        ; .after_stmt to end the statement list at the line end; COMPILE_IF_BLOCK then closes the IF's slots there as ENDIF does.
        call CSTK_OPEN           ; carry = no room (error 62)
        ret c
        ld de,CSTK_FRAME_LEN-1
        add hl,de
        ld (hl),$20
        call COMPILE_IF_BLOCK
        ld a,(COMPILE_ERROR_CODE)
        or a
        ret nz
        call CSTK_TOP
        call CSTK_KIND
        cp $20
        jp nz,ERR_OPEN_FRAME     ; a FOR or REPEAT opened in the body and never closed
        jp CSTK_CLOSE
.have_goto:
        rst $08                 ; consume GOTO
        call EXPECT
        DB TOK_IDENT, 12
    IFDEF V2_PRODUCTION
        call COMPILE_FUSE_GOTO  ; 5.4 (EXROM): NC = the CMP_JMPZ now jumps to the label, HL = its operand
        jp nc,COMPILE_BRANCH_TARGET   ; (no JMP, nothing to skip)
    ENDIF
        ld a,6        ; QUAL shrink: inlined EMIT_OP_JMP
        rst $20
        call EMIT_PLACEHOLDER_24   ; HL = patch address for the real target
        call COMPILE_BRANCH_TARGET ; resolves/fixups; also consumes the
                                     ; label identifier token
        ; patch the "skip" target to land HERE — right after the JMP —
        ; so a false condition falls through past the GOTO instead of
        ; taking it.
        call COMPILE_HERE         ; HL = the current position
        ex de,hl                  ; DE = the address
        ld c,a                    ; C = its bank
        ld hl,(IF_SKIP_PATCH_TMP)
        ld a,(IF_SKIP_BANK)
        jp PATCH24

; ===========================================================================
; COMPILE_IF_BLOCK — R8.5 Group 3, P6.5. Entry: THEN has already been consumed and the IF's JMPZ slot is IF_HEAD (COMPILE_IF's IF_OPEN);
; TOK_TYPE is the first token of the THEN-body.
;
;   IF <cond> THEN <body> [ELSEIF <cond> THEN <body>]... [ELSE <body>] ENDIF
;
; Reuses COMPILE_STATEMENT_LIST recursively for each body (as COMPILE_PROC does for a PROC body); it stops on ELSE / ELSEIF / ENDIF.
; P6.5: no slot is kept on the Z80 stack. The open slots (a cond's JMPZ, an else-skip jump) form a chain through the placeholders themselves
; (IF_OPEN / IF_CLOSE): IF_HEAD is the innermost, each slot holds the one before it, and the first slot of an IF is marked. ENDIF closes slots until it has
; closed a marked one. A level costs 4 B of Z80 stack (the two returns), so error 60 comes at about 318 levels (was 159); an ELSEIF arm adds no level.
; ELSEIF c THEN ... gives the bytecode of ELSE IF c THEN ... ENDIF ENDIF (the else-skip jump, then the cond's JMPZ). Exception: ELSEIF c THEN GOTO l makes
; GOTO l the first statement of the arm and needs ENDIF (ELSE IF c THEN GOTO l is a one-line IF with none).
; ===========================================================================
COMPILE_IF_BLOCK:
.arm:
        call COMPILE_STATEMENT_LIST   ; compiles the THEN-body
        ld a,(COMPILE_ERROR_CODE)
        or a
        ret nz
        ld a,(TOK_TYPE)
        cp TOK_KW_ENDIF
        jr z,.endif
        cp TOK_KW_ELSEIF
        jr z,.elseif
        cp TOK_KW_ELSE
        jr nz,.bad              ; (a body that ended at something else)
        call IF_ELSE_SKIP       ; the THEN-body's false branch is the ELSE-body's start
        rst $08                 ; consume ELSE
        call COMPILE_STATEMENT_LIST     ; compiles the ELSE-body
        ld a,(COMPILE_ERROR_CODE)
        or a
        ret nz
        ld a,(TOK_TYPE)
        cp TOK_KW_ENDIF
        jr z,.endif
.bad:
        ld a,(TOK_TYPE)         ; OD21-a: a one-line IF's body ends at the line end (a TOK_COLON .after_stmt left unconsumed) or at EOF: it closes as ENDIF does, consuming nothing
        cp TOK_COLON
        jr z,.line
        or a
        jr z,.line
        call ONELINE_PAST       ; a body that ended at the first token of a later line
        jr nc,.e9
.line:
        call CSTK_TOP
        jr z,.e9
        call CSTK_KIND
        cp $20
        jr nz,.e9
.lclose:
        call IF_CLOSE
        jr z,.lclose
        ret
.e9:
        ld a,9                   ; expected ELSE, ELSEIF or ENDIF (ENDIF after ELSE)
        ld (COMPILE_ERROR_CODE),a
        ret
.elseif:
        call IF_ELSE_SKIP
        call COMPILE_IF_COND
        ret c
        ld hl,(IF_SKIP_PATCH_TMP)
        ld a,(IF_SKIP_BANK)
        ld b,0
        call IF_OPEN
        jr .arm
.endif:
        call IF_CLOSE           ; every open slot of this IF, the last one the marked first slot
        jr z,.endif
        rst $08          ; consume ENDIF
        ret                      ; RC shrink: tail call through the RST (was jp LEX_NEXT_TOKEN)

; IF_ELSE_SKIP -- P6.5: ELSE and ELSEIF: emits the else-skip jump, closes the open cond slot after it, and the new slot takes the closed one's place (and mark).
IF_ELSE_SKIP:
        ld a,47        ; QUAL shrink: inlined EMIT_OP_JMP_ELSE
        rst $20
        call EMIT_PLACEHOLDER_24        ; HL = the else-skip slot, A = its bank
        push hl
        push af
        call IF_CLOSE                   ; B = the mark of the slot it closed
        pop af
        pop hl
        jr IF_OPEN

; IF_OPEN -- P6.5: the open slot HL (bank A) joins the IF slots: it is written with the link to the open slot before it (IF_HEAD), plus the mark B ($40 for the
; first slot of an IF, else 0) in the link's high byte, and becomes IF_HEAD. Destroys AF, BC, DE.
IF_OPEN:
        ld de,(IF_HEAD)
        ld (IF_HEAD),hl
        ld c,a
        ld a,d
        or b
        ld d,a                  ; the mark
        ld a,(IF_HEAD+2)
        ld b,a                  ; the link's bank
        ld a,c
        ld (IF_HEAD+2),a
        ld c,b
        ld b,a
        ld a,(COMPILE_ERROR_CODE)
        or a
        ld a,b
        ret nz                  ; Rev fix: an error is set (EMIT_BYTE refused the placeholder, error 55): the slot is not real, write no link
        jp PATCH24

; IF_CLOSE -- P6.5: the slot IF_HEAD names takes the current position as its target; IF_HEAD becomes the slot's link. Out: Z = it was not the first slot of its IF,
; B = its mark ($40 or 0). The slot may be in another code bank (slot 4 is mapped there and back). Destroys AF, C, DE, HL.
IF_CLOSE:
        ld hl,(IF_HEAD)
        ld a,(IF_HEAD+2)
        ld b,a
        call CMAP_B
        ld e,(hl)
        inc hl
        ld d,(hl)
        inc hl
        ld c,(hl)               ; the link
        dec hl
        dec hl
        ld a,d
        and $BF
        ld (IF_HEAD+1),a
        ld a,e
        ld (IF_HEAD),a
        ld a,c
        ld (IF_HEAD+2),a
        ld a,d
        and $40
        push af                 ; the mark (Z = none)
        push hl
        call COMPILE_HERE
        ex de,hl
        ld c,a
        pop hl
        ld a,b
        call PATCH24
        pop af
        ld b,a
        ret

; ===========================================================================
; LOOP STATEMENT COMPILERS (R3 addition: FOR/NEXT)
;
; Post-R9 nested-FOR/NEXT correction (docs/V2_SEMANTIC_CAPABILITY_AUDIT.md
; S9): real nesting up to FOR_NEST_MAX deep, via the FOR_STACK frame table
; declared above. Each open loop's own body-offset/var-index/EXITFOR state
; is pushed on COMPILE_FOR and popped on its matching COMPILE_NEXT, so an
; inner loop's own compilation can never corrupt an outer loop's state —
; the single-scratch-cell design this replaced silently compiled wrong
; bytecode for any ordinarily-nested FOR (was a KNOWN, DOCUMENTED
; limitation, not a silent gap, before this milestone).
; ===========================================================================

; COMPILE_FOR — FOR <ident> = <expr> TO <expr>  (explicit STEP optional,
; defaults to a literal 1)
COMPILE_FOR:
        call CSTK_OPEN           ; R10.7 P2: loop frames live on the memory-limited compile stack (no FOR_NEST_MAX); P12.1: the opening is shared with REPEAT; carry = no room
        ret c
        rst $08                 ; consume FOR
        call EXPECT
        DB TOK_IDENT, 10   ; expected a loop variable
        call TOK_NAME_LOAD
        call CSYM_FIND_OR_CREATE
        ld (FOR_LOOP_VAR_INDEX),a
        ld hl,(FOR_FRAME_ADDR_TMP)
        ld (hl),a                  ; frame+0 = var_index (the id's lo)
        ld de,CSTK_FRAME_LEN-1
        add hl,de
        ld (hl),b                  ; frame+9 = the id's h (P6.2b; 0 for a one-byte id)
        rst $08                 ; consume the identifier
        ld a,(TOK_TYPE)
        cp TOK_ASSIGN
        jr z,.have_assign
        jp ERR_EXPECTED_ASSIGN
.have_assign:
        rst $08                 ; consume '='
        call COMPILE_EXPR       ; initial value -> VM operand stack
        call EXPECT
        DB TOK_KW_TO, 11|$80   ; expected TO | consume TO
        call COMPILE_EXPR       ; limit value -> VM operand stack
        ld a,(TOK_TYPE)
        cp TOK_KW_STEP
        jr z,.have_step
        ld a,1        ; QUAL shrink: inlined EMIT_BYTE_OP_PUSH_I8
        rst $20
        ld a,1                       ; compile a literal step of 1, same
        rst $20                       ; as OP_FOR_INIT/OP_FOR_NEXT always
        jr .emit_init                  ; expect a real step operand now
.have_step:
        rst $08                 ; consume STEP
        call COMPILE_EXPR       ; step value -> VM operand stack
.emit_init:
        ld hl,(FOR_FRAME_ADDR_TMP)
        ld de,CSTK_FRAME_LEN-1
        add hl,de
        ld b,(hl)                ; P6.2b: the loop variable's h
        ld a,(FOR_LOOP_VAR_INDEX)
        ld c,a
        inc b
        dec b
        ld a,13        ; QUAL shrink: inlined EMIT_OP_FOR_INIT
        jr z,.fi_narrow
        ld a,OPW_FOR_INIT        ; [113][lo][h][skip:3]
        call EMIT_WIDE
        jr .fi_skip
.fi_narrow:
        rst $20
        ld a,c
        rst $20
.fi_skip:
        call EMIT_PLACEHOLDER_24 ; QUAL (Q-07): skip-the-body target, the first node of this
        ex de,hl                 ; loop's EXIT chain (frame+4..+6), so NEXT patches it with the
        ld hl,(FOR_FRAME_ADDR_TMP) ; FOR_POP address like an EXIT FOR
        inc hl
        inc hl
        inc hl
        inc hl
        ld (hl),e
        inc hl
        ld (hl),d
        inc hl
        ld (hl),a                ; (the chain head: this slot; a high byte of 0 ends the chain)
        jp CSTK_SET_TOP          ; P12.1: the loop body's start is the frame's top

; ---------------------------------------------------------------------------
; P12.1: the compile-stack frames of REPEAT, PROC and FOR share the 10-byte layout; frame+9 is the KIND: FOR 0-15 (the id's h), a one-line IF $20 (OD21-a, later),
; PROC barrier $40, REPEAT $80 + the name's h. frame+0 is the id's lo (FOR, REPEAT).
; ---------------------------------------------------------------------------
; CSTK_OPEN -- opens a frame (CSTK_PUSH): no exit recorded (frame+4..6 = 0), the line of its opener at frame+7. Out: carry = no room (error 62); else HL = FOR_FRAME_ADDR_TMP = the frame. Destroys AF, DE.
CSTK_OPEN:
        call CSTK_PUSH           ; carry = no room
        ret c
        ld (FOR_FRAME_ADDR_TMP),hl
        inc hl
        inc hl
        inc hl
        inc hl                   ; HL -> frame+4 (exit-chain head, P6.3: [lo][hi][bank])
        xor a
        ld (hl),a
        inc hl
        ld (hl),a
        inc hl
        ld (hl),a                ; no EXIT recorded yet
        inc hl
        ld de,(LEX_LINE)         ; STUDY: the line of this opener (frame+7), for a missing NEXT / END REPEAT / ENDP
        res 7,d
        ld (hl),e
        inc hl
        ld (hl),d
        ld hl,(FOR_FRAME_ADDR_TMP)
        ret

; CSTK_SET_TOP -- the current code position is the top of the frame FOR_FRAME_ADDR_TMP (frame+1..3), and the cells FOR_LOOP_TOP_OFFSET / FOR_TOP_BANK. Destroys AF, DE, HL.
CSTK_SET_TOP:
        call COMPILE_HERE        ; HL = loop body's start
        ld (FOR_LOOP_TOP_OFFSET),hl
        ld (FOR_TOP_BANK),a
        ex de,hl                  ; DE = the top address
        ld hl,(FOR_FRAME_ADDR_TMP)
        inc hl                     ; -> frame+1 (top lo)
        ld (hl),e
        inc hl
        ld (hl),d                  ; frame+1,+2 = the top address
        inc hl
        ld (hl),a                  ; frame+3 = its bank
        ret

; CSTK_KIND -- A = the kind of the frame HL (frame+9). Keeps HL; destroys DE and the flags.
CSTK_KIND:
        push hl
        ld de,CSTK_FRAME_LEN-1
        add hl,de
        ld a,(hl)
        pop hl
        ret

; CSTK_OUT -- HL = the next frame outward. Z = it is past the outermost one (no frame). Destroys DE.
CSTK_OUT:
        ld de,CSTK_FRAME_LEN
        add hl,de
        push hl
        ld de,V2_SOURCE_END
        or a
        sbc hl,de
        pop hl
        ret

; CSTK_CLOSE -- pops the innermost frame, then CSTK_RESTORE. Destroys AF, DE, HL.
CSTK_CLOSE:
        ld hl,(CSTK_SP)
        ld de,CSTK_FRAME_LEN
        add hl,de
        ld (CSTK_SP),hl
        jp CSTK_RESTORE

; ERR_OPEN_FRAME -- HL = a frame that was never closed: error 65 at its opener's line (frame+7).
ERR_OPEN_FRAME:
        ld de,7
        add hl,de
        ld e,(hl)
        inc hl
        ld d,(hl)
        ld (LEX_LINE),de
        ld a,65
        jp COMPILE_RAISE_ERROR

; LOOP_NAME -- the loop name after REPEAT, END REPEAT, EXIT: an identifier (a numeric id like a FOR's variable). Out: carry clear, C = its id's lo, B = its h, the name consumed;
; else error 58, carry set, nothing consumed. Destroys AF, DE, HL.
LOOP_NAME:
        ld a,(TOK_TYPE)
        cp TOK_IDENT
        jr z,.ok
        ld a,58                  ; the loop name is missing
        call COMPILE_RAISE_ERROR
        scf
        ret
.ok:
        call TOK_NAME_LOAD
        call CSYM_FIND_OR_CREATE ; A = lo, B = h
        ld c,a
        rst $08                  ; consume the name (BC survive, as COMPILE_NEXT relies on)
        or a
        ret

; COMPILE_REPEAT -- REPEAT name <body> END REPEAT name. The frame (kind $80 + h) lives while the body compiles (a recursive COMPILE_STATEMENT_LIST, as a block IF); the body
; ends at END REPEAT (the list's .end_stmt leaves REPEAT current), and anything else (EOF, ENDP, ELSE, ENDIF, END SELECT) is error 59. END REPEAT emits JMP top and
; patches the EXIT chain (named EXITs) here. REPEAT has no run-time frame.
COMPILE_REPEAT:
        call CSTK_OPEN
        ret c
        rst $08                 ; consume REPEAT
        call LOOP_NAME
        ret c
        ld hl,(FOR_FRAME_ADDR_TMP)
        ld (hl),c                ; frame+0 = the name's lo
        ld de,CSTK_FRAME_LEN-1
        add hl,de
        ld a,b
        or $80
        ld (hl),a                ; frame+9 = REPEAT kind + h
        call CSTK_SET_TOP
        call COMPILE_STATEMENT_LIST
        call CHK_ERR
        ld a,(TOK_TYPE)
        cp TOK_KW_REPEAT         ; the list stopped at END REPEAT
        jr nz,.e59
        rst $08                 ; consume REPEAT
        call LOOP_NAME
        ret c
        call CSTK_TOP            ; the innermost frame must be this REPEAT (a FOR left open inside is not)
        ld a,(hl)
        cp c
        jr nz,.e59
        call CSTK_KIND
        ld d,a
        ld a,b
        or $80
        cp d
        jr nz,.e59               ; another name, or a FOR/PROC frame
        inc hl
        ld e,(hl)
        inc hl
        ld d,(hl)
        inc hl
        ld a,(hl)                ; the top [DE][A]
        push af
        ld a,6                   ; JMP top
        rst $20
        ld a,e
        rst $20
        ld a,d
        rst $20
        pop af
        rst $20
        call COMPILE_HERE        ; HL = the exit address, A = its bank
        ld c,a
        push hl
        call CSTK_TOP
        pop de
        inc hl
        inc hl
        inc hl
        inc hl                   ; the head of this REPEAT's EXIT chain
        call CHAIN_PATCH
        jp CSTK_CLOSE
.e59:
        ld a,59                  ; the body is not closed by END REPEAT of this name
        jp COMPILE_RAISE_ERROR

; ---------------------------------------------------------------------------
; P12.2: SELECT ON expr / = v1, v2 TO v3 [: body] ... [ELSE body] / END SELECT -- compiled as the ELSEIF chain of a block IF (IF_OPEN / IF_ELSE_SKIP / IF_CLOSE). The selector is
; stored once in the hidden scalar named by the byte $01 (no source name can hold it): every SELECT shares it, because there is no fall-through (the selector is dead once an arm
; starts, so a nested SELECT may overwrite it). An arm's tests: LOAD hidden, v1, CMP_EQ -- or for v1 TO v2: LOAD hidden, v1, CMP_GE, AND_SC, LOAD hidden, v2, CMP_LE -- joined by OR_SC,
; then JMPZ to the next arm. A numeric selector only (a string is error 3 from the expression compiler); at least one arm.
; Errors: 58 SELECT not followed by ON, 69 the list does not end at = / ELSE / END SELECT (or no first arm).
; ---------------------------------------------------------------------------
SEL_NAME        EQU $2002               ; P12.5b pick 6: the bank header's format byte, 1 in banks 2 and 3 alike (SYM_ADD copies the name with bank 2 shown); ASSERTed in both bank files
; SEL_REF -- A = 3 (LOAD_VAR) or 4 (STORE_VAR): emits it for the hidden scalar (the wide twin for h >= 1). Destroys AF, BC, DE, HL.
SEL_REF:
        push af
        ld hl,SEL_NAME
        ld b,1
        call CSYM_FIND_OR_CREATE ; A = lo, B = h, carry = wide
        ld c,a
        pop de                   ; D = the narrow opcode (the flags are not touched)
        ld a,d
        jr c,.wide
        rst $20
        ld a,c
        rst $20
        ret
.wide:
        add a,OPW_LOAD_N-3       ; 3 -> OPW_LOAD_N, 4 -> OPW_STORE_N
        jp EMIT_WIDE
; SEL_ITEMS -- one arm's items after '=': item {, item}, each joined by OR_SC. Destroys everything.
SEL_ITEMS:
        call .item
.more:
        ld a,(TOK_TYPE)
        cp TOK_COMMA
        ret nz
        ld a,73                  ; OR_SC (consumes the comma)
        call COMPILE_SC_HEAD
        call .item
        call COMPILE_SC_TAIL
        jr .more
.item:
        ld a,3
        call SEL_REF             ; LOAD hidden
        call COMPILE_ADDITIVE
        ld a,(TOK_TYPE)
        cp TOK_KW_TO
        jr z,.range
        ld a,11                  ; CMP_EQ
        rst $20
        ret
.range:
        ld a,42                  ; CMP_GE: hidden >= v1
        rst $20
        ld a,72                  ; AND_SC (consumes TO)
        call COMPILE_SC_HEAD
        ld a,3
        call SEL_REF
        call COMPILE_ADDITIVE
        ld a,40                  ; CMP_LE: hidden <= v2
        rst $20
        call COMPILE_SC_TAIL     ; (a call: the tail takes its own return address off the stack)
        ret

COMPILE_SELECT:
        rst $08                 ; consume SELECT
        ld a,(TOK_TYPE)
        cp TOK_IDENT
        jp nz,.e58
        ld a,(TOK_LEN)
        cp 2
        jr nz,.e58
        ld hl,(TOK_NAME)
        ld a,(hl)
        call FOLD_UPPER
        cp 'O'
        jr nz,.e58
        inc hl
        ld a,(hl)
        call FOLD_UPPER
        cp 'N'
        jr nz,.e58
        rst $08                 ; consume ON
        call COMPILE_EXPR
        ld a,4
        call SEL_REF            ; STORE_VAR hidden
        call CHK_ERR
.colons:
        ld a,(TOK_TYPE)         ; the separator after the selector
        cp TOK_KW_REM           ; P12.1 fix pass (review finding 3): a comment line between SELECT ON x and the first arm
        jr nz,.nrem
        call SKIP_REM_LINE
        rst $08                 ; the line end (or the next line's first token)
        jr .colons
.nrem:
        cp TOK_COLON
        jr nz,.first
        rst $08
        jr .colons
.first:
        ld b,$40                ; the first arm's mark
.arm:
        ld a,(TOK_TYPE)
        cp TOK_ASSIGN
        jr nz,.e69              ; (an arm starts with '=')
        push bc
        rst $08                 ; consume '='
        call SEL_ITEMS
        ld a,12        ; JMPZ
        rst $20
        call EMIT_PLACEHOLDER_24
        pop bc
        call IF_OPEN
        call COMPILE_STATEMENT_LIST
        call CHK_ERR
        ld a,(TOK_TYPE)
        cp TOK_ASSIGN
        jr nz,.notarm
        call IF_ELSE_SKIP       ; the finished arm jumps to the end; the next arm's tests start after it
        ld b,0
        jr .arm
.notarm:
        cp TOK_KW_ELSE
        jr nz,.endsel
        call IF_ELSE_SKIP
        rst $08                 ; consume ELSE
        call COMPILE_STATEMENT_LIST
        call CHK_ERR
        ld a,(TOK_TYPE)
.endsel:
        cp TOK_KW_SELECT        ; END SELECT: the list ended with SELECT current
        jr nz,.e69
.close:
        call IF_CLOSE           ; every open slot of this SELECT, the last one the marked first slot
        jr z,.close
        rst $08                 ; consume SELECT
        ret
.e58:
        ld a,58                 ; SELECT without ON
        jp COMPILE_RAISE_ERROR
.e69:
        ld a,69                 ; expected =, ELSE or END SELECT
        jp COMPILE_RAISE_ERROR

COMPILE_EXIT_FOR:
        rst $08                 ; consume EXIT
        ld a,(TOK_TYPE)
        cp TOK_KW_FOR
        jr nz,.named
        call CSTK_TOP            ; P12.1: the innermost FOR frame: the walk outward skips REPEAT frames, a PROC barrier ends it
.ff:
        jr z,.nofor
        call CSTK_KIND
        cp $20
        jr c,.found              ; a FOR frame
        cp $40
        jr z,.nofor              ; the PROC barrier
        cp $60
        call z,WHEN_CROSS        ; P12.3: the loop's exit leaves this block
        call CSTK_OUT            ; a REPEAT frame (or a one-line IF's $20)
        jr .ff
.nofor:
        ld a,63                  ; EXIT FOR with no FOR open (in this PROC)
        jp COMPILE_RAISE_ERROR
.found:
        call .record
        rst $08          ; consume FOR
        ret                      ; RC shrink: tail call through the RST (was jp LEX_NEXT_TOKEN)
; P12.1 EXIT name: the REPEAT of that name, outward through any depth of blocks. Each FOR crossed leaves its run-time frame(s): one OP_FOR_POP, two for a wide id (as NEXT, :4146-4160).
; A PROC barrier ends the walk (error 59, as no REPEAT of that name).
.named:
        ld a,(TOK_TYPE)
        cp TOK_IDENT
        jr z,.nm0
        ld a,44                  ; EXIT followed by neither FOR nor a name: Leap's error 44 kept
        jp COMPILE_RAISE_ERROR
.nm0:
        call LOOP_NAME           ; C = lo, B = h
        ret c
        call CSTK_TOP
.nm:
        jr z,.nomatch
        call CSTK_KIND
        cp $60
        jr z,.when               ; P12.3: a block crossed
        cp $40
        jr z,.nomatch
        jr nc,.rep               ; REPEAT: $80 + h
        cp $20
        jr nc,.skip              ; a one-line IF (later): not a loop
        push hl                  ; a FOR crossed: its run-time frame is popped
        push af
        ld a,55
        rst $20
        pop af
        or a
        jr z,.one
        ld a,55                  ; a wide loop is a pair of run-time frames
        rst $20
.one:
        pop hl
.skip:
        call CSTK_OUT
        jr .nm
.when:
        call WHEN_CROSS
        jr .skip
.rep:
        ld d,a
        ld a,b
        or $80
        cp d
        jr nz,.skip
        ld a,(hl)
        cp c
        jr nz,.skip
        jp .record             ; (returns to the statement list)
.nomatch:
        ld a,59                  ; no open REPEAT of that name (in this PROC)
        jp COMPILE_RAISE_ERROR

; .record -- emits JMP with a placeholder and links it into the exit chain of the frame HL (frame+4..6); EXIT FOR and EXIT name share it (P12.1). Destroys AF, BC, DE, HL.
.record:
        ld a,6        ; QUAL shrink: inlined EMIT_OP_JMP
CHAIN_EMIT:                      ; P12.3: the same for any opcode A with a 3-B address operand (WHEN_ON, WHEN_OFF)
        push hl                  ; the frame
        rst $20
        call EMIT_PLACEHOLDER_24 ; HL = this JMP's own operand slot
        ex de,hl                 ; DE = slot
        pop hl
        inc hl
        inc hl
        inc hl
        inc hl                   ; HL -> frame+4 (chain head [lo][hi][bank])
        push de                  ; this slot's address
        ld c,(hl)
        ld (hl),e
        inc hl
        ld b,(hl)
        ld (hl),d
        inc hl                   ; BC = the previous head's address
        ld a,(hl)
        ld d,a                   ; D = the previous head's bank
        ld a,(EMIT_BANK)
        ld (hl),a                ; head = this slot (address, bank)
        pop hl                   ; HL = the slot
        ld (hl),c
        inc hl
        ld (hl),b
        inc hl
        ld (hl),d                ; slot = the previous head (a high byte of 0 ends the chain)
        ret

; COMPILE_NEXT — NEXT <ident>
COMPILE_NEXT:
        rst $08                 ; consume NEXT
        ld a,(TOK_TYPE)
        cp TOK_IDENT
        jr z,.have_var
        call CSTK_TOP            ; RC (L-NEXT): a bare NEXT closes the innermost open FOR
        jr z,.mismatch
        ld c,(hl)                ; C = the loop's var_index (CSTK_TOP and the
        ld de,CSTK_FRAME_LEN-1
        add hl,de
        ld b,(hl)                ; B = its h (P6.2b)
        ld a,b
        cp $20
        jr nc,.mismatch          ; P12.1: a REPEAT or PROC frame (kind $20 and up) is not a FOR
        jr .bare                 ; token fetch/emits below preserve BC)
.have_var:
        call TOK_NAME_LOAD
        call CSYM_FIND_OR_CREATE   ; A = this NEXT's own referenced var index
        ld c,a
        ; post-R9: verify this NEXT's variable matches the innermost open
        ; FOR (docs/V2_SEMANTIC_CAPABILITY_AUDIT.md S9 -- previously
        ; unchecked entirely: "this R3 scope does not verify the name
        ; matches the innermost open FOR").
        call CSTK_TOP                ; HL = innermost open frame
        jr z,.mismatch               ; NEXT with no FOR open at all
        ld a,(hl)                   ; A = that loop's own var_index
        cp c
        jr nz,.mismatch
        ld de,CSTK_FRAME_LEN-1
        add hl,de
        ld a,(hl)                   ; P6.2b: and its h: a narrow NEXT never closes a wide loop of the same lo
        cp b
        jr nz,.mismatch
        jr .verified
.mismatch:
        ld a,56                     ; NEXT variable doesn't match the
                                      ; innermost open FOR
        jp COMPILE_RAISE_ERROR
.verified:
        rst $08                 ; consume the identifier
.bare:
        ld a,c
        ld (FOR_LOOP_VAR_INDEX),a
        inc b
        dec b
        ld a,14        ; QUAL shrink: inlined EMIT_OP_FOR_NEXT
        jr z,.fn_narrow
        ld a,OPW_FOR_NEXT        ; [114][lo][h][branch:3]
        call EMIT_WIDE
        jr .fn_target
.fn_narrow:
        rst $20
        ld a,c
        rst $20
.fn_target:
        ld de,(FOR_LOOP_TOP_OFFSET)  ; EMIT_BYTE itself uses HL internally (as
                                    ; the EMIT_PTR pointer) — an earlier
                                    ; version kept this offset's high byte
                                    ; in H across the low byte's EMIT_BYTE
                                    ; call, which clobbers HL, so "ld a,h"
                                    ; afterward read EMIT_PTR's own high
                                    ; byte (e.g. $90) instead of the
                                    ; intended offset high byte ($00) —
                                    ; caught by a real ZEsarUX run: FOR_NEXT
                                    ; branched to a wildly wrong absolute
                                    ; address instead of the loop top,
                                    ; producing VM_ERROR_CODE=1 (illegal
                                    ; opcode) shortly after. Same bug class
                                    ; as COMPILE_ASSIGN's and
                                    ; COMPILE_IDENT_LOAD's earlier fixes —
                                    ; keep a value only in memory or a
                                    ; register the calls in between
                                    ; preserve (DE, for EMIT_BYTE).
        ld a,e
        rst $20
        ld a,d
        rst $20
        ld a,(FOR_TOP_BANK)
        rst $20                   ; P6.3: the branch target [lo][hi][bank]
        ; R8.5 Group 5 -- resolve every pending EXIT FOR from this loop's
        ; own body now: the loop's real exit point is exactly here, the
        ; first bytecode position past NEXT's own operand -- the SAME
        ; position both OP_FOR_NEXT's own .past_limit fall-through AND
        ; (post-R9) the OP_FOR_POP opcode emitted just below land on, so
        ; the loop's own FOR_STACK frame is popped exactly once regardless
        ; of which path exits the loop.
        call COMPILE_HERE         ; HL = the exit address (the FOR_POP), A = its bank
        ld c,a
        push hl
        call CSTK_TOP             ; HL = the loop being closed (destroys DE)
        pop de                    ; DE = the exit address, C = its bank
        push hl
        inc hl
        inc hl
        inc hl
        inc hl                    ; HL -> the head of this loop's EXIT FOR chain
        call CHAIN_PATCH
.no_exits:
        ld a,55        ; QUAL shrink: inlined EMIT_OP_FOR_POP
        rst $20
        pop hl                    ; the frame being closed
        ld de,CSTK_FRAME_LEN-1
        add hl,de
        ld a,(hl)                 ; P6.2b S2: the loop variable's h; a wide loop is a PAIR of run-time frames, so it gets a second FOR_POP (EXIT FOR and the FOR skip target the first)
        inc hl
        ld (CSTK_SP),hl           ; pop it
        or a
        jr z,.one_pop
        push hl
        ld a,55
        rst $20
        pop hl
.one_pop:
; CSTK_RESTORE -- P12.1: the FOR cells (var, top, bank) take the innermost frame's values, as NEXT leaves them after its pop; END REPEAT and ENDP end here too. A REPEAT or PROC
; frame gives them no meaning (nothing reads them until the enclosing loop's own NEXT, by which time its inner frames are closed and this has run again).
CSTK_RESTORE:
        ld hl,(CSTK_SP)
        ld de,V2_SOURCE_END
        or a
        sbc hl,de
        ret z                     ; no enclosing loop left
        ld hl,(CSTK_SP)           ; the now-innermost frame
        ld a,(hl)
        ld (FOR_LOOP_VAR_INDEX),a
        inc hl
        ld e,(hl)
        inc hl
        ld d,(hl)
        inc hl
        ld a,(hl)
        ld (FOR_TOP_BANK),a
        ld (FOR_LOOP_TOP_OFFSET),de
        ret

; ONELINE_TOP -- Z = the innermost compile-stack frame is a one-line IF's (kind $20). Destroys AF, DE, HL.
ONELINE_TOP:
        call CSTK_TOP
        jr nz,.have
        or 1                     ; no frame: NZ
        ret
.have:
        call CSTK_KIND
        cp $20
        ret

; ONELINE_PAST -- carry = the innermost frame is a one-line IF's and the current token is on a later line than the IF (a line that ended in ':' leaves no line-end token). Destroys AF, DE, HL.
ONELINE_PAST:
        call ONELINE_TOP
        jr nz,.no
        ld de,7
        add hl,de                ; ONELINE_TOP keeps HL = the frame (CSTK_KIND keeps HL)
        ld e,(hl)
        inc hl
        ld d,(hl)                ; DE = the opener's line (frame+7)
        ld hl,(LEX_LINE)
        res 7,h
        or a
        sbc hl,de
        jr z,.no
        scf
        ret
.no:
        or a
        ret

; ONELINE_EOL -- the current token is a TOK_COLON. Z = it ends a source line (a CR: LEX_NEWLINE_PENDING; or a ':' followed by the LF of a line that ends in ':') AND the innermost frame is a
; one-line IF's: the IF's body ends there (P12.1 fix pass, review finding 1). Destroys AF, DE, HL.
ONELINE_EOL:
        ld a,(LEX_LINE+1)
        bit LEX_NEWLINE_PENDING,a
        jr nz,ONELINE_TOP
        ld hl,(SRC_PTR)
.sp:
        ld a,(hl)
        inc hl
        cp ' '
        jr z,.sp
        cp $0A
        ret nz
        jr ONELINE_TOP

; SKIP_REM_LINE -- a REM's comment: SRC_PTR to the end of the line. Out: HL = SRC_PTR, A = the byte there (0, CR or LF).
SKIP_REM_LINE:
        ld hl,(SRC_PTR)
.scan:
        ld a,(hl)
        or a
        jr z,.done
        cp $0D
        jr z,.done
        cp $0A                   ; R10.9 2D: end of a line that ends in ':'
        jr z,.done
        inc hl
        jr .scan
.done:
        ld (SRC_PTR),hl
        ret

; ===========================================================================
; PROGRAM COMPILER — dispatches each statement to the right compiler,
; separated by ':', terminated by EOF, followed by a HALT opcode and one
; final fixup-resolution pass.
; ===========================================================================
; COMPILE_STATEMENT_LIST — compiles statements separated by ':' until
; TOK_EOF or TOK_KW_ENDP, WITHOUT consuming either (the caller inspects
; TOK_TYPE afterward to tell which one it was — COMPILE_PROGRAM expects
; EOF; COMPILE_PROC's body expects ENDP and treats EOF as an error). Entry
; assumes the current token is already primed (the caller has already
; called LEX_NEXT_TOKEN at least once) — this is what lets the SAME
; routine serve both the top-level program and a procedure body, which
; enter it at different points in an already-in-progress token stream, not
; just "the next statement's real logic. Sharing one dispatch means a bug
; fixed here (like COMPILE_PROGRAM's earlier ones) is fixed everywhere a
; statement can appear, not just at the top level.
        DS 1,$FF               ; P12.8b: keeps later instructions off watched fetch addresses in bank 3 (t1:p33-banks-watched)
COMPILE_STATEMENT_LIST:
        call COMPILE_STACK_CHECK
        ret c
.loop:
        call ONELINE_PAST        ; P12.1 fix pass: a statement on a later line than its one-line IF ends the body (a line that ended in ':', a bare ELSE at a line end)
        ret c
        ; P6.5 e: a 2-byte table, one word per token 0-77 (was a chain of cp / jp z, about 340 B). Each handler is entered as if called from here: .after_stmt is pushed,
        ; so a handler's ret comes back to it (the same 2 B of Z80 stack a call used). The paths that go back to .loop or leave the list drop that return first.
        ; A = the token on entry to the handler (and B, D for the fixed-argument words). A token over 77 is a word of P3-P12 with no handler yet: error NOT_YET_CODE. Tokens that start no statement: error 64.
        ld a,(TOK_TYPE)
        cp 104                   ; P12.1: the table is direct for tokens 0-103 (FONT is 103) (was: 96-99 by a range test and 100-101 as entries 96-97 by sub 4)
        jr nc,.not_yet
.tok:   ld hl,STMT_TABLE
        add a,a
        ld e,a
        ld d,0
        add hl,de
        ld e,(hl)
        inc hl
        ld d,(hl)
        ld hl,.after_stmt
        push hl
        ld hl,COMPILE_NARG
        bit 7,d                  ; bit 15 set is not an address (a routine is below $4000): D = $80 + the argument count, E = the opcode (the fixed-argument statements, no routine of their own)
        jr z,.routine
        res 7,d
        ld b,d
        ld d,e                   ; COMPILE_NARG: B = the argument count, D = the opcode
        jr .go
.routine:
        ex de,hl
.go:
        ld a,(TOK_TYPE)
        jp (hl)
.not_yet:
        ld a,NOT_YET_CODE        ; no handler is filled in yet (P2.3): each part adds its table word (STMT_TABLE) and its token's row
        jp COMPILE_RAISE_ERROR   ; a tail jump to COMPILE_RAISE_ERROR: returns to the caller of this routine, as ERR_UNEXPECTED_TOKEN does
.bad:
        pop hl                   ; R10.9 2D (defect D3): anything else is not a statement. It used to end compilation "cleanly" and silently drop the rest of the program.
        jp ERR_UNEXPECTED_TOKEN
.colon:
        pop hl
        call ONELINE_EOL         ; P12.1 fix pass: a line end inside a one-line IF's body ends the list, the colon left current
        ret z
.skip_separator:
        rst $08
        jp .loop
.end:                           ; EOF, ENDP, ELSE, ELSEIF, ENDIF: the list ends here WITHOUT consuming it (R8.5 Group 3: a block IF's own ELSE/ENDIF are the same shape as ENDP for a PROC)
        pop hl
        ret
.end_stmt:
        cp TOK_KW_END            ; P12.1: A = END or STOP
        push af
        rst $08                 ; consume END/STOP
        pop af
        jp nz,EMIT_OP_HALT      ; STOP (returns to .after_stmt)
        ld a,(TOK_TYPE)
        cp TOK_KW_REPEAT         ; END REPEAT / END SELECT close a block: the list ends with REPEAT / SELECT current, the handler of the block tests and consumes it
        jr z,.block_end
        cp TOK_KW_WHEN
        jr z,.block_end         ; P12.3
        cp TOK_KW_SELECT
        jp nz,EMIT_OP_HALT      ; plain END
.block_end:
        pop hl                  ; drop .after_stmt
        ret
.rem:
        ; REM is a pure comment -- everything to the end of this
        ; statement is discarded, matching basic/basic.asm's own
        ; BASIC_STMT_REM exactly ("the dispatcher already advanced HL
        ; past REM... nothing further needs to happen"). No opcode is
        ; emitted at all -- a REM line simply contributes nothing to
        ; the compiled bytecode, so it cannot appear in decompiled
        ; output either (matching this project's own established
        ; "decompiled text is a valid, not byte-identical, re-
        ; rendering" bar -- a REM's own comment text was never
        ; semantically meaningful to begin with).
        pop hl
.rem_scan:                       ; (the scan is SKIP_REM_LINE now; the labels stay for the removed-names gate)
        call SKIP_REM_LINE
.rem_done:
        cp $0A
        jr nz,.skip_separator    ; a CR (or the end): the next token is the line end, as ever
        inc hl                   ; P12.1 fix pass: a comment that ends at an LF is a line end too: take it as the CR colon it stands for, so a one-line IF's body ends here (.colon)
        ld (SRC_PTR),hl
        ld hl,LEX_LINE+1
        set LEX_NEWLINE_PENDING,(hl)
        ld a,TOK_COLON
        ld (TOK_TYPE),a
        jp .loop
.ident_stmt:
        ; P2.1: there is no package registry. An identifier that starts a statement
        ; is a label definition (`name:`) or an assignment (`name = ...`), looked up as
        ; a label or variable name; the package words (CIRCLE, FILL, MODE ...) are
        ; ordinary unknown names here, so a line starting with one stops at compile
        ; error 2. (Until P2.1 the exact name was first checked against the registered
        ; extensions, which took priority over a variable name. P2.3 adds its own
        ; registry of words at this point.)
        ; genuine one-token lookahead: save this identifier's name, then
        ; fetch the NEXT token. If it's ':', this was a label definition --
        ; the ':' is consumed as an ordinary TOK_COLON here, not specially
        ; by the lexer, so an expression-internal identifier immediately
        ; followed by a statement-separator ':' is never affected (this
        ; lookahead only ever runs at genuine statement start). Otherwise,
        ; the peeked token IS the token COMPILE_ASSIGN_CONTINUED needs as
        ; "whatever follows the target identifier" -- no re-fetch needed.
        call STASH_IDENT_AND_PEEK
        cp TOK_COLON
        jp nz,COMPILE_ASSIGN_CONTINUED   ; (returns to .after_stmt)
        pop hl                   ; a label: no statement return
        ld a,(LEX_LINE+1)        ; STUDY: a line end is also a TOK_COLON (the lexer's record
        bit LEX_NEWLINE_PENDING,a ; separator) -- an identifier alone on its line is NOT a label
        jp nz,ERR_UNEXPECTED_TOKEN ; definition (that needs a real ':'); it used to be accepted silently,
                                   ; so a mistyped or unsupported command word did nothing
        call STMT_NAME_LOAD
        call LABEL_DEFINE
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        ld a,1                   ; P12.5: a plain label takes one argument (Q-24)
        ld de,0                  ; P12.5b: a number
        call LABEL_ARITY
        call CHK_ERR
        jr .skip_separator       ; consume the ':', fetch the next statement's first token
.after_stmt:
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        ld a,(TOK_TYPE)
        cp TOK_COLON
        jr nz,.not_colon
        call ONELINE_EOL        ; OD21-a: a line end (a CR, or a ':' before an LF) ends the list when the innermost frame is a one-line IF's
        ret z
.consume:
        rst $08
        jp .loop
.not_colon:
        ; R10.9 2D (defect D3): a statement must be followed by ':' / end of
        ; line, or by the token that closes the enclosing list (end of source,
        ; ENDP, ELSE, ENDIF). Anything else is trailing junk or a missing ':'.
        or a                      ; TOK_EOF
        ret z
        cp TOK_KW_ENDP
        ret z
        cp TOK_KW_ELSEIF
        ret z
        sub TOK_KW_ELSE           ; TOK_KW_ELSE, TOK_KW_ENDIF are adjacent
        cp 2
        ret c
        jp ERR_UNEXPECTED_TOKEN

; P6.5 e: STMT_TABLE -- the handler of each token that can start a statement, by token value (0-85); .bad = the token starts no statement. A new word adds its row here.
STMT_TABLE:
        DW COMPILE_STATEMENT_LIST.end, COMPILE_STATEMENT_LIST.ident_stmt, COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.colon, COMPILE_STATEMENT_LIST.end, COMPILE_STATEMENT_LIST.bad   ; tokens 0-5 (4 = '=': it ends a list, an arm of SELECT starts with it, P12.2)
        DW COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad   ; tokens 6-11
        DW COMPILE_STATEMENT_LIST.bad, COMPILE_GOTO, COMPILE_IF, COMPILE_STATEMENT_LIST.bad, COMPILE_FOR, COMPILE_STATEMENT_LIST.bad   ; tokens 12-17
        DW COMPILE_NEXT, COMPILE_STATEMENT_LIST.bad, COMPILE_PROC, COMPILE_STATEMENT_LIST.end, COMPILE_CALL_STMT, COMPILE_STATEMENT_LIST.bad   ; tokens 18-23
        DW COMPILE_STR_IDENT_STMT, COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad, COMPILE_CLS, ($81<<8)|24, ($81<<8)|25   ; tokens 24-29
        DW ($81<<8)|26, COMPILE_PLOT, COMPILE_LINE, COMPILE_BEEP, COMPILE_SOUND, COMPILE_POKE   ; tokens 30-35
        DW COMPILE_PAUSE, COMPILE_RANDOMISE, COMPILE_PRINT, COMPILE_LPRINT, COMPILE_STATEMENT_LIST.end_stmt, COMPILE_STATEMENT_LIST.end_stmt   ; tokens 36-41
        DW COMPILE_STATEMENT_LIST.rem, COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad   ; tokens 42-47
        DW COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.end, COMPILE_STATEMENT_LIST.end, COMPILE_DIM, COMPILE_INPUT   ; tokens 48-53
        DW COMPILE_STATEMENT_LIST.bad, COMPILE_EXIT_FOR, COMPILE_DEF_FN, COMPILE_STATEMENT_LIST.bad, ($81<<8)|37, ($81<<8)|38   ; tokens 54-59
        DW ($81<<8)|58, ($81<<8)|59, COMPILE_AT, ($81<<8)|61, COMPILE_CLEAR, COMPILE_OUT   ; tokens 60-65
        DW COMPILE_STATEMENT_LIST.bad, COMPILE_STATEMENT_LIST.bad, ($81<<8)|OPC_MODE, COMPILE_PALETTE, ($83<<8)|OPC_CIRCLE, ($82<<8)|OPC_FILL   ; tokens 66-71
        DW ($84<<8)|OPC_BLOCK, ($84<<8)|OPC_FRAME, ($84<<8)|OPC_INVERT, ($82<<8)|OPC_CPLOT, COMPILE_COPY, COMPILE_STATEMENT_LIST.end   ; tokens 72-77
        DW ($82<<8)|OPC_PICTURE, COMPILE_FLIP, ($82<<8)|OPC_CAMERA   ; tokens 78-80 (P7.1)
        DW COMPILE_SPRITE, COMPILE_MOVE, ($81<<8)|OPC_SHOW, ($81<<8)|OPC_HIDE, ($83<<8)|OPC_GRAB   ; tokens 81-85 (P7.2)
        DW COMPILE_FILES, COMPILE_DELETE, ($81<<8)|OPC_RAMDISK   ; tokens 86-88 (P8.1)
        DW ($81<<8)|OPC_CLOSE, COMPILE_FPRINT                    ; tokens 89-90 (CLOSE, FPRINT: P8.3)
        DW ($81<<8)|OPC_NETID                                    ; token 91 (NETID: P9.2)
        DW ($81<<8)|OPC_SPEED, ($83<<8)|OPC_CBEEP, ($82<<8)|OPC_REG, ($85<<8)|OPC_MEMCOPY   ; tokens 92-95 (SPEED CBEEP: P10.2; REG MEMCOPY: P10.3)
        DW COMPILE_REPEAT, COMPILE_SELECT                        ; tokens 96-97 (REPEAT: P12.1; SELECT: P12.2)
        DW COMPILE_WHEN, COMPILE_PLAY                                        ; tokens 98-99 (WHEN: P12.3; PLAY: P12.4)
        DW COMPILE_SAVE, COMPILE_LOAD                            ; tokens 100-101 (P8.2)
        DW COMPILE_WINDOW                                        ; token 102 (P12.7)
        DW ($81<<8)|OPC_FONT                                     ; token 103 (FONT)
        ASSERT $ - STMT_TABLE == 208

; COMPILE_PROGRAM — the top-level entry point. Primes the first token,
; compiles the whole program via COMPILE_STATEMENT_LIST (which must stop
; on EOF, not ENDP — a stray ENDP with no matching PROC is simply where
; compilation ends, in this scope's happy-path error handling), emits the
; final HALT, and resolves every outstanding forward reference.
; COMPILE_PROGRAM — real entry: HL=SRC_PTR, EMIT_PTR already set to
; VM_CODE_BASE by the caller (COMPILER_INIT's own contract, unchanged).
;
; DECOMP_END_ADDR is now set HERE, automatically, from the real final
; EMIT_PTR, rather than being a "caller must remember" convention.
; Before this, every single caller across every rom/test_v2_*.asm file
; (and, eventually, whatever real V2 command-loop integration replaces
; them at R9) had to manually do `ld hl,(EMIT_PTR): ld (DECOMP_END_
; ADDR),hl` right after calling this -- a real, easy-to-forget
; duplicated step (rom/exrom_v2_decompiler.asm's own DECOMP_END_ADDR
; comment used to document it only as a "CALLER CONTRACT"). Folding it
; in here makes DECOMPILE_PROGRAM (and now LLIST, which calls it at
; genuine RUNTIME, long after any test harness's own COLD_START) work
; correctly by construction, with no separate step to remember.
COMPILE_PROGRAM:
        rst $08
        call COMPILE_STATEMENT_LIST
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        ; R10.9 2D (defect D3): the list may only stop at end of source. A stray
        ; ENDP / ELSE / ENDIF closes nothing, and a FOR frame still open means
        ; its NEXT never came.
        ld a,(TOK_TYPE)
        or a                      ; TOK_EOF
        jp nz,ERR_UNEXPECTED_TOKEN
        call CSTK_TOP
        jr z,.no_open_for
        jp ERR_OPEN_FRAME         ; STUDY: report it where the FOR is, not at the end of the source (frame+7, P6.3): error 65, FOR without NEXT
.no_open_for:
        call EMIT_OP_HALT
        call FARCALL             ; P12.5b pick 2: LABEL_CHECK_ALL is in bank 2 (banks/ln_compcold.inc)
        DB BANK_NAMES
        DW CC_LABCHK_ADDR
        IFNDEF V2_PRODUCTION            ; RAM efficiency: no decompiler in the release
        ld hl,(EMIT_PTR)
        ld (DECOMP_END_ADDR),hl
        ENDIF
        ret

; ===========================================================================
; PROCEDURE STATEMENT COMPILERS (R4 addition: PROC/ENDP, CALL)
;
; PROC name(param) : <body> ENDP   compiles as:
;   JMP <skip>              ; sequential fall-through skips the whole body
;   <name label, defined HERE>:
;   STORE_VAR param         ; consumes the argument the caller pushed
;   <body statements>
;   RET
;   <skip>:                 ; sequential execution resumes here
;
; The procedure's own name is registered in the SAME label table GOTO
; uses (LABEL_DEFINE/LABEL_LOOKUP/FIXUP_RECORD) — a CALL to a
; not-yet-defined procedure (e.g. one PROC calling another declared later
; in the program) is resolved by the exact same forward-reference fixup
; mechanism as a forward GOTO, not a separate mechanism.
;
; One parameter, by value, matching this milestone's own scoped-down goal
; (`ARCHITECTURE_B_IMPLEMENTATION_PLAN.md`'s R4: "by-value parameters,
; one level of locals" — the parameter is a plain symbol slot, overwritten
; on each call; there is no separate local-variable stack frame, keeping
; this proportionate to the modest committed scope rather than building a
; general activation-record system). Recursion is mechanically possible
; (R1's VM call stack is a real, bounds-checked stack, not a single
; scalar), but is not separately tested by this milestone.
; ===========================================================================

COMPILE_PROC:
        rst $08                 ; consume PROC
        call EXPECT
        DB TOK_IDENT, 17   ; expected a procedure name
        call STASH_IDENT_NAME
        rst $08                 ; consume the procedure name
        ld a,6        ; QUAL shrink: inlined EMIT_OP_JMP
        call SKIP_OPEN
        call EXPECT
        DB TOK_LPAREN, 18|$80   ; expected '(' after procedure name | consume '('
        ld hl,PROC_BODY
        xor a                   ; the head errors are 19 and 20
        jp LIST_FRAME

; PROC_BODY -- P12.5: inside LIST_FRAME: the head, the entry code, the body and ENDP. Nothing is pushed where EXPECT or CHK_ERR is called (they return from this routine).
PROC_BODY:
        call PARSE_HEAD
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        call EXPECT
        DB TOK_COLON, 21   ; expected ':' before the procedure body
        ; define the CALL-entry label HERE — at the bytecode position that
        ; consumes the caller's pushed arguments — not at PROC's own
        ; position (where the skip-JMP lives, never a valid call target).
        call HEAD_DEFINE
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        ; post-R9 PROC/DEF-FN recursion-safety correction (docs/
        ; V2_SEMANTIC_CAPABILITY_AUDIT.md S11): OP_PARAM_BIND saves each
        ; parameter's OLD value so a recursive call can't silently clobber
        ; an outer invocation's own copy. OP_PARAM_UNBIND (before RET)
        ; restores them in the exact reverse order.
        call EMIT_BINDS
        rst $08                 ; consume ':', prime the body's first token
        call CSTK_OPEN           ; P12.1: the PROC barrier (kind $40): NEXT, EXIT FOR and EXIT name stop at it
        ret c
        ld de,CSTK_FRAME_LEN-1
        add hl,de
        ld (hl),$40
        ld hl,(PROC_SKIP_PATCH_TMP)   ; QUAL (Q-11): a PROC or DEF FN defined inside this body reuses these cells; park them across the body (LIST_FRAME puts the list's own cell back)
        push hl
        ld a,(PROC_SKIP_BANK)
        push af
        call COMPILE_STATEMENT_LIST
        pop af
        ld (PROC_SKIP_BANK),a
        pop hl
        ld (PROC_SKIP_PATCH_TMP),hl
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        call EXPECT
        DB TOK_KW_ENDP, 16   ; unterminated PROC (hit EOF, not ENDP)
        call CSTK_TOP            ; P12.1: the barrier is the top frame: a FOR left open in the body is error 65 (at its FOR)
        call CSTK_KIND
        cp $40
        jp nz,ERR_OPEN_FRAME
        call CSTK_CLOSE
        call EMIT_UNBINDS
        ld a,16        ; QUAL shrink: inlined EMIT_OP_RET
        rst $20
        call SKIP_CLOSE
        rst $08          ; consume ENDP, fetch whatever follows
        ret                      ; RC shrink: tail call through the RST (was jp LEX_NEXT_TOKEN)

; SKIP_OPEN -- A = the jump opcode (6 PROC, 52 DEF FN): emits it with a 24-bit placeholder and keeps its place; SKIP_CLOSE patches it to here.
SKIP_OPEN:
        rst $20
        call EMIT_PLACEHOLDER_24   ; HL = patch address for the skip-over
        ld (PROC_SKIP_PATCH_TMP),hl
        ld (PROC_SKIP_BANK),a
        ret
SKIP_CLOSE:
        call COMPILE_HERE         ; HL = the current position
        ex de,hl                  ; DE = the address
        ld c,a                    ; C = its bank
        ld hl,(PROC_SKIP_PATCH_TMP)
        ld a,(PROC_SKIP_BANK)
        jp PATCH24

; --- P12.5: the parameter list of PROC and DEF FN. The block (on the Z80 stack, at (PROC_PARAM_INDEX_TMP)) is [errors' offset][n][m][16 x id16]: parameters first, then locals. An id is at most
; 4,031, so bits 12-15 of each entry are free for the name's kind (9b); 9a writes 0 and masks them off.
LIST_LEN:   equ 3 + 16 * 2
; LIST_FRAME -- HL = the routine to run with a fresh block, A = the head errors' offset (0 PROC, 33 DEF FN). The block is released on every return of that routine (its errors included).
LIST_FRAME:
        ex de,hl
        ld hl,(PROC_PARAM_INDEX_TMP)  ; P12.5b: the enclosing PROC's block (0 outside), back on return: inside a body the cell names that PROC's list
        push hl
        ld hl,-LIST_LEN
        add hl,sp
        ld sp,hl
        ld (PROC_PARAM_INDEX_TMP),hl
        ld (hl),a
        inc hl
        xor a
        ld (hl),a               ; n = 0
        inc hl
        ld (hl),a               ; m = 0
        ex de,hl
        call .go
        ld hl,LIST_LEN
        add hl,sp
        ld sp,hl
        pop hl
        ld (PROC_PARAM_INDEX_TMP),hl
        ret
.go:    jp (hl)

; PARSE_HEAD -- the current token follows '('; consumes the list and its ')'. Errors 19 / 20 (+ the offset: 52 / 53) and 27. Nothing is pushed here.
PARSE_HEAD:
        ld a,(TOK_TYPE)
        cp TOK_RPAREN
        jr z,.close
        cp TOK_SEMI
        jr z,.semi
.name:
        call ARR_MARK           ; P12.5b: name(), name(,) or name$(): an array, by reference
        jr c,.plain
        ld a,b
        or a
        jr z,.e68               ; a function's name
        cp SYM_K_SARR
        jr nz,.arr
        ld a,c
        or a
        jr nz,.e20              ; a string array has one dimension
.arr:
        push de                 ; past the ')'
        call HEAD_ARR           ; BC = the id, its kind and dimensions
        pop hl
        ret c
        ld (SRC_PTR),hl         ; (the mark is read: the next token follows it)
        jr .add
.e68:
        ld a,68
        jp COMPILE_RAISE_ERROR
.plain:
        ld a,(TOK_TYPE)
        ld c,SYM_K_NUM
        cp TOK_IDENT
        jr z,.kind
        ld c,SYM_K_STR          ; P12.5b: a string parameter or local
        cp TOK_STR_IDENT
        jr nz,.e19
.kind:
        push bc
        call TOK_NAME_LOAD
        call SYM_FOC            ; C = the kind: A = the id's lo, B = its h
        pop de                  ; E = the kind
        ld c,a
        ld a,e
        add a,a
        add a,a
        add a,a
        add a,a
        or b
        ld b,a                  ; BC = the id, bits 12-13 = the kind
.add:
        call HEAD_ADD
        ret c
        rst $08                 ; consume the name
        ld a,(TOK_TYPE)
        cp TOK_SEMI
        jr z,.semi
        cp TOK_COMMA
        jr nz,.close
        rst $08
        jr .name
.semi:                          ; ';' starts the locals: once, and only in a PROC (the block's first byte is still 0 then)
        ld hl,(PROC_PARAM_INDEX_TMP)
        ld a,(hl)
        or a
        jr nz,.e20
        set 7,(hl)
        rst $08
        jr .name
.close:                         ; A = the token
        cp TOK_RPAREN
        jr nz,.e20
        rst $08
        ret
.e19:
        ld a,19
        jr .err
.e20:
        ld a,20
.err:
        ld hl,(PROC_PARAM_INDEX_TMP)
        bit 7,(hl)
        jr nz,.raise            ; (only a PROC has locals: no offset to add)
        add a,(hl)
.raise:
        jp COMPILE_RAISE_ERROR

; HEAD_ADD -- BC = an id: appends it to the block, as a parameter, or a local after ';'. A ninth of either, or a name already in the head: error 27, carry set.
HEAD_ADD:
        ld hl,(PROC_PARAM_INDEX_TMP)
        ld a,(hl)               ; bit 7: in the locals
        inc hl
        ld e,(hl)               ; n
        inc hl
        ld d,(hl)               ; m
        rlca
        ld a,e
        jr nc,.count
        ld a,d
.count:
        cp 8
        jr z,.e27
        ld a,e
        add a,d                 ; the names so far
        inc hl                  ; -> the ids
        or a
        jr z,.store
        ld e,a
.scan:
        ld a,(hl)
        inc hl
        cp c
        jr nz,.next
        ld a,(hl)
        and $3F                 ; P12.5b: the id and its kind (number 0 and string 0 are different names)
        cp b
        jr z,.e27
.next:
        inc hl
        dec e
        jr nz,.scan
.store:
        ld (hl),c
        inc hl
        ld (hl),b
        ld hl,(PROC_PARAM_INDEX_TMP)
        bit 7,(hl)
        inc hl
        jr z,.bump
        inc hl
.bump:
        inc (hl)                ; n or m
        or a
        ret
.e27:
        ld a,27
        call COMPILE_RAISE_ERROR
        scf
        ret

; HEAD_ID -- E = an index in entry order (pn .. p1, then l1 .. lm): BC = that name's id, A = its kind in bits 4-5 (Z = a number), D = n. Carry set when E is past the last one. Keeps E.
HEAD_ID:
        ld hl,(PROC_PARAM_INDEX_TMP)
        inc hl
        ld d,(hl)               ; n
        inc hl
        ld a,(hl)
        add a,d                 ; n + m
        ld b,a
        ld a,e
        cp b
        ccf
        ret c
        inc hl                  ; -> the ids
        cp d
        jr nc,.at               ; a local: ids[i]
        ld a,d
        dec a
        sub e                   ; a parameter: ids[n - 1 - i]
.at:
        add a,a
        add a,l
        ld l,a
        jr nc,.ld
        inc h
.ld:
        ld c,(hl)
        inc hl
        ld a,(hl)
        and $0F
        ld b,a
        ld a,(hl)
        and $F0                 ; (clears carry)
        ret

; EMIT_BINDS -- the entry code: PARAM_BIND pn .. p1 (each pops one argument), then per local PUSH_I8 0, PARAM_BIND. EMIT_UNBINDS -- the exact reverse.
EMIT_BINDS:
        ld e,0
.loop:
        call HEAD_ID
        ret c
        jr nz,.str
        ld a,e
        cp d
        jr c,.bind              ; a parameter: its argument is on the stack
        ld a,1                  ; a local starts at 0: PUSH_I8 0
        rst $20
        xor a
        rst $20
.bind:
        ld a,56        ; QUAL shrink: inlined EMIT_OP_PARAM_BIND
        call EMIT_PARAM_OP
        jr .next
.str:                           ; P12.5b: [125][4 string, 6 / 7 array + 32 x (dimensions - 1), + 16 local][lo][h]; a local has nothing to pop. A = the kind (bits 4-5), dimensions - 1 (bits 6-7)
        ld h,a
        rrca
        and $60
        ld l,a
        ld a,h
        rrca
        rrca
        rrca
        rrca
        and 3
        cp 2
        sbc a,$FC               ; kind 1, 2, 3 -> 4, 6, 7
        add a,l
        ld l,a
        ld a,e
        cp d
        ld a,l
        jr c,.sub
        add a,16
.sub:
        call EMIT_STR_OP
        call EMIT_WIDE          ; (A = the sub-code, then C, B)
.next:
        inc e
        jr .loop
EMIT_UNBINDS:
        ld hl,(PROC_PARAM_INDEX_TMP)
        inc hl
        ld a,(hl)
        inc hl
        add a,(hl)
        ld e,a                  ; n + m
.loop:
        ld a,e
        or a
        ret z
        dec e
        call HEAD_ID
        jr nz,.str
        ld a,57        ; QUAL shrink: inlined EMIT_OP_PARAM_UNBIND
        call EMIT_PARAM_OP
        jr .loop
.str:
        xor a                   ; [125][0]: UNBIND
        call EMIT_STR_OP
        rst $20
        jr .loop

; EMIT_STR_OP -- P12.5b: emits opcode 125; A (the sub-code) and BC are kept.
EMIT_STR_OP:
        push af
        ld a,OPC_SFRAME
        rst $20
        pop af
        ret

; HEAD_DEFINE -- defines the PROC's / FN's label here and records its parameter count and types (P12.5b: the signature, 2 bits a parameter, the kind; the first parameter in the highest pair used).
HEAD_DEFINE:
        call STMT_NAME_LOAD
        call LABEL_DEFINE
        ld hl,(PROC_PARAM_INDEX_TMP)
        inc hl
        ld e,(hl)               ; n
        ld hl,0                 ; the signature
        inc e
.sig:
        dec e
        jr z,.done
        dec e                   ; (entry order is pn .. p1: n-1 down to 0 gives p1 .. pn)
        push hl
        call HEAD_ID
        pop hl
        add hl,hl
        add hl,hl
        and $30                 ; the kind
        rrca
        rrca
        rrca
        rrca
        or l
        ld l,a
        inc e
        jr .sig
.done:
        ex de,hl                ; DE = the signature
        ld hl,(PROC_PARAM_INDEX_TMP)
        inc hl
        ld a,(hl)
        jp LABEL_ARITY

; EMIT_PARAM_OP -- P6.2b: A = 56 (PARAM_BIND) or 57 (PARAM_UNBIND), BC = the id: emits it: [op][lo], or for h >= 1 the wide twin (op + 59 = 115 / 116) [op][lo][h]. Destroys AF, HL.
EMIT_PARAM_OP:
        inc b
        dec b
        jr nz,.wide
        rst $20
        ld a,c
        rst $20
        ret
.wide:
        add a,OPW_PARAM_BIND-56
        jp EMIT_WIDE

; EMIT_FLOAT_COPY -- P12.5: PUSH_I8 0, ADD: the value on top of the operand stack is copied (a float to a temporary; an integer stays an integer). Unconditional: a variable, ABS(x) and others can all
; return a reference to a variable's own float slot. Destroys AF, HL.
EMIT_FLOAT_COPY:
        ld a,1
        rst $20
        xor a
        rst $20
        ld a,5
        rst $20
        ret

; COMPILE_EXPR_KEEPNAME -- COMPILE_EXPR with the stashed identifier (STMT_IDENT_NAME_BUF/LEN) preserved:
; compiling the expression can re-stash it (a nested "FN name(...)"), so its content is parked on the
; hardware stack across the call (R10.7: the buffer is 32 bytes, so a block copy).  Shared by .udf_call and
; COMPILE_CALL_STMT.  Destroys: AF, BC, DE, HL.
COMPILE_EXPR_KEEPNAME:
        ld hl,-(STMT_IDENT_NAME_BUF_LEN+1)
        add hl,sp
        ld sp,hl                 ; reserve buffer + length byte below our return address
        ex de,hl
        ld hl,STMT_IDENT_NAME_BUF
        ld bc,STMT_IDENT_NAME_BUF_LEN
        ldir
        ld a,(STMT_IDENT_NAME_LEN)
        ld (de),a
        call COMPILE_EXPR
        ld hl,0
        add hl,sp
        ld de,STMT_IDENT_NAME_BUF
        ld bc,STMT_IDENT_NAME_BUF_LEN
        ldir
        ld a,(hl)
        ld (STMT_IDENT_NAME_LEN),a
        inc hl
        ld sp,hl                 ; release the parked copy
        ret

; COMPILE_CALL_STMT — CALL name(e1, e2 ...)
;
; Deliberately does NOT reuse COMPILE_BRANCH_TARGET (GOTO/IF's shared
; resolver): that routine ends by consuming the label identifier token,
; which here has already been consumed earlier.
COMPILE_CALL_STMT:
        rst $08                 ; consume CALL
        call EXPECT
        DB TOK_IDENT, 13   ; expected a procedure name after CALL
        call STASH_IDENT_AND_PEEK
        call EXPECT
        DB TOK_LPAREN, 14|$80   ; expected '(' after the procedure name | consume '('
        ld c,15                 ; the CALL opcode, and the ')' error
        ; falls into CALL_COMMON

; CALL_COMMON -- P12.5: the arguments of CALL and FN, after '('. C = 15 (CALL) or 53 (FN): both the opcode and the error for a missing ')'. Every argument followed by a comma is copied (the
; binds of the other parameters would change the slot a float reference points into). Then the call, and the count is checked against the label's (error 26; a ninth argument too).
CALL_COMMON:
        ld b,0                  ; the arguments so far
        ld de,0                 ; P12.5b: the signature (2 bits an argument: 0 number, 1 string, 2 number array, 3 string array)
        ld a,(TOK_TYPE)
        cp TOK_RPAREN
        jr z,.close
.arg:
        push bc                 ; (parked round the expression only: CHK_ERR and EXPECT need nothing pushed)
        push de
        call ARR_MARK           ; P12.5b: name(), name(,) or name$(): the array itself
        jr c,.value
        ld a,b
        or a
        jr z,.value             ; a function's name: an ordinary expression
        call ARG_ARRAY
        jr .done
.value:
        call IS_STR_START       ; does it start a string? (a literal, a name$, FN name$)
        jr nz,.expr
        ld a,1
        ld (STR_ARG),a
.expr:
        call COMPILE_EXPR_KEEPNAME ; argument -> the VM operand stack. STUDY: a nested "FN f(x)" in it re-stashes STMT_IDENT_NAME_*
.done:
        pop de
        pop bc
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        ex de,hl
        add hl,hl
        add hl,hl
        ex de,hl
        ld hl,STR_ARG
        ld a,(hl)
        ld (hl),0
        rrca                    ; STR_ARG 0 or 1, 2, 4, 6 -> the type 0, 1, 2, 3
        and 3
        or e
        ld e,a
        inc b
        ld a,(TOK_TYPE)
        cp TOK_COMMA
        jr nz,.close
        ld a,b
        cp 8
        ld a,26
        jp z,COMPILE_RAISE_ERROR
        ld a,e
        and 3
        jr z,.float
        dec a
        jr nz,.comma            ; an array: a reference, nothing to copy
        ld a,1                  ; P12.5b: [125][1]: the string becomes a temporary (a bind of another parameter would change the variable)
        call EMIT_STR_OP
        rst $20
        jr .comma
.float:
        call EMIT_FLOAT_COPY
.comma:
        rst $08                 ; consume ','
        jr .arg
.close:                         ; A = the token
        cp TOK_RPAREN
        ld a,c
        jp nz,COMPILE_RAISE_ERROR
        rst $08
        ld a,c
        rst $20
        push bc
        push de
        call EMIT_PLACEHOLDER_24   ; HL = patch address
        ex de,hl                 ; DE = the operand slot just emitted
        call STMT_NAME_LOAD
        call LABEL_REF           ; defined: patched now; else threaded on the chain
        pop de                   ; DE = the signature
        pop af                   ; A = the argument count
        jp LABEL_ARITY

; DIM_SYM -- P12.5b: C = the array kind, E = the dimensions, the stashed name (the safe copy, see COMPILE_DIM.name_ok): the symbol of this DIM, marked "has a DIM in the text" (extra byte 1, bit 0),
; which lets a stored array bind to it. A name a head made (bit clear) takes the DIM; a second DIM leaves the symbol alone. Another number of dimensions, or a parameter of the PROC being compiled: error 38.
; Out: A = the index, D = its h; carry set = an error was raised.
DIM_SYM:
        ld d,c
        push de                 ; D = the kind, E = the dimensions
        call STMT_NAME_LOAD
        call ARRSYM_GET         ; HL = the extra fields, A = the index, D = its h
        pop bc                  ; B = the kind, C = the dimensions
        ret c
        ld e,a
        ld a,(hl)
        or a
        jr z,.write             ; a new name
        cp c
        jr nz,.e38
        push hl
        push bc
        push de
        ld a,b
        add a,a
        add a,a
        add a,a
        add a,a
        or d
        ld b,a
        ld c,e                  ; BC = the id and its kind, as in a head
        call HEAD_ROLE
        pop de
        pop bc
        pop hl
        cp 1
        jr z,.e38               ; a parameter of this PROC
        cp 2
        jr z,.done              ; its local: the run time DIMs it, the symbol stays as it is
        inc hl
        bit 0,(hl)
        dec hl
        jr nz,.done             ; a second DIM: the symbol (a string's width) stays the first one's (night fixes code review M1)
.write:
        ld (hl),c
        inc hl
        set 0,(hl)
        bit 0,b                 ; a string array: its width
        jr z,.done
        inc hl
        ld a,(STRARR_WIDTH_TMP)
        ld (hl),a
.done:
        ld a,e
        or a
        ret
.e38:
        ld a,38
        scf
        jp COMPILE_RAISE_ERROR

; HEAD_ROLE -- P12.5b: BC = an id and its kind -> A = 1: a parameter of the PROC being compiled, 2: its local, 0: neither. Destroys F, E, HL; keeps BC and D.
HEAD_ROLE:
        ld hl,(PROC_PARAM_INDEX_TMP)  ; the PROC whose body this is, 0 outside
        ld a,h
        or l
        ret z
        push de
        inc hl
        ld a,(hl)               ; n
        inc hl
        ld d,(hl)               ; m
        inc hl                  ; -> the ids, the parameters first
        add a,d
        jr z,.done
        ld e,a                  ; the names left, this one included
.l:
        ld a,(hl)
        inc hl
        cp c
        jr nz,.next
        ld a,(hl)
        and $3F
        cp b
        jr z,.found
.next:
        inc hl
        dec e
        jr nz,.l
        xor a
        jr .done
.found:
        ld a,d
        cp e                    ; carry: more names left than locals = a parameter
        ld a,1
        jr c,.done
        inc a
.done:
        pop de
        ret

; FN_DOLLAR -- P12.5b: the current token names a function: name$ becomes a plain name that keeps the '$' (the label's name is name$, so f and f$ are two functions).
FN_DOLLAR:
        ld a,(TOK_TYPE)
        cp TOK_STR_IDENT
        ret nz
        ld hl,TOK_LEN
        inc (hl)
        ld a,TOK_IDENT
        ld (TOK_TYPE),a
        ret

; IS_STR_START -- P12.5b: does the current token start a string: a literal, a name$, or FN and a name$? Z = yes (A = the token for the first two). Destroys AF, HL.
IS_STR_START:
        ld a,(TOK_TYPE)
        cp TOK_STRING
        ret z
        cp TOK_STR_IDENT
        ret z
        cp TOK_KW_FN
        ret nz
        ld hl,(SRC_PTR)
.sp:
        ld a,(hl)
        inc hl
        cp ' '
        jr z,.sp
.name:
        cp '$'
        ret z
        cp '_'
        jr z,.more
        cp '0'
        jr c,.no
        cp '9'+1
        jr c,.more
        and $DF
        cp 'A'
        jr c,.no
        cp 'Z'+1
        jr nc,.no
.more:
        ld a,(hl)
        inc hl
        jr .name
.no:
        or 1
        ret

; ARR_MARK -- P12.5b: is the current token a name with an array mark, '(' ')' or '(' commas ')' (at most four dimensions)? The mark is read from the source text, not as tokens (TOK_NAME stays good).
; Carry set: no. Else B = the array kind, or 0 when the name is a built-in function's (PI(), INKEY$()); C = the commas; DE = the source just past the ')'. Destroys AF, HL.
ARR_MARK:
        ld a,(TOK_TYPE)
        ld b,SYM_K_ARR
        cp TOK_IDENT
        jr z,.name
        ld b,SYM_K_SARR
        cp TOK_STR_IDENT
        jr nz,.no
.name:
        ld hl,(SRC_PTR)
        call .ch
        cp '('
        jr nz,.no
        ld c,0
.l:
        call .ch
        cp ')'
        jr z,.yes
        cp ','
        jr nz,.no
        inc c
        bit 2,c
        jr z,.l
.no:
        scf
        ret
.yes:
        push hl
        push bc
        call BUILTIN_FN_FIND    ; carry = a function: E bit 7 set = its result is a string
        pop bc
        jr nc,.arr
        ld a,b
        rrca                    ; bit 7 = a string name
        xor e
        and $80
        jr nz,.arr
        ld b,a                  ; 0: the function
.arr:
        pop de
        or a
        ret
.ch:
        ld a,(hl)
        inc hl
        cp ' '
        jr z,.ch
        ret

; HEAD_ARR -- P12.5b: an array in a head, B = its kind, C = the commas: its symbol is found, or added with that many dimensions and no DIM. Another number of dimensions: error 38.
; Out: BC = the head list's id word (id, bits 12-13 the kind, bits 14-15 the dimensions - 1); carry set = an error was raised.
HEAD_ARR:
        push bc
        call TOK_NAME_LOAD
        pop de
        push de
        ld c,d
        call ARRSYM_GET         ; HL = the extra fields, A = the index, D = its h
        pop bc                  ; B = the kind, C = the commas
        ret c
        ld e,a
        inc c                   ; the dimensions
        ld a,(hl)
        or a
        jr z,.set
        cp c
        jr z,.same
        ld a,38
        scf
        jp COMPILE_RAISE_ERROR
.set:
        ld (hl),c
.same:
        ld a,c
        dec a
        rrca
        rrca
        ld c,a
        ld a,b
        add a,a
        add a,a
        add a,a
        add a,a
        or c
        or d
        ld b,a
        ld c,e
        or a
        ret

; ARG_ARRAY -- P12.5b: an array argument, B = its kind, C = the commas, DE = the source past the mark: [125][kind][lo][h] (PUSH REF). Never DIM'd or named in a head before: error 42; other commas: 41.
; Sets STR_ARG to 2 x the kind and leaves the token after the mark current.
ARG_ARRAY:
        push de
        push bc
        call TOK_NAME_LOAD
        pop de                  ; D = the kind, E = the commas
        push de
        ld c,d
        call ARRSYM_LOOKUP.kind ; A = the index, E = the dimensions, C = the kind | h << 4
        pop hl                  ; H = the kind, L = the commas
        jr nc,.found
        ld a,42
        jr .err
.found:
        ld d,a
        ld a,e
        dec a
        cp l
        ld a,41
        jr nz,.err
        ld a,c
        rrca
        rrca
        rrca
        rrca
        and $0F
        ld b,a
        ld c,d                  ; BC = the id
        ld a,h
        add a,a
        ld (STR_ARG),a
        ld a,h
        call EMIT_STR_OP
        call EMIT_WIDE
        pop hl
        ld (SRC_PTR),hl
        rst $08                 ; consume the name (and its mark)
        ret
.err:
        pop hl
        jp COMPILE_RAISE_ERROR

; ===========================================================================
; COMPILE_DEF_FN — DEF FN name(p1, p2 ...) = expr (post-R9 reintegration,
; docs/deffn_design/README.md). PROC's own compile-once JMP-skip +
; LABEL_DEFINE-at-the-real-entry-position + PARAM_BIND/PARAM_UNBIND shape
; (see rom/exrom_v2_vm_core.asm's own header on VM_PARAM_SAVE_SP). The one
; real difference: the body is a single EXPR, not a statement list, and its
; result is left on the VM operand stack across RET_DEFFN on purpose --
; exactly what FN's own call-site factor needs (see .udf_call in
; COMPILE_FACTOR below).
; ===========================================================================
COMPILE_DEF_FN:
        rst $08                 ; consume DEF
        call EXPECT
        DB TOK_KW_FN, 49|$80   ; expected FN after DEF | consume FN
        call FN_DOLLAR
        call EXPECT
        DB TOK_IDENT, 50   ; expected a function name
        call STASH_IDENT_NAME
        rst $08                 ; consume the function name
        ld a,52        ; QUAL shrink: inlined EMIT_OP_JMP_DEFFN
        call SKIP_OPEN
        call EXPECT
        DB TOK_LPAREN, 51|$80   ; expected '(' after a name | consume '('
        ld hl,DEF_BODY
        ld a,33                 ; the head errors are 52 and 53
        jp LIST_FRAME

DEF_BODY:
        call PARSE_HEAD
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        call EXPECT
        DB TOK_ASSIGN, 54   ; expected '=' before body
        ; define the CALL-entry label HERE -- at the PARAM_BIND position,
        ; the real call target -- same convention PROC_BODY's own
        ; identical comment already established.
        call HEAD_DEFINE
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        call EMIT_BINDS
        ld a,(STMT_IDENT_NAME_LEN)     ; P12.5b: does the name end in '$' (a string function)?
        dec a
        add a,LOW STMT_IDENT_NAME_BUF
        ld l,a
        adc a,HIGH STMT_IDENT_NAME_BUF
        sub l
        ld h,a
        ld a,(hl)
        cp '$'
        jr z,.string
        rst $08                 ; consume '=', prime the body expr's own
                                  ; first token
        call COMPILE_EXPR       ; body -> result left on the VM operand
                                  ; stack, on purpose (RET_DEFFN pops
                                  ; nothing else)
        call CHK_ERR           ; RC shrink: return if a compile error is pending
        call EMIT_FLOAT_COPY     ; P12.5: a float result may refer to a parameter's own slot, which UNBIND restores under it (f(x) = x, f(x) = ABS(x)): copy it first
        jr .unbind
.string:
        rst $08                 ; consume '='
        call COMPILE_STR_EXPR
        call CHK_ERR
        ld a,1                  ; [125][1]: f$(s$) = s$ would else return the variable that UNBIND frees
        call EMIT_STR_OP
        rst $20
.unbind:
        call EMIT_UNBINDS
        ld a,54        ; QUAL shrink: inlined EMIT_OP_RET_DEFFN
        rst $20
        jp SKIP_CLOSE

; COMPILE_TEST_ARGTYPE_BIT removed (bounded ROM consolidation pass) --
; was byte-identical to rom/exrom_v2_decompiler.asm's own DECOMP_TEST_
; ARGTYPE_BIT; both now share ONE real copy, rom/exrom_v2_vm_core.asm's
; own VM_TEST_ARGTYPE_BIT (see that routine's own header for the full
; account, including the real C-register clobber bug originally found
; and fixed in the decompiler's own copy of this logic). COMPILE_EXT_
; CALL's own call site below was updated to call it there instead.

; COMPILE_RAISE_ERROR -- bounded ROM consolidation pass: 41 separate
; "ld a,N / ld (COMPILE_ERROR_CODE),a / ret" sites (each 6 bytes) across
; this file were mechanically identical past the literal error code --
; replaced with "ld a,N / jp COMPILE_RAISE_ERROR" (5 bytes) sharing
; this one real tail. A tail JUMP (not call): each site's own `ret` was
; returning to THAT SITE's own caller, not to itself, so this must be
; reached via `jp`, whose own `ret` then pops the SAME return address
; already on the stack -- semantically identical to the original inline
; "set the code, then ret" either way. The other ~13 error sites in
; this file do MORE than just set-and-return (e.g. popping a saved
; value, jumping to shared cleanup) and were deliberately left alone --
; only the exact "set-then-immediately-return" shape was touched.
; Input: A = error code. Destroys: nothing else.
COMPILE_RAISE_ERROR:
        push hl                 ; preserves every register (callers continue
        ld hl,COMPILE_ERROR_CODE ; after an error and some keep B/C live)
        inc (hl)                ; R10.7 P0: the FIRST error is the real one; a
        dec (hl)                ; cascade of follow-on errors must not replace
        jr nz,.keep             ; it (the nesting guard below relies on this)
        ld (hl),a
.keep:
        pop hl
        ret

; COMPILE_STACK_CHECK -- R10.7 P0. The compiler recurses on the Z80 stack
; (parentheses, IF blocks, unary chains). Nothing used to stop a deeply
; nested program from running the stack down into the package window at
; $F400-$F7FF. Returns carry set (after raising error 60) when SP is below
; V2_COMPILE_STACK_FLOOR; the caller returns at once without recursing, and
; the first-error-wins rule in COMPILE_RAISE_ERROR keeps code 60 as the
; reported error. Floor $FA00 leaves 512 bytes above the package window for
; unguarded NOT chains (<= 127 chars at 4 characters a level: P6.1 guards the unary minus, 2 B a level), helper calls and interrupts.
; MEASURED: 12 nested parentheses used 174 bytes (12-14 B per level).
COMPILE_STACK_CHECK:
        IFDEF V2_PRODUCTION     ; LeapNext P4.4: the compiler is entered through the far-call gate, so SP is B3_GATE_STACK below Leap's at every level: added back, the nesting limits stay Leap's
        ld hl,B3_GATE_STACK + 2    ; P6.2: + the 2 B of COMPILE_PROGRAM_X's call frame (the exit stub, symtab.asm): the nesting limits stay Leap's except block IF: 4 B a level since P6.5 (317 levels; class N retired)
        ELSE
        ld hl,0
        ENDIF
        add hl,sp
        ld a,h
        cp V2_COMPILE_STACK_FLOOR >> 8
        ret nc
        ld a,60
        call COMPILE_RAISE_ERROR
        scf
        ret
    DS 5,0                      ; P12.5b pad: never run; no instruction starts at a watched address (t1:p33-banks-watched)
V2_COMPILE_STACK_FLOOR: equ $FA00

COMPILER_END:
