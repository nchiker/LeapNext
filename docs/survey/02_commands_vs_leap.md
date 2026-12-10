# Hardware-IDE command words vs 2068-Leap V2

Read-only survey, 2026-12-10. Nothing was changed in /home/charlie.day/2068-Leap or /home/charlie.day/Projects/2068-Hardware-IDE.

Short forms used below:
- **HW** = /home/charlie.day/Projects/2068-Hardware-IDE
- **LV2** = /home/charlie.day/2068-Leap
- "Leap V2?" = `yes same` (same word, same meaning), `yes different` (word exists in Leap V2 with another meaning or arguments), `no` (word not in Leap V2). Where a word exists in Leap only as a package statement, that is stated in the Leap column.

## 0. Sources and conflicts found

- The main list is `HW/docs/COMMANDS.md` (461 lines). Later edits in that file override the main table: `*ERASE` is gone and `*COLOUR` became `*PALETTE` (COMMANDS.md:16-17); `*cat` and `*erase` are gone, the plain words `CAT`/`ERASE` replace them (COMMANDS.md:121-123).
- `*window` is in the name table (`rom-ext/commands/bank-f0.asm:54`) but is only described in the step D4 paragraph (COMMANDS.md:431-433), not in the main table (COMMANDS.md:8-14).
- `*fill` is described as "a small command the tests use" (COMMANDS.md:12).
- `HW/docs/EXTENSION_ROM.md` is history: the `MOVE "PUT"`/`MOVE "GET"` and `FORMAT "mode"` / `ERASE "screen"` design was replaced (EXTENSION_ROM.md:3-4; COMMANDS.md:47-48). Those words are not current.
- `HW/docs/DEVICE_INTERFACE.md` describes the emulator's device model, not BASIC words. It adds nothing to the word list.
- `HW/roms/README.md` says `commands.bin` is the `*` command banks built from `rom-ext/commands/` (roms/README.md, last section).
- `HW/docs/DMA.md:51-53` repeats `*dma`, `*put`, `*get`, `*store`, `*fetch`; no extra words.
- **HIT conflict (Leap):** `LV2/docs/V2_FEATURE_MATRIX.md:37` lists `HIT()`, `SPRITE` under "SPRITE package". The package table (`LV2/docs/V2_LANGUAGE_REFERENCE.md:182`) and the manual have no HIT statement or function. Whether V2 has `HIT()`: **unclear**. Treated as `no` below.
- **AYREG (Leap):** AYREG is a V1 extension only. `LV2/README.md:207` says "V1's `AYREG` extension (use `SOUND`)" is not in V2. A search of the V2 tables found no AYREG (`LV2/rom/exrom_v2_compiler.asm:1283`, `:2063`). The name appears only in V1 test scripts (`LV2/tools/run_all_tests_fast.py:51`) and a comment (`LV2/basic/basic.asm:11763`).
- **Leap package contents** are taken from `LV2/docs/V2_LANGUAGE_REFERENCE.md:179-186` and `LV2/docs/manual/03_keywords.md`. The package source files were not read.
- **Leap compiler tables** (checked): `KEYWORD_TABLE` at `LV2/rom/exrom_v2_compiler.asm:1283` (44 entries, count at :1271) has no CAT, ERASE, MOVE, FORMAT, OPEN, CLOSE, COPY, BOX, WINDOW, KEYS, SPEED, DMA, STORE, FETCH, PUT, GET, FILL, SHOW, HIDE, DRAW, FLIP, CAMERA, SPRITE, TAPE. `BUILTIN_FN_TABLE` at `:2063` has 32 functions: ABS SGN MOD DIV RND POINT ATTR INT PEEK USR LEN CODE VAL CHR STR UPPER LOWER LEFT RIGHT MID INKEY SQR PI RAD DEG SIN FREE COS TAN IN STICK. None of the HW `@` names (touch, hit, frames, speed, max, banks, key) is among them. `LV2/tools/check_builtin_tables.py` checks only these three tables against each other (not run here).
- Leap statements are typed at the editor's empty last line, not in programs, for `RUN`, `LIST`, `NEW`, `SAVE`, `LOAD`, `VERIFY` (`LV2/docs/V2_LANGUAGE_REFERENCE.md:98-110`).

---

## 1. Table: every Hardware-IDE command word

Columns: word | syntax | what it does | category | Leap V2? | Leap equivalent | HW source (file:line)

### 1a. `*` statements (name table, then docs)

| # | word | syntax | what it does | category | Leap V2? | Leap equivalent | HW source |
|---|---|---|---|---|---|---|---|
| 1 | `*put` | `*PUT n` | copies the stock screen (6,912 bytes) to added-memory bank n | memory | no | none (Leap has no added memory) | COMMANDS.md:10; bank-f0.asm:48 |
| 2 | `*get` | `*GET n` | copies bank n back to the screen; "8 End of file" if not yet filled | memory | no | none | COMMANDS.md:11; bank-f0.asm:50 |
| 3 | `*fill` | `*FILL n` | fills the screen's colour bytes with n (test helper per the doc) | graphics | yes different | `FILL x,y` (shapes package): flood fill of pixels, not colour bytes. `LV2/docs/manual/03_keywords.md:783` | COMMANDS.md:12; bank-f0.asm:52 |
| 4 | `*mode` | `*MODE m` | screen mode 0 stock, 1 256x192 in 16 colours, 2 256 colours, 3-4 text 64x24, 5-6 text 64x48 | graphics | yes different | `MODE m` (mode package): 0 normal, 1 TS2068 extended-colour. Package only. `LV2/docs/V2_LANGUAGE_REFERENCE.md:181`; manual:1635 | COMMANDS.md:13; bank-f1.asm:32 |
| 5 | `*palette` | `*PALETTE c,r,g,b` | sets colour c to red, green, blue (SCLD 2) | graphics | yes different | `PALETTE i,v` (mode package, ULAplus, i 0..63). Manual:1828; ref :181 | COMMANDS.md:14; bank-f1.asm:34 |
| 6 | `*save` (screen) | `*SAVE "name" screen` | saves the picture (modes 1-6) to tape or `c:` file | storage | yes different | `SAVE "name" CODE start,length` (raw memory, name max 10 chars). Manual:2352; ref :106, :110 | COMMANDS.md:80-82, 418-425; bank-f1.asm:36 |
| 7 | `*load` (screen) | `*LOAD "name" screen` | loads a picture; sets mode itself; `*load ""` takes first picture | storage | yes different | `LOAD "name" CODE [start[,length]]`. Manual:1489; ref :110 | COMMANDS.md:80-82, 418-425; bank-f1.asm:38 |
| 8 | `*tape` | `*tape` | lets go of a `c:` file acting as the tape | storage | no | none | COMMANDS.md:63, 69; bank-f3.asm:62 |
| 9 | `*speed` | `*speed n` (1,2,4,8); no number = app's speed | CPU speed multiple; BEEP, SAVE, LOAD, key delays stay at 1x | speed | no | none. `PAUSE` is frame-timed (ref :67) | COMMANDS.md:70, 179-190; bank-f3.asm:64 |
| 10 | `*sound` | `*sound chip,reg,value[;reg,value]...` | writes AY pairs to chip 1 (stock) or chip 2 (new). Stricter than `SOUND` (B on bad value) | sound | yes different | `SOUND register,value` (one AY, register 0-16). Ref :65; manual:2489 | COMMANDS.md:192-198; bank-f2.asm:71 |
| 11 | `*dma` | `*dma sbank,sadr,tbank,tadr,len` | block copy or fill between own RAM, added banks, video memory, without a loop | memory | no | none (Leap PEEK/POKE loops only) | COMMANDS.md:214-231; DMA.md:51; bank-f2.asm:73 |
| 12 | `*store` **EXCLUDED: do not port as-is** (sec 8) | `*store bank,addr,v` | copies a string, array, or array row to added memory | memory | no | `SAVE "name" ARRAY a` / `LOAD ... ARRAY` (tape) and the Array Store (RAM, segment 2). Different medium. Ref :108 | COMMANDS.md:237-262; bank-f2.asm:75 |
| 13 | `*fetch` **EXCLUDED: do not port as-is** (sec 8) | `*fetch bank,addr,v` | copies back from added memory into a string, array, or row (254 = fill) | memory | no | as `*store` (`LOAD ... ARRAY`). Ref :108 | COMMANDS.md:237-262; bank-f2.asm:77 |
| 14 | `*draw` | `*draw p` | BASIC and drawing words draw on picture p (0 or 1) | graphics | no | none (Leap has one screen) | COMMANDS.md:150; bank-f0.asm:40 |
| 15 | `*show` | `*show p` | shows picture p from next frame; returns after the flip | graphics | yes different | `SHOW slot,row,col` (sprite package, character cells). Manual:2432; ref :182 | COMMANDS.md:151; bank-f0.asm:42 |
| 16 | `*flip` | `*flip` | shows the drawn picture, draws on the other, waits for flip | graphics | no | none | COMMANDS.md:152; bank-f0.asm:44 |
| 17 | `*camera` | `*camera x,y` | bottom-left of drawing area shows picture point x,y (wraps) | graphics | no | none | COMMANDS.md:153; bank-f0.asm:38 |
| 18 | `*sprite` | `*sprite n,x,y[,p[,f]]` | sprite n (0-63) at pixel x,y; shape p; mirror f; shows sprites | graphics | no | none as a statement. `SPRITE` is only the package's tape name. Closest: `GRAB`/`SHOW`/`MOVE` (slots 0-7, character cells). Ref :182 | COMMANDS.md:154, 161; bank-f0.asm:30 |
| 19 | `*sprites` **EXCLUDED: do not port as-is** (sec 8) | `*sprites s()[,f]` | moves/places sprites from rows of a number array (bounce at edges) | graphics | no | none | COMMANDS.md:155, 161; bank-f2.asm:59 |
| 20 | `*hide` | `*hide n` | sprite n not shown; others kept | graphics | yes different | `HIDE slot` (sprite package, slots 0-7). Manual:1088; ref :182 | COMMANDS.md:156; bank-f0.asm:32 |
| 21 | `*shape` | `*shape p,x,y` | copies 16x16 pixels at PLOT point x,y of drawn picture into shape p (0-255) | graphics | no | nearest: `GRAB slot,row,col,w,h` copies a cell rectangle into a sprite slot. Manual:1057 | COMMANDS.md:157; bank-f0.asm:46 |
| 22 | `*touch` | `*touch a[,b]` | 64 bytes at a: bit 0 sprite touched, bit 1 picture touched; clears; b sets background | graphics | no | none | COMMANDS.md:158; bank-f0.asm:34 |
| 23 | `*hit` | `*hit a,n,m` | 1 at a if sprites n and m overlap now, else 0 | graphics | no (see sec 0 HIT note) | none (HIT: unclear) | COMMANDS.md:159; bank-f0.asm:36 |
| 24 | `*copy` | `*copy x,y,w,h,tx,ty[,p]` | copies a pixel box to tx,ty (picture p optional; overlaps correct) | graphics | no | none | COMMANDS.md:160, 426-427; bank-f2.asm:69 |
| 25 | `*box` | `*box x,y,w,h` | fills a rectangle with permanent INK (x,y from bottom-left) | graphics | no | `BLOCK x0,y0,x1,y1` (graphics package, corners, y from top). Manual:225; ref :185 | COMMANDS.md:426-427, 40; bank-f2.asm:67 |
| 26 | `*cls` **EXCLUDED for the `#n` form** (sec 8) | `*cls #n[,part]` | clears a window (modes 3-6 and 1-2 via bank F2) | graphics | yes different | `CLS` (no arguments; clears text area). Manual:433; ref :60 | COMMANDS.md:432; bank-f1.asm:40; bank-f2.asm:61 |
| 27 | `*scroll` **EXCLUDED: do not port as-is** (sec 8) | `*scroll #n,rows` | scrolls a window | graphics | no | none | COMMANDS.md:432; bank-f1.asm:42; bank-f2.asm:63 |
| 28 | `*pan` **EXCLUDED: do not port as-is** (sec 8) | `*pan #n,columns` | pans a window sideways (modes 3-6) | graphics | no | none | COMMANDS.md:432; bank-f1.asm:44; bank-f2.asm:65 |
| 29 | `*window` **EXCLUDED: do not port as-is** (sec 8) | `*window #n,left,top,width,height` | makes a text/graphics window, 32x24, 64x24 or 64x48 cells | graphics | no | none. Stock `PRINT #n` to windows is HW-only | COMMANDS.md:432-433, 452-453; bank-f0.asm:54 (not in main table) |
| 30 | `*keys` | `*keys 0` or `*keys 1` | 1: new keys stop pressing stock keys; 0: they press them again | keys | no | none (Leap has `INKEY$()` and `STICK(n)` only) | COMMANDS.md:314-340; bank-f0.asm:56 |

### 1b. `@` functions

| # | word | syntax | what it does | category | Leap V2? | Leap equivalent | HW source |
|---|---|---|---|---|---|---|---|
| 31 | `@key` | `@key(n)` | 1 while new key n (0-30) is held, else 0 | keys | no | `INKEY$()` (key now held, as text). `STICK(n)` (joystick 0-31). Manual:1218, 2568 | COMMANDS.md:318-320; functions.inc:97 |
| 32 | `@touch` | `@touch(n)` | sprite n (0-63): 0 none, 1 sprite, 2 picture, 3 both, since last asked | graphics | no | none | COMMANDS.md:285-298; functions.inc:99 |
| 33 | `@hit` | `@hit(n,m)` | 1 if sprites n and m (both shown) overlap now, else 0 | graphics | no (HIT: unclear) | none | COMMANDS.md:286; functions.inc:101 |
| 34 | `@frames` | `@frames` | stock frame counter (23672-23674), 24 bits | speed | no | none. `PAUSE n` waits n frames (ref :67). `PEEK(23672)` reads the same bytes; whether Leap's counter is there: **unclear** | COMMANDS.md:287; functions.inc:103 |
| 35 | `@speed` | `@speed` | current CPU speed (1, 2, 4, 8) | speed | no | none | COMMANDS.md:288; functions.inc:105 |
| 36 | `@max` | `@max` | highest speed (the one chosen in the app) | speed | no | none | COMMANDS.md:289; functions.inc:107 |
| 37 | `@banks` | `@banks` | added 8K banks fitted: 0, 16, 64, 224 | memory | no | nearest: `FREE()` and `FREE(1)` (free bytes of Leap's pool and segment 2, ref :91). Not banks | COMMANDS.md:290; functions.inc:109 |

### 1c. Plain words (typed with no `*`)

| # | word | syntax | what it does | category | Leap V2? | Leap equivalent | HW source |
|---|---|---|---|---|---|---|---|
| 38 | `CAT` **EXCLUDED: do not port as-is** (sec 8) | `CAT` or `CAT "c:"` / `CAT "m:"` / `CAT "n:"` | lists files, name and size, then free bytes | storage | no | none | COMMANDS.md:65-67, 121-137; NETWORK.md:30 |
| 39 | `ERASE` **EXCLUDED: do not port as-is** (sec 8) | `ERASE "c:name"` | deletes a file (F if none) | storage | no | none (Leap: `ERASE` is not a word; `erase` is a legal name) | COMMANDS.md:68, 121-137 |
| 40 | `MOVE` **EXCLUDED: do not port as-is** (sec 8) | `MOVE "a" TO "b"`, `MOVE #n TO "b"`, `MOVE "w:..." TO "c:x"` | copies a file or stream to a file, stream, or network target | storage | yes different | `MOVE slot,row,col` (sprite package; moves a shown sprite). Manual:1660; ref :182 | COMMANDS.md:95-97; NETWORK.md:13 |
| 41 | `OPEN #` **EXCLUDED: do not port as-is** (sec 8) | `OPEN #n,"c:name"` (also `+name`, `m:`, `n:2`, `w:host/path`) | opens a file or network stream on handle n | storage | no (Leap has no `#` streams) | none | COMMANDS.md:79-87, 88-94; NETWORK.md:11 |
| 42 | `FORMAT` **EXCLUDED: do not port as-is** (sec 8) | `FORMAT "m:";n` (n KB, max 1024; 0 removes), `FORMAT "n:";5` | makes the RAM disk `m:`, or sets this machine's number on `n:` | storage | no | none (`format` is a legal Leap name, ref :16) | COMMANDS.md:104; NETWORK.md:37 |

### 1d. Device names (prefixes inside file-name strings)

| # | word | syntax | what it does | category | Leap V2? | Leap equivalent | HW source |
|---|---|---|---|---|---|---|---|
| 43 | `c:` **EXCLUDED: do not port as-is** (sec 8) | `SAVE "c:hi"` (= HI.TAP), `LOAD`, `VERIFY`, `MERGE`, `OPEN`, `CAT`, `ERASE` | files on the storage part; 8 letters after `c:` | storage | no | Leap file names are plain, max 10 chars (ref :106) | COMMANDS.md:60-64 |
| 44 | `m:` **EXCLUDED: do not port as-is** (sec 8) | `FORMAT "m:";n`, `SAVE "m:x"` | RAM disk inside the storage part, up to 1024 KB, empty at power-off | storage | no | none | COMMANDS.md:104 |
| 45 | `t:` | `SAVE "t:x"` | the tape (the prefix comes off the name) | storage | no | Leap SAVE/LOAD use tape only, no prefix (ref :106-110) | COMMANDS.md:63 |
| 46 | `w:` **EXCLUDED: do not port as-is** (sec 8) | `OPEN #n,"w:host/path"`, `MOVE "w:..." TO "c:x"` | read-only web fetch, waits for whole file; error 4 over 1 MB (NETWORK.md:24) | network | no | none | NETWORK.md:3-25; COMMANDS.md:106-108 |
| 47 | `n:` **EXCLUDED: do not port as-is** (sec 8) | `CAT "n:"`, `OPEN #4,"n:2"`, `SAVE "n:2"`, `LOAD "n:1"`, `FORMAT "n:";5` | other machines on the local link (UDP port 20680) | network | no | none | NETWORK.md:30-37, 43-57, 110; COMMANDS.md:110-114 |

Counts: 30 `*` words, 7 `@` functions, 5 plain words, 5 device names: 47 rows.

Notes: `*cat` and `*erase` are removed (COMMANDS.md:17, 121-123). `*colour` is now `*palette`. `*ramdisk` and `*stockscreen` are not built (COMMANDS.md:443-444; storage section 104).

---

## 2. Not in Leap

Words Leap V2 does not have at all ("no" in the table). Order is a judgement of likely value to a Leap programmer; the reason is in brackets.

### Keys
- `@key(n)` (31): per-key state; Leap's `INKEY$()` gives one key as text (ref :86).
- `*keys 0|1` (30): stops stock key codes for new keys (arrows, F1-F5, Tab, Backspace, Caps Lock, extra punctuation). COMMANDS.md:318-343.

### Graphics
- `*box x,y,w,h` (25): fill rectangle. Leap `BLOCK` (graphics package) is close but takes corners.
- `*copy x,y,w,h,tx,ty[,p]` (24): pixel copy. No Leap equivalent.
- `*window`, `*scroll`, `*pan` (27-29): text windows, scroll, pan. Leap has no windows.
- `*draw`, `*flip`, `*show`/`*hide` pictures (14, 16; `*show` is yes different, see 1a):  double buffering. No Leap equivalent.
- `*camera x,y` (17): view offset for a large picture.
- `*sprite`, `*sprites`, `@touch`, `@hit`, `*touch`, `*hit`, `*shape` (18-23, 32-33): hardware sprites (64, pixel positions, collisions). Leap sprites are slots 0-7 in character cells (`GRAB`/`SHOW`/`MOVE`/`HIDE`, ref :182).

### Storage
- `c:` files and `CAT`, `ERASE` (38-39, 43): Leap saves and loads by name only (ref :106), not a directory.
- `OPEN #n` streams (41): Leap has no streams. Printing to a file via `OPEN #3,"c:+log"` with `LPRINT` (COMMANDS.md:88-94) has no Leap form.
- `m:` RAM disk and `FORMAT "m:"` (42, 44).
- `*tape` (8).
- `t:` (45).

### Memory
- `*store`, `*fetch` (12-13): strings and array rows to added memory. Leap's `SAVE ... ARRAY` goes to tape; the Array Store is in RAM (ref :108).
- `*dma` (11): block copy in hardware. Leap has `PEEK`/`POKE` only.
- `*put`, `*get` (1-2): screen save to added memory.
- `@banks` (37): added memory size. Leap `FREE()` reports its own pool only.

### Speed
- `*speed n` (9), `@speed` (35), `@max` (36): CPU speed. Leap has no speed control. `@frames` (34) is a frame counter; Leap has `PAUSE` only.

### Sound
- `*sound 2,...` (10): the second AY chip. Leap `SOUND` drives one chip (ref :65).

### Network
- `w:` (46): web read.
- `n:` (47): machine-to-machine link.

---

## 3. Leap keywords and packages that overlap a hardware command

Same word or same job. Overlap means the Leap word would conflict, or the job is the same.

| Leap item | Where | Overlaps | Note |
|---|---|---|---|
| `MODE m` (mode package) | ref :181; manual:1635 | `*mode` (row 4) | Different numbers: Leap 0/1, hardware 0-6. Needs `LOAD "MODE" EXT`. |
| `PALETTE i,v` (mode package) | ref :181; manual:1828 | `*palette` (row 5) | Leap is ULAplus (0-63). Hardware is SCLD 2 colour RGB (c,r,g,b). |
| `ULAPLUS u` (mode package) | ref :181; manual:2695 | none | Hardware has no ULAplus. |
| `SPRITE` package: `GRAB`, `SHOW`, `MOVE`, `HIDE` | ref :182; manual:1055, 2432, 1660, 1088 | `*sprite`, `*sprites`, `*hide`, `*show`, `*shape`, `MOVE` (plain) | Slots 0-7 in character cells vs hardware sprites 0-63 in pixels. `MOVE` also means file copy in hardware (plain word). |
| `FILL x,y` (shapes package) | ref :184; manual:783 | `*fill` (row 3) | Flood fill of pixels vs setting colour bytes. |
| `CIRCLE x,y,r` (shapes package) | ref :184; manual:383 | stock `CIRCLE` in hardware modes 1-6 (COMMANDS.md:20-21, 34) | Leap has no stock CIRCLE without the package. Hardware keeps stock CIRCLE. |
| `BLOCK x0,y0,x1,y1` (graphics package) | ref :185; manual:223 | `*box` (row 25) | Corners vs width/height. Leap y from top. |
| `FRAME`, `INVERT` (graphics package) | ref :185; manual:966, 1350 | none | Hardware has no outline or invert. |
| `CPLOT x,y` (graphics package, 64x48 grid) | ref :185; manual:496 | none | Hardware `*mode 5-6` text is 64x48 cells, not pixels. Different meaning of 64x48. |
| `LPRINT` / `LLIST` (printer package) | ref :183, :38; manual:1560, 1472 | `OPEN #3,"c:+log"` (COMMANDS.md:88-94) | Hardware sends `LPRINT`/`LLIST` to a file when stream 3 is open. |
| `SOUND register,value` | ref :65; manual:2489 | `*sound` (row 10) | Hardware keeps stock `SOUND`; `*sound` adds the chip number. |
| `CBEEP ms,semitones,border` (cbeep package) | ref :186; manual:332 | none | Loudspeaker note. Hardware has none. |
| `BEEP` | ref :64; manual:171 | `*speed` (row 9) | `BEEP` and sound timing stay at 1x under `*speed` (COMMANDS.md:184-186). |
| `INKEY$()` | ref :86; manual:1218 | `@key` (row 31), `*keys` (row 30) | Different level: Leap gives one key as text; hardware gives per-key bits. |
| `STICK(n)` | ref :89; manual:2568 | `@key` (row 31) | Joystick only. |
| `PAUSE n` | ref :67; manual:1870 | `@frames` (row 34), `*speed` (row 9) | Leap counts frames with HALT. Hardware keeps `PAUSE` frame-timed (COMMANDS.md:185-186). |
| `SAVE` / `LOAD` / `VERIFY` with `CODE`, `ARRAY`, `EXT`, `ALL` | ref :106-110; manual:2352, 1489, 2831 | `*save`/`*load` screen (row 6-7), `SAVE "c:..."`, `LOAD "n:..."`, `MOVE` | Leap names max 10 chars. Leap refuses stock tapes (`BAD TAPE VERSION`, ref :57 of matrix). Hardware `c:` files are stock .TAP. |
| `LOAD ... ARRAY`, `SAVE ... ARRAY` (Array Store) | ref :108; manual:99 | `*store`, `*fetch` (rows 12-13) | Both move arrays. Leap uses tape or RAM Array Store. Hardware uses added memory. |
| `FREE()`, `FREE(1)` | ref :91 | `@banks` (row 37) | Free bytes of Leap pool/segment 2 vs fitted banks. |
| `OUT port,value`, `IN(port)` | ref :66, :89; manual:1774, 1172 | `*dma` and the hardware register interface | Hardware port 39 is the register index, port 47 the data (COMMANDS.md:183, 199). `OUT 39,8` sets the speed register. Leap `OUT` takes 16-bit ports, low byte of value (ref :66). |
| `PEEK`, `POKE`, `USR` | ref :87-88; manual:1897, 2016, 2735 | `*dma`, `*store`, `*fetch` | Same memory, slower loops. |
| `CLS` | ref :60; manual:433 | `*cls` (row 26) | Hardware `*cls` takes a window. |
| `PLOT`, `POINT`, `ATTR`, `LINE` | ref :63, :90; manual:1940, 1976, 1414 | `*box`, `*copy`, `*draw`, `*camera`, `*shape` | Leap y from top. Hardware pixel y from bottom (see sec 4). |
| `PRINT`, `AT`, `TAB`, `LIST`, `INPUT` (stock words) | ref :49-51 | `PRINT #n`, `LIST #n`, `INPUT #n` to files, windows, network (COMMANDS.md:79-87, 116-119, 452-453) | Leap has no `#` streams. Words exist in both; hardware sends them to other devices. |
| `DIM a(n)` (literal size) | ref :57 | `*store`/`*fetch` (COMMANDS.md:254) | Not an overlap; a size note (sec 4). |
| `RUN`, `NEW`, `SAVE`, `LOAD`, `VERIFY`, `LIST` (typed commands) | ref :98-110 | `NEW` (resets `*speed` COMMANDS.md:182, silences `*sound` :205, clears `*keys` :330; `m:` is kept over NEW, :104) | Leap commands are typed only. Hardware `NEW` has effects. |

---

## 4. Syntax-style clashes (Leap-style spelling vs hardware)

Leap has no line numbers and typed-out words (ref :7). The commands ROM uses a `*` prefix, stock tokens, `@` for functions, and file names with device prefixes.

| # | Hardware spelling | Leap-style spelling | Difference (source) |
|---|---|---|---|
| 1 | `10 DIM n$(32)` then `*fetch k,32*(r-256*k),n$` (COMMANDS.md:246-250) | labelled line, no numbers; `DIM n$(32,w)` (ref :57) | Leap DIM needs a literal size and string width. Hardware `*fetch` works with a variable already sized. |
| 2 | `*box 10,10,40,20` | `BLOCK 10,10,50,30` | Leap `*` is multiplication (ref :36), so a Leap line starting with `*` is a syntax error (code 3, ref :122). Hardware `*` words must start a statement (COMMANDS.md:49-53). |
| 3 | `*box x,y,w,h` (width, height) | `BLOCK x0,y0,x1,y1` (corners) | Same job, different arguments (COMMANDS.md:426; ref :185). |
| 4 | `*box` y from bottom-left (COMMANDS.md:427), `PLOT` y from bottom in modes 3-6 (COMMANDS.md:34-35) | `PLOT x,y` and `LINE` y from top (ref :63) | Y axis reversed. |
| 5 | `*sprite n,...` n 0-63, pixels (COMMANDS.md:154) | `GRAB`/`SHOW` slot 0-7, cells (ref :182) | Range and units. |
| 6 | `*mode m` 0-6 (COMMANDS.md:13) | `MODE m` 0-1 (ref :181) | Range. |
| 7 | `*palette c,r,g,b` (COMMANDS.md:14) | `PALETTE i,v` (ref :181) | Argument count. |
| 8 | `*sound 2,0,254;1,0;7,62` pairs with `;` (COMMANDS.md:194) | `SOUND register,value` one pair, 0-16 (ref :65) | Chip number first; pair separator `;`; register 0-15, value 0-255 and B on bad value (COMMANDS.md:195-197). |
| 9 | `@touch(n)`, `@speed` (no brackets needed without argument, COMMANDS.md:292-293) | `INKEY$()`, `PI()`, `FREE()` (brackets always, ref :94) | Leap needs brackets with no argument. Hardware accepts `@speed()` too. |
| 10 | `@` before a function name (COMMANDS.md:281-282) | none | `@` is not in Leap's keyword or function tables (`LV2/rom/exrom_v2_compiler.asm:1283`, `:2063`). Error behaviour in Leap not tested: **unclear**. |
| 11 | `OPEN #4,"n:2"`, `PRINT #3`, `LIST #n` (COMMANDS.md:79-87) | no `#` in Leap | Leap has no streams. |
| 12 | `SAVE "c:hi"` (8 letters, .TAP, COMMANDS.md:61) | `SAVE "name"` (max 10 chars, ref :106) | Name rules differ. Hardware writes stock .TAP; Leap refuses stock tapes (`LV2/docs/V2_FEATURE_MATRIX.md:57`). |
| 13 | `*save "name" screen`, `*load ""` (COMMANDS.md:418-425) | `SAVE "name" CODE 16384,6912` (ref :110) | Different forms. Hardware loads a whole picture; Leap loads raw bytes. |
| 14 | `CAT`, `ERASE "c:x"` typed or in a program (COMMANDS.md:121-137) | `SAVE`, `LOAD`, `VERIFY` typed only (ref :98-110) | Hardware plain words work in programs. Leap tape commands do not. |
| 15 | `*word` names stored in capitals (COMMANDS.md:49-51) | keywords case-insensitive (ref :12) | Same effect, but hardware changes what is stored. Words typed in small letters from a tape stay as typed in a running program (COMMANDS.md:51-52). |
| 16 | `*box`/`*copy` take 0-65535 in modes 3-6 (COMMANDS.md:40) | 16-bit ints -32768..32767; 32768..65535 are floats (ref :18, :27) | Range of numbers differs. |
| 17 | `*copy x,y,w,h,tx,ty,p` (COMMANDS.md:160) | none | Extra picture argument. |
| 18 | `*store ... v` with `v` a variable that cannot change size (COMMANDS.md:254) | string and array names: 31 characters max (ref :19, :57) | Hardware refuses long names (`ab$`, COMMANDS.md:260). Leap allows up to 31. |
| 19 | `INKEY$ #n` on `n:` and `w:` (COMMANDS.md:116-119) | `INKEY$()` with brackets (ref :86) | Stream form and brackets. |
| 20 | `SOUND` with chip-1 only; `*sound` with chip 1 or 2 (COMMANDS.md:194) | `SOUND register,value` (ref :65) | Chip argument exists only in hardware. |

---

## 5. Items the task asked to be marked unclear

- Whether Leap V2 has `HIT()` (sec 0).
- Whether Leap's frame counter is at 23672 for `PEEK` (sec 1, row 34).
- Whether `*cls` with no arguments in modes 3-6 matches `CLS` (row 26; COMMANDS.md:432 gives only the `#n` form).
- Leap has no `CBEEP` in the resident table; it is package-only (ref :186).
- Hardware register access uses ports 39 and 47 (COMMANDS.md:183, 199). No Leap program or doc was checked for a conflict with those ports: **unclear**.

---

## 6. Functions

Hardware `@` functions and stock functions the hardware changes, against Leap's `BUILTIN_FN_TABLE` (`LV2/rom/exrom_v2_compiler.asm:2063`). Leap functions are always written with brackets, even with no argument (`LV2/docs/V2_LANGUAGE_REFERENCE.md:94`).

| function | arguments | returns | Leap equivalent (bracketed) | in Leap V2? | HW source |
|---|---|---|---|---|---|
| `@key(n)` | n 0-30; other n: B | 1 while new key n is held, else 0 | `INKEY$()` returns the key as text, no arguments (ref :86, fn 19). `STICK(n)` is joystick 1-2 only | no (INKEY$() is different) | COMMANDS.md:318-320; functions.inc:97 |
| `@touch(n)` | n 0-63 | 0 none, 1 sprite, 2 picture, 3 both, since last asked | none | no | COMMANDS.md:285, 292-298; functions.inc:99 |
| `@hit(n,m)` | n, m 0-63 | 1 if both shown sprites overlap now, else 0 | none (HIT: unclear, sec 0) | no | COMMANDS.md:286; functions.inc:101 |
| `@frames` | none (brackets optional) | stock frame counter, 24 bits (23672-23674), 60 a second | none; `PEEK(23672)` reads the same bytes if Leap's counter sits there: unclear | no | COMMANDS.md:287; functions.inc:103 |
| `@speed` | none | CPU speed in use: 1, 2, 4 or 8 (1 while a tape plays) | none | no | COMMANDS.md:288; functions.inc:105 |
| `@max` | none | highest speed (chosen in the app) | none | no | COMMANDS.md:289; functions.inc:107 |
| `@banks` | none | added 8K banks fitted: 0, 16, 64, 224 | `FREE()` / `FREE(1)` return free bytes of Leap's pool / segment 2 (ref :91). Not a bank count | no (partial analogue only) | COMMANDS.md:290; functions.inc:109 |
| `POINT(x,y)` (hardware extends modes 3-6) | x 0-511, y 0-175 or 0-367 (from bottom) in modes 3-6; PLOT-style in modes 1-2 | pixel 0/1 | `POINT(x,y)`, 256x192, y from top, 0 off-screen (ref :90) | yes different (ranges, y origin) | COMMANDS.md:34-40 |
| `ATTR(row,col)` (hardware extends) | cells 0-63 by 0-23 or 0-47 in modes 3-6 (else B) | attribute; keeps low 3 bits of ink and paper | `ATTR(row,col)`, 0 off-screen (ref :90) | yes different (cell range; hardware cell index for modes 3-6) | COMMANDS.md:39-40 |
| `SCREEN$` (hardware extends to the whole picture) | stock form | stock text of the cell | none (not in the builtin table) | no; no documented reason found | COMMANDS.md:34-40 |
| `INKEY$ #n` (stream form on `n:` and `w:`) | `#n` | one character, or "" if none came | `INKEY$()` with no stream form | yes different | COMMANDS.md:116-119 |
| `IN(port)` (used to read hardware registers) | port 0-65535 | byte | `IN(port)` (ref :89) | yes same name and form; hardware ports are 39/47 (COMMANDS.md:183, 199) | COMMANDS.md:183, 199, 342 |

Stock functions the hardware does not change, and Leap-only functions: the hardware docs do not mention them, so their behaviour there is unchanged or unknown.
- Leap functions with no hardware counterpart documented: `ABS(n)`, `SGN(n)`, `MOD(a,b)`, `DIV(a,b)`, `RND(n)`, `INT(n)`, `SQR(n)`, `PI()`, `RAD(d)`, `DEG(r)`, `SIN(d)`, `COS(d)`, `TAN(d)`, `LEN(s$)`, `CODE(s$)`, `VAL(s$)`, `CHR$(n)`, `STR$(n)`, `UPPER$(s$)`, `LOWER$(s$)`, `LEFT$(s$,n)`, `RIGHT$(s$,n)`, `MID$(s$,start,n)`, `PEEK(a)`, `USR(a)`, `STICK(n)`, `FREE()`, `FREE(1)`, `DIMN(a)` (fn indexes at `LV2/rom/exrom_v2_compiler.asm:2063-2110`).
- Whether the stock 2068 BASIC has each of these is not checked here: **unclear** for the stock side.

---

## 7. Deliberately dropped stock keywords

"Dropped" means the Leap docs say the word is not in V2, or that it is replaced. The reasons are as the docs state them. Where no doc gives a reason, the row says so.

| word | why dropped | doc cite |
|---|---|---|
| line numbers, `GO TO n`, `RUN n` | Leap has labels as the only jump targets; the whole program is compiled before it runs | `LV2/docs/manual/04_concepts.md:158`; `LV2/docs/V2_LANGUAGE_REFERENCE.md:7-11` |
| `LET` | `x = 1` is the assignment; `LET` is an error (no further reason given) | `LV2/docs/manual/04_concepts.md:161`; ref :48 |
| `GOSUB` / `RETURN` | replaced by `PROC`/`CALL`/`ENDP`, one by-value parameter, recursive | `04_concepts.md:162`; `LV2/docs/V2_FEATURE_MATRIX.md:28`; ref :190 |
| one-line `IF cond THEN stmt` | `IF` is always a block; the only one-line form is `THEN GOTO label` | `04_concepts.md:163`; ref :52, :190; matrix :25 |
| `ELSEIF` | `ELSE` plus a nested `IF`; no reason beyond that | `04_concepts.md:164`; matrix :26 |
| `READ` / `DATA` / `RESTORE` | rejected in the V2 design ("explicitly rejected") | `04_concepts.md:169`; `LV2/docs/V2_LANGUAGE_SPEC.md:114-118`; ref :190 |
| `MERGE` | rejected in the V2 design, same list as READ/DATA/RESTORE | `LV2/docs/V2_LANGUAGE_SPEC.md:117-118` |
| multi-dimensional arrays | one dimension only; revival was considered and not taken into V2 | `04_concepts.md:166`; ref :190; `LV2/docs/V2_LANGUAGE_SPEC.md:75-78` |
| `DIM` with a variable size | arrays are fixed size given as a literal (1..16383); no reason beyond that | ref :57, :190; `04_concepts.md:166` |
| string slices `a$(i TO j)` | use `MID$` | `04_concepts.md:167`; ref :190 |
| `PRINT AT`, `PRINT INK` items | separate statements `AT`, `TAB`, `INK` | `04_concepts.md:170`; ref :190 |
| `INSTR` | not in V2; an optional package is listed as a later option | ref :190; `LV2/docs/V2_FEATURE_MATRIX.md:34`; `LV2/docs/V2_OWNER_DECISIONS_REVIEW.md:377, 432` |
| `^` power operator | none; `*` is multiplication, no power operator (`MOD`, `DIV` are functions) | `04_concepts.md` table row on powers; ref :36, :190 |
| exponent and hex literals | not in V2 | ref :32, :190 |
| `CONTINUE` | `: GOTO label` restarts at a label instead | `04_concepts.md:182`; ref :190; `LV2/docs/V2_OWNER_DECISIONS_REVIEW.md:214-215` |
| `USR "a"` and character-set UDG via `USR` | UDGs are defined by `POKE 61824+...`; `USR` takes only a number | `04_concepts.md:1401`; ref :96 |
| `CLEAR` sets RAMTOP | `CLEAR` clears variables only | `04_concepts.md:181` |
| Sinclair and V1 tapes | refused; V2 tapes only | `04_concepts.md` tapes row; `LV2/docs/V2_FEATURE_MATRIX.md:57` |
| `AYREG` (V1 extension) | use `SOUND` | `LV2/README.md:207` |
| `HIT()` resident | moved to a loadable extension (a V1-to-V2 break) | `LV2/docs/COMPATIBILITY_BREAKS.md:33-36` (V2 status of HIT: unclear, sec 0) |
| `OPEN #`, `CLOSE #`, `PRINT #n`, `INPUT #n`, `LIST #n` (streams) | **no doc reason found**; absent from the keyword table | none in the Leap docs; `LV2/rom/exrom_v2_compiler.asm:1283-1330` |
| `CAT`, `ERASE`, `FORMAT`, `COPY`, `DRAW`, `SCREEN$` | **no doc reason found**; absent from keyword and builtin tables | none in the Leap docs; `LV2/rom/exrom_v2_compiler.asm:1283`, `:2063` |
| `MOVE` (stock file form) | Leap has a `MOVE` statement for sprites only; stock use is not documented either way | `LV2/docs/manual/03_keywords.md:1660` |

Kept, not dropped (for contrast): `DEF FN` (one numeric parameter, `LV2/docs/V2_FEATURE_MATRIX.md:29`), `FOR`/`NEXT` (`04_concepts.md:165`), `PAUSE`, `RANDOMISE`, `CODE` in `SAVE`/`LOAD`/`VERIFY` (`LV2/docs/V2_LANGUAGE_REFERENCE.md:110`).

---

## 8. EXCLUDED: do not port as-is

Every table word marked **EXCLUDED** in sec 1 relies on a dropped or absent stock keyword from sec 7. The alternative is the Leap-style way to get the capability, if the capability is still wanted.

| HW word (row) | Dropped or absent stock keyword it relies on | Leap-style alternative if the capability is wanted |
|---|---|---|
| `*store`, `*fetch` (12-13) | multi-dimensional arrays, variable-size `DIM`, string slices. Hardware accepts "any dimensions" (COMMANDS.md:243) and `a$(i TO j)` is refused (:260) | one-dimension `DIM a$(n,w)` and `SAVE "name" ARRAY a` / `LOAD ... ARRAY` (Array Store, ref :108). Or `*dma`-style raw copy with `PEEK`/`POKE` |
| `*sprites` (19) | 2-column or 4-column number array `s()` (COMMANDS.md:155): a two-dimensional array | one-dimension arrays per column, or Leap `GRAB`/`SHOW`/`MOVE` (sprite package, slots 0-7, character cells) with a loop in `PROC` |
| `*cls #n`, `*scroll #n`, `*pan #n`, `*window #n` (26-29) | stream number `#n` (stock `PRINT #n` style). Leap has no `#` | no windows in Leap. Use `CLS` (ref :60) and move text with `AT`/`TAB`. For a second screen use `*draw`-free `PLOT`/`CLS` in `PROC` |
| `CAT`, `ERASE` (38-39) | absent from Leap (sec 7 "no doc reason") | `SAVE "name"` / `LOAD "name"` (ref :106); one tape file per program. Delete is not available |
| `MOVE` file copy (40) | `MOVE` is the sprite statement in Leap; stock file form absent; uses `#n` streams | `LOAD "name"` then `SAVE "copy"`, or `SAVE "name" ARRAY a` for data |
| `OPEN #n` (41) | streams (`#`), absent from Leap | no equivalent. Use `SAVE`/`LOAD` tape blocks; `LPRINT` goes to the printer only |
| `FORMAT` (42) | absent from Leap (sec 7 "no doc reason") | none. Leap has no RAM disk |
| `c:` files (43) | `SAVE`/`LOAD`/`VERIFY`/`MERGE` stock forms, `OPEN`, `CAT`, `ERASE`; `MERGE` rejected (sec 7) | Leap `SAVE "name"` (10 characters max, ref :106) and `LOAD "name"` with `CODE`/`ARRAY`/`EXT`/`ALL` (ref :106-110). Do not port the `c:` name forms |
| `m:` RAM disk (44) | `FORMAT` (absent), `MOVE`, stock `SAVE` forms | none. Use Array Store (`SAVE ... ARRAY`) for data kept between runs |
| `w:` web read (46) | `OPEN #n` and `INPUT #n`; `MOVE` from a stream | none. Leap has no network |
| `n:` machines (47) | `OPEN #n`, `PRINT #n`, `INPUT #n`, `LOAD "n:1"`, `MERGE "n:2"`, `FORMAT "n:"` (COMMANDS.md:110-114; NETWORK.md:30-37) | none. Leap has no network |
| `INKEY$ #n` on `n:`/`w:` (function table) | stream `#n` form of stock `INKEY$` | `INKEY$()` (no stream) for the keyboard only |
| `LPRINT` to a file via `OPEN #3` (COMMANDS.md:88-94) | stream `#3` | Leap `LPRINT` to the printer (printer package) only |

Not excluded (for contrast): `*put`, `*get`, `*dma`, `*mode`, `*palette`, `*sound`, `*speed`, `*keys`, `*box`, `*copy`, `*draw`, `*flip`, `*camera`, `*sprite`, `*hide`, `*show`, `*shape`, `*touch`, `*hit`, `*tape`, `*save`/`*load` screen, `@key`, `@touch`, `@hit`, `@frames`, `@speed`, `@max`, `@banks`. Each uses no dropped keyword, though a few are Leap-different (sec 1, 3).
