; LeapNext P4.7c (docs/parts/P4.7c.md sections 10 and 11): LIST, the editor's redraw, view and status row, moved from HOME chunk 1 to bank 4 (included by
; bank4-text.asm). Calls into HOME chunk 1 are `call FARCALL / DB $FF / DW` (the editor fence); only RAM pointers and register values cross.
KTAB_GFX_CLS         EQU GFX_CLS
KTAB_GFX_CLEAR_ROW   EQU GFX_CLEAR_ROW
KTAB_GFX_STATUS_BAR  EQU GFX_STATUS_BAR
KTAB_MEM_LINE_FIRST  EQU MEM_LINE_FIRST
KTAB_MEM_LINE_NEXT   EQU MEM_LINE_NEXT

V2_POS_IS_APPEND:
    ld hl,(CUR_EDIT_POS)
    ld a,h
    cp $FF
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
    call KTAB_MEM_LINE_FIRST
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
    call KTAB_MEM_LINE_NEXT
    jr .loop
.wait:
    call FARCALL
    DB $FF
    DW IO_READ_KEY
    ret

V2_COPY_RECORD:
    inc hl
    inc hl
    ld de,DETOK_BUF
    ld b,127
.loop:
    ld a,(hl)
    cp $0D
    jr z,.end
    ld (de),a
    inc de
    inc hl
    djnz .loop
.end:
    xor a
    ld (de),a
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
    ld (hl),a                    ; ... from the end of the text (a 127-character line takes at most 5
    ld hl,EDIT_WRAP_COUNT        ; rows with this one, so the table's eight entries are enough)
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
    call V2_POS_IS_APPEND        ; HL = the active record ...
    jr nz,.record
    ld hl,0                      ; ... or 0: the append line (the loop's sentinel)
    jr .record
.nav:
    call V2_REDRAW_NAV
    ret nc
.full:
    call KTAB_GFX_CLS
    ld a,22
    ld (V2_ACTIVE_ROW),a         ; (a guard only: with V2_VIEW the loop always reaches the active line)
    call FARCALL
    DB $FF
    DW V2_COUNT_LINES
    ld (V2_LINE_COUNT),de   ; R10: was already computed here and
                              ; discarded every redraw; now cached for
                              ; V2_DRAW_STATUS below, no extra traversal
    call V2_VIEW                 ; VIEW_TOP_INDEX; HL = its record
    call B4_KEYPOLL                 ; P4.7b: keeps HL
    xor a
    ld (V2_DRAW_ROW),a
.record:
    ld a,h
    or l
    jr z,.sentinel
    ld (V2_CMD_PTR),hl
    ld de,(CUR_EDIT_POS)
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
    ld hl,(V2_CMD_PTR)
    call KTAB_MEM_LINE_NEXT
    ld a,(V2_DRAW_ROW)
    cp 23
    jr c,.record
    jr .cursor
.sentinel:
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
    call FARCALL           ; HL = the OLD record, or $FFFF = it was the append line
    DB $FF
    DW V2_FIND_INDEX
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
    call FARCALL           ; its record
    DB $FF
    DW V2_FIND_INDEX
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

; In: HL = a record.  Out: A = its screen rows (as V2_DRAW_TEXT draws its copy), HL = the next record
; (not checked against PROG_END: V2_VIEW stays above the cursor's line).  Keeps BC.  Destroys DE IX.
V2_MEASURE:
    ld e,(hl)
    inc hl
    ld d,(hl)
    inc hl                       ; HL = the text, DE = its length + 1 (the CR)
    push hl
    add hl,de
    ex (sp),hl                   ; (SP) = the next record
    dec e                        ; E = the characters (a record holds at most 127, no CR or NUL among them)
    ld a,e
    cp 65
    ld a,1
    jr c,.done                   ; 64 or fewer: one row
    push bc
    ld (WRAP_TEXT_PTR),hl
    ld b,e
    call EDITOR_WRAP_CALC_LEN         ; wrapped in place, no copy
    pop bc
    ld a,(EDIT_WRAP_COUNT)
.done:
    pop hl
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
    jp KTAB_GFX_STATUS_BAR         ; P3.1: row 23 cleared, the text drawn, the bar colours and the swatches set, by the driver in one call

V2_STATUS_PREFIX: DB "LINE ",0
