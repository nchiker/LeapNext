; P12.5b size picks (docs/parts/P12.5b_size_review.md): cold compiler routines moved out of bank 3, which keeps a far-call stub at each site. Far entries at the top of bank 2 (include/ln_srcapi.inc).
; No RST $08/$20 here (they jump to bank 3's table while bank 2 is shown). Slot 2 / slot 4 are shown by the helpers below, copies of bank 3's.

; CC_SHOW -- A = L: slot 2 shows the bank of L (CS_SHOW's copy). Keeps BC, DE, HL; destroys AF.
CC_SHOW:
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

; CC_RAISE -- A = the compile error; the first error is kept (COMPILE_RAISE_ERROR's copy). Keeps every register.
CC_RAISE:
        push hl
        ld hl,COMPILE_ERROR_CODE
        inc (hl)
        dec (hl)
        jr nz,.keep
        ld (hl),a
.keep:
        pop hl
        ret

; LABEL_CHECK_ALL_X -- after the compile: raise error 7 if any label was
; referenced but never defined.
LABEL_CHECK_ALL_X:
        ld hl,(SYM_NREC)
        ld a,h
        or l
        ret z
        ld a,CS_L0
        ld d,a
        call CC_SHOW
        ld hl,CS_LOG0
.rec:
        ld a,(hl)
        or a
        jr z,.eb
        ld c,a                  ; C = rec_len
        inc hl
        ld a,(hl)               ; kind
        dec hl
        cp SYM_K_LAB
        jr nz,.next
        push hl
        ld b,0
        add hl,bc
        dec hl                  ; flags = last byte of the record
        ld a,(hl)
        pop hl
        and 1                   ; defined
        jr nz,.next
        ld a,7
        jp CC_RAISE
.next:
        ld a,c
        add a,l
        ld l,a
        jr nc,.rec
        inc h
        jr .rec
.eb:
        ld a,(SYM_END_V+2)
        cp d
        ret z
        dec d
        ld a,d
        call CC_SHOW
        ld hl,CS_LOWIN
        jr .rec

; CC_MAP_E -- slot 4 shows the bank EMIT_BANK (CMAP_E's copy). Destroys AF, E.
CC_MAP_E:
        call CHIP_IDLE
        ld a,(EMIT_BANK)
        ld e,a
        jp MAP_S4

        DS 2, $FF                ; P12.5b: a pad (ln_src.inc's note)
; CODE_CLOSE_X -- the far jump at the end of the bank, the fill, the next bank. The next bank is the trailer's `next` when the bank has one (a session statement
; that closed it was undone: M3, D13: no second claim), else a claim from the manager above the floor (refused = error 55). A fresh claim is linked at once and its
; trailer written at once (no BREAK poll between, M7). Destroys AF, BC, DE, HL.
CODE_CLOSE_X:
        ld a,(COMPILE_ERROR_CODE)
        or a
        ret nz                  ; a compile error (the map was full): no close
        ld a,(CODE_TRAILER)
        cp CODE_NONE
        ld c,0                  ; C = 0: reuse
        jr nz,.have
        call FARCALL
        DB 0
        DW MGR_E_CLAIM_CODE
        jr nc,.got
.full:
        ld a,55                 ; no code bank can be claimed, or no room for the far jump
        ld (COMPILE_ERROR_CODE),a
        ret
.got:
        ld hl,CODE_NB
        inc (hl)
        ld (CODE_TRAILER),a     ; linked from this bank
        ld c,1                  ; C = 1: fresh
.have:
        ld b,a                  ; B = the next bank
        ld hl,(LM_PTR)          ; the room left below the line map: the far jump needs CODE_FAR_JMP bytes (one very long line can leave 0-3 with no error yet)
        ld de,(EMIT_PTR)
        or a
        sbc hl,de
        jr c,.full
        ld de,CODE_FAR_JMP
        sbc hl,de               ; (carry clear here)
        jr c,.full
        ex de,hl                ; DE = the bytes to fill after the far jump
        ld hl,(EMIT_PTR)
        ld (hl),6               ; JMP [$8000][next]
        inc hl
        ld (hl),0
        inc hl
        ld (hl),$80
        inc hl
        ld (hl),b
        inc hl                  ; the waste from here to the map: opcode 34 (illegal), so a stray fall-through is an error, not an end
        ld a,d
        or e
        jr z,.nofill
        push bc
        ld b,d
        ld c,e                  ; BC = the bytes to fill
        ld (hl),34
        dec bc
        ld a,b
        or c
        jr z,.one
        ld d,h
        ld e,l
        inc de
        ldir
.one:
        pop bc
.nofill:
        ld a,b
        ld (EMIT_BANK),a
        ld hl,EMIT_IDX
        inc (hl)
        call CC_MAP_E           ; B and C are kept
        ld hl,CODE_TRAILER
        dec c
        jr nz,.reuse
        ld (hl),CODE_NONE       ; a fresh bank: no next, written before anything can read it
.reuse:
        inc hl
        ld a,(EMIT_IDX)
        ld (hl),a
        inc hl
        ld de,(LEX_LINE)        ; the first line whose code starts here
        ld (hl),e
        inc hl
        ld (hl),d
        ld hl,V2_CODE_BASE
        ld (EMIT_PTR),hl
        ld (LM_START),hl
        ld hl,CODE_MAP_TOP
        ld (LM_PTR),hl
        ld hl,0
        ld (CMP_END),hl         ; a stale relational end in the old bank must not match the new bank's first bytes
        ret

; CINIT_X -- COMPILER_INIT's part before the compile stack: the empty table, the first code bank, an empty line map. Destroys AF, BC, DE, HL.
CINIT_X:
        call SYM_RESET_X         ; R10.7 P2: empty tagged symbol table
        call CODE_BEGIN_X        ; P6.3: the code banks of the last compile go back; the first bank, its trailer
        ld hl,CODE_MAP_TOP       ; P4.8: an empty line map (not in the session init: the stored program's map stays)
        ld (LM_PTR),hl
        ld hl,V2_CODE_BASE
        ld (LM_START),hl
        ld a,1
        ld (LM_OK),a
        ret

; SYM_RESET_X -- empty table, counts zeroed. Destroys: AF, BC, DE, HL. Flags kept (V2_STORE_EDIT's PROGRAM FULL carry).
SYM_RESET_X:
        ld hl,SYM_COUNTS_H
        ld de,SYM_COUNTS_H+1
        ld bc,11
        ld (hl),b
        ldir                    ; the count high bytes (5), the counts (5) and SYM_NREC (2) := 0 (BC = 0): one contiguous run
        ld h,b
        ld l,c
        ld (HASH_N),hl
        ld a,c
        ld (SYM_HASHON),a
        ld (SESS_VALID),a       ; RC: a new symbol table ends the variable session (any edit, LOAD, NEW, or a compile of the stored program)
        ld hl,CS_LOG0
        ld (SYM_END_V),hl
        ld a,CS_L0
        ld (SYM_END_V+2),a
        ret

; SYMREL_X -- the edit/LOAD/NEW entry (B3_E_SYM_RESET): the reset, then the compile banks go back (carry kept, M3).
SYMREL_X:
        call SYM_RESET_X
        call CODE_RELEASE_X        ; P6.3: the edit/LOAD/NEW entry also gives the code banks back (the flags are kept)
        push af
        ld a,(MGR_CSP_N)
        or a
        jr z,.done
        ld a,MGR_H_CSP
        call FARCALL
        DB 0
        DW MGR_E_RELEASE
.done:
        pop af
        ret

; CODE_BEGIN_X -- the start of a compile of the stored program: the chain of the last one is released (CODE_NB is the authority, 0 = nothing held), the first
; bank is the first code bank, its trailer is [none][0][first line 0]. Destroys AF, BC, DE, HL.
CODE_BEGIN_X:
        call CODE_RELEASE_X
        ld a,(CODE_HEAD)
        ld (EMIT_BANK),a
        xor a
        ld (EMIT_IDX),a
        call CC_MAP_E
        ld hl,CODE_TRAILER
        ld (hl),CODE_NONE
        inc hl
        ld (hl),0
        inc hl
        ld (hl),0
        inc hl
        ld (hl),0
        ret
; CODE_RELEASE_X -- every code bank beyond the first goes back to the manager (bank 0 walks the chain). Keeps the flags (V2_STORE_EDIT's PROGRAM FULL carry) and
; every register. Slot 4 shows the first bank afterwards.
CODE_RELEASE_X:
        push af
        ld a,(CODE_NB)
        or a
        jr z,.none
        push bc
        push de
        push hl
        call FARCALL
        DB 0
        DW MGR_E_RELEASE_CODE
        pop hl
        pop de
        pop bc
.none:
        pop af
        ret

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
; P6.1 (docs/parts/P6.1.md 2.9, plan review H2/D8): the reader walks the source blocks. Slot 3 shows block CHUNK_BLK (CHUNK_REFILL mapped it); CHUNK_NEXT_REC is the WINDOW address of the next record
; ($6008 up). The text is copied by its length field (LDIR); a record longer than 255 characters (+ the CR = 256) -- a corrupt block, never an edit -- is compile error 70, the EOF NUL is written and the
; reader stops, so the buffer (CHUNK_SIZE 264) is never overrun. The end of a block steps to SB_NEXT (one more map, once a block); the end of the chain is the EOF NUL as before.
CHUNK_APPEND_ONE_RECORD_X:
        ld hl,(CHUNK_NEXT_REC)
        ld c,(hl)
        inc hl
        ld b,(hl)
        inc hl                   ; BC = the record's length (text + CR), HL = its text
        ld a,b
        or c
        jr z,.too_long           ; a zero length is not a record
        ld a,b
        cp 2
        jr nc,.too_long
        cp 1
        jr nz,.len_ok
        ld a,c
        or a
        jr nz,.too_long          ; more than 256
.len_ok:
        dec bc                   ; BC = the text
        ld de,(CHUNK_FILL_PTR)
        ld a,b
        or c
        jr z,.copied
        ldir
.copied:
        inc hl                   ; past the CR: the next record's window address (checked against the block's end below)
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
        ld (CHUNK_FILL_PTR),de
        ld de,(SRC_WIN + 4)      ; SB_USED
        push hl
        ld hl,SRC_REC
        add hl,de
        ex de,hl                 ; DE = the end of this block's records
        pop hl
        ld a,l
        sub e
        ld a,h
        sbc a,d
        jr c,.more               ; still inside the block
        ld a,(SRC_WIN)           ; SB_NEXT
        cp $FF
        jr z,.eof
        ld (CHUNK_BLK),a
        call CHIP_IDLE           ; R8: the engine idle before a slot write
        ld a,(CHUNK_BLK)
        ld e,a
        call MAP_S3
        ld hl,SRC_REC
.more:
        ld (CHUNK_NEXT_REC),hl
        ret
.too_long:
        ld a,70
        call CC_RAISE            ; keeps every register; the first error wins
.eof:
        ld hl,0
        ld (CHUNK_NEXT_REC),hl
        ld de,(CHUNK_FILL_PTR)   ; the true EOF $00 sentinel, inside the remainder every later compaction keeps (R10.7 Phase 6 fix: FILL_PTR moves past it)
        xor a
        ld (de),a
        inc de
        ld (CHUNK_FILL_PTR),de
        ret
; ============================================================================
; CHUNK_REFILL_X -- shared refill core for both the between-token top-up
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
CHUNK_REFILL_X:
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
        ld hl,(CHUNK_NEXT_REC)   ; P6.1: nothing more to read, or the margin already met: no map at all
        ld a,h
        or l
        ret z
        ld hl,(CHUNK_FILL_PTR)
        ld de,CHUNK_BUF + CHUNK_MARGIN
        or a
        sbc hl,de
        ret nc
        call CHIP_IDLE           ; one map pair a refill (PLAN 1.5 "Source"; P6.0): slot 3 shows the block while the records are copied, the pool pair is put back before the return
        ld a,(CHUNK_BLK)
        ld e,a
        call MAP_S3
.fill_loop:
        call CHUNK_APPEND_ONE_RECORD_X
        ld hl,(CHUNK_NEXT_REC)
        ld a,h
        or l
        jr z,.unmap
        ld hl,(CHUNK_FILL_PTR)
        ld de,CHUNK_BUF + CHUNK_MARGIN
        or a
        sbc hl,de
        jr c,.fill_loop
.unmap:
        call CHIP_IDLE
        jp MAP_P3
