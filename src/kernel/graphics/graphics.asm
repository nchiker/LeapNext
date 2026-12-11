; ============================================================================
; kernel/graphics/graphics.asm — text-mode character output
;
; CURRENT STATUS: assembled into the working ROM and exercised under
; Fuse by the automated graphics and language regression tests. Glyph
; appearance still ultimately requires visual judgment; the addressing
; and drawing paths have executable coverage.
;
; CONFIDENCE LEVELS DIFFER within this file, worth being explicit about:
;   - Screen ADDRESSING (ROW_BASE_TABLE, GFX_PUTCHAR's address math) was
;     verified NUMERICALLY with a Python script before any assembly was
;     written — the standard Spectrum-family screen layout formula was
;     checked against 576 spot-check (row, col, scanline) combinations,
;     not just hand-traced. High confidence.
;   - The FONT DATA (FONT_TABLE) has no equivalent numerical check —
;     there's no formula to verify glyph shapes against, only human
;     judgement. Each glyph was designed deliberately as ASCII art (not
;     recalled from a specific ROM's font from memory, to avoid
;     transcription errors) and visually rendered for self-review before
;     conversion to hex, but this is NOT the same confidence level as
;     the addressing math. Treat glyph shapes as needing YOUR visual
;     confirmation once actually on screen — that's the one part of
;     this file I can't self-verify at all.
;
; Owns: the screen bitmap/attribute addressing scheme, and character
; output (GFX_PUTCHAR, GFX_CLS, GFX_PRINT_STRING, GFX_INVERT_ATTR).
; FONT_TABLE covers space, 0-9, A-Z, a-z, and 32 punctuation characters
; (95 glyphs total, all of printable ASCII: " ! @ # $ % & ' ( ) : . , = + - ; / * < > ?,
; and, Q-26, [ \ ] ^ _ ` after 'Z' and { | } ~ after 'z') — grown
; as needed rather than up front. The quote character was added once
; PRINT "..." string literals made it a real blocker; most of the rest
; cover kernel/io's confirmed-confidence subset of SYMBOL SHIFT's
; punctuation table (see that module's header — the full real table is
; more complex, some keys give BASIC keyword tokens instead of symbols,
; only what's independently confirmed is implemented on either side).
; / and * were added once basic/'s expression evaluator actually needed
; them for division and multiplication — this project already shipped
; the "character typed correctly but invisible, no glyph for it" bug
; once (the quote character, early on); adding a SYMBOL SHIFT
; punctuation mapping without also adding its glyph would repeat that
; exact mistake, so both are always added together now.
; ============================================================================

    INCLUDE "include/hardware.inc"
    INCLUDE "include/sysvars.inc"
    INCLUDE "include/ln_text.inc"          ; P3.1: the text driver's constants and cells

; ---- character grid ----
GFX_ROWS   EQU 24
GFX_COLS   EQU 32
ATTR_DEFAULT EQU $38     ; PAPER 7 (white), INK 0 (black) — this
                        ; project's default attribute, used by both
                        ; GFX_CLS and GFX_CLEAR_ROW; previously a bare
                        ; $38 in just GFX_CLS, promoted to a symbolic
                        ; constant now that a second routine needs the
                        ; same value
ATTR_STATUS_BAR EQU $07   ; PAPER 0 (black), INK 7 (white) — ATTR_
                          ; DEFAULT with ink/paper swapped, i.e. what
                          ; GFX_INVERT_ATTR_STATIC would produce
                          ; starting from ATTR_DEFAULT. Verified
                          ; against GFX_ATTR_SWAP's own bit logic
                          ; (ink bits shifted into paper position,
                          ; paper bits shifted into ink position)
                          ; rather than just asserted. Used by basic/'s
                          ; status bar to set the inverted attribute
                          ; directly (GFX_SET_ATTR) instead of clear-
                          ; then-toggle (GFX_CLEAR_ROW + GFX_INVERT_
                          ; ATTR_STATIC), eliminating a briefly-visible
                          ; non-inverted intermediate state that a
                          ; two-step clear-then-toggle sequence can't
                          ; avoid — found from the user reporting a
                          ; smaller, but still-present, flash even
                          ; after the toggle bug itself was fixed

; Status bar branding swatch — three solid-color cells in the status
; bar's reserved right-hand columns, echoing the red/green/blue bars
; under the real TS2068's "PERSONAL COLOR COMPUTER" logo. PAPER-only
; (INK bits left 0/black) since these attributes are applied to blank
; (space) cells — with no set pixels, only PAPER ever shows, so INK is
; irrelevant here. Standard Spectrum-family color numbering: 1=blue,
; 2=red, 4=green.
ATTR_SWATCH_RED   EQU $10   ; PAPER 2 (red),   INK 0
ATTR_SWATCH_GREEN EQU $20   ; PAPER 4 (green), INK 0
ATTR_SWATCH_BLUE  EQU $08   ; PAPER 1 (blue),  INK 0

BORDER_DEFAULT  EQU 7     ; white — matches ATTR_DEFAULT's white PAPER,
                          ; so a freshly-reset screen has a consistent
                          ; white background top to bottom, border
                          ; included. Used by basic/'s cold-boot setup
                          ; and NEW (both real "start fresh" moments) —
                          ; deliberately NOT applied by GFX_CLS itself,
                          ; since real Sinclair BASIC's CLS clears only
                          ; the text screen and never touches the
                          ; border; folding a border reset into GFX_CLS
                          ; would incorrectly wipe a program's own
                          ; BORDER setting on every ordinary mid-program
                          ; CLS statement, not just at a genuine reset

; ============================================================================
; GFX_SET_BORDER
; Sets the screen border colour via the ULA port ($FE) — same
; Spectrum-family hardware convention every other screen routine in
; this file already assumes (see GFX_CLS's attribute-byte layout for
; the sibling INK/PAPER encoding). Only bits 0-2 of the port select
; the border colour; the EAR/MIC bits (used by kernel/storage's tape
; routines) live higher up in the same byte and must NOT be
; disturbed here. REAL BUG FOUND AND FIXED: this used to just mask
; its own colour and write straight to the port, silently zeroing
; bits 3+ every time — the comment promised not to disturb EAR/MIC
; but there was no shadow anywhere for it to preserve them FROM, so
; the promise wasn't actually kept. Now reads PORT_FE_SHADOW
; (updated by both this routine and STORAGE_PULSE), replaces only
; the colour bits, and writes the merged byte back to both the port
; and the shadow.
; In:  A = colour (0-7; only the low 3 bits are used, same 0=black..
;      7=white encoding as every other colour value in this project)
; Out: none
; Destroys: AF, B (B holds the colour bits while the shadow byte is
;      read and merged — checked against all three current call
;      sites, none rely on B surviving, but this must stay accurate
;      for any future caller)
; ============================================================================
GFX_SET_BORDER:
    and  $07                     ; keep only the colour bits — never
                                 ; let stray high bits from the
                                 ; caller reach EAR/MIC
    ld   b, a                    ; stash the new colour bits
    ld   a, (PORT_FE_SHADOW)
    and  $F8                     ; clear the old colour bits, keep
                                 ; everything else (EAR/MIC) as-is
    or   b
    ld   (PORT_FE_SHADOW), a
    out  (PORT_ULA), a
    ret

; ============================================================================
; GFX_CHAR_TO_FONT_OFFSET
; Translates an ASCII character to an absolute pointer to its 8-byte
; glyph bitmap. Despite the name (kept for callers/history), this no
; longer always returns a FONT_TABLE offset — codes 128-143 (block
; graphics) and 144-164 (UDGs) resolve to RAM instead of ROM, so the
; FONT_TABLE base is now folded in here rather than left for the
; caller to add, uniformly across every case (2026-08-22, added
; alongside block-graphics/UDG support).
; In:  A = ASCII character
; Out: carry clear + HL = absolute pointer to the character's 8-byte
;      glyph (FONT_TABLE+offset for ROM glyphs, BLOCK_GFX_SCRATCH for
;      a freshly-generated block-graphics glyph, or UDG_TABLE+offset
;      for a UDG); carry set if the character has no glyph at all
;      (caller's choice what to do — GFX_PUTCHAR treats it as a space)
; Destroys: AF, BC, E, HL — B is NOT preserved (the block-graphics path
;      counts in it; the punctuation scan before 5.14 did too). This was documented wrong
;      for a while (claimed only AF/HL) and caused a real bug in
;      GFX_PUTCHAR, which read B (its row parameter) after this call
;      without saving it first — fixed in GFX_PUTCHAR by protecting BC
;      around this call, not by changing what this routine touches.
;      E is also not preserved: it holds a scratch copy of the input
;      character throughout (see the routine's own first instruction),
;      not whatever the caller had there — this was also previously
;      undocumented (found via cross-project research comparing this
;      routine against a sibling project's own corrected copy of the
;      same lineage, 2026-09-13). D itself is never touched.
; ============================================================================
GFX_CHAR_TO_FONT_OFFSET:
    ; 5.14 (back-port plan): space, the digits and the punctuation from '!' to
    ; '@' through one direct index table (LOW_CHAR_TABLE), the letters by
    ; arithmetic; was a chain of range tests and a linear scan of (char,
    ; index) pairs (439 T for '.', ~1,100 for a code with no glyph). Q-26: the
    ; font has '[' to '`' after 'Z' and '{' to '~' after 'z', so the same
    ; arithmetic covers them.
    ld   e, a                      ; E = the code (the block-graphics path
                                   ; reads it)
    sub  " "
    cp   "@" - " " + 1
    jr   c, .low_table             ; ' '..'@': A = code - ' '
    sub  "a" - " "
    cp   "~" - "a" + 1
    jr   c, .is_lower              ; 'a'..'~': A = code - 'a'
    add  a, "a" - "A"
    cp   "`" - "A" + 1
    jr   c, .is_upper              ; 'A'..'`': A = code - 'A'
    ld   a, e
    cp   128
    jr   c, .not_found              ; 0-31 and 127
    cp   UDG_CODE_BASE                  ; 144
    jr   c, .is_block_graphics          ; 128-143
    cp   UDG_CODE_BASE + UDG_COUNT      ; 165
    jr   c, .is_udg                     ; 144-164
.not_found:                             ; 165+ too
    scf
    ret

.low_table:
    ld   hl, LOW_CHAR_TABLE
    add  a, l
    ld   l, a                      ; (the table does not cross a page)
    ld   a, (hl)                   ; the font index
    jr   .to_offset
.is_lower:
    add  a, 43                     ; 43-72 = 'a'..'~'
    jr   .to_offset
.is_upper:
    add  a, 11                     ; 0 space, 1-10 digits, 11-42 'A'..'`'
.to_offset:
    add  a, a                      ; index x 2 (indices <= 94: fits)
    ld   l, a
    ld   h, 0
    add  hl, hl                    ; x 4
    add  hl, hl                    ; x 8
    ld   bc, FONT_TABLE             ; an absolute pointer from every path
    add  hl, bc                     ; (carry clear: no overflow)
    ret

.is_block_graphics:
    ; Codes 128-143: the glyph is built in BLOCK_GFX_SCRATCH, top half
    ; first. Each half is four identical rows made from two bits of the
    ; code: the low bit selects the right-hand nibble ($0F), the next bit
    ; the left ($F0); E moves down two bits between halves (top = bits
    ; 1,0 of the code, bottom = bits 3,2). Clean-room code from 2068-
    ; Leap-C (its delta D21), written from the screen format alone; it
    ; replaced a version containing the stock ROM's PO-GR-2 sequence
    ; (back-port plan item 1.3). Destroys E, as the service slot's
    ; contract already allows.
    ld   hl, BLOCK_GFX_SCRATCH
    ld   b, 2                        ; two halves
.bg_half:
    ld   a, e
    rra                              ; carry = right quarter
    sbc  a, a                        ; $FF if ink, else $00
    and  $0F
    ld   c, a                        ; right nibble
    ld   a, e
    rra
    rra                              ; carry = left quarter
    sbc  a, a
    and  $F0
    or   c                           ; A = row pattern for this half
    ld   c, 4
.bg_row:
    ld   (hl), a
    inc  hl
    dec  c
    jr   nz, .bg_row
    srl  e
    srl  e                           ; next pair of quarters
    djnz .bg_half
    ld   hl, BLOCK_GFX_SCRATCH
    or   a                           ; carry clear = success
    ret

.is_udg:
    ; Codes 144-164: real hardware stores these as plain RAM, POKE-
    ; defined (PO-T&UDG in the disassembly) — no font data lives in
    ; ROM at all for this range. UDG_TABLE + (code-UDG_CODE_BASE)*8,
    ; same offset math as the ROM FONT_TABLE case above.
    ld   a, e
    sub  UDG_CODE_BASE
    ld   l, a
    ld   h, 0
    add  hl, hl                        ; x2
    add  hl, hl                        ; x4
    add  hl, hl                        ; x8
    ld   bc, UDG_TABLE
    add  hl, bc
    or   a
    ret


; ============================================================================
; GFX_SET_ATTR_EXT
; High Resolution Graphics mode's attribute setter — same row*32+col
; formula GFX_SET_ATTR already uses, just with SECOND_DISPLAY_ADDR as
; the base instead of ATTR_ADDR, and B holding a real scanline row
; (0-191, one attribute byte per scanline) instead of a character row
; (0-23, one attribute byte per 8 scanlines). Deliberately its own
; small routine rather than a parameterized version of GFX_SET_ATTR —
; that routine is already tested and hardware-confirmed with a fixed
; base address; changing its calling contract to accept a base
; address risks every existing call site for a small amount of
; arithmetic duplication, which is the worse trade (same reasoning
; kernel/math's MATH_NEGATE16 comment already gives for a near-
; identical situation). Addressing formula verified in Python against
; the manual's own 6144-byte/8x1-resolution figures before any Z80 was
; written — all 6144 (y,col) pairs land on unique addresses inside
; $6000-$77FF, zero collisions, zero out-of-range.
; In:  B = y (0-191, a real scanline row, NOT a character row), C =
;      col (0-31), A = attribute byte
; Out: none
; Destroys: AF, DE, HL
; ============================================================================

; ============================================================================
; GFX_SET_MODE
; P2.1: Normal video mode only. Writes the mode bits (0-2) of port $FF as 0: it reads PORT_FF_SHADOW,
; clears those bits, and writes the merged byte back to the shadow and the port ($FF is a shared,
; multi-function register: see hardware.inc's PORT_SCLD comment; same shadow pattern as
; GFX_SET_BORDER for port $FE). Hi-colour MODE 1, its attribute-file clear and its out-of-memory
; refusal (v2.1.2 item C) left in P2.1; P3.3 gives MODE back. The one caller is the editor's display
; reset (V2_RESET_DISPLAY, A = 0); A is ignored.
; In:  A (ignored)
; Out: GFX_MODE = 0, port $FF mode bits 0
; Destroys: AF
; ============================================================================
GFX_SET_MODE:
    ; P2.1: Normal (mode 0) only -- the hi-colour MODE 1 and its attribute-file clear are gone; the one
    ; caller is the editor's display reset (A = 0). GFX_MODE stays (always 0 now: GFX_LINE, GFX_PLOT_CLIPPED
    ; and ARR2_TOP still read it).
    xor  a
    ld   (GFX_MODE), a
    ld   a, (PORT_FF_SHADOW)
    and  %11111000                  ; clear bits 0-2, keep 3-7 (ink/paper select, INTEN, EXROM)
    ld   (PORT_FF_SHADOW), a
    out  (PORT_SCLD), a
    call FARCALL                    ; P3.1: the chip's init when its mode is not 2 (bank 4 B4_SETMODE reads $41; the mode is never rewritten when it is 2)
    DB   4
    DW   B4_E_SETMODE
    ret

; ============================================================================
; Pixel graphics: GFX_PIXEL_AT / GFX_WRITE_PIXEL / GFX_READ_PIXEL /
; GFX_PLOT_CLIPPED / GFX_LINE
;
; Screen addressing (the original GFX_PIXEL_ADDR_SETUP) verified two independent ways before any Z80 was
; written: (1) this file's own already-tested ROW_BASE_TABLE plus a
; row/col/scanline decomposition, and (2) the canonical, independently-
; known ZX Spectrum-family screen address formula
; ($4000 | (y&$C0)<<5 | (y&$07)<<8 | (y&$38)<<2 | x>>3). Checked against
; all 49152 (x,y) pixel positions in the 256x192 space, zero mismatches
; between the two methods, and confirmed every resulting address stays
; within the real 6144-byte bitmap and 768-byte attribute ranges.
;
; PLOT also sets the covering 8x8 attribute cell (mode 1: the 8x1 byte) to the current INK/
; PAPER/FLASH/INVERSE (LINE_ATTR) —
; this is real Sinclair-family hardware behavior (attribute clash is the
; hardware, not a choice this ROM makes), not something invented here.
; ============================================================================

; ============================================================================
; Pixels and lines (v2.1.1): Leap-C delta D25 (2068-Leap-C 1.2.0, b024dbc), itself a port of
; 2068-Forth v2.0's line (its Display speed milestone). V2's GFX_PIXEL_ADDR_SETUP, GFX_WRITE_PIXEL's
; body, GFX_LINE (memory cells, two MATH_COMPARE16 calls and a full address per pixel: about
; 1,400 T a pixel), GFX_SET_ATTR_EXT and BIT_MASK_TABLE are replaced: the major-axis Bresenham loop
; with r, dmin and dmaj in the alternate registers, the address and mask stepped from pixel to
; pixel, the attribute written only where the cell (mode 1: the 8x1 byte, at the bitmap address +
; $2000 -- issue #5) changes. LINE's ends are bytes on the screen (OP_LINE takes x mod 256 and
; clamps y to 191), so the line never leaves the screen. The pixels and attributes are those of the
; old e2 loop for every line (tools/qual/qlines.py). GFX_WRITE_PIXEL and GFX_READ_PIXEL keep V2's
; B = x, C = y contracts (package services 6 and 7) as short adapters; GFX_PLOT_CLIPPED (service 5)
; keeps its own.
;
; LINE's flags, in E while drawing: bit 0 y is the major axis, bit 1 x goes left, bit 2 y goes up,
; bit 3 mode 1 (8x1 colour), bit 4 the attribute is pending, bit 5 over (XOR). The alternate
; registers hold r (HL'), dmin (DE') and dmaj (BC') during GFX_LINE: the interrupt routine does not
; use them, and the float core (the only other user besides GFX_PRINT_STRING_ATTR and the tape
; code) never runs inside LINE.
; ============================================================================
; GFX_PIXEL_AT -- a pixel's bitmap address and bit mask
; In:  C = x (0-255), B = y (0-191; not checked)
; Out: HL = the bitmap byte's address, A = the bit mask (bit 7 = leftmost pixel)
; Destroys: F (BC and DE are kept)
; ============================================================================
GFX_PIXEL_AT:
    ld   a, b
    and  7
    ld   h, a
    ld   a, b
    rra
    rra
    rra
    and  $18
    or   h
    or   HIGH SCREEN_ADDR
    ld   h, a                       ; 010tt sss: the third, the scanline
    ld   a, b
    rla
    rla
    and  $E0
    ld   l, a
    ld   a, c
    rrca
    rrca
    rrca
    and  $1F
    or   l
    ld   l, a                       ; rrr ccccc: the row in the third, the column
    ld   a, c
    and  7
    push bc
    ld   b, a
    inc  b
    ld   a, 1
.mask:
    rrca
    djnz .mask
    pop  bc
    ret
    ASSERT LOW SCREEN_ADDR == 0

; ============================================================================
; GFX_READ_PIXEL -- whether a pixel is set (POINT; package service 6)
; In:  B = x (0-255), C = y (0-191, the caller checks): V2's contract, kept for the packages
; Out: A = 1 if the pixel is set, 0 if not
; Destroys: AF, BC, HL
; ============================================================================
GFX_READ_PIXEL:
    ld   a, b
    ld   b, c
    ld   c, a                       ; C = x, B = y: GFX_PIXEL_AT's order
    call GFX_PIXEL_AT
    and  (hl)
    ret  z
    ld   a, 1
    ret

; ============================================================================
; GFX_WRITE_PIXEL -- one pixel, set (or XORed) and coloured (PLOT; package service 7)
; In:  B = x (0-255), C = y (0-191; a larger y draws nothing), A = the attribute byte,
;      D = over (0: set, else XOR): V2's contract, kept for OP_PLOT and the packages
; Out: none
; Destroys: AF, BC, DE, HL (not the alternate registers: a one-point line never steps)
; ============================================================================
GFX_WRITE_PIXEL:
    ld   l, b
    ld   h, 0                       ; HL = x
    ld   e, c
    ld   b, d                       ; B = over
    ld   d, h                       ; DE = y
                                    ; (falls into GFX_PLOT_CLIPPED with A = the attribute)
; ============================================================================
; GFX_PLOT_CLIPPED -- one pixel, set (or XORed) and coloured; nothing off the screen (service 5)
; In:  HL = x, DE = y (signed 16-bit), A = the attribute byte, B = over (0: set, else XOR)
; Out: none
; Destroys: AF, BC, DE, HL
; ============================================================================
GFX_PLOT_CLIPPED:
    ld   c, a
    ld   a, h
    or   d
    ret  nz                         ; x or y outside 0-255
    ld   a, e
    cp   192
    ret  nc
    ld   d, c                       ; D = the attribute
    ld   a, b
    or   a
    ld   b, e                       ; B = y
    ld   c, l                       ; C = x
    ld   e, $10                     ; the attribute pending
    jr   z, .set
    ld   e, $30                     ; ... and over
.set:
    ld   a, (GFX_MODE)
    add  a, a
    add  a, a
    add  a, a
    or   e
    ld   e, a                       ; bit 3: mode 1
    call GFX_PIXEL_AT
    ld   c, a
    ld   b, 1                       ; one point: GFX_LINE's loop ends after it
    ld   a, 1
    ld   (TXT_GFX), a               ; P3.1: as GFX_LINE's entry (an off-screen plot returned above and sets nothing)
    jr   GFX_LINE.draw

; ============================================================================
; GFX_LINE -- the points of Bresenham's line from (X0, Y0) to (X1, Y1), both ends drawn, each set
; (OR; over: XOR) and giving its cell the attribute. The major axis (the larger of |dx| and |dy|; x
; on a tie) steps at every point, the minor one when the error r (0 to dmaj - 1, from dmaj / 2)
; reaches dmaj after adding dmin: the points of V2's e2 form (err = dx - dy).
; In:  GFX_LINE_X0/Y0/X1/Y1 (bytes, on the screen: OP_LINE puts them there), GFX_LINE_ATTR,
;      GFX_LINE_OVER
; Out: none
; Destroys: AF, BC, DE, HL, BC', DE', HL'
; ============================================================================
GFX_LINE:
    ld   a, 1
    ld   (TXT_GFX), a               ; P3.1: the stock bitmap may hold graphics from now on (bank 4's CLS and scroll then keep it in step)
    ld   a, (GFX_MODE)
    ld   c, a                       ; becomes bit 3 after the three shifts below
    ld   a, (GFX_LINE_Y0)
    ld   b, a
    ld   a, (GFX_LINE_Y1)
    call LINE_DELTA                 ; A = |dy|, carry: up
    rl   c
    ld   d, a
    ld   a, (GFX_LINE_X0)
    ld   b, a
    ld   a, (GFX_LINE_X1)
    call LINE_DELTA                 ; A = |dx|, carry: left
    rl   c
    ld   e, a
    cp   d                          ; carry: |dx| < |dy|
    rl   c
    bit  0, c
    jr   z, .xmaj
    ld   e, d                       ; E = dmaj = |dy|
    ld   d, a                       ; D = dmin = |dx|
.xmaj:
    ld   b, e                       ; B = dmaj
    push de
    exx
    pop  bc                         ; C = dmaj, B = dmin
    ld   e, b
    xor  a
    ld   d, a                       ; DE' = dmin
    ld   b, a                       ; BC' = dmaj
    ld   a, c
    srl  a
    ld   l, a
    ld   h, d                       ; HL' = r = dmaj / 2
    exx
    ld   a, (GFX_LINE_OVER)
    or   a
    ld   a, c
    jr   z, .flags
    or   $20                        ; over
.flags:
    or   $10                        ; the first point's attribute
    ld   e, a                       ; E = the flags
    ld   a, (GFX_LINE_ATTR)
    ld   d, a                       ; D = the attribute
    inc  b                          ; B = the points: dmaj + 1 (0: 256)
    push bc
    ld   bc, (GFX_LINE_X0)          ; C = x0, B = y0
    call GFX_PIXEL_AT
    pop  bc
    ld   c, a                       ; C = the mask, HL = the address
.draw:
    bit  4, e
    call nz, LINE_ATTR
    ld   a, (hl)
    xor  c
    bit  5, e
    jr   nz, .put                   ; over: XOR
    or   c                          ; else set: (b XOR m) OR m = b OR m
.put:
    ld   (hl), a
    dec  b
    ret  z                          ; the last point
    bit  0, e                       ; the major axis
    call z, LINE_XSTEP
    bit  0, e
    call nz, LINE_YSTEP
    exx                             ; r += dmin; the minor axis steps if r reaches dmaj (r -= dmaj)
    add  hl, de                     ; (r, dmin, dmaj < 256: no carry out, so SBC subtracts exactly)
    sbc  hl, bc
    jr   nc, .minor
    add  hl, bc
    exx
    jr   .draw
.minor:
    exx
    bit  0, e
    call nz, LINE_XSTEP
    bit  0, e
    call z, LINE_YSTEP
    jr   .draw
    ASSERT GFX_LINE_Y0 == GFX_LINE_X0 + 1

; ============================================================================
; LINE_XSTEP, LINE_YSTEP -- the address and mask one pixel on in x (left if E bit 1) or y (up if E
; bit 2); where the byte (mode 1) or the cell (mode 0) changes, E bit 4: the attribute is written
; with the next pixel. The line stays on the screen (its ends are on it), except for a step after
; the last point, which the loop never takes.
; In:  HL = the address, C = the mask, E = LINE's flags
; Destroys: AF
; ============================================================================
LINE_YSTEP:
    bit  2, e
    jr   nz, .up
    inc  h
    ld   a, h
    and  7
    jr   nz, LINE_PEND_HIRES        ; the same cell row
    ld   a, l
    add  a, 32
    ld   l, a
    jr   c, LINE_PEND               ; the next third (H already is)
    ld   a, h
    sub  8
    ld   h, a
    jr   LINE_PEND
.up:
    ld   a, h
    dec  h
    and  7
    jr   nz, LINE_PEND_HIRES
    ld   a, l
    sub  32
    ld   l, a
    jr   c, LINE_PEND               ; the third above (H already is)
    ld   a, h
    add  a, 8
    ld   h, a
    jr   LINE_PEND
LINE_XSTEP:
    bit  1, e
    jr   nz, .left
    rrc  c
    ret  nc
    inc  l
    jr   LINE_PEND
.left:
    rlc  c
    ret  nc
    dec  l
    jr   LINE_PEND
LINE_PEND_HIRES:
    bit  3, e
    ret  z
LINE_PEND:
    set  4, e                       ; the attribute is written with the next pixel
    ret

; ============================================================================
; LINE_ATTR -- colour the bitmap byte at HL with D: mode 0 its cell's attribute, mode 1 (E bit 3)
; its own attribute byte at HL + $2000 (the second display file is laid out like the bitmap)
; In:  HL = the bitmap byte, D = the attribute, E = LINE's flags
; Out: E bit 4 (the attribute pending) clear
; Destroys: AF
; ============================================================================
LINE_ATTR:
    res  4, e
    bit  3, e
    jr   nz, .byte
    push hl
    ld   a, h
    rrca
    rrca
    rrca
    and  3
    or   HIGH ATTR_ADDR
    ld   h, a                       ; the cell: ATTR_ADDR + the third * 256 + L
    ld   (hl), d
    pop  hl
    ret
.byte:
    set  5, h
    ld   (hl), d
    res  5, h
    ret
    ASSERT LOW ATTR_ADDR == 0 && SECOND_DISPLAY_ADDR == SCREEN_ADDR + $2000

; LINE_DELTA -- A = |A - B|, carry if A < B. Destroys: F
LINE_DELTA:
    sub  b
    ret  nc
    neg                             ; (A was not 0: NEG sets the carry)
    ret

; GFX_FILL and GFX_CIRCLE were removed 2026-09-19 (Phase 0 P0.4): CIRCLE and FILL are the shapes
; package (rom/ext_v2_shapes_module.asm), which carries its own SHAPES_BIT_MASK_TABLE.

; ---- screen-row base addresses, computed and verified numerically
; (see file header) rather than derived by hand from the bit-shuffle
; formula ----
    ; The table must not cross a 256-byte page (GFX_CHAR_TO_FONT_OFFSET adds to L only). Every image
    ; that includes this file pads to the next page if it would: 0 bytes in the production HOME
    ; (v2.1.1), where it does not cross; the smoke ROMs (rom/test_editor.asm) may pad.
    IF HIGH $ != HIGH ($ + "@" - " ")
    DS   256 - LOW $, 0
    ENDIF
LOW_CHAR_TABLE:
    ; 5.14: the font index of each code from ' ' to '@' (GFX_CHAR_TO_FONT_OFFSET):
    ; 0 space, 1-10 the digits, 73-94 the punctuation (Q-26: after the letters'
    ; blocks, which now hold [ \ ] ^ _ ` and { | } ~).
    DB   0, 74, 73, 76, 77, 78, 79, 80   ;   ! " # $ % & '
    DB   81, 82, 91, 87, 85, 88, 84, 90   ; ( ) * + , - . /
    DB   1, 2, 3, 4, 5, 6, 7, 8   ; 0 1 2 3 4 5 6 7
    DB   9, 10, 83, 89, 92, 86, 93, 94   ; 8 9 : ; < = > ?
    DB   75   ; @
    ASSERT HIGH LOW_CHAR_TABLE == HIGH (LOW_CHAR_TABLE + "@" - " ")
PUNCT_CHAR_COUNT EQU 32            ; the punctuation glyphs: the 22 above and [ \ ] ^ _ ` { | } ~

; Block-graphics (128-143) and UDG (144-164) character-code ranges —
; see GFX_CHAR_TO_FONT_OFFSET's .is_block_graphics/.is_udg. UDG_COUNT
; itself lives in include/sysvars.inc alongside UDG_TABLE (it sizes
; that RAM block, not just this code-range check); UDG_CODE_BASE is
; purely a character-code constant, so it stays here with the rest of
; this file's character-range logic instead.
UDG_CODE_BASE EQU 144

; ---- font: space, 0-9, A-Z (37 glyphs, 8 bytes each). See file header
; re: confidence level — designed and visually reviewed, not from a
; recalled ROM dump, needs YOUR visual confirmation once assembled. ----
FONT_TABLE:
    ; ' '
    DB   $00, $00, $00, $00, $00, $00, $00, $00
    ; '0'
    DB   $70, $88, $98, $A8, $C8, $88, $70, $00
    ; '1'  (plan item 4.3, Leap-C delta D13: a flag and a full base, unlike 'l')
    DB   $20, $60, $A0, $20, $20, $20, $F8, $00
    ; '2'
    DB   $70, $88, $08, $10, $20, $40, $F8, $00
    ; '3'
    DB   $F0, $08, $10, $30, $08, $88, $70, $00
    ; '4'
    DB   $10, $30, $50, $90, $F8, $10, $10, $00
    ; '5'
    DB   $F8, $80, $F0, $08, $08, $88, $70, $00
    ; '6'
    DB   $30, $40, $80, $F0, $88, $88, $70, $00
    ; '7'
    DB   $F8, $08, $10, $20, $40, $40, $40, $00
    ; '8'
    DB   $70, $88, $88, $70, $88, $88, $70, $00
    ; '9'
    DB   $70, $88, $88, $78, $08, $10, $60, $00
    ; 'A'
    DB   $20, $50, $88, $88, $F8, $88, $88, $00
    ; 'B'
    DB   $F0, $88, $88, $F0, $88, $88, $F0, $00
    ; 'C'
    DB   $70, $88, $80, $80, $80, $88, $70, $00
    ; 'D'
    DB   $F0, $88, $88, $88, $88, $88, $F0, $00
    ; 'E'
    DB   $F8, $80, $80, $F0, $80, $80, $F8, $00
    ; 'F'
    DB   $F8, $80, $80, $F0, $80, $80, $80, $00
    ; 'G'
    DB   $70, $88, $80, $B8, $88, $88, $70, $00
    ; 'H'
    DB   $88, $88, $88, $F8, $88, $88, $88, $00
    ; 'I'
    DB   $70, $20, $20, $20, $20, $20, $70, $00
    ; 'J'
    DB   $08, $08, $08, $08, $08, $88, $70, $00
    ; 'K'
    DB   $88, $90, $A0, $C0, $A0, $90, $88, $00
    ; 'L'
    DB   $80, $80, $80, $80, $80, $80, $F8, $00
    ; 'M'
    DB   $88, $D8, $A8, $88, $88, $88, $88, $00
    ; 'N'
    DB   $88, $C8, $A8, $98, $88, $88, $88, $00
    ; 'O'
    DB   $70, $88, $88, $88, $88, $88, $70, $00
    ; 'P'
    DB   $F0, $88, $88, $F0, $80, $80, $80, $00
    ; 'Q'
    DB   $70, $88, $88, $88, $A8, $90, $68, $00
    ; 'R'
    DB   $F0, $88, $88, $F0, $A0, $90, $88, $00
    ; 'S'
    DB   $70, $88, $80, $70, $08, $88, $70, $00
    ; 'T'
    DB   $F8, $20, $20, $20, $20, $20, $20, $00
    ; 'U'
    DB   $88, $88, $88, $88, $88, $88, $70, $00
    ; 'V'
    DB   $88, $88, $88, $88, $88, $50, $20, $00
    ; 'W'
    DB   $88, $88, $88, $A8, $A8, $D8, $88, $00
    ; 'X'
    DB   $88, $50, $20, $20, $20, $50, $88, $00
    ; 'Y'
    DB   $88, $50, $20, $20, $20, $20, $20, $00
    ; 'Z'
    DB   $F8, $08, $10, $20, $40, $80, $F8, $00
    ; Q-26: '[' to '`' follow 'Z' and '{' to '~' follow 'z', so the letters'
    ; arithmetic reaches them (GFX_CHAR_TO_FONT_OFFSET); '_' moved here.
    ; '['
    DB   $70, $40, $40, $40, $40, $40, $70, $00
    ; '\'  (the mirror of '/')
    DB   $00, $40, $20, $10, $08, $04, $00, $00
    ; ']'
    DB   $70, $10, $10, $10, $10, $10, $70, $00
    ; '^'
    DB   $20, $50, $88, $00, $00, $00, $00, $00
    ; '_'
    DB   $00, $00, $00, $00, $00, $00, $F8, $00
    ; '`'
    DB   $40, $20, $00, $00, $00, $00, $00, $00
    ; ---- lowercase a-z appended below, same design/review discipline
    ; as the uppercase set above ----
    ; 'a'
    DB   $00, $00, $70, $08, $78, $88, $78, $00
    ; 'b'
    DB   $80, $80, $B0, $C8, $88, $88, $F0, $00
    ; 'c'
    DB   $00, $00, $70, $88, $80, $88, $70, $00
    ; 'd'
    DB   $08, $08, $68, $98, $88, $88, $78, $00
    ; 'e'
    DB   $00, $00, $70, $88, $F8, $80, $70, $00
    ; 'f'
    DB   $30, $40, $F0, $40, $40, $40, $40, $00
    ; 'g'  (v2.1.1, issue #6: the bowl on the x-height, rows 2-5, like Leap-C D24)
    DB   $00, $00, $78, $88, $88, $78, $08, $70
    ; 'h'
    DB   $80, $80, $B0, $C8, $88, $88, $88, $00
    ; 'i'
    DB   $20, $00, $60, $20, $20, $20, $70, $00
    ; 'j'
    DB   $10, $00, $30, $10, $10, $10, $90, $60
    ; 'k'
    DB   $80, $80, $90, $A0, $C0, $A0, $90, $00
    ; 'l'  (plan item 4.3, Leap-C delta D13: a tail to the right, no base, unlike '1')
    DB   $60, $20, $20, $20, $20, $20, $18, $00
    ; 'm'
    DB   $00, $00, $D0, $A8, $A8, $88, $88, $00
    ; 'n'
    DB   $00, $00, $B0, $C8, $88, $88, $88, $00
    ; 'o'
    DB   $00, $00, $70, $88, $88, $88, $70, $00
    ; 'p'  (v2.1.1, issue #6)
    DB   $00, $00, $F0, $88, $88, $F0, $80, $80
    ; 'q'  (v2.1.1, issue #6)
    DB   $00, $00, $78, $88, $88, $78, $08, $08
    ; 'r'
    DB   $00, $00, $B0, $C8, $80, $80, $80, $00
    ; 's'
    DB   $00, $00, $78, $80, $70, $08, $F0, $00
    ; 't'
    DB   $40, $40, $F0, $40, $40, $48, $30, $00
    ; 'u'
    DB   $00, $00, $88, $88, $88, $98, $68, $00
    ; 'v'
    DB   $00, $00, $88, $88, $88, $50, $20, $00
    ; 'w'
    DB   $00, $00, $88, $88, $A8, $A8, $50, $00
    ; 'x'
    DB   $00, $00, $88, $50, $20, $50, $88, $00
    ; 'y'
    DB   $00, $00, $88, $88, $88, $78, $08, $70
    ; 'z'
    DB   $00, $00, $F8, $10, $20, $40, $F8, $00
    ; '{'
    DB   $18, $20, $20, $40, $20, $20, $18, $00
    ; '|'
    DB   $20, $20, $20, $20, $20, $20, $20, $00
    ; '}'
    DB   $C0, $20, $20, $10, $20, $20, $C0, $00
    ; '~'
    DB   $00, $00, $40, $A8, $10, $00, $00, $00
    ; ---- punctuation, added as needed rather than up front — '"' was
    ; needed the moment PRINT "..." string literals became typeable,
    ; see kernel/io's SYMBOL SHIFT+P addition ----
    ; '"'
    DB   $50, $50, $00, $00, $00, $00, $00, $00
    ; ---- more punctuation: the confirmed-confidence subset of
    ; SYMBOL SHIFT's table (see kernel/io.asm's header — the real
    ; table is more complex than this, some keys give BASIC keyword
    ; tokens rather than symbols, some differ between plain SYMBOL
    ; SHIFT and a separate "extended mode"; only what's independently
    ; confirmed is implemented) ----
    ; '!'
    DB   $20, $20, $20, $20, $20, $00, $20, $00
    ; '@'
    DB   $70, $88, $B0, $B0, $80, $88, $70, $00
    ; '#'
    DB   $50, $50, $F8, $50, $F8, $50, $50, $00
    ; '$'
    DB   $20, $78, $A0, $70, $28, $F0, $20, $00
    ; '%'
    DB   $88, $10, $20, $20, $40, $88, $00, $00
    ; '&'
    DB   $60, $90, $60, $68, $90, $98, $68, $00
    ; '''
    DB   $20, $20, $00, $00, $00, $00, $00, $00
    ; '('
    DB   $10, $20, $40, $40, $40, $20, $10, $00
    ; ')'
    DB   $40, $20, $10, $10, $10, $20, $40, $00
    ; ':'
    DB   $00, $20, $00, $00, $20, $00, $00, $00
    ; '.'
    DB   $00, $00, $00, $00, $00, $00, $20, $00
    ; ','
    DB   $00, $00, $00, $00, $00, $20, $20, $40
    ; '='
    DB   $00, $00, $F8, $00, $F8, $00, $00, $00
    ; '+'
    DB   $00, $20, $20, $F8, $20, $20, $00, $00
    ; '-'
    DB   $00, $00, $00, $F8, $00, $00, $00, $00
    ; ';'
    DB   $00, $20, $00, $00, $20, $20, $40, $00
    ; '/' — diagonal stroke, lower-left to upper-right. Designed and
    ; visually reviewed as ASCII art before committing (see this
    ; project's established discipline for glyphs — needed once V=/
    ; was added for basic/'s division operator)
    DB   $00, $04, $08, $10, $20, $40, $00, $00
    ; '*' — vertical spine + diagonal rays converging at center,
    ; six-pointed asterisk. Same review discipline (needed once B=*
    ; was added for basic/'s multiplication operator)
    DB   $00, $10, $54, $38, $54, $10, $00, $00
    ; '<' — simple angle-bracket chevron, apex pointing left, single-
    ; pixel diagonal strokes converging on the left edge (column 0)
    ; and opening back out to column 3 top/bottom — stays within the
    ; same column range ($80-$08) every letter/digit glyph already
    ; uses, unlike '/' which intentionally reaches further right.
    ; Needed once basic/'s new IF condition relational operators
    ; (kernel/io's SYMBOL SHIFT+R) made '<' a real, typeable character
    ; rather than only usable via LOAD/hand-edited program text.
    ; Visually reviewed as ASCII art before committing, same discipline
    ; as every other glyph here.
    DB   $10, $20, $40, $80, $40, $20, $10, $00
    ; '>' — exact horizontal mirror of '<' within the same column
    ; range, apex pointing right toward column 4 instead of column 0.
    ; Needed alongside '<' for the same reason (kernel/io's SYMBOL
    ; SHIFT+T).
    DB   $40, $20, $10, $08, $10, $20, $40, $00
    ; '?' — top hook reuses '2''s exact top-curve shape (rows 0-2:
    ; arc, then right-hand downstroke), tapering to a single point at
    ; row 4 instead of '2''s full-width bottom bar, then a blank row
    ; and a centered dot — same gap-then-dot closing shape already
    ; established by '!' elsewhere in this table. Designed and
    ; visually reviewed as ASCII art before committing, same
    ; discipline as every other glyph here — not transcribed from any
    ; real ROM's font. Needed once kernel/io's SYMBOL SHIFT+C mapping
    ; was added (see that table's header) — mapping and glyph always
    ; ship together per this project's established rule.
    DB   $70, $88, $08, $10, $20, $00, $20, $00

; ============================================================================
; GFX_CELL_ATTR_ADDR
; Row/col -> attribute byte address. Shared by GFX_ATTR_SWAP, GFX_SET_ATTR,
; and the sprite paths so the bounds and address formula have one owner.
; In:  B = row (0-23), C = col (0-31)
; Out: carry clear + HL = attribute byte address; carry set if out of range
; Destroys: AF, DE
; ============================================================================
GFX_CELL_ATTR_ADDR:
    ld   a, b
    cp   24
    jr   nc, .out_of_range
    ld   a, c
    cp   32
    jr   nc, .out_of_range
    ld   h, 0
    ld   l, b
    add  hl, hl                      ; x2
    add  hl, hl                      ; x4
    add  hl, hl                      ; x8
    add  hl, hl                      ; x16
    add  hl, hl                      ; x32 -> row*32
    ld   de, ATTR_ADDR
    add  hl, de
    ld   d, 0
    ld   e, c
    add  hl, de                       ; HL = ATTR_ADDR + row*32 + col
    ret
.out_of_range:
    scf
    ret

