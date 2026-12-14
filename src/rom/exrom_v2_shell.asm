; R9 production V2 interaction. The generic plain-text line store is the
; durable program; VM_CODE_BASE is regenerated from it on every RUN.
V2_WORK_PTR EQU RAM_SHELL
V2_WORK_INDEX EQU RAM_SHELL + $02
; The retained EXROM editor's LEFT/RIGHT fast path reads this shared row.
; P2.1: the package ABI and the tape format versions (include/v2_package_abi.inc) are gone.
; R10 correction: single-error return-to-line (docs/POST_R9_
; SEMANTIC_MILESTONE.md's own editor-audit findings). Placed in the
; $BE84-$BED7 reserved gap (R9_CUTOVER_LEDGER.md's RAM table) -- fixed
; EQUs, not sequential sysvars.inc offsets, so this costs no address
; shift anywhere else.
V2_RUN_IS_STORED EQU RAM_SHELL + $14    ; 1 = the just-attempted RUN compiled from
                                ; the stored line-store via V2_BUILD_
                                ; SOURCE (V2_RUN_STORED); 0 = an
                                ; immediate colon-statement compiled
                                ; from EDIT_LINE_BUF (V2_RUN_IMMEDIATE),
                                ; which has no separate stored line to
                                ; jump to
V2_ERR_TARGET_OFS EQU RAM_SHELL + $15   ; V2_JUMP_TO_ERROR_LINE's own target
                                ; staging-buffer byte offset (2 bytes)
V2_ERR_RUN_COUNT EQU RAM_SHELL + $17    ; V2_JUMP_TO_ERROR_LINE's own running
                                ; staged-byte counter (2 bytes)

; R10 keyword-bolding: same documented $BE84-$BED7 reserved gap,
; placed right after the single-error return-to-line block above
; (both were prototyped in parallel, independently, and originally
; claimed the same $BE84 start address -- a trivial relocation, not a
; design conflict). V2_DRAW_BOLD_ENABLE gates V2_DRAW_TEXT's own
; bold-vs-plain dispatch per caller (LIST/settled rows: on; the
; actively-edited row: off, matching V1's own established UX -- see
; V2_KW_DETECT_SPANS's own header). KW_SPAN_TABLE holds up to
; KW_SPAN_MAX [start_offset][length] pairs, silently capped like this
; project's other small bounded tables.
    INCLUDE "include/ln_kwcells.inc"     ; the highlighter's cells (bank 4 writes them, V2_KW_OFFSET_BOLD reads them)
; ($BE96 + 8*2 = $BEA6 -- next free byte for the status-line block
; below)

; R10 status-line/error-display: same shared gap, placed right after
; the keyword-bolding block above (also originally claimed $BE84
; independently).
                              ; V2_STATUS_BUF ($BEA8): include/v2_layout.inc (VER)
; ($BEA8 + 20 = $BEBC -- 28 bytes of the original 84-byte gap
; ($BE84-$BED7) remain free after all three R10 editor additions)

; (P2.1: V2_NAME_*, V2_REQUEST_TYPE, V2_PACKAGE_LEN, V2_ARRAY_NAME_*, V2_ARRAY_IS_STR, V2_CODE_START/LEN, the SAVE/LOAD
; parse cells at $BE7C-$BE7F, $BE81-$BE83, $BEBC-$BEBF, $BEC7-$BECA, are unused now and not reused; P4.10 reuses $BEBC alone, V2_MSG_LINE.)

V2_COMMAND_LOOP:
    call V2_RESET_DISPLAY        ; STUDY (U6): the same reset now also runs on every return to the editor
    call KTAB_GFX_CLS            ; P4.7a: after the reset, so the chip is not started and cleared in mode 2 first
    call V2_RESET_EDIT
    rst $30                      ; P4.7b: the key ring empty, no command history
    DB 4
    DW B4_E_KQINIT
    rst $30
    DB 4
    DW B4_E_EDSTAT               ; VER: the ROM's version on row 23 (V2_VER_FLAG, armed by V2_COLD_START), up
                                 ; before the chime's first note and kept to the first key's redraw
    call STARTUP_CHIME          ; R10.7: one-time boot chime -- this is
                                  ; V2_COMMAND_LOOP's own one-time head,
                                  ; reached only from V2_EXROM_ENTRY, NOT
                                  ; the .loop re-entry point below that
                                  ; NEW/every return-to-editor actually
                                  ; uses (see V2_EXROM_ENTRY's own single
                                  ; caller, confirmed via `grep -n
                                  ; V2_COMMAND_LOOP rom/*.asm`)
.loop:
    xor a
    ld (V2_MSG_LINE),a           ; P4.10 (RAM holds noise on hardware)
    call MGR_STMT_DROP           ; P5.1: the catch-all: no statement claim survives a command (shell errors and BREAK pass no error path)
    call V2_RESET_DISPLAY        ; STUDY (U6): video mode 0, white border, default colour state
    rst $30
    DB 4
    DW B4_E_ED_INIT
    call V2_LOAD_EDIT
.reenter:                       ; STUDY (D9b): PROGRAM FULL comes back here, not to .loop,
                                ; so the typed line (EDIT_LINE_BUF, hooks) survives
    call V2_POS_IS_APPEND
    jr nz,.edit_existing
    ld hl,(PROG_END)
.edit_existing:
    rst $30
    DB 4
    DW B4_E_ED_ENTER
    call V2_EDIT_IS_BLANK        ; P4.12: an untouched indent is an empty line
    jr z,.loop
    call V2_INDENT_OFF           ; P4.12: `  run` is RUN
    ld a,(EDIT_LINE_BUF)
    or a
    jr z,.store                  ; only spaces, on a line with text
    call V2_DISPATCH             ; ED3: a command runs on any line, not only the last; the line's record
    jr c,.store                  ; is not touched (.loop reloads its text)
    ld a,(KQ_W)                  ; P4.7b: keys typed ahead behind a command are dropped (LIST, NEW, a RUN that ends without a message)
    ld (KQ_R),a
    xor a
    ld (V2_SCR_OK),a             ; P4.7c: a command: the next redraw draws everything
    ld (UNDO_OK),a               ; P4.7d: and the deleted-line copy is gone (FILL may have used its bytes)
    jr .loop
.store:
    call V2_INDENT_ON            ; P4.12: not a command: the line keeps its indent
    call V2_STORE_EDIT           ; STUDY: the store sequence is now shared with V2_NAV_COMMIT
    jr c,.no_space
    call V2_POS_IS_APPEND
    jr nz,.advance
    call V2_COUNT_LINES
    ld (CUR_EDIT_INDEX),de
    jr .loop
.advance:
    ld hl,(CUR_EDIT_INDEX)
    inc hl
    ld (CUR_EDIT_INDEX),hl
    call V2_SET_EDIT_FROM_INDEX
    jr .loop
.no_space:
    ld hl,V2_MSG_FULL
    call V2_SHOW_MESSAGE
    jr .reenter                  ; STUDY (D9b): keep the typed line (was `jr .loop`)

; STUDY (D9): store EDIT_LINE_BUF at CUR_EDIT_POS (replace) or at PROG_END (append).
; Out: carry set = PROGRAM FULL.  The V2_CLEAR_ARRAYS pair is unchanged from the command loop.
V2_STORE_EDIT:
    call V2_CLEAR_ARRAYS         ; a previous RUN lowered VARS_START (its run-time
                                   ; tables); restore the ceiling before the fit check
    call V2_TOKENIZE
    call V2_POS_IS_APPEND
    jr nz,.have_pos
    ld hl,(PROG_END)
.have_pos:
    ld de,TOKEN_BUF
    call KTAB_MEM_LINE_STORE
    call V2_CLEAR_ARRAYS         ; R10.7 P0: discard DIM'd arrays AFTER the store; keeps carry
    jp V2_POLL                   ; P4.7b: key poll after the store; keeps carry

; STUDY (U6): the editor's display state: attribute state variables, border, video mode 0.
V2_RESET_DISPLAY:
    xor a
    ld (CURRENT_INK),a
    ld (CURRENT_BRIGHT),a
    ld (CURRENT_FLASH),a
    ld (CURRENT_INVERSE),a
    ld (CURRENT_OVER),a
    ld a,7
    ld (CURRENT_PAPER),a
    call KTAB_GFX_SET_BORDER
    xor a
    jp KTAB_GFX_SET_MODE

; Convert EDIT_LINE_BUF into the generic record format. This is the same
; verbatim copy V1 called tokenization, with no V1 language processing.
V2_TOKENIZE:
    ld hl,EDIT_LINE_BUF
    ld b,0
.count:
    ld a,(hl)
    or a
    jr z,.counted
    inc hl
    inc b
    jr .count
.counted:
    ld a,b
    inc a
    ld (TOKEN_BUF),a
    xor a
    ld (TOKEN_BUF+1),a
    ld hl,EDIT_LINE_BUF
    ld de,TOKEN_BUF+2
    ld a,b
    or a
    jr z,.end
.copy:
    ld a,(hl)
    ld (de),a
    inc hl
    inc de
    djnz .copy
.end:
    ld a,$0D
    ld (de),a
    ret

; ============================================================================
; STARTUP_CHIME -- R10.7: one-time boot acknowledgement, ported verbatim
; (same notes, same table, same values) from the sibling 2068-forth
; project's own STARTUP_CHIME (~/2068-forth/rom/forth_boot.asm), which
; already went through real live-audio (WAV/FFT) testing there: an old-
; Mac-style C4/E4/G4 chord, staggered entrance per AY channel with a
; volume ramp on attack/release so three square waves don't all snap on
; (and off) at once -- that produces an audible click plus clashing
; harmonics, not a clean chime (see 2068-forth's own header for the full
; before/after story). Same AY clock/period formula, same table-driven
; event walk. Two differences from the 2068-forth source, both just
; plumbing, not design: SOUND_EXROM (already EXROM-resident here, 1-16
; register range) in place of that project's SOUND_WRITE; and a direct
; (FRAMES) read in CHIME_DELAY below in place of a cross-ROM
; INT_GET_FRAMES call -- INT_GET_FRAMES itself lives in kernel/
; interrupt.asm, which is Home-resident and not reachable from EXROM
; without new KTAB plumbing, while FRAMES is a plain RAM sysvar already
; read directly from EXROM elsewhere (rom/exrom_payload.asm), so no new
; KTAB entry is needed for this.
;
; Channel A's tone-period FINE byte is chip register 0 -- SOUND_EXROM's
; own 1-16 range check (same real-ROM-derived range as 2068-forth's
; SOUND_WRITE) can never reach it, so it's written directly via OUT
; here, same as the 2068-forth original -- boot code writing the chip
; directly, not a violation of SOUND_EXROM's own public range contract.
;
; Called once from V2_COMMAND_LOOP's own one-time head (see that call
; site's own comment) -- never from .loop, so this never replays on
; NEW or any other return to the editor.
; ============================================================================
    IFDEF V2_MAINT_CHIME_B
; MAINT (chime B): the same three notes (C4, E4, G4) one after another on channel A through
; BEEP's own player; leaves the AY as the original chime did (R7 = $F8, R8-R10 = 0).
STARTUP_CHIME:
    ld   bc, $07F8
    call SOUND_EXROM                ; R7: tones on, noise off (as the original chime)
    ld   bc, $0900
    call SOUND_EXROM                ; R9 = 0
    inc  b
    call SOUND_EXROM                ; R10 = 0: channels B and C silent
    ld   hl, 421                    ; C4: 110250 / 261.63
    ld   de, 8
    call AY_BEEP_PLAY
    ld   hl, 334                    ; E4
    ld   de, 8
    call AY_BEEP_PLAY
    ld   hl, 281                    ; G4
    ld   de, 24
    jp   AY_BEEP_PLAY

    ELSE
    IFDEF V2_MAINT_CHIME_C
; MAINT (chime C): the original chord (C4/E4/G4 on A/B/C, staggered entrance ramped 4-8-12,
; hold, release 8-4-0) generated by loops instead of an 78-byte register/value table, through
; SOUND_EXROM (B = register, C = value, both kept) and BEEP's frame wait.
STARTUP_CHIME:
    ld   hl, CHIME_REGS
    ld   b, 0
.init:
    ld   c, (hl)
    call SOUND_EXROM                ; R0-R10 from CHIME_REGS
    inc  hl
    inc  b
    ld   a, b
    cp   11
    jr   c, .init
    ld   b, 8                       ; attack: channel A, then B, then C
.chan:
    ld   c, 4
.up:
    call SOUND_EXROM                ; level 4, 8, 12, three frames each
    call .wait3
    ld   a, c
    add  a, 4
    ld   c, a
    cp   16
    jr   c, .up
    inc  b
    ld   a, b
    cp   11
    jr   c, .chan
    ld   de, 19                     ; hold the full chord (22 frames after C's last step)
    call AY_WAIT_FRAMES
    ld   c, 8                       ; release: all three at 8, then 4, then 0
.rel:
    ld   b, 8
.relch:
    call SOUND_EXROM
    inc  b
    ld   a, b
    cp   11
    jr   c, .relch
    call .wait3
    ld   a, c
    sub  4
    ld   c, a
    jr   nc, .rel
    ret
.wait3:
    ld   de, 3
    jp   AY_WAIT_FRAMES
CHIME_REGS:
    ; tone periods C4/E4/G4 (421, 334, 281), noise period, mixer (tones on, noise off), levels 0
    DB   165,1, 78,1, 25,1, 0, 248, 0,0,0

    ELSE
STARTUP_CHIME:
    IFNDEF V2_MAINT_CHIME_A
    ld   a, 0                       ; Channel A tone period, fine --
    out  (PORT_AY_REG), a           ; chip register 0, outside SOUND_
    ld   a, 165                     ; EXROM's own 1-16 range -- written
    out  (PORT_AY_DATA), a          ; directly instead
    ENDIF

    ld   hl, CHIME_TABLE
.loop:
    ld   a, (hl)
    inc  hl
    cp   $FE
    ret  z
    cp   $FF
    jr   z, .delay
    ld   b, a
    ld   a, (hl)
    inc  hl
    ld   c, a
    call SOUND_EXROM
    jr   .loop
.delay:
    IFDEF V2_MAINT_CHIME_A
    ld   e, (hl)                    ; MAINT (chime A): BEEP's frame wait
    inc  hl                         ; (AY_WAIT_FRAMES keeps HL)
    ld   d, 0
    call AY_WAIT_FRAMES
    ELSE
    ld   a, (hl)
    inc  hl
    ld   b, a
    push hl                         ; CHIME_DELAY destroys HL -- protect
    call CHIME_DELAY                ; the table pointer across the call
    pop  hl
    ENDIF
    jr   .loop

CHIME_TABLE:
    ; Channel A/B/C tone periods (C4/E4/G4, ~262/330/392 Hz); mixer (all
    ; three tones on, all noise off); all three channels silent until
    ; their own staggered attack below.
    IFDEF V2_MAINT_CHIME_A
    DB   0,165                      ; MAINT: SOUND_EXROM now takes register 0
    ENDIF
    DB   1,1,  2,78,  3,1,  4,25,  5,1,  7,248,  8,0,  9,0,  10,0
    ; staggered, ramped attack: A rolls in first, then B, then C, each
    ; fading up over 3 steps instead of snapping to full volume
    DB   8,4,  $FF,3,  8,8,  $FF,3,  8,12, $FF,3   ; gap before B enters
    DB   9,4,  $FF,3,  9,8,  $FF,3,  9,12, $FF,3   ; gap before C enters
    DB   10,4, $FF,3,  10,8, $FF,3,  10,12         ; full chord now sounding
    DB   $FF,22                      ; hold the full chord ~440ms
    ; release: all three fade down together
    DB   8,8,  9,8,  10,8,  $FF,3
    DB   8,4,  9,4,  10,4,  $FF,3
    DB   8,0,  9,0,  10,0            ; the AY holds its last register
                                     ; state indefinitely otherwise
    DB   $FE,0                       ; end of table

; CHIME_DELAY -- busy-waits until FRAMES has advanced by B ticks. Reads
; the FRAMES sysvar directly (see STARTUP_CHIME's own header for why,
; same as rom/exrom_payload.asm's existing precedent) instead of a
; cross-ROM INT_GET_FRAMES call.
; In: B = frame count. Destroys: AF, HL, DE
    IFNDEF V2_MAINT_CHIME_A
CHIME_DELAY:
    ld   h, 0
    ld   l, b
    ex   de, hl                     ; de = frame count to wait
    ld   hl, (FRAMES)               ; hl = current frames
    add  hl, de
    ex   de, hl                     ; de = target frame count
.wait:
    ld   hl, (FRAMES)               ; only touches hl -- de (target)
                                    ; survives across this loop
    or   a
    sbc  hl, de
    jr   c, .wait                   ; current < target -- keep waiting
    ret
    ENDIF

    ENDIF
    ENDIF

; STUDY (shrink): Z = the cursor is on the append line (CUR_EDIT_POS = $FFxx); HL = CUR_EDIT_POS
V2_POS_IS_APPEND:
    ld hl,(CUR_EDIT_POS)
    ld a,h
    cp $FF
    ret

V2_RESET_EDIT:
    ld hl,$FFFF
    ld (CUR_EDIT_POS),hl
    ld hl,0
    ld (CUR_EDIT_INDEX),hl
    ld (VIEW_TOP_INDEX),hl
    ret

; P4.7b: the two walks of the line store end in a key poll: on 1,000 lines each takes 4 to 5 frames, so there is a poll before and after every one.
V2_COUNT_LINES:
    call KTAB_MEM_LINE_FIRST
    ld de,0
.loop:
    ld a,h
    or l
    jr z,V2_POLL
    inc de
    push de
    call KTAB_MEM_LINE_NEXT
    pop de
    jr .loop

; Input DE = zero-based record index; returns HL=record or $FFFF sentinel.
V2_FIND_INDEX:
    ld (V2_WORK_INDEX),de
    call KTAB_MEM_LINE_FIRST
.loop:
    ld de,(V2_WORK_INDEX)
    ld a,d
    or e
    jr z,V2_POLL
    ld a,h
    or l
    jr z,.sentinel
    push hl
    ld hl,(V2_WORK_INDEX)
    dec hl
    ld (V2_WORK_INDEX),hl
    pop hl
    call KTAB_MEM_LINE_NEXT
    jr .loop
.sentinel:
    ld hl,$FFFF
    ; falls into V2_POLL (kept adjacent on purpose)

; P4.7b: the interrupt's latched key into the editor's ring (bank 4, B4_KEYPOLL). Keeps every register and the flags.
V2_POLL:
    rst $30
    DB 4
    DW B4_E_KEYPOLL
    ret

; V2_JUMP_TO_ERROR_LINE -- R10 single-error return-to-line (an
; intentional V2 design DIFFERENT from V1: V1's static checker could
; collect and let the user browse up to 16 compile-time errors
; (CHECK_ERROR_LIST); V2's compiler stops at the first error, same as
; before, and this routine returns the cursor directly to that one
; source line. Full multi-error collection would need real compiler
; resynchronization/recovery -- deliberately deferred, not accidentally
; lost; not attempted here).
;
; R10.9 Phase 2D (defect D4): the lexer now counts source lines itself
; (LEX_LINE: one per CR token or LF continuation marker, see LEX_COUNT_LINE
; in rom/exrom_v2_compiler.asm), so the failing line is simply that count --
; no walk of the line store to match a record pointer. (R10.7 compared against
; CHUNK_CUR_REC_PTR, the most recently *appended* record, which runs up to the
; 128-byte chunk margin ahead of the failing token: the cursor landed on a
; later line, or on the last one.) Bit 15 of LEX_LINE is the lexer's "CR not
; counted yet" flag and is masked off. An error raised at end of source (an
; unterminated PROC, block IF or FOR; an undefined label, which is only checked
; there) leaves the count equal to the number of lines: the cursor lands on the
; empty line after the last one, where the missing NEXT / ENDIF / ENDP / label
; would be typed (V2_FIND_INDEX answers $FFFF = "the append position").
;
; Sets CUR_EDIT_INDEX/CUR_EDIT_POS to the located line via
; V2_SET_EDIT_FROM_INDEX -- the same mechanism arrow-key navigation
; already uses. V2_REDRAW's own existing VIEW_TOP_INDEX auto-scroll
; (see its own header) then brings the line into view on the very next
; redraw; no separate scrolling logic is needed here.
; Destroys: AF, DE, HL.
V2_JUMP_TO_ERROR_LINE:
    ld hl,(LEX_LINE)
    res 7,h
    ld (CUR_EDIT_INDEX),hl
    ; falls through into V2_SET_EDIT_FROM_INDEX (kept adjacent on purpose)

V2_SET_EDIT_FROM_INDEX:
    ld de,(CUR_EDIT_INDEX)
    call V2_FIND_INDEX
    ld a,h
    or l
    jr nz,.found
    ld hl,$FFFF
.found:
    ld (CUR_EDIT_POS),hl
    jr V2_LOAD_EDIT

V2_LOAD_EDIT:
    call V2_POS_IS_APPEND
    jr nz,.existing
    xor a
    ld (EDIT_LINE_BUF),a
    call KTAB_MEM_LINE_FIRST     ; P4.12: a new line at the end copies the indent of the line above (one walk to the last record)
    ld a,h
    or l
    jr z,.reset
.last:
    push hl
    call KTAB_MEM_LINE_NEXT
    pop de
    ld a,h
    or l
    jr nz,.last
    call V2_POLL                 ; keeps DE
    ex de,hl
    jr .indent
.existing:
    inc hl
    inc hl
    ld de,EDIT_LINE_BUF
    ld b,127
.copy:
    ld a,(hl)
    cp $0D
    jr z,.terminate
    ld (de),a
    inc hl
    inc de
    djnz .copy
.terminate:
    xor a
    ld (de),a
    ld a,(EDIT_LINE_BUF)         ; P4.12: a blank line (an inserted one) shows the indent of the line below
    or a
    jr nz,.reset
    ld hl,(CUR_EDIT_POS)
    call KTAB_MEM_LINE_NEXT
    ld a,h
    or l
    jr z,.reset
.indent:                         ; HL = the record to copy from: its leading spaces, the cursor after them
    inc hl
    inc hl
    ld de,EDIT_LINE_BUF
    ld b,0
.sp:
    ld a,(hl)
    cp ' '
    jr nz,.done
    ld (de),a
    inc hl
    inc de
    inc b
    ld a,b
    cp 63                        ; at most 63: 64 would start the line on a second row
    jr c,.sp
.done:
    xor a
    ld (de),a
    ld (EDIT_BUF_OFFSET+1),a
    ld a,b
    ld (EDIT_BUF_OFFSET),a
    ret
.reset:
    ld hl,0
    ld (EDIT_BUF_OFFSET),hl
    ret

; Reuse the canonical EXROM editor's navigation hook and line-store API.
V2_NAV:
    cp EDIR_DELETE_LINE
    jr z,.delete
    cp EDIR_INSERT_LINE
    jp z,.insert
    cp EDIR_UNDO
    jp z,V2_NAV_UNDO
    cp EDIR_UP                   ; P4.7c: a move between rows of one wrapped line is done in the editor (bank 4, B4_WRAPPED_MOVE)
    jp z,.up
    cp EDIR_DOWN
    ret nz
.down:
    call V2_COUNT_LINES
    ld hl,(CUR_EDIT_INDEX)
    or a
    sbc hl,de
    ret nc
    call V2_NAV_COMMIT           ; STUDY (D9a): keep an uncommitted edit
    ret c
    ld hl,(CUR_EDIT_INDEX)
    inc hl
    ld (CUR_EDIT_INDEX),hl
    jp V2_SET_EDIT_FROM_INDEX
.up:
    ld hl,(CUR_EDIT_INDEX)
    ld a,h
    or l
    ret z
    call V2_NAV_COMMIT
    ret c
    ld hl,(CUR_EDIT_INDEX)
    dec hl
    ld (CUR_EDIT_INDEX),hl
    jp V2_SET_EDIT_FROM_INDEX
.delete:
    call V2_POS_IS_APPEND
    ret z
    xor a
    ld (LM_OK),a                 ; P4.8: the lines move; the line map is stale
    rst $30                      ; P4.7d: keep a copy of the record (keeps HL)
    DB 4
    DW B4_E_UNDOSAVE
    ld d,h
    ld e,l
    call KTAB_MEM_LINE_DELETE_RANGE
    call V2_COUNT_LINES
    ld hl,(CUR_EDIT_INDEX)
    or a
    sbc hl,de
    jr c,.delete_load
    ld (CUR_EDIT_INDEX),de
.delete_load:
    jp V2_SET_EDIT_FROM_INDEX
.insert:
    call V2_POS_IS_APPEND
    ret z
    call V2_NAV_COMMIT
    ret c
    xor a
    ld (LM_OK),a                 ; P4.8
    ld hl,(CUR_EDIT_POS)
    ld de,V2_BLANK_RECORD
    call KTAB_MEM_LINE_INSERT
    ret c
    jp V2_LOAD_EDIT
V2_BLANK_RECORD: DB 1,0,$0D
; P4.8: the editor's cursor to the line that raised the run-time error, if the map knows it.
V2_ERR_CURSOR:
    rst $30
    DB BANK_COMPILE
    DW B3_E_ERRLINE
    ret c
    ld a,2                       ; P4.11: the message is followed by " LINE n"
    ld (V2_MSG_LINE),a
    ld (CUR_EDIT_INDEX),hl
    jp V2_SET_EDIT_FROM_INDEX
; P4.7d: the deleted line goes back at its index (B4_ED_UNDO has seen that a copy is held). An uncommitted edit is kept first.
V2_NAV_UNDO:
    call V2_NAV_COMMIT
    ret c
    call V2_CLEAR_ARRAYS         ; as V2_STORE_EDIT: before the fit check, and after the insert
    ld de,(UNDO_INDEX)
    ld (CUR_EDIT_INDEX),de
    call V2_FIND_INDEX
    ld a,h
    or l
    jr nz,.have
    ld hl,(PROG_END)             ; the deleted line was the last one
.have:
    ld de,UNDO_REC
    call KTAB_MEM_LINE_INSERT
    jr c,V2_NAV_UNDO_FULL
    call V2_CLEAR_ARRAYS
    xor a
    ld (UNDO_OK),a
    call V2_POLL
    jp V2_SET_EDIT_FROM_INDEX
V2_NAV_UNDO_FULL:
    call V2_SET_EDIT_FROM_INDEX
    ld hl,V2_MSG_FULL
    jp V2_SHOW_MESSAGE

; P4.12: Z (and carry clear) = EDIT_LINE_BUF is empty, or holds only spaces on the append line or on a blank line. Destroys AF, HL.
V2_EDIT_IS_BLANK:
    ld hl,EDIT_LINE_BUF
    ld a,(hl)
    or a
    ret z
.sp:
    ld a,(hl)
    inc hl
    cp ' '
    jr z,.sp
    or a
    ret nz
    call V2_POS_IS_APPEND
    ret z
    inc hl
    inc hl
    ld a,(hl)
    cp $0D
    ret

; P4.12: the leading spaces off EDIT_LINE_BUF (V2_INDENT_N of them), and back on. Destroy AF, BC, DE, HL.
V2_INDENT_OFF:
    ld hl,EDIT_LINE_BUF
    ld b,0
.lead:
    ld a,(hl)
    cp ' '
    jr nz,.led
    inc hl
    inc b
    jr .lead
.led:
    ld a,b
    ld (V2_INDENT_N),a
    or a
    ret z
    ld de,EDIT_LINE_BUF
.down:
    ld a,(hl)
    ld (de),a
    inc hl
    inc de
    or a
    jr nz,.down
    ret
V2_INDENT_ON:
    ld a,(V2_INDENT_N)
    or a
    ret z
    ld c,a
    ld b,0
    ld hl,EDIT_LINE_BUF
    ld de,1                      ; bytes to move: the text and its null
.len:
    ld a,(hl)
    or a
    jr z,.got
    inc hl
    inc de
    jr .len
.got:
    push hl
    add hl,bc
    ex de,hl                     ; DE = the new end, HL = the count
    ld b,h
    ld c,l
    pop hl
    lddr
    ld a,(V2_INDENT_N)
    ld b,a
    ld hl,EDIT_LINE_BUF
.fill:
    ld (hl),' '
    inc hl
    djnz .fill
    ret

; STUDY (D9a): leaving a line with UP/DOWN/insert must not discard what was typed.  If the buffer is
; non-empty and differs from the stored record (or there is no record: the append line), store it first
; -- exactly what ENTER would store, minus command dispatch.  Out: carry set = PROGRAM FULL (message
; shown; the caller must not move, so the buffer and the cursor are kept).  After an append the index is
; that of the new append line, so UP then lands on the line just stored.
V2_NAV_COMMIT:
    call V2_EDIT_IS_BLANK
    ret z                        ; empty, or an untouched indent: ENTER ignores it too (carry clear)
    call V2_POS_IS_APPEND
    jr z,.differs                ; append line with text
    inc hl
    inc hl
    ld de,EDIT_LINE_BUF
.cmp:
    ld a,(de)
    or a
    jr z,.end
    cp (hl)
    jr nz,.differs
    inc hl
    inc de
    jr .cmp
.end:
    ld a,(hl)
    cp $0D
    ret z                        ; identical to the record (carry clear)
.differs:
    call V2_STORE_EDIT
    jr c,.full
    xor a
    ld (V2_REDRAW_SCOPE),a       ; STUDY: the store may have added a line (status count) -> full redraw next
    ld hl,(CUR_EDIT_POS)
    ld a,h
    inc a                        ; Z = append line (carry stays clear)
    ret nz
    call V2_COUNT_LINES
    ld (CUR_EDIT_INDEX),de
    or a
    ret
.full:
    ld hl,V2_MSG_FULL
    call V2_SHOW_MESSAGE
    scf
    ret

; R10.7 source-staging-architecture change (docs/R10_7_SOURCE_STAGING_
; ARCHITECTURE_AUDIT.md): V2_BUILD_SOURCE no longer flattens the whole
; stored program into V2_SOURCE_STAGE. It primes the small CHUNK_SIZE-byte
; rolling window instead; the lexer (rom/exrom_v2_compiler.asm) refills it
; one authoritative record at a time, via the HOME-resident CHUNK_REFILL,
; as it consumes the buffer. This file is EXROM-resident, CHUNK_REFILL is
; HOME-resident, hence the one new KTAB entry (KTAB_CHUNK_REFILL) for this
; single priming call -- CHUNK_REFILL's other two call sites are inside
; the lexer itself (same bank, direct, no trampoline needed).
V2_BUILD_SOURCE:
    call KTAB_MEM_LINE_FIRST
    ld (CHUNK_NEXT_REC),hl
    ld hl,CHUNK_BUF
    ld (SRC_PTR),hl
    ld (CHUNK_FILL_PTR),hl
    rst $30                  ; P4.4: the compiler is bank 3
    DB BANK_COMPILE
    DW KTAB_CHUNK_REFILL
    ret

V2_RUN_STORED:
    ld a,1
    ld (V2_RUN_IS_STORED),a
    call V2_COMPILE_STORED     ; RC: compiled at VM_CODE_BASE; Z = no error
    jr V2_COMPILE_RUN.result
; RC (session variables): an immediate statement runs in the session of the last RUN -- or of the
; program compiled now, when there is none (no RUN since the last edit). If the program does not
; compile, the statement runs alone, as before.
V2_RUN_IMMEDIATE:
    xor a
    ld (V2_RUN_IS_STORED),a   ; an immediate colon-statement has no
                                ; separate stored line to jump to
    call V2_ENSURE_SESSION
    jr nz,.alone
.session:
    ld hl,SYM_COUNTS
    ld de,SESS_SAVE
    ld bc,23
    ldir                         ; the counts and table bases before this statement
    ld hl,EDIT_LINE_BUF+1
    ld (SRC_PTR),hl
    rst $30                  ; P4.4: the compiler is bank 3
    DB BANK_COMPILE
    DW B3_E_INIT_SESSION
    ld hl,(SESS_CODE_END)
    ld (EMIT_PTR),hl
    rst $30                  ; P4.4: the compiler is bank 3
    DB BANK_COMPILE
    DW KTAB_COMPILE_PROGRAM
    ld a,(COMPILE_ERROR_CODE)
    or a
    jr nz,.undo
    ld a,(SYM_COUNTS+SYM_K_LAB)  ; a label, PROC or DEF FN defined here would point into code
    ld hl,SESS_SAVE+SYM_K_LAB    ; that the next statement overwrites: compile error 71
    cp (hl)
    ld a,71
    jr nz,.undo
    call ARR_RUN_CHECK           ; a new array name whose declared size differs from the stored
    jr c,.mismatch               ; array: refused before any table moves (error 65)
    call VM_INIT_SESSION
    ld a,(VM_HALTED)
    or a                         ; no room to carve the new variables' slots (error 64):
    call nz,V2_SESSION_UNDO      ; the session keeps its old tables, VM_RUN stops at once
    call z,ARR_RUN_BIND          ; stored arrays for any new array names (segment 2 kept)
    ld hl,(SESS_CODE_END)
    jr V2_COMPILE_RUN.go
.undo:
    ld (COMPILE_ERROR_CODE),a
    call V2_SESSION_UNDO
    jr V2_COMPILE_RUN.error
.mismatch:
    call V2_SESSION_UNDO
    ld a,65
    ld (VM_ERROR_CODE),a
    jr V2_COMPILE_RUN.runtime_error
.alone:
    ld hl,EDIT_LINE_BUF+1
V2_COMPILE_RUN:
    call V2_COMPILE_AT_BASE
.result:
    jr z,.compiled
    ; R10 correction: return the cursor to the (approximate) failing
    ; source line before showing the message, so dismissing SYNTAX
    ; ERROR lands the user back in context instead of wherever the
    ; editor happened to be before RUN. Compile-time only -- runtime
    ; errors have no source-position backreference from bytecode and
    ; remain a separate, documented, unresolved problem (see this
    ; routine's own header and docs/POST_R9_SEMANTIC_MILESTONE.md's
    ; editor-audit findings).
    ld a,(V2_RUN_IS_STORED)
    or a
    jr z,.error
    call V2_JUMP_TO_ERROR_LINE
    ld a,(V2_MSG_LINE)           ; P4.10: started from the editor (V2_REC_RUN): the failing line is on screen before the message
    or a
    jr z,.error
    rst $30
    DB 4
    DW B4_E_ERRVIEW
.error:
    ld a,(COMPILE_ERROR_CODE)
    call V2_COMPILE_MSG
    jp V2_SHOW_MESSAGE
.compiled:
    xor a                        ; P4.10: no compile error: a later message shows no line
    ld (V2_MSG_LINE),a
    ld a,(V2_RUN_IS_STORED)
    or a
    jr z,.alone_init
    call V2_SESSION_START        ; RC: a RUN starts a new session
    jr .base
.alone_init:
    call KTAB_VM_INIT
    call ARR_RUN_INIT            ; R10.9 2B: Array Store bind (EXROM)
.base:
    ld hl,VM_CODE_BASE
.go:
    ld (VM_IP),hl
    rst $30                      ; P4.7a: a program runs in 32 columns (mode 2, cleared)
    DB 4
    DW B4_E_ED_LEAVE
    call KTAB_VM_RUN
    ld a,(VM_ERROR_CODE)
    or a
    jr z,.finished
    push af
    call V2_ERR_CURSOR           ; P4.8 (B3_ERRLINE refuses a run that never started)
    pop af
.runtime_error:
    call V2_RUNTIME_MSG
    jp V2_SHOW_MESSAGE
.finished:
    jp KTAB_IO_READ_KEY

; Error-message selection (R10.7 P0: memory exhaustion and name/nesting
; limits are distinguishable from ordinary syntax/runtime errors).
; V2_COMPILE_MSG: A = COMPILE_ERROR_CODE -> HL = message.
; Compile codes: 60 nesting too deep, 61 identifier too long, 64 unexpected token, 1/39 more than 255
; symbols of a kind, and the capacity class {5,6,45,55,62} = out of memory.
; RC (session variables): V2_COMPILE_STORED -- the stored program compiled at VM_CODE_BASE (Z = no error).
V2_COMPILE_STORED:
    call V2_BUILD_SOURCE
    ld hl,V2_SOURCE_STAGE
V2_COMPILE_AT_BASE:
    ld (SRC_PTR),hl
    rst $30                  ; P4.4: the compiler is bank 3
    DB BANK_COMPILE
    DW KTAB_COMPILER_INIT
    ld hl,VM_CODE_BASE
    ld (EMIT_PTR),hl
    rst $30                  ; P4.4: the compiler is bank 3
    DB BANK_COMPILE
    DW KTAB_COMPILE_PROGRAM
    ld a,(COMPILE_ERROR_CODE)
    or a
    ret
; V2_SESSION_START -- the program just compiled becomes the session: fresh variables (VM_INIT, the Array
; Store bound), its code ends at SESS_CODE_END (immediate statements are compiled after it).
; V2_ENSURE_SESSION -- RC: the session of the last RUN, or a new one (fresh variables) for the stored
; program. NZ = the program does not compile: no session.
V2_ENSURE_SESSION:
    ld a,(SESS_VALID)
    or a
    jr z,.start
    cp a                         ; Z
    ret
.start:
    call V2_COMPILE_STORED
    ret nz
    call V2_SESSION_START
    xor a
    ret
V2_SESSION_START:
    ld hl,(EMIT_PTR)
    ld (SESS_CODE_END),hl
    ld a,1
    ld (SESS_VALID),a
    call KTAB_VM_INIT
    call ARR_RUN_INIT            ; a CALL at the same stack level as VM_INIT's: an error raised while
    ret                          ; binding unwinds (VM_RUN_SP) to this return address, not a tail jp's

V2_COMPILE_MSG:
    ld hl,V2_MSG_NAMELEN
    cp 61
    ret z
    ld hl,V2_MSG_NEST
    cp 60
    ret z
    ld hl,V2_MSG_UNEXPECTED
    cp 64                        ; R10.9 2D: unexpected token
    ret z
    ld hl,V2_MSG_NOTYET
    cp NOT_YET_CODE
    ret z
    ld hl,V2_MSG_TOOMANY
    cp 1
    ret z
    cp 39
    ret z
    ld hl,V2_MEMCODES
    ld bc,V2_MEMCODES_END-V2_MEMCODES
    cpir
    ld hl,V2_MSG_NOMEM
    ret z
    ld hl,V2_MSG_SYNTAX
; V2_MSG_CODE: HL = a message ending in a space, A = the code -> HL = "message n" (V2_STATUS_BUF)
V2_MSG_CODE:
    ld e,a                       ; plan item 4.4: "SYNTAX ERROR n", n = the code (manual appendix B)
    ld d,0
    push de
    ld de,V2_STATUS_BUF
    call V2_STATUS_APPEND        ; "SYNTAX ERROR " (the string's own trailing space)
    pop hl
    call V2_STATUS_NUM
    ld hl,V2_STATUS_BUF
    ret
V2_MEMCODES: DB 5,6,45,55,62
V2_MEMCODES_END:
; V2_RUNTIME_MSG: A = VM_ERROR_CODE -> HL = message. 2 and 6 are operand /
; control stack overflow, 64 is array-arena exhaustion; any other is "RUNTIME ERROR n" (6.3).
V2_RUNTIME_MSG:
    ld hl,V2_MSG_STACK
    cp 2
    ret z
    cp 6
    ret z
    ld hl,V2_MSG_NOMEM
    cp 64
    ret z
    ld hl,V2_MSG_ARRAY_SHAPE
    cp 65
    ret z
    ld hl,V2_MSG_BREAK           ; STUDY (D5): 66 = BREAK key
    cp 66
    ret z
    ld hl,V2_MSG_RUNTIME
    jr V2_MSG_CODE

V2_DISPATCH:
    ld hl,EDIT_LINE_BUF
    ld de,V2_KW_RUN
    call V2_MATCH_EXACT
    jr c,.not_run
    call V2_REC_RUN
    or a
    ret
.not_run:
    ld hl,EDIT_LINE_BUF
    ld de,V2_KW_LIST
    call V2_MATCH_EXACT
    jr c,.not_list
    call V2_REC_LIST
    or a
    ret
.not_list:
    ld hl,EDIT_LINE_BUF
    ld de,V2_KW_NEW
    call V2_MATCH_EXACT
    jr c,.not_new
    ld hl,ARR2_BASE
    ld (PAS_END),hl              ; NEW (only) clears the Array Store
    call V2_REC_NEW
    rst $30                      ; P2.4: NEW closes every storage handle (PLAN 1.9; bank 6 FS_RESET, entry $2025)
    DB 6
    DW FS_E_RESET
    call V2_RESET_EDIT
    or a
    ret
.not_new:
    jp V2_FILE_CMD               ; P2.5: SAVE / LOAD / VERIFY, then the old tail (V2_FILE_PLAIN)
.unknown:
    scf
    ret
    DS 9, $FF                    ; the rest of the old 14-byte tail: nothing after V2_DISPATCH moves (P2.5 "The shell side")

; EXROM can reset the generic line store without reaching the V1 ABI.
; V2_CLEAR_ARRAYS -- R10.7 P0/P3. Discards every DIM'd array and the compile
; symbol table (so "never DIM'd" is what a later array file would see), and gives
; the pool its full height back. Called whenever the line store changes (ENTER-store, NEW,
; CLEAR) so source text can never overwrite live array descriptors, and
; a later array save/load (P5.3) can never read stale ones. The two tables are
; contiguous (ASSERTed). (P2.1: SAVE/LOAD ... ARRAY are gone.)
V2_CLEAR_ARRAYS:
    rst $30                      ; P4.4: bank 3. The compile symbol table lives at PROG_END and
    DB BANK_COMPILE
    DW B3_E_SYM_RESET
                                   ; is invalidated by the same events
    ld hl,(SYM_END_V)
    inc hl                       ; first byte after the (empty) table
    ld (ARRAYS_END),hl
    ld hl,V2_SOURCE_END          ; P4.4b: a RUN carves its run-time tables in the run region
    ld (VARS_START),hl           ; at $A000, not from the pool: VARS_START stays at the pool top; any edit
    ld hl,(PAS_END)              ; R10.7 P5.4: segment 2 (always-visible RAM at
    ld (ARR2_END),hl             ; $5B00, v2.1.2) is emptied with the main pool, but the
                                   ; Array Store below PAS_END survives
    ret                          ; discards them, so the source may grow again

MEM_INIT_V2:
    ld hl,PROG_AREA_START
    ld (PROG_END),hl
    call V2_CLEAR_ARRAYS
    ld hl,V2_SOURCE_END
    ld (VARS_START),hl
    ret

; MEM_CLEAR_V2 -- CLEAR statement, run-scoped (R10.9 Phase 2C, D8). Called by HOME's
; OP_CLEAR (EXROM is mapped during ordinary VM execution). It resets what the running
; program owns and nothing else: the carved run tables (scalars, floats, strings,
; array pointers) are zeroed in place, the ordinary-array arena restarts exactly as
; VM_INIT leaves it, and the persistent Array Store is rebound. It does NOT touch the
; compile symbol table or RT_BOT (the tables stay valid), the control stack,
; the program, or loaded packages.
MEM_CLEAR_V2:
    ld hl,(SESS_ARENA_BASE)
    ld (ARRAYS_END),hl           ; as VM_INIT: the arena starts SESS_GAP past the symbol table
    ld hl,RUN_TOP
    ld de,(RT_BOT)
    or a
    sbc hl,de
    ld b,h
    ld c,l                       ; BC = carved block length
    ex de,hl                     ; HL = block start
    call KTAB_MEM_FILL_ZERO
    jp ARR_RUN_INIT              ; ARR2_END = PAS_END, rebind the stored arrays

V2_MATCH_EXACT:
    call V2_MATCH_PREFIX
    ret c
.trailing:
    ld a,(hl)
    or a
    ret z
    cp ' '
    jr nz,.fail
    inc hl
    jr .trailing
.fail:
    scf
    ret
V2_MATCH_PREFIX:
    ld a,(de)
    or a
    jr z,.matched
    ld b,a
    ld a,(hl)
    cp 'a'
    jr c,.compare
    cp 'z'+1
    jr nc,.compare
    sub 32
.compare:
    cp b
    jr nz,.fail
    inc hl
    inc de
    jr V2_MATCH_PREFIX
.matched:
    ld a,(hl)
    or a
    jr z,.success
    cp ' '
    jr nz,.fail
.success:
    or a
    ret
.fail:
    scf
    ret

; V2_SKIP_SP -- HL -> text: steps over spaces. Out: A = (HL), the first other character.
; P2.1: uncalled (its callers were the tape name parsers, gone); kept, 7 B, for P2.5's c: name parser [G].
V2_SKIP_SP:
    ld a,(hl)
    cp ' '
    ret nz
    inc hl
    jr V2_SKIP_SP

; P4.7c: LIST, the redraw, the view and the status row are bank 4 code (banks/ln_edview.inc).

; Copies a null-terminated string at (hl) into (de), advancing de past
; the copied bytes (not including the terminator -- callers append
; several pieces in sequence and write one final null themselves).
V2_STATUS_APPEND:
    ld a,(hl)
    or a
    ret z
    ld (de),a
    inc hl
    inc de
    jr V2_STATUS_APPEND

; V2_STATUS_NUM: HL = number -> its decimal text at (de), null-terminated; DE ends on the null.
V2_STATUS_NUM:
    push de
    ex de,hl
    call BASIC_NUM_TO_STRING_EXROM  ; HL -> formatted text
    pop de
    call V2_STATUS_APPEND
    xor a
    ld (de),a
    ret

; P3.1: the status bar's colours and the RGB swatch are the text driver's (GFX_STATUS_BAR, include/ln_text.inc); V2_STATUS_SET_BAR_ATTR and V2_ATTR_* are gone.

; R10 correction: previously cleared the WHOLE screen before showing an
; error/status message, hiding the program view (compile-time errors)
; or the program's own PRINT output (runtime errors) -- a regression
; behind V1's own already-superseded full-screen design (V1's own
; status-line comment records it moved away from exactly this after
; direct user feedback: "you need to see the whole program AND the
; current error at the same time"). Now clears and prints only row 23
; (GFX_CLEAR_ROW, already KTAB-wired, no new cross-bank plumbing),
; leaving the surrounding view intact -- the SAME row 23 V2_DRAW_STATUS
; above uses, since V2_REDRAW's next call naturally redraws the status
; line back over a dismissed message; no separate arbitration needed.
V2_SHOW_MESSAGE:
    ld a,(KQ_W)                  ; P4.7b: nothing typed before a message is replayed after it
    ld (KQ_R),a
    xor a
    ld (V2_REDRAW_SCOPE),a       ; STUDY: row 23 is about to be overwritten -> the next redraw must be a full one
    ld a,h                       ; P4.4-2 (G2b): a message in ROM is HOME chunk 1 data, hidden while bank 4 draws it: copy it to the status buffer first
    cp $40
    jr nc,.draw
    ld de,V2_STATUS_BUF          ; 20 bytes: the longest message is 19 characters (ASSERT below)
    push de
    call V2_STATUS_APPEND
    xor a
    ld (de),a
    pop hl
.draw:
    call KTAB_GFX_STATUS_BAR         ; P3.1: HL = the message; the driver clears row 23, draws it and sets the bar colours
    ld a,(V2_MSG_LINE)               ; P4.10, P4.11: an error's line number (bank 4 clears the flag)
    or a
    jr z,.wait
    rst $30
    DB 4
    DW B4_E_ERRLINE
.wait:
    xor a                            ; P4.7b follow-up (owner, 2026-12-13): only a press made after the message appears dismisses it
    ld (KBD_REPEAT),a                ; first: a key held now does not repeat until released (kernel/interrupt/interrupt.asm)
    ld (KBD_KEYHIT),a                ; then: a key typed before is forgotten
    jp KTAB_IO_READ_KEY              ; a tail jump: the wait's return address is the message's caller

; P4.7b: a command is recorded for EDIT before it runs (a compile error reloads EDIT_LINE_BUF with the failing line). V2_HIST_REC keeps every register.
V2_REC_RUN:
    call V2_HIST_REC
    ld a,1
    ld (V2_MSG_LINE),a           ; P4.10
    jp V2_RUN_STORED
V2_REC_LIST:
    call V2_HIST_REC
    rst $30
    DB 4
    DW B4_E_EDLIST
    ret
V2_REC_NEW:
    call V2_HIST_REC
    jp MEM_INIT_V2
V2_REC_IMM:
    call V2_HIST_REC
    jp V2_RUN_IMMEDIATE
V2_HIST_REC:
    rst $30
    DB 4
    DW B4_E_HIST
    ret

V2_KW_RUN: DB "RUN",0
V2_KW_LIST: DB "LIST",0
V2_KW_NEW: DB "NEW",0
; V2_SHOW_MESSAGE copies a message into the 20-byte V2_STATUS_BUF: every message is asserted (code review L1)
V2_MSG_SYNTAX: DB "SYNTAX ERROR ",0    ; trailing space: V2_COMPILE_MSG appends the code after it
    ASSERT $ - V2_MSG_SYNTAX <= 20
V2_MSG_RUNTIME: DB "RUNTIME ERROR ",0   ; trailing space: V2_RUNTIME_MSG appends the code
    ASSERT $ - V2_MSG_RUNTIME <= 20
V2_MSG_BREAK: DB "BREAK",0
    ASSERT $ - V2_MSG_BREAK <= 20
V2_MSG_NOTYET: DB "NOT YET",0
    ASSERT $ - V2_MSG_NOTYET <= 20
V2_MSG_FULL: DB "PROGRAM FULL",0
    ASSERT $ - V2_MSG_FULL <= 20
V2_MSG_NOMEM: DB "OUT OF MEMORY",0
    ASSERT $ - V2_MSG_NOMEM <= 20
V2_MSG_STACK: DB "STACK OVERFLOW",0
    ASSERT $ - V2_MSG_STACK <= 20
V2_MSG_NAMELEN: DB "NAME TOO LONG",0
    ASSERT $ - V2_MSG_NAMELEN <= 20
V2_MSG_NEST: DB "NESTING TOO DEEP",0
    ASSERT $ - V2_MSG_NEST <= 20
V2_MSG_UNEXPECTED: DB "UNEXPECTED TOKEN",0
    ASSERT $ - V2_MSG_UNEXPECTED <= 20
V2_MSG_TOOMANY: DB "TOO MANY VARIABLES",0
    ASSERT $ - V2_MSG_TOOMANY <= 20
V2_MSG_ARRAY_SHAPE: DB "ARRAY SIZE MISMATCH",0
    ASSERT $ - V2_MSG_ARRAY_SHAPE <= 20
