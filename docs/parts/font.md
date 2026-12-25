# FONT: a user font for PRINT (design note, rev 1)

2026-12-24. Branch `font` from `drawing` (`ab9f637`). Nothing built, run or tested. To be reviewed by Opus.
Marks: **[S]** read in source, **[D]** taken from a document, **[B]** read from the build output in the main tree (`out/build`, build `d5b82110375a`, which may hold a builder's work in progress; read only), **[C]** design choice, **[E]** estimate.

## 1. Feature [D owner]
```
LOAD "thin" CODE 30000
FONT 30000        PRINT now uses the 768 bytes at 30000: codes 32-127, 8 bytes each
FONT 0            back to the ROM font
```
The editor keeps the ROM font. Block graphics (128-143) and user characters (144-164) are unchanged. No hardware change.

## 2. What the source does today
- **Three print paths**, all through the RAM vector `TXT_PVEC` [S `ln_modes.asm VM_SETX`]:
  - narrow: `GFX_PRINT_STRING_ATTR` / `TXT_RUN`, slot 0. It does **not** call `TXT_GLYPH` for codes 32-126: it has its own inline lookups (`FONT_TABLE`, `LOW_FONT`) [S `ln_text.asm`].
  - wide: `B5_PRINT`, bank 5 (modes 3-6, INK/PAPER above 7, a loaded picture, any open window) calls `TXT_GLYPH` [S].
  - window: `UW_PRINT` / `UW_PAINT`, bank 5, command 3, calls `TXT_GLYPH` [S].
- The ROM font is not in standard order (space, digits, `A`-backquote, `a`-`~`, punctuation); 127 prints as a space [S].
- **Slot 0 is full**: its free runs are 21 B (`$0040`) and a 32 B pad (`$06EA`) [B]. The 978 B of HOME room is in `$2000-$3FFF`, which command banks cover, so bank code cannot call it [S `ln_files.inc`, FP_RANGE's header; B].
- **`$E800-$EAFF`** (768 B) is free since P13.D 6a [S `ln_ram.inc` ASSERT; D P13.D_drawing 4]:
  - boot and Reset zero it: `MEM_COLD_INIT` fills `$E000-$F4A7` [S `memory.asm`];
  - no ROM code reads or writes it after boot. `t2:p13d-no-copy` checks that over every text and drawing word [S, not run here]; the source search found no other user;
  - NEW, RUN and LOAD do not touch it [S, by that search];
  - `LOAD/SAVE ... CODE` refuse it (`FP_RANGE`) [S]; `POKE` can write it, as any system RAM;
  - tests that plant values there: `t2:p54-str-lengths` (`$A5` at `$E800-$E8FF`), `t2:p13d-no-copy` (a planted control); `t2:p42-layout` lists it as unused [S].

## 3. Design [C]
### 3.1 A copy at `$E800`
`FONT a` copies 768 bytes from `a` to `$E800` in the standard order and sets the cell `TXT_FONT` = 1. `FONT 0` clears the cell.
- The copy survives anything later written over `a`, and every bank can read it (slot 7).
- Changing the bytes at `a` afterwards has no effect until `FONT a` again (Q2).
- Glyph of code c (32-127): `L = c - 32, H = $1D`, then `ADD HL,HL` three times gives `$E800 + 8*(c-32)`. No table. `ASSERT` the buffer is at `$E800`.
- `TXT_FONT` at `$EBE9` (`$EBE9-$EBFF` is unused after `RAM_UW`) [S `ln_ram.inc`; D P12.7]. The builder confirms with the census.

### 3.2 Which path: no slot-0 change
With a font set, `TXT_PVEC` points at the wide path, as it already does for windows. The narrow path and `TXT_GLYPH` stay byte for byte the same.
- `VM_SETX`: OR in `TXT_FONT` beside `UW_OPEN`. `TXT_X` (the colour rule) is not changed.
- `B4_CELLS`: it resets `TXT_PVEC` to narrow at every return to the editor, and the next RUN does not set it again (`B4_ED_LEAVE` uses `B4_MODE`) [S]. So `B4_CELLS` must pick `VM_PRINT_WIDE` when `TXT_FONT` is set. Without this a typed `FONT` is lost at the next statement.
- `OP_FONT` calls `VM_SETX`, so it takes effect in the same line.
- Bank 5: `call TXT_GLYPH` in `B5_PRINT` and `UW_PAINT` becomes `call B5_GLYPH`:
```
B5_GLYPH:  ld c,a / ld a,(TXT_FONT) / or a / ld a,c / jp z,TXT_GLYPH
           sub 32 / jr c,.rom / cp 96 / jr nc,.rom
           ld l,a / ld h,$1D / add hl,hl x3 / ret
.rom:      add a,32 / jp TXT_GLYPH
```
`TXT_GLYPH` destroys BC already, so using C is safe [S].

**Rejected:** a second letter loop in `TXT_RUN` (about 90 B; slot 0 has no room); `FONT` copying into ROM order (it gives no gain without a slot-0 change and cannot hold code 127 in the ROM's 95 glyphs).

### 3.3 Who uses which font
| Output | Path | Font |
|---|---|---|
| `PRINT`, typed or in a program, all modes and colours | `TXT_PVEC` | **user** |
| `PRINT` in a window | `UW_PRINT` | **user** |
| `INPUT` prompt, echo, delete blank | `TXT_PVEC` [S `vm_core`] | **user** |
| `FILES` listing | `FW_PRINTLN`, `TXT_PVEC` [S] | **user** |
| Editor rows, bold keywords, function capitals | `B4_ED_ROW`, `TXT_GLYPH` [S] | ROM |
| Status row, `COL n`, `LINE n`, error and other messages, the version banner | `B4_STATUS*`, `B4_COL_CHR`, `B4_MSG_CHR` [S] | ROM |
| 512K refusal screen | `GFX_CHAR_TO_FONT_OFFSET` [S] | ROM |
| Cursor cell (invert, restore) | asks the chip for the cell's pattern (`B4_ASK_CELL`) [S] | keeps what is there |
| `LPRINT` | compile error [S] | none |
| `FPRINT`, sprites, pictures, `MEMCOPY`, drawing words | bytes or bitmaps, no glyph lookup [S, by the caller search] | not affected |

The editor needs **no switching**: it never uses `TXT_PVEC`. Letters already on the screen do not change when the font changes.
Codes under a user font: 32-127 from the user (so 96 and 127 are the font's own, usually the pound sign and the copyright sign; with the ROM font 127 stays a space). 0-31 and 128-255 as today.

### 3.4 When the font resets
| Event | Font |
|---|---|
| Power on, Reset | off: the boot fill zeroes the cell and the buffer [S] |
| `NEW` | off: add `ld (TXT_FONT),a` in `B5_HW_RESET`, where A = 0 (cold start and NEW only) [S] |
| `RUN`, program end, `STOP`, BREAK, errors, `WHEN ERROR`, `CLEAR` | kept |
| `MODE`, `CLS`, windows, editor and back | kept |
| `LOAD` of a program, `LOAD ... ALL`, `LOAD ... PICTURE` | kept |

The font is not saved by `SAVE` or `SAVE ... ALL`, and does not come back after Reset with the kept program. A program that needs one says `FONT 30000`, after a typed `LOAD "thin" CODE 30000` before `RUN`: `LOAD ... CODE` is a typed command only (error 24 in a program; found at build, the first draft said otherwise). A program can still set up its own font: `POKE` (for example numbers read with `OPEN`/`FLINE$`) or `MEMCOPY` to bank 255.
This differs from `INK`, `PAPER` and `MODE`, which reset at each return to the editor [S `V2_RESET_DISPLAY`]; resetting the font there would make a typed `FONT` useless. It behaves like the user characters (Q1).

### 3.5 Address and errors
- `FONT 0`, or `FONT a` with 16384 <= a <= 40192 (all 768 bytes inside `$4000-$9FFF`).
- That range is the user's stock RAM, hidden under the window banks [D PLAN 1.4]. `PEEK`, `POKE` and `LOAD ... CODE` reach the same bytes [S `VIEW_IN`, `MAP_STOCK3`]. The copy is `MAP_STOCK3`, `LDIR`, `VIEW_RESHOW` (both slot 0, safe to call from a bank; `USR` uses the same pair [S]).
- Refused: the ROM (0-16383 except 0), 40960 up (run tables, system RAM), and 65280 up and 61824 (too short for 768 B).
- Anything else is **error 15** (bad argument, as a `PEEK` address) [C; D MANUAL error table]. The value is read as `PEEK`'s (`VM_POP_ADDR`), which refuses 65536 up itself [S].
- After an error the font in use is unchanged. The bytes are not checked: any 768 bytes are a font.
- The manual says 30720-32767 is kept free for machine code; a font there works. The owner's example 30000 is also free user RAM [D PLAN 1.4].

## 4. The word
- Statement `FONT expr`, reserved word `font` (any case; shown bold as other keywords).
- `tools/names.json`: keyword token **103**, the last one in the range 68-103 [S `make-names.mjs` RANGES]; re-run `make-names`. The next new word will need the range widened.
- Compiler: `STMT_TABLE` row `($81<<8)|OPC_FONT` (one argument through `COMPILE_NARG`, no new compile routine), and `cp 103` becomes `cp 104`, the table ASSERT 206 becomes 208 [S].
- Opcode **129** (128 is `WINDOW`), outside the registry table like 120-128; dispatched from the `OP_COPY_PIC` chain in `ln_when.asm` [S]. The builder confirms 129 is free.
- **Programs using `font` as a name**: a search of `vendor/`, `examples/` and `tools/*.json` found none (the one hit is a JavaScript variable in `vendor/hw-core/tests/lib.mjs`). A user's old program with a variable, array or `PROC` called `font` gets a compile error at that line. No `expected_diffs.json` entry is expected.

## 5. Bytes [E; measure at build]
| Place | Free on `drawing` [D STATUS] | What | Bytes |
|---|---|---|---|
| Slot 0 | 21 + 32 pad [B] | nothing | **0** |
| HOME (`$2000-$3FFF`) | 978 (floor 704) | `VM_SETX` 4, `OP_FONT` and its dispatch 20 | ~25 |
| Bank 2 | about 2,572 (as main) | the name row | 6 |
| Compile bank 3 | about 547 (as main) | the `STMT_TABLE` word | 2 |
| Bank 4 | 1,751 | `B4_E_FONT` (entry, range test, copy, flag) ~45; `B4_CELLS` ~10 | ~55 |
| Bank 5 | 3,647 | `B5_GLYPH` ~26; `B5_HW_RESET` 3 | ~30 |

Also: `VM_PRINT_WIDE` added to the crossbank list (`tools/leap/write_v2_crossbank.py`). Code that moves may need the watched-address pads (`t1:p33-banks-watched`) redone.

## 6. Speed
- **ROM font, narrow path (`print-scroll`): 0 T a letter**; the path is not changed. T5 should show no change.
- ROM font on the wide and window paths: +35 T a letter (`B5_GLYPH`'s test) [E], about 3% of a wide letter.
- User font: modes 1-2 take the wide path. The last figures are 1,076 T a letter against 450 T narrow (889 T in modes 3-6) [D P3.3, P12.7], **taken before P13.D removed the colour copy**, so probably high today; the builder measures. The lookup itself (about 70 T) is cheaper than the ROM's (about 90-100 T) [E].
- If too slow: stage 3, a user-font letter loop in bank 4 or 5 shaped like `TXT_RUN` (about 90-120 B [E]; room exists), run from `B5_PRINT` when no window is current. No slot-0 change either way.

## 7. Tests
New, T2 [C]:
1. `font-glyphs`: a font with a different pattern for each code planted at 30000; codes 32-127 read back from the cells; block and user characters unchanged; 0-31 and 165+ blank; `FONT 0` gives the ROM glyphs again.
2. `font-same`: the font is a copy of the ROM glyphs; the picture equals the ROM-font picture in modes 1-6, in a window, with INVERSE, OVER, BRIGHT, INK above 7, and across a scroll. This checks the change of path.
3. `font-keeps`: a typed `FONT` then a typed `PRINT` and a `RUN` use it (fails without the `B4_CELLS` change); editor rows and status row stay ROM; kept over `CLEAR`, `MODE`, error, `LOAD` of a program; off after `NEW` and after Reset.
4. `font-range`: 16384 and 40192 accepted; 1, 16383, 40193, 65536 give error 15 and leave the font as it was; the slots are back (the shadow-agree invariant).
5. `font-load`: `LOAD ... CODE` then `FONT`, typed and inside a program; then write over 30000, the font is unchanged.

Changed: `t3.mjs` `CLUSTERS` gets `$E800` (768 B) and `TXT_FONT` (NEW and boot write the cell, so the canary must not sit on it); `t2:p42-layout`'s "old attribute copy" row; comments in `p13d-no-copy` and `p54-str-lengths` (both should still pass, as they use no `FONT`); `p23-registry` / `p21-layout` if they count words. `p31-*` should pass unchanged.
T6 lines: load a font, `FONT`, `PRINT`, look at the letters and at the editor, `FONT 0`. Not tried on a Pi 400 or the board.

## 8. Manual text (draft, section 15 or with printing)
> ### FONT
> `FONT address` makes `PRINT` and `INPUT` use your own letters. The address holds 768 bytes: 8 for each code from 32 (space) to 127, top row first, the same layout as a ZX Spectrum or TS2068 font.
>
> ```
> LOAD "thin" CODE 30000
> FONT 30000
> PRINT "Hello"
> FONT 0
> ```
>
> `FONT 0` returns to the built-in font. The address is 16384 to 40192, else error 15. The ROM takes a copy, so you may reuse the memory afterwards; after changing the bytes, use `FONT` again.
> The editor and the bottom row always use the built-in font. Block graphics and your own characters do not change. Letters already on the screen stay as they are.
> The font stays until `FONT 0`, `NEW` or Reset. It is not saved with a program: load it at the start of the program. In modes 1 and 2 text prints more slowly while a font is set.

Also: `font` in the reserved-word table; 15's list in the error table gains "`FONT` address".

## 9. Build stages
1. Word, opcode 129, `B4_E_FONT`, `B5_GLYPH`, `VM_SETX`, `B4_CELLS`, the NEW reset; units 1-5; T0; sizes; time a wide letter.
2. `MANUAL.md`, `MANUAL_NOTES.md`, `T6_CHECKLIST.md`; Opus code review; one full run and T5.
3. Only if the owner picks it after the measure: the fast letter loop.

## 10. Owner questions
| | Question | Recommendation |
|---|---|---|
| Q1 | Keep the font across `RUN` and the return to the editor (until `FONT 0`, `NEW`, Reset)? | Yes, like the user characters |
| Q2 | Is a copy right (a `POKE` into the font shows only after `FONT` again), rather than reading the letters from your address as they are, as the Spectrum does? | Yes, a copy |
| Q3 | Accept slower text in modes 1-2 while a font is set (up to about 2.4 times, to be measured)? | Accept for now; decide on stage 3 from the measure |
| Q4 | This needs `drawing` (`$E800` is free only there), and `drawing`'s merge waits for the board. Is `FONT` to wait with it? | Yes; build on `drawing` |

## 11. For the review
- Is `B4_CELLS` plus `VM_SETX` enough to keep `TXT_PVEC` right on every way into a run or a typed statement?
- Does the wide path in modes 1-2 give the same picture as the narrow one in every colour state (test 2 is the check)? Today it runs there only with a window open or high colours.
- P13.D's stage 5 (text by the chip) was dropped. If it is ever revived, its video-memory font would need the user font too.

## 12. As built (2026-12-24)
- The review's change 8 for bank 4 (`B4_PVEC`) could not be built: T0's editor fence refuses a HOME address (`VM_PRINT_WIDE`) in bank 4. Instead the shell calls `VM_SETX` right after `B4_E_ED_LEAVE` (RUN and typed statements both pass there): 3 B of HOME, bank 4 unchanged. `B4_CELLS` is as before.
- `B5_E_HW` function 10 is reached through `B5_HW_UP` (`banks/ln_font.inc`), so no bank-5 code moved.
- Watched-address pads: bank 2's pads 4 -> 0 and 4 -> 2 B, bank 3's `PADV_12` 0 -> 1.
- `LOAD ... CODE` is typed only; a program can still fill the memory itself (section 3.4, corrected).

Measured (simulator, T-states a letter, 32-letter strings; not tried on a Pi 400 or the board): mode 2 486 without a font, 926 with one (1.9 times); mode 4 917 before this change, 952 now with the ROM font, 924 with a user font; a mode-2 window 694 before, 729 now, 701 with a font.

## 13. Closing checks (2026-12-25)
- Opus code review: no ROM defect. Its fixes: checklist item F1, the wording about `LOAD ... CODE`, `t2:font-input` (INPUT echo and DELETE, FILES), census rows.
- `main` `13c0f51` (storage wait fix, `CAT`) merged into `font`.
- `node tests/run.mjs --all --jobs 3`: 2,425 pass, 0 fail, 13 skip.
- T5 `--part FONT --column Final`: 13/13 within the limits (information: `FONT` has no share), boot 84.26 frames (`docs/SPEED.md`). Against `P13.D` the run rows move by under 0.001 point and `compile-sum` by +18,152 ticks (0.012 point).
- Free: HOME below the shim 947, bank 3 544, bank 4 1,749, bank 5 3,658, bank 6 1,064.
- SHA-256: `leapnext-0.rom` (HOME) `925600560c4b4b763e36178bdf84a6c8ff66b1bf5a476cbf374bd5df7f7331b2`; `leapnext-1.rom` (EXROM) `212cee30de49d6e4971bec68baf5a4cf7d55882e36261a0ee4369301973cc251`; `leapnext-banks.bin` `3fc228cbe2555613e8eb1bae9b55d4b5251469279a4dc8c822fee8cea60e461d`.
- Not tried on a Pi 400 or the board.
