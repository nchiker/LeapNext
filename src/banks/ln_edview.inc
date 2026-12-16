; LeapNext P4.7c (docs/parts/P4.7c.md sections 10 and 11): LIST, the editor's redraw, view and status row, moved from HOME chunk 1 to bank 4 (included by
; bank4-text.asm). Calls into HOME chunk 1 are `call FARCALL / DB $FF / DW` (the editor fence); only RAM pointers and register values cross.
KTAB_GFX_CLS         EQU GFX_CLS
KTAB_GFX_CLEAR_ROW   EQU GFX_CLEAR_ROW
KTAB_GFX_STATUS_BAR  EQU GFX_STATUS_BAR
; P6.1 (docs/parts/P6.1.md): the program is the chain of source blocks (banks/ln_src.inc, bank 2), not a pool of records. A "record" in this file is a HANDLE: the line's index + 1 (0 = none, the end).
; The lines come and go through SRC_E_GET / SRC_E_NEXT (one far call, the text NUL-ended in a buffer); the editor's state is CUR_EDIT_INDEX alone (the append line is index = SRC_LINES).

; B4_LINE_FIRST: HL = the first line's handle, 0 = no line. Keeps all but AF.
B4_LINE_FIRST:
    ld hl,(SRC_LINES)
    ld a,h
    or l
    ret z
    ld hl,1
    ret
; B4_LINE_NEXT: HL = a handle -> the next, 0 = past the last. Keeps BC, DE.
B4_LINE_NEXT:
    push de
    inc hl
    ld de,(SRC_LINES)
    ex de,hl
    or a
    sbc hl,de                        ; lines - next: carry = past the last
    ex de,hl
    pop de
    ret nc
    ld hl,0
    ret

; Z = the cursor is on the append line (CUR_EDIT_INDEX = SRC_LINES). Keeps BC, DE; destroys AF, HL.
V2_POS_IS_APPEND:
    push de
    ld de,(CUR_EDIT_INDEX)
    ld hl,(SRC_LINES)
    or a
    sbc hl,de
    pop de
    ret

; DE = an index -> HL = its handle; 0 = the index is the line count (the append line); $FFFF = past it. Keeps BC, DE.
V2_FIND_INDEX:
    ld hl,(SRC_LINES)
    or a
    sbc hl,de
    jr c,.past
    ld hl,0
    ret z
    ld h,d
    ld l,e
    inc hl
    ret
.past:
    ld hl,$FFFF
    ret

; A = EDIR_UP or EDIR_DOWN. Carry set: the cursor moved to another row of the same wrapped line. Carry clear: A kept, the line store moves (the shell's V2_NAV).
B4_WRAPPED_MOVE:
    push af
    call V2_WRAP_EDIT
    call EDITOR_WRAP_OFFSET_TO_ROWCOL
    pop af
    push af
    cp EDIR_UP
    jr z,.up
    ld a,(EDIT_WRAP_COUNT)
    dec a
    cp b
    jr z,.no
    inc b
    jr .to
.up:
    ld a,b
    or a
    jr z,.no
    dec b
.to:
    call EDITOR_WRAP_ROWCOL_TO_OFFSET
    ld (EDIT_BUF_OFFSET),a
    xor a
    ld (EDIT_BUF_OFFSET+1),a
    pop af
    scf
    ret
.no:
    pop af
    or a
    ret

V2_LIST:
    call KTAB_GFX_CLS
    call B4_LINE_FIRST
    xor a
    ld (V2_DRAW_ROW),a
.loop:
    ld a,h
    or l
    jr z,.wait
    ld (V2_CMD_PTR),hl
    call V2_COPY_RECORD
    ld hl,DETOK_BUF
    call V2_KW_DETECT_SPANS
    ld a,(V2_DRAW_ROW)           ; P4.7c: a line that would cross row 23 starts the next page
    or a
    jr z,.fits
    ld hl,DETOK_BUF
    call V2_WRAP
    ld a,(V2_DRAW_ROW)
    ld hl,EDIT_WRAP_COUNT
    add a,(hl)
    cp 24
    jr c,.fits
    call FARCALL
    DB $FF
    DW IO_READ_KEY
    cp KEY_BREAK
    ret z
    call KTAB_GFX_CLS
    xor a
    ld (V2_DRAW_ROW),a
.fits:
    ld a,1
    ld (V2_DRAW_BOLD_ENABLE),a
    ld hl,DETOK_BUF
    ld a,(V2_DRAW_ROW)
    ld b,a
    call V2_DRAW_TEXT
    ld a,(V2_DRAW_ROW)
    cp 23
    jr c,.next
    call FARCALL
    DB $FF
    DW IO_READ_KEY
    cp KEY_BREAK                 ; STUDY (ED5): BREAK ends the listing at a page end
    ret z
    call KTAB_GFX_CLS
    xor a
    ld (V2_DRAW_ROW),a
.next:
    ld hl,(V2_CMD_PTR)
    call B4_LINE_NEXT
    jr .loop
.wait:
    call FARCALL
    DB $FF
    DW IO_READ_KEY
    ret

; HL = a line's handle -> DETOK_BUF = its text (NUL-ended, at most 255 characters), A = its length. The reader's cursor (SRC_CUR_IDX, the index of the record SRC_E_NEXT returns) makes a run of
; neighbouring lines one find and then one far call each; any edit makes the cursor stale (ln_src.inc SRC_GO sets it to $FFFF). Destroys AF, BC, DE, HL.
V2_COPY_RECORD:
    dec hl
    ex de,hl                         ; DE = the index
    ld hl,(SRC_CUR_IDX)
    or a
    sbc hl,de
    ld hl,DETOK_BUF
    jr nz,.get
    call FARCALL
    DB BANK_SRC
    DW SRC_E_NEXT
    ret
.get:
    call FARCALL
    DB BANK_SRC
    DW SRC_E_GET
    ret

; P6.1 (plan review M5, bank-2 ruling): the editor's cursor state, moved here from the shell (HOME). HOME reaches both through B4_E_SETIDX / B4_E_LOADEDIT.
; V2_SET_EDIT_FROM_INDEX: the cursor to line CUR_EDIT_INDEX (clamped to the append line), its text into EDIT_LINE_BUF. Destroys AF, BC, DE, HL.
V2_SET_EDIT_FROM_INDEX:
    ld hl,(CUR_EDIT_INDEX)
    ld de,(SRC_LINES)
    or a
    sbc hl,de
    jr c,V2_LOAD_EDIT                ; inside the program
    ld (CUR_EDIT_INDEX),de           ; past the end: the append line
; V2_LOAD_EDIT: EDIT_LINE_BUF = the text of line CUR_EDIT_INDEX (empty on the append line). P4.12: a new line at the end copies the indent of the line above, a blank line (an inserted one) the indent of
; the line below; the cursor goes after the indent. Destroys AF, BC, DE, HL.
V2_LOAD_EDIT:
    call V2_POS_IS_APPEND
    jr nz,.existing
    xor a
    ld (EDIT_LINE_BUF),a
    ld hl,(SRC_LINES)
    ld a,h
    or l
    jr z,.reset
    dec hl                           ; the last line's index
    jr .indent
.existing:
    ld de,(CUR_EDIT_INDEX)
    ld hl,EDIT_LINE_BUF
    call FARCALL
    DB BANK_SRC
    DW SRC_E_GET                     ; its text, at most 255 characters
    ld a,(EDIT_LINE_BUF)             ; P4.12: a blank line shows the indent of the line below
    or a
    jr nz,.reset
    ld hl,(CUR_EDIT_INDEX)
    inc hl
    ld de,(SRC_LINES)
    ex de,hl
    or a
    sbc hl,de                        ; lines - (index + 1)
    jr z,.reset
    jr c,.reset
    ex de,hl                         ; HL = the line below's index
.indent:                             ; HL = the index of the line to copy from: its leading spaces, the cursor after them
    ex de,hl
    ld hl,DETOK_BUF
    call FARCALL
    DB BANK_SRC
    DW SRC_E_GET
    ld hl,DETOK_BUF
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
    cp 63                            ; at most 63: 64 would start the line on a second row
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

; V2_WRAP_EDIT -- EDITOR_WRAP_CALC on EDIT_LINE_BUF, with one more, empty, row after a last row of 64
; characters: the cursor after the last character goes there (its column 64 is off the screen).
; V2_WRAP -- the same for the text at HL: only the edit buffer gets that row (a settled line has no
; cursor).  Out: Z = the row was added.  Destroys AF BC DE HL IX.
V2_WRAP_EDIT:
    ld hl,EDIT_LINE_BUF
V2_WRAP:
    push hl
    call EDITOR_WRAP_CALC
    pop de
    ld hl,EDIT_LINE_BUF
    or a
    sbc hl,de
    ret nz
    ld a,(EDIT_WRAP_COUNT)
    ld l,a
    ld h,0
    ld de,EDIT_WRAP_LEN-1
    add hl,de                    ; HL = the last row's length
    ld a,(hl)
    cp 64
    ret nz
    inc hl
    ld (hl),0                    ; the new row: no characters ...
    ld de,EDIT_WRAP_START-EDIT_WRAP_LEN-1
    add hl,de
    ld a,(hl)
    add a,64
    inc hl
    ld (hl),a                    ; ... from the end of the text (a 255-character line takes at most 8 rows with this one: two
    ld hl,EDIT_WRAP_COUNT        ; consecutive rows hold at least 65 characters, so 7 text rows need 196 or more and 8 would need 260; P6.1 M1, WRAP_MAX_ROWS 8 is enough)
    inc (hl)
    cp a                         ; Z: added
    ret

; Draw a null-terminated line using the canonical editor's wrap table.
; B = starting physical row. V2_DRAW_ROW returns the next free row.
V2_DRAW_TEXT:
    ld (V2_DRAW_PTR),hl
    ld a,b
    ld (V2_DRAW_ROW),a
    call V2_WRAP
    xor a
    ld (V2_DRAW_SUBROW),a
.row:
    ld a,(V2_DRAW_ROW)
    cp 23
    ret nc
    ld a,(EDIT_WRAP_COUNT)
    ld b,a
    ld a,(V2_DRAW_SUBROW)
    cp b
    ret nc
    ld e,a
    ld d,0
    ld hl,EDIT_WRAP_LEN
    add hl,de
    ld c,(hl)                    ; C = the row's length
    ld hl,EDIT_WRAP_START
    add hl,de
    ld e,(hl)
    ld hl,(V2_DRAW_PTR)
    add hl,de                    ; HL = the row's text
    ld d,e                       ; D = its offset in the line
    ld a,(V2_DRAW_BOLD_ENABLE)
    ld e,a
    ld a,(V2_DRAW_ROW)
    ld b,a
    call B4_ED_ROW                      ; P4.7a: the row is drawn in bank 4 (64 columns)
    ld hl,V2_DRAW_ROW
    inc (hl)
    ld hl,V2_DRAW_SUBROW
    inc (hl)
    jr .row

; The keyword highlighter's scan (V2_KW_DETECT_SPANS) is in bank 4 (banks/ln_kwspans.inc, P4.4-2 code review M3): the shell far-calls B4_E_ED_SPANS.

; The editor hook redraws the authoritative source view.
V2_REDRAW:
    call FARCALL            ; A = V2_REDRAW_SCOPE (STUDY (flicker): typing/backspace only changed the
    DB $FF
    DW V2_VER_SCOPE
                                 ; active line); VER: 0 when the version leaves the status row
    or a
    jr z,.full
    ld b,a
    xor a
    ld (V2_REDRAW_SCOPE),a
    dec b
    jr nz,.nav
    call V2_REDRAW_ACTIVE
    ret nc                       ; done, carry clear
    ; Plan item (Class B): the active line changed height (A = its rows, HL = V2_RD_WRAPS: before).
    ; When the view stays (V2_VIEW), the rows above it stay: redraw from its first row down through the
    ; main loop. Taller: the view stays if the line still ends above row 23. Shorter: it stays unless
    ; lines were dropped from the top (VIEW_TOP_INDEX above max(0, index - 20)); then more may fit, and
    ; the full redraw decides.
    cp (hl)
    jr c,.shorter
    ld hl,V2_ACTIVE_ROW
    add a,(hl)
    cp 24
    jr nc,.full                  ; it would reach the status row: the view moves
    jr .below
.shorter:
    call V2_VIEW_BOUND
    ld de,(VIEW_TOP_INDEX)
    or a
    sbc hl,de
    jr nz,.full
.below:
    ld a,(V2_ACTIVE_ROW)
    ld (V2_DRAW_ROW),a
    ld c,23                      ; to the bottom (V2_RD_CLEAR_ROWS stops at row 23)
    call V2_RD_CLEAR_ROWS
    ld de,(CUR_EDIT_INDEX)       ; HL = the active line's handle ... or 0: the append line (the loop's sentinel)
    call V2_FIND_INDEX
    jr .record
.nav:
    call V2_REDRAW_NAV
    ret nc
.full:
    ld hl,V2_SCR_OK               ; P4.7c: what the screen holds now, for the scroll
    ld a,(hl)
    ld (hl),0
    ld (V2_SCR_WAS),a
    xor a
    ld (V2_SCR_D),a
    ld (V2_SCR_NEXT),a
    ld hl,(VIEW_TOP_INDEX)
    ld (V2_SCR_TOP),hl
    ld a,(V2_ACTIVE_ROW)
    ld (V2_SCR_ROW),a
    ld a,22
    ld (V2_ACTIVE_ROW),a         ; (a guard only: with V2_VIEW the loop always reaches the active line)
    ld de,(SRC_LINES)
    ld (V2_LINE_COUNT),de   ; R10: was already computed here and
                              ; discarded every redraw; now cached for
                              ; V2_DRAW_STATUS below, no extra traversal
    call V2_VIEW                 ; VIEW_TOP_INDEX; HL = its record
    call B4_KEYPOLL                 ; P4.7b: keeps HL
    call B4_SCROLL_VIEW           ; P4.7c: carry = the rows are moved; HL = the record to go on from, A = its row
    jr c,.start
    call B4_CLEAR_VIEW            ; rows 0-22 (keeps HL): the status row stays
    xor a
.start:
    ld (V2_DRAW_ROW),a
.record:
    ld a,h
    or l
    jr z,.sentinel
    ld (V2_CMD_PTR),hl
    ld a,(V2_SCR_D)
    or a
    jr z,.this
    call B4_SCROLL_KEEP           ; P4.7c: carry = the line is on screen already (V2_DRAW_ROW moved past it)
    jr c,.next_record
    ld hl,(V2_CMD_PTR)
.this:
    ld de,(CUR_EDIT_INDEX)       ; the active line's handle (the append line's is past every line)
    inc de
    or a
    sbc hl,de
    ld hl,(V2_CMD_PTR)
    jr nz,.settled
    ld a,(V2_DRAW_ROW)
    ld (V2_ACTIVE_ROW),a
    xor a
    ld (V2_DRAW_BOLD_ENABLE),a    ; the actively-edited row is always
                                    ; drawn plain, matching V1's own
                                    ; established UX (see V2_KW_DETECT_
                                    ; SPANS's own header)
    ld hl,EDIT_LINE_BUF
    jr .draw
.settled:
    call V2_COPY_RECORD
    ld hl,DETOK_BUF
    call V2_KW_DETECT_SPANS
    ld a,1
    ld (V2_DRAW_BOLD_ENABLE),a
    ld hl,DETOK_BUF
.draw:
    ld a,(V2_DRAW_ROW)
    ld b,a
    call V2_DRAW_TEXT
    call B4_KEYPOLL                 ; P4.7b: after each line (not in V2_DRAW_TEXT: LIST shares it)
.next_record:
    ld hl,(V2_CMD_PTR)
    call B4_LINE_NEXT
    ld a,(V2_DRAW_ROW)
    cp 23
    jr c,.record
    jr .cursor
.sentinel:
    ld a,(V2_SCR_D)               ; P4.7c: after an UP scroll, what is below the last line is cleared
    or a
    jr z,.tail
    ld a,(V2_DRAW_ROW)
    ld c,23
    call V2_RD_CLEAR_ROWS
.tail:
    call V2_POS_IS_APPEND
    jr nz,.cursor
    ld a,(V2_DRAW_ROW)
    ld (V2_ACTIVE_ROW),a
    xor a
    ld (V2_DRAW_BOLD_ENABLE),a
    ld hl,EDIT_LINE_BUF
    ld a,(V2_DRAW_ROW)
    ld b,a
    call V2_DRAW_TEXT
.cursor:
    call V2_DRAW_STATUS      ; R10: status/line-position indicator,
                               ; row 23 -- runs on every redraw,
                               ; regardless of which exit path below
                               ; this block takes
    xor a
    ld (V2_SCR_D),a                  ; P4.7c review H1: the scroll state ends with this redraw (a later .below must draw every line)
    inc a
    ld (V2_SCR_OK),a              ; P4.7c
    call V2_WRAP_EDIT
    ld a,(EDIT_WRAP_COUNT)       ; STUDY: remembered for the selective paths' geometry checks
    ld (V2_RD_WRAPS),a
    ld hl,(CUR_EDIT_INDEX)
    ld (V2_RD_INDEX),hl
    call EDITOR_WRAP_OFFSET_TO_ROWCOL
    ld a,(V2_ACTIVE_ROW)
    add a,b
    cp 23
    ret nc
    ld b,a
    jp KTAB_GFX_INVERT_ATTR

; ---- STUDY (flicker, audit I1/I2): selective redraw -------------------------------------------------
; Cache kept by every redraw: V2_ACTIVE_ROW (first row of the active line), V2_RD_WRAPS (its row count),
; V2_RD_INDEX (its index).  The editor sets V2_REDRAW_SCOPE: 1 = text of the active line changed (typing,
; backspace); 2 = UP/DOWN.  Each selective routine checks the geometry itself and returns carry SET when it
; cannot prove that nothing else on the screen moves -> V2_REDRAW then does the full redraw.

; In: A = first row, C = number of rows.  Clears each row < 23 (bitmap) and restores the text attribute
; $38 (this also removes the inverted cursor cell).  Destroys AF BC DE HL.
V2_RD_CLEAR_ROWS:
.row:
    cp 23
    ret nc
    push af
    push bc
    ld b,a
    call KTAB_GFX_CLEAR_ROW      ; P3.1: the driver blanks the row on the chip and keeps the stock attribute shadow right ($38 under it)
    pop bc
    pop af
    inc a
    dec c
    jr nz,.row
    ret

; Draw EDIT_LINE_BUF plain at V2_ACTIVE_ROW and put the cursor on it.  Out: carry clear.
V2_RD_DRAW_ACTIVE:
    xor a
    ld (V2_DRAW_BOLD_ENABLE),a   ; the active row is always drawn plain
    ld hl,EDIT_LINE_BUF
    ld a,(V2_ACTIVE_ROW)
    ld b,a
    call V2_DRAW_TEXT
    ld hl,(CUR_EDIT_INDEX)
    ld (V2_RD_INDEX),hl
    call V2_RD_CURSOR
    call B4_DRAW_COL              ; P4.7c
    or a
    ret

; Cursor cell of the active line (inverted attribute), if it is on screen.
V2_RD_CURSOR:
    call V2_WRAP_EDIT
    call EDITOR_WRAP_OFFSET_TO_ROWCOL
    ld a,(V2_ACTIVE_ROW)
    add a,b
    cp 23
    ret nc
    ld b,a
    jp KTAB_GFX_INVERT_ATTR

; Typing / backspace: same record, same view, same row count -> redo only the active line's rows.
V2_REDRAW_ACTIVE:
    call V2_WRAP_EDIT
    ld a,(EDIT_WRAP_COUNT)
    ld hl,V2_RD_WRAPS
    cp (hl)
    scf
    ret nz                       ; the rows below would move
.redo_active:
    ld c,a
    ld a,(V2_ACTIVE_ROW)
    call V2_RD_CLEAR_ROWS
    jr V2_RD_DRAW_ACTIVE

; UP/DOWN.  (a) same record (cursor moved between wrapped rows): the cursor only.  (b) the neighbouring
; record while the view stays (V2_VIEW would give VIEW_TOP_INDEX again: UP from a view at line 0; DOWN
; to a line at most 20 below the view's top that ends above row 23) and the old line's record is as tall
; as its buffer was: redraw the old line as a settled (keyword-bold) line, the new one as the active
; line, the status, the cursor.
V2_REDRAW_NAV:
    ld hl,(CUR_EDIT_INDEX)
    ld de,(V2_RD_INDEX)
    or a
    sbc hl,de                    ; HL = new - old
    jr nz,.moved
    ld a,(V2_RD_WRAPS)           ; (a): the cursor only
    jr V2_REDRAW_ACTIVE.redo_active   ; (rows are redone too: text unchanged, so the identical picture)
.moved:
    ld b,0                       ; B = 0 for DOWN, 1 for UP
    dec hl
    ld a,h
    or l
    jr z,.dir
    inc hl
    inc hl                       ; HL = new - old + 1
    ld a,h
    or l
    jp nz,.full
    inc b
.dir:
    ld de,(VIEW_TOP_INDEX)
    inc b
    dec b
    jr z,.down                   ; UP keeps only a view at line 0 (a view further down could show
    ld a,d                       ; the line above it now; deciding that would mean measuring it)
    or e
    jp nz,.full
.down:                           ; DOWN keeps any view whose top is at most 20 lines above the new
    ld hl,(CUR_EDIT_INDEX)       ; line (and the fit test below)
    or a
    sbc hl,de
    ld de,21
    sbc hl,de
    jp nc,.full
    push bc                      ; B = direction
    ld de,(V2_RD_INDEX)
    call V2_FIND_INDEX           ; HL = the OLD line's handle, or $FFFF = it was the append line
    ld a,h                       ; P4.7a: index = the line count gives 0 (past the last record), which is the append line too;
    or l                         ; its "text" (ROM at 0) was drawn when it happened to take one row
    jr nz,$+3
    dec hl
    ld (V2_CMD_PTR),hl
    ld a,h
    and l
    inc a
    jr z,.old_blank
    call V2_COPY_RECORD          ; DETOK_BUF = its text
    ld hl,DETOK_BUF
    call EDITOR_WRAP_CALC
    ld a,(EDIT_WRAP_COUNT)
    ld hl,V2_RD_WRAPS
    cp (hl)
    jr nz,.full_pop              ; the old line is not drawn the way the record would be
.old_blank:
    call V2_WRAP_EDIT        ; the NEW line's height
    jr z,.full_pop               ; it gains the edit row as the active line: the lines below it move
    ld a,(EDIT_WRAP_COUNT)
    ld (V2_RD_NEWH),a
    pop bc
    ld a,(V2_ACTIVE_ROW)
    dec b
    jr z,.up
    ld hl,V2_RD_WRAPS            ; DOWN: new row = old row + old height
    add a,(hl)
    jr .rows
.up:
    ld hl,V2_RD_NEWH             ; UP: new row = old row - new height
    sub (hl)
    jr c,.full
.rows:
    ld (V2_RD_NEWROW),a
    ld hl,V2_RD_NEWH
    add a,(hl)
    cp 24
    jr nc,.full                  ; the new line would reach the status row: the view moves
    ld a,(V2_ACTIVE_ROW)         ; the old line: clear its rows, redraw it settled
    ld hl,V2_RD_WRAPS
    ld c,(hl)
    call V2_RD_CLEAR_ROWS
    ld hl,(V2_CMD_PTR)
    ld a,h
    and l
    inc a
    jr z,.new                    ; the old line was the empty append line: nothing to draw
    ld hl,DETOK_BUF              ; (a record: DETOK_BUF still holds its text)
    call V2_KW_DETECT_SPANS
    ld a,1
    ld (V2_DRAW_BOLD_ENABLE),a
    ld hl,DETOK_BUF
    ld a,(V2_ACTIVE_ROW)
    ld b,a
    call V2_DRAW_TEXT
.new:
    ld a,(V2_RD_NEWROW)
    ld (V2_ACTIVE_ROW),a
    ld a,(V2_RD_NEWH)
    ld (V2_RD_WRAPS),a
    ld c,a
    ld a,(V2_ACTIVE_ROW)
    call V2_RD_CLEAR_ROWS
    call V2_DRAW_STATUS          ; "LINE n/m": n changed (m cannot: UP/DOWN do not add or remove lines)
    jp V2_RD_DRAW_ACTIVE
.full_pop:
    pop bc
.full:
    scf
    ret

; ---- Plan item SH_VIEW (from Leap-C's SH_VIEW, MIT; fixes audit ED4) ---------------------------------
; V2_VIEW -- VIEW_TOP_INDEX, the first line on the screen: up to 20 lines above the cursor's line (as
; before), fewer when they need more rows than there are above it, so that the cursor's line is always
; whole on rows 0-22.  No table of heights: a line dropped from the top is measured again.
; Out: HL = the record at VIEW_TOP_INDEX (0: an empty program).  Destroys AF BC DE IX.
V2_VIEW:
    call V2_WRAP_EDIT
    call V2_VIEW_BOUND
    ld (VIEW_TOP_INDEX),hl
    ld a,(EDIT_WRAP_COUNT)
    ld b,a                       ; B = the rows needed: the cursor line's ...
    push bc
    ex de,hl
    call V2_FIND_INDEX           ; its handle
    pop bc
    push hl
    inc c
    jr .count
.walk:                           ; ... and those of the C lines above it
    call B4_KEYPOLL                 ; P4.7b: keeps BC, HL
    call V2_MEASURE
    add a,b
    ld b,a
.count:
    dec c
    jr nz,.walk
    pop hl
.trim:                           ; lines off the top until all fit on rows 0-22
    ld a,b
    cp 24
    ret c
    call V2_MEASURE
    neg
    add a,b
    ld b,a
    ld de,(VIEW_TOP_INDEX)
    inc de
    ld (VIEW_TOP_INDEX),de
    jr .trim

; HL = max(0, CUR_EDIT_INDEX - 20), the view's top by the line count alone; C = the lines from it to the
; cursor's line, B = 0.  Destroys AF.
V2_VIEW_BOUND:
    ld hl,(CUR_EDIT_INDEX)
    ld bc,20
    or a
    sbc hl,bc
    ret nc
    add hl,bc
    ld c,l
    ld hl,0
    ret

; In: HL = a line's handle.  Out: A = its screen rows (as V2_DRAW_TEXT draws its copy), HL = the next handle
; (not checked against the line count: V2_VIEW stays above the cursor's line).  Keeps BC.  Destroys DE IX; DETOK_BUF holds the text afterwards.
V2_MEASURE:
    push bc
    push hl
    call V2_COPY_RECORD          ; A = the characters (at most 255; no CR or NUL among them)
    ld b,a
    cp 65
    ld a,1
    jr c,.done                   ; 64 or fewer: one row
    ld hl,DETOK_BUF
    ld (WRAP_TEXT_PTR),hl
    call EDITOR_WRAP_CALC_LEN         ; B = its length (the 255-character line is 8 rows at most: any two rows hold 64 or more, the table has 8)
    ld a,(EDIT_WRAP_COUNT)
.done:
    pop hl
    inc hl
    pop bc
    ret

; V2_DRAW_STATUS -- R10 addition. Composes "LINE n/m" (n = 1-based
; cursor line position, m = total line count) into V2_STATUS_BUF and
; draws it on row 23, the one row V2_REDRAW's own main draw loop never
; writes to (it stops at row 22 -- `cp 23` above/in the main loop). Same
; row V1's own BASIC_DRAW_STATUS_LINE reserved, but computed fresh from
; V2's own generic line-store state (CUR_EDIT_INDEX/V2_LINE_COUNT), not
; restored V1 position-addressed tracking.
V2_DRAW_STATUS:
    call FARCALL        ; VER: NZ = the version is in V2_STATUS_BUF instead
    DB $FF
    DW V2_VER_STATUS
    jr nz,.show
    ld hl,V2_STATUS_PREFIX
    ld de,V2_STATUS_BUF
.prefix:                      ; P4.7c: its own append loop (no ROM pointer crosses the gate)
    ld a,(hl)
    inc hl
    or a
    jr z,.number
    ld (de),a
    inc de
    jr .prefix
.number:
    ld hl,(CUR_EDIT_INDEX)
    inc hl                    ; n = CUR_EDIT_INDEX + 1 (1-based)
    call FARCALL
    DB $FF
    DW V2_STATUS_NUM
    ld a,'/'
    ld (de),a
    inc de
    ld hl,(V2_LINE_COUNT)
    call FARCALL        ; m
    DB $FF
    DW V2_STATUS_NUM
.show:
    ld hl,V2_STATUS_BUF
    call KTAB_GFX_STATUS_BAR
    jp B4_DRAW_COL                 ; P4.7c

; ---- P4.7c: scrolling by the chip's copy (docs/parts/P4.7c.md sections 3 and 11) ----
; Insert line and delete line change the line list: the screen is not reused. A = the editor's nav code. Keeps A.
B4_SCR_INVAL:
    cp EDIR_UP
    ret z
    cp EDIR_DOWN
    ret z
    push af
    xor a
    ld (V2_SCR_OK),a
    pop af
    ret

; HL = a record. Out: A = its rows, HL = the record. Keeps BC, DE.
B4_ROWS:
    push bc
    push de
    push hl
    call V2_MEASURE
    pop hl
    pop de
    pop bc
    ret

; HL = a record. B = how many records, from it, to add up. Out: carry set = more than 22 rows, or the store ended with B left.
; Carry clear: C = their rows, HL = the record after them (0: the end).
B4_SUM_ROWS:
    ld c,0
.loop:
    ld a,b
    or a
    ret z                          ; (or a: carry clear)
    ld a,h
    or l
    scf
    ret z
    call B4_ROWS
    add a,c
    ld c,a
    cp 23
    ccf
    ret c
    push bc
    call B4_LINE_NEXT
    pop bc
    dec b
    jr .loop

; HL = the new view's top record (V2_VIEW). Out: carry set = rows 0-22 were moved by the chip; HL = the record to draw from, A = its row. Carry clear: draw everything, HL kept.
B4_SCROLL_VIEW:
    ld a,(V2_SCR_WAS)
    or a
    ret z
    push hl
    ld de,(VIEW_TOP_INDEX)
    ld hl,(V2_SCR_TOP)
    or a
    sbc hl,de                      ; old top - new top
    jp z,.no
    jr nc,.up
    ; DOWN: the view's top moved on. Lines before the old active line keep their places relative to each other.
    ld hl,(CUR_EDIT_INDEX)
    ld de,(V2_RD_INDEX)
    or a
    sbc hl,de
    jp c,.no
    ld hl,(V2_RD_INDEX)
    ld de,(VIEW_TOP_INDEX)
    or a
    sbc hl,de                      ; the lines from the new top to the old active line
    jp c,.no
    jp z,.no
    ld a,h
    or a
    jp nz,.no
    ld a,l
    cp 23
    jp nc,.no
    ld b,a
    pop hl
    push hl
    call B4_SUM_ROWS               ; C = their rows, HL = the old active line's record
    jp c,.no
    ld a,(V2_SCR_ROW)
    sub c                          ; d = its old row - its new row
    jp c,.no
    jp z,.no
    push hl
    ld b,a                         ; from row d
    ld d,0                         ; to row 0, C rows
    call B4_COPY_ROWS
    ld a,c
    ld c,23
    push af
    call V2_RD_CLEAR_ROWS
    pop af
    pop hl
    pop de
    scf
    ret
.up:
    ; UP: only a step of one line from the old active line; neither active line may change height.
    ld a,h
    or a
    jr nz,.no
    ld a,l
    cp 23
    jr nc,.no
    ld b,a                         ; the new lines at the top
    ld hl,(CUR_EDIT_INDEX)
    inc hl
    ld de,(V2_RD_INDEX)
    or a
    sbc hl,de
    jr nz,.no
    push bc
    call V2_WRAP_EDIT              ; Z: the buffer takes one row more as the active line than as a record
    pop bc
    jr z,.no
    pop hl
    push hl
    call B4_SUM_ROWS               ; C = d
    jr c,.no
    ld a,c
    or a
    jr z,.no
    ld (V2_SCR_D),a
    pop hl
    push hl
    ld de,(VIEW_TOP_INDEX)
    push hl
    ld hl,(V2_RD_INDEX)
    or a
    sbc hl,de                      ; records from the new top to the old active line
    ex de,hl
    pop hl
    ld a,d
    or a
    jr nz,.no_up
.walk:
    ld a,e
    or a
    jr z,.at_old
    ld a,h
    or l
    jr z,.no_up
    push de
    call B4_LINE_NEXT
    pop de
    dec e
    jr .walk
.at_old:
    ld a,h
    or l
    ld a,1                         ; past the last record: the old active line was the empty append line, one row
    jr z,.height
    call B4_ROWS
.height:
    ld hl,V2_RD_WRAPS
    cp (hl)
    jr nz,.no_up
    ld a,(V2_SCR_D)
    ld d,a                         ; to row d
    ld b,0                         ; from row 0
    ld a,23
    sub d
    ld c,a
    call B4_COPY_ROWS
    pop hl
    xor a
    scf
    ret
.no_up:
    xor a
    ld (V2_SCR_D),a
.no:
    pop hl
    or a
    ret

; An UP scroll, at the record V2_CMD_PTR with V2_DRAW_ROW. Carry set: the line is on the screen already; V2_DRAW_ROW is moved past it (23 at most).
; Carry clear: draw it (its rows are cleared): a new line at the top, the active line, or the line after it (the old active line).
B4_SCROLL_KEEP:
    ld hl,(V2_CMD_PTR)
    ld de,(CUR_EDIT_INDEX)       ; the active line's handle
    inc de
    or a
    sbc hl,de
    jr nz,.other
    ld a,1
    ld (V2_SCR_NEXT),a
    jr .draw
.other:
    ld hl,V2_SCR_NEXT
    ld a,(hl)
    ld (hl),0
    or a
    jr nz,.draw
    ld a,(V2_SCR_D)
    ld b,a
    ld a,(V2_DRAW_ROW)
    cp b
    jr c,.draw
    ld hl,(V2_CMD_PTR)
    call B4_ROWS
    ld hl,V2_DRAW_ROW
    add a,(hl)
    cp 23
    jr c,.set
    ld a,23
.set:
    ld (hl),a
    scf
    ret
.draw:
    ld hl,(V2_CMD_PTR)
    call B4_ROWS
    ld c,a
    ld a,(V2_DRAW_ROW)
    call V2_RD_CLEAR_ROWS
    or a
    ret

V2_STATUS_PREFIX: DB "LINE ",0

; ---- P4.10: compile errors (docs/parts/P4.10.md) ----
; The editor's view at the failing line (CUR_EDIT_INDEX/POS and EDIT_LINE_BUF set by the shell), the cursor where V2_LOAD_EDIT left it (column 1; P4.12: after the indent on a new line), all rows drawn.
B4_ERRVIEW:
    xor a
    ld (V2_REDRAW_SCOPE),a
    ld (V2_SCR_OK),a
    jp V2_REDRAW

; "LINE n" on the last row: V2_MSG_LINE 1 (a compile error, the editor's 64 columns) from column 51; 2 (P4.11, a run-time error on the program's screen, any mode) one
; space after the message, which V2_STATUS_BUF still holds. Clears the flag.
B4_ERRLINE:
    ld a,(V2_MSG_LINE)
    ld c,51
    cp 2
    jr nz,.build
    ld hl,V2_STATUS_BUF
    ld c,1
.len:
    ld a,(hl)
    or a
    jr z,.build
    inc hl
    inc c
    jr .len
.build:
    xor a
    ld (V2_MSG_LINE),a
    push bc
    ld hl,V2_STATUS_BUF
    ld (hl),'L'
    inc hl
    ld (hl),'I'
    inc hl
    ld (hl),'N'
    inc hl
    ld (hl),'E'
    inc hl
    ld (hl),' '
    inc hl
    ex de,hl
    ld hl,(CUR_EDIT_INDEX)
    inc hl                    ; 1-based, as the status row counts
    call FARCALL
    DB $FF
    DW V2_STATUS_NUM
    pop bc
    ld hl,V2_STATUS_BUF
.next:
    ld a,(hl)
    or a
    ret z
    push hl
    call B4_MSG_CHR
    pop hl
    inc hl
    jr .next

; A = a character, C = the column of the last row, on the mode in use. Out: C + 1.
B4_MSG_CHR:
    push bc
    call TXT_GLYPH
    pop bc
    ld a,(TXT_MODE)
    cp 3
    jr nc,.wide
    ld b,23
    push bc
    xor a                     ; plain
    call TXT_CELL_B           ; the attribute is the bar's, already in the shadow
    pop bc
    inc c
    ret
.wide:
    ld a,(TXT_ROWS)
    dec a
    ld b,a
    call B4_STCOL
    call B4_WCELL
    inc c
    ret
