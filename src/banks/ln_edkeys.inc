; LeapNext P4.7b (docs/parts/P4.7b.md): the editor's new keys, the key ring and the command history, in bank 4 (included by bank4-text.asm after the editor).

; ---- the key ring (section 3.1): foreground only; the ring needs no di, the latch is taken with interrupts off (night fixes code review M2). ----
; B4_KEYPOLL: the interrupt's latched key, if any, into the ring. Keeps AF, BC, DE, HL. A full ring leaves the latch alone. The latch is read and cleared in one step (di ... ei):
; a key the interrupt accepts meanwhile is never cleared unread. Callers run with interrupts on (editor and shell). Only an auto-repeat is collapsed: a code below $20 (ENTER included) that equals the newest queued one and has KBD_REPEAT <= KBD_REPPER.
B4_KEYPOLL:
    push af
    ld   a, (KBD_KEYHIT)
    or   a
    jr   z, .none
    push bc
    push hl
    ld   a, (KQ_R)
    ld   b, a
    ld   a, (KQ_W)
    sub  b                           ; A = the keys queued
    cp   KQ_LEN
    jr   nc, .full
    ld   b, a                        ; B = the keys queued
    di
    ld   a, (KBD_LASTK)
    ld   c, a
    xor  a
    ld   (KBD_KEYHIT), a
    ei
    or   b
    jr   z, .put
    ld   a, c
    cp   $20
    jr   nc, .put
    ld   a, (KBD_REPEAT)
    cp   KBD_REPPER + 1
    jr   nc, .put                    ; a fresh press (35 falling), not a repeat (5 falling)
    ld   a, (KQ_W)
    dec  a
    call B4_KQ_SLOT
    ld   a, (hl)
    cp   c
    jr   z, .full                    ; a repeat of the newest queued key: dropped
.put:
    ld   a, (KQ_W)
    call B4_KQ_SLOT
    ld   (hl), c
    ld   hl, KQ_W
    inc  (hl)
.full:
    pop  hl
    pop  bc
.none:
    pop  af
    ret

; A = a ring count -> HL = its cell. Destroys AF.
B4_KQ_SLOT:
    and  KQ_LEN - 1
    add  a, low KQ_BUF
    ld   l, a
    ld   h, high KQ_BUF
    ret

; Carry set: A = the oldest queued key, taken off. Carry clear: the ring is empty. Destroys AF, HL.
B4_KQ_TAKE:
    ld   hl, KQ_R
    ld   a, (KQ_W)
    cp   (hl)
    ret  z                           ; (cp of equal values: carry clear)
    ld   a, (hl)
    inc  (hl)
    call B4_KQ_SLOT
    ld   a, (hl)
    scf
    ret

; Cold start: the ring empty (both counts zeroed, not just made equal: RAM holds noise on hardware) and no history. Destroys AF.
B4_KQ_INIT:
    xor  a
    ld   (KQ_R), a
    ld   (KQ_W), a
    ld   (HIST_LEN), a
    ld   (V2_SCR_OK), a
    ld   (V2_SCR_D), a
    ld   (UNDO_OK), a
    dec  a
    ld   (HIST_POS), a
    ret

; ---- the command history (section 2.2) ----
; A = the key just taken: every key but EDIT ends the recall cycle. Keeps A and every other register; destroys the flags.
B4_HIST_STEP:
    cp   KEY_EDIT
    ret  z
    push af
    ld   a, $FF
    ld   (HIST_POS), a
    pop  af
    ret

; Record EDIT_LINE_BUF, a command about to run: newest first, the oldest entries dropped to fit HIST_SIZE, an immediate repeat stored once. Keeps AF, BC, DE, HL.
B4_HIST_REC:
    push af
    push bc
    push de
    push hl
    ld   a, $FF
    ld   (HIST_POS), a
    ld   hl, EDIT_LINE_BUF
    ld   bc, 0
.len:
    ld   a, (hl)
    inc  hl
    inc  c
    or   a
    jr   z, .counted
    ld   a, c
    cp   HIST_SIZE                   ; P6.1 (D9): a command of 190 characters or more cannot be kept: not recorded
    jr   c, .len
    jr   .out
.counted:                            ; C = the length with its terminator (2-190)
    ld   a, c
    dec  a
    jr   z, .out                     ; empty
    ld   a, (HIST_LEN)
    or   a
    jr   z, .add
    ld   hl, EDIT_LINE_BUF
    ld   de, HIST_BUF
    ld   b, c
.cmp:
    ld   a, (de)
    cp   (hl)
    jr   nz, .add
    inc  hl
    inc  de
    djnz .cmp
    jr   .out                        ; the same as the newest
.add:
    ld   a, HIST_SIZE
    sub  c
    ld   b, a                        ; B = the room left for the old entries
    ld   a, (HIST_LEN)
    cp   b
    jr   c, .keep
    ld   a, b
.keep:                               ; A = the old bytes kept
    ld   b, a
    add  a, c
    ld   (HIST_LEN), a
    ld   a, b
    or   a
    jr   z, .copy
    push bc
    ld   c, b
    ld   b, 0                        ; BC = the bytes to move
    ld   hl, HIST_BUF - 1
    add  hl, bc                      ; HL = the last of them
    pop  de                          ; E = the new entry's length
    push de
    ld   a, l
    add  a, e
    ld   e, a
    ld   d, h                        ; DE = its new place (the buffer lies in one page)
    lddr
    pop  bc
.copy:
    ld   b, 0
    ld   hl, EDIT_LINE_BUF
    ld   de, HIST_BUF
    ldir
    ld   a, (HIST_LEN)               ; an entry cut short by the move is dropped whole: the used length ends on a terminator
.trim:
    ld   c, a
    add  a, low HIST_BUF - 1
    ld   l, a
    ld   h, high HIST_BUF
    ld   a, (hl)
    or   a
    ld   a, c
    jr   z, .trimmed
    dec  a
    jr   .trim
.trimmed:
    ld   (HIST_LEN), a
.out:
    pop  hl
    pop  de
    pop  bc
    pop  af
    ret

; ---- the action table (PLAN's "one key table"): codes $10-$1D ----
B4_ED_CTRL:                          ; A = a code below $20 that EDITOR_LOOP has no handler for
    sub  KEY_BREAK
    jp   c, EDITOR_LOOP
    cp   KEY_DEF - KEY_BREAK + 1
    jp   nc, EDITOR_LOOP
    add  a, a
    ld   hl, B4_ED_ACTIONS
    call EDITOR_WRAP_TABLE_ADDR
    ld   e, (hl)
    inc  hl
    ld   d, (hl)
    ex   de, hl
    jp   (hl)
B4_ED_ACTIONS:
    DW B4_ED_BREAK                   ; P12.9: $10
    DW B4_ED_RUN, B4_ED_LIST, B4_ED_SAVE, B4_ED_LOAD, B4_ED_CLEAR, B4_ED_RECALL
    DW B4_ED_HOME, B4_ED_END, B4_ED_PGUP, B4_ED_PGDN, B4_ED_DELFWD
    DW B4_ED_UNDO, B4_ED_DEF
    ASSERT ($ - B4_ED_ACTIONS) / 2 == KEY_DEF - KEY_BREAK + 1 && KEY_F1 == KEY_BREAK + 1

; P12.9: BREAK silences all sound (B5_E_HW function 0).
B4_ED_BREAK:
    xor  a
    call FARCALL
    DB   5
    DW   B5_E_HW
    jp   EDITOR_LOOP

; F1, F2: on an empty line only: the word, then out of the editor as ENTER does (V2_DISPATCH runs it; no line is stored).
B4_ED_RUN:
    ld   hl, B4_ED_S_RUN
    jr   B4_ED_CMD
B4_ED_LIST:
    ld   hl, B4_ED_S_LIST
B4_ED_CMD:
    call B4_ED_EMPTY                 ; P4.12: an indent alone is an empty line
    jp   nz, EDITOR_LOOP
    ld   de, EDIT_LINE_BUF
.copy:
    ld   a, (hl)
    ld   (de), a
    inc  hl
    inc  de
    or   a
    jr   nz, .copy
    jp   EDITOR_EXIT

; F3, F4: the word and a space at the cursor (EDITOR_INSERT_CHAR stops at a full line).
B4_ED_SAVE:
    ld   hl, B4_ED_S_SAVE
    jr   B4_ED_INSERT
B4_ED_LOAD:
    ld   hl, B4_ED_S_LOAD
B4_ED_INSERT:
    ld   a, (hl)
    or   a
    jr   z, B4_ED_ACTIVE
    push hl
    call EDITOR_INSERT_CHAR
    pop  hl
    jr   c, B4_ED_ACTIVE
    inc  hl
    jr   B4_ED_INSERT

; F5: the line emptied (a stored line stays stored until ENTER or a move, as when it is backspaced empty).
B4_ED_CLEAR:
    xor  a
    ld   (EDIT_LINE_BUF), a
    ld   h, a
    ld   l, a
    ld   (EDIT_BUF_OFFSET), hl
    jr   B4_ED_ACTIVE

; Shift+Backspace: delete under the cursor (never the line).
B4_ED_DELFWD:
    call EDITOR_DELETE_CHAR
B4_ED_ACTIVE:                        ; only the active line changed
    ld   a, 1
    ld   (V2_REDRAW_SCOPE), a
    call EDITOR_REDRAW_SCREEN
    jp   EDITOR_LOOP

B4_ED_HOME:
    ld   a, EDIR_HOME
    jp   EDITOR_LOOP.do_move         ; the cursor only, as LEFT and RIGHT
B4_ED_END:
    ld   a, EDIR_END
    jp   EDITOR_LOOP.do_move

; P4.12: Z = EDIT_LINE_BUF holds nothing but spaces. Keeps BC, DE, HL.
B4_ED_EMPTY:
    push hl
    ld   hl, EDIT_LINE_BUF
.n:
    ld   a, (hl)
    inc  hl
    cp   ' '
    jr   z, .n
    or   a
    pop  hl
    ret

; EDIT: on an empty line the newest command; again, with no other key between, the next older; after the oldest it stays.
B4_ED_RECALL:
    ld   a, (HIST_POS)
    cp   $FF
    jr   nz, .older
    call B4_ED_EMPTY                 ; P4.12: an indent alone is an empty line
    jp   nz, EDITOR_LOOP
    ld   a, (HIST_LEN)
    or   a
    jp   z, EDITOR_LOOP
    xor  a
    jr   .show
.older:
    ld   c, a                        ; C = the offset of the entry shown
    add  a, low HIST_BUF
    ld   l, a
    ld   h, high HIST_BUF
.skip:
    ld   a, (hl)
    inc  hl
    inc  c
    or   a
    jr   nz, .skip
    ld   a, (HIST_LEN)
    cp   c
    jp   z, EDITOR_LOOP              ; the oldest: it stays
    ld   a, c
.show:
    ld   (HIST_POS), a
    add  a, low HIST_BUF
    ld   l, a
    ld   h, high HIST_BUF
    ld   de, EDIT_LINE_BUF
    ld   bc, $FF00                   ; B = the most EDIT_LINE_BUF holds (255: a program can POKE the history cells), C = the length
.copy:
    ld   a, (hl)
    or   a
    jr   z, .done
    ld   (de), a
    inc  hl
    inc  de
    inc  c
    djnz .copy
.done:
    xor  a
    ld   (de), a
    ld   b, a                        ; BC = the length: the cursor goes to the end
    ld   (EDIT_BUF_OFFSET), bc
    jr   B4_ED_ACTIVE

; Shift+up / Shift+down: 20 lines (V2_VIEW_BOUND's distance) through the program, clamped to the first line and the append line. An uncommitted edit is kept (V2_NAV_COMMIT);
; PROGRAM FULL keeps the cursor where it is. The gate keeps AF, BC, DE, HL both ways; the routines themselves do not keep BC.
B4_ED_PGUP:
    ld   c, 0
    jr   B4_ED_PAGE
B4_ED_PGDN:
    ld   c, 1
B4_ED_PAGE:
    push bc
    call FARCALL
    DB $FF
    DW V2_NAV_COMMIT
    pop  bc
    jr   c, .full
    ld   de, (SRC_LINES)             ; DE = the line count = the append line's index
    ld   hl, (CUR_EDIT_INDEX)
    dec  c
    ld   bc, 20                      ; (keeps the flags)
    jr   z, .down
    or   a
    sbc  hl, bc
    jr   nc, .set
    ld   hl, 0
    jr   .set
.down:
    add  hl, bc
    push hl
    or   a
    sbc  hl, de
    pop  hl
    jr   c, .set
    ex   de, hl
.set:
    ld   (CUR_EDIT_INDEX), hl
    call V2_SET_EDIT_FROM_INDEX
.full:
    xor  a
    ld   (V2_REDRAW_SCOPE), a        ; a full redraw
    call EDITOR_REDRAW_SCREEN
    jp   EDITOR_LOOP

; ---- P4.7d (docs/parts/P4.7d.md) ----
; Shift+EDIT: put the last deleted line back. Nothing held: nothing happens (and nothing is committed).
B4_ED_UNDO:
    ld   a, (UNDO_OK)
    cp   UNDO_ON
    jp   nz, EDITOR_LOOP
    xor  a
    ld   (V2_REDRAW_SCOPE), a
    ld   a, EDIR_UNDO
    jp   EDITOR_LOOP.do_nav_only     ; V2_NAV .undo

; V2_NAV .delete: keep a copy of line CUR_EDIT_INDEX (a record: [length:2][text][CR], at most 258 B, as the insert wants it back). P6.1: read through the store (the record is no longer in the pool).
; UNDO_OK stays 0 when the line cannot be read. Destroys AF, BC, DE, HL.
B4_UNDO_SAVE:
    xor  a
    ld   (UNDO_OK), a
    ld   de, (CUR_EDIT_INDEX)
    ld   hl, UNDO_REC + 2
    call FARCALL
    DB BANK_SRC
    DW SRC_E_GET                     ; the text, NUL-ended; A = its length
    ret  c
    ld   c, a
    ld   b, 0
    ld   hl, UNDO_REC + 2
    add  hl, bc
    ld   (hl), $0D                   ; the CR over the NUL
    inc  bc                          ; the record's length: the text and the CR
    ld   (UNDO_REC), bc
    ld   hl, (CUR_EDIT_INDEX)
    ld   (UNDO_INDEX), hl
    ld   a, UNDO_ON
    ld   (UNDO_OK), a
    ret
; Shift+F1: the line that defines the name under (or just before) the cursor: "PROC name" or "name:" at its start, case ignored.
; No name: nothing happens. Else the edit is kept (V2_NAV_COMMIT, as paging) and the cursor goes to the line, or stays.
B4_ED_DEF:
    ld   hl, (EDIT_BUF_OFFSET)       ; L = the cursor (0-255)
    ld   c, l
    call B4_DEF_CHAR_AT              ; A = EDIT_LINE_BUF[C], carry = not a letter or digit
    jr   nc, .in
    ld   a, c
    or   a
    jp   z, EDITOR_LOOP
    dec  c
    call B4_DEF_CHAR_AT
    jp   c, EDITOR_LOOP
.in:
    ld   a, c                        ; back to the word's first character
    or   a
    jr   z, .start
    dec  c
    call B4_DEF_CHAR_AT
    jr   nc, .in
    inc  c
.start:
    call B4_DEF_CHAR_AT              ; a name cannot start with a digit
    jp   c, EDITOR_LOOP
    cp   "9" + 1
    jr   nc, .named
    inc  c
    jr   .start
.named:
    ld   a, c
    ld   (DEF_NAME), a
    ld   b, 0
.len:
    inc  b
    inc  c
    call B4_DEF_CHAR_AT
    jr   nc, .len
    ld   a, b
    ld   (DEF_LEN), a
    call FARCALL
    DB $FF
    DW V2_NAV_COMMIT
    jp   c, B4_ED_PAGE.full          ; PROGRAM FULL: the message was shown
    ld   hl, 0
    ld   (DEF_INDEX), hl
.line:
    ld   hl, (SRC_LINES)             ; P6.1: by index through the store (neighbouring lines: one find, then the reader's cursor)
    ld   de, (DEF_INDEX)
    or   a
    sbc  hl, de
    jr   z, .stay                    ; no line defines it
    jr   c, .stay
    call B4_KEYPOLL
    ld   hl, (DEF_INDEX)
    inc  hl                          ; its handle
    call V2_COPY_RECORD              ; DETOK_BUF = its text
    ld   hl, DETOK_BUF
    call B4_DEF_MATCH                ; carry = this line defines the name
    jr   c, .found
    ld   de, (DEF_INDEX)
    inc  de
    ld   (DEF_INDEX), de
    jr   .line
.found:
    ld   hl, (DEF_INDEX)
    jp   B4_ED_PAGE.set
.stay:
    ld   hl, (CUR_EDIT_INDEX)        ; reloaded: after a commit on the append line the buffer must not stay
    jp   B4_ED_PAGE.set

; C = an offset into EDIT_LINE_BUF -> A = the character; carry set = not a letter or digit. Keeps BC, DE, HL.
B4_DEF_CHAR_AT:
    push hl
    ld   hl, EDIT_LINE_BUF
    ld   a, l
    add  a, c
    ld   l, a
    adc  a, h
    sub  l
    ld   h, a
    ld   a, (hl)
    pop  hl
; A -> carry set = not a letter or digit. Keeps A.
B4_DEF_ALNUM:
    cp   "0"
    ret  c
    cp   "9" + 1
    ccf
    ret  nc
    push af
    and  $DF
    cp   "A"
    jr   c, .no
    cp   "Z" + 1
    jr   nc, .no
    pop  af
    or   a
    ret
.no:
    pop  af
    scf
    ret

; HL = a record's text (ends at CR). Carry set = it starts, after spaces, with "PROC name" or "name:". Destroys AF, BC, DE, HL.
B4_DEF_MATCH:
    call B4_DEF_SPACES
    push hl
    ld   de, B4_ED_S_PROC
    ld   b, 4
.proc:
    ld   a, (de)
    xor  (hl)
    and  $DF
    jr   nz, .label
    inc  de
    inc  hl
    djnz .proc
    ld   a, (hl)
    cp   " "
    jr   nz, .label
    call B4_DEF_SPACES
    call B4_DEF_NAMECMP              ; carry = the name, ending there
    jr   nc, .label
    pop  hl
    ret
.label:
    pop  hl
    call B4_DEF_NAMECMP
    ret  nc
    call B4_DEF_SPACES
    ld   a, (hl)
    cp   ":"
    scf
    ret  z
    ccf
    ret

B4_DEF_SPACES:
    ld   a, (hl)
    cp   " "
    ret  nz
    inc  hl
    jr   B4_DEF_SPACES

; HL = text. Carry set = the name at DEF_NAME / DEF_LEN is here and no letter or digit follows; HL is then past it. Destroys AF, BC, DE.
B4_DEF_NAMECMP:
    ld   a, (DEF_NAME)
    ld   c, a
    ld   a, (DEF_LEN)
    ld   b, a
.ch:
    call B4_DEF_CHAR_AT              ; a letter or digit of the name
    ld   d, a
    ld   a, (hl)
    cp   d
    jr   z, .same
    xor  d
    cp   $20
    jr   nz, .no                     ; (bit 5 alone differs: the same letter in the other case)
    ld   a, d
    cp   "A"
    jr   c, .no
.same:
    inc  hl
    inc  c
    djnz .ch
    ld   a, (hl)
    call B4_DEF_ALNUM
    ret
.no:
    or   a
    ret

B4_ED_S_PROC: DB "PROC"
B4_ED_S_RUN:  DB "RUN", 0
B4_ED_S_LIST: DB "LIST", 0
B4_ED_S_SAVE: DB "SAVE ", 0
B4_ED_S_LOAD: DB "LOAD ", 0
