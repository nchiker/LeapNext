# Small fixes of the night (rows 2 and 2b): Opus code review
Review type: CODE. 2026-12-24. Reviewed: `git diff ce702a7..33d5e81` for `src/`, `tests/`, `tools/` and `expected_diffs.json` (`88b2127` to `16e9470`), build `a834f5413db2`, against `RUNBOOK_NIGHT.md` rows 2 and 2b, the end of `MANUAL_NOTES.md` and `IMPROVEMENTS.md`. No source or test was changed.
Marks: [R] read in source, [D] taken from a document, [P] run by me on this build or on a scratch copy of it (outside the repo), [G] my judgement.

Not done here: no full run, no T3, no T5. Not tried on a Pi 400 or the board.

## Verdict: APPROVE WITH CHANGES
Fix M1 and M2 before the full run. Fixes C, E, F, H and J do what they say. B and D did already work.

| Fix | Result |
|---|---|
| A, DIM again | keep as built (ruling below), but one new fault: M1 |
| B, DIM with a whole-number float | already worked, confirmed [P] |
| C, FOR_POP on an empty stack | right |
| D, FILES / COPY with a string expression | already worked, confirmed [P]; one stale manual line (L3) |
| E, keyword as an array name | right; function names are still accepted (L1) |
| F, stored array after a stop in a PROC | right |
| G, the lost key | the source does show a way to lose a press: M2 |
| H, COPY from a picture | right |
| J, TOUCH / HIT without sprites | right |

## High
None.

## Medium
**M1. A typed second `DIM` of a string array with another width makes every later typed statement fail, until `RUN`.** New with fix A. [P]

With `w$` (2 strings, width 8) loaded by `LOAD "S" ARRAY w$` and the program `DIM w$(2, 8) : PRINT w$(0)` run once:

| Typed | Answer now | Before fix A |
|---|---|---|
| `:DIM w$(2, 12)` | ARRAY SIZE MISMATCH (right) | error 38 [R] |
| `:PRINT 2` | **ARRAY SIZE MISMATCH** | 2 [R] |
| `:x = 5` | **ARRAY SIZE MISMATCH** | runs [R] |

- It also happens when the typed line does not compile: `:DIM w$(2, 12) : PRINT (` is SYNTAX ERROR 3, and the next `:PRINT 2` is refused.
- A program with `DIM w$(2, 8)` and later `DIM w$(2, 12)` is refused at `RUN`, before its first line, although its first `DIM` fits the stored array.
- Cause [R]: `DIM_SYM.write` (`src/rom/exrom_v2_compiler.asm:5344`) now runs for a second `DIM` and overwrites the width in the existing symbol. `V2_SESSION_UNDO` puts back counts and table bases, not bytes inside old records. `ARR_B_BIND.check` (`src/banks/ln_arr.inc`, the `AS_WIDTH` test) then finds the wrong width before every typed statement.
- Numeric arrays are safe: only the dimension count is kept, and it must be equal.
- *Fix* [P, scratch copy]: a second `DIM` leaves the symbol alone. The same 6 bytes that fix A removed, with `.done` in place of `.e38`:
```
        jr z,.done              ; its local: the run time DIMs it, the symbol stays as it is
        inc hl
        bit 0,(hl)
        dec hl
        jr nz,.done             ; a second DIM: the symbol (a string's width) stays the first one's
.write:
```
- With it, both typed cases above answer 2, and the two-width program runs to its second `DIM` and stops there with ARRAY SIZE MISMATCH LINE 4. The build is clean; `fix-redim`, `p125b-errors` and `p33-banks-watched` pass.
- The run-time width comes from the `DIM` itself, so arrays that are not stored still change width.
- *Test:* add the three cases above to `t2:fix-redim`.

**M2. G: a press can be lost in `B4_KEYPOLL`.** Older than tonight. The runbook says "fix if it can", and it can. [R, P]

- `B4_KEYPOLL` (`src/banks/ln_edkeys.inc:6-48`) reads the key at line 13 and clears its flag at line 43. If the interrupt accepts a new key between the two, the new key's flag is cleared and the key is gone.
- Forced in the simulator, by writing what the interrupt writes at that point: "a" waiting, then "n" accepted; only "a" arrives [P].
- It needs an earlier key still waiting at that moment, and the window is a few dozen instructions, so it is rare. **It does not explain the board's report well:** one `N` alone, 120 ms after ENTER.
- *Fix* [P, scratch copy]: read and clear in one step, after the test for a full ring; `.taken` then clears nothing.
```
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
```
- With it both keys arrive and `t2:p47b-typeahead` passes. **It needs a pad:** `t1:p33-banks-watched` then fails, an instruction of bank 4 starts at the watched `$3D00`.
- Check that no caller runs with interrupts off (the header says "foreground only"; I did not walk every caller).
- `IO_LATCH_AND_CLEAR` (`src/kernel/io/io.asm:484`) has the same gap, a few instructions long. Leave it tonight: I did not check whether that file's size is pinned.

Other ways a press is lost, all [R]:
- **ENTER still down.** The interrupt follows one key until it is released (`KBD_ISR_TICK.still_down`). An `N` pressed and released while ENTER is held is never seen. This fits the board's report best; ask the FPGA session how long its test holds ENTER.
- **By design:** keys typed behind a command, or before a message appears, are dropped (`exrom_v2_shell.asm:108`, `1053` and `1077`).
- **Two presses between two polls.** The interrupt keeps one key. The longest gap measured by `p47b-typeahead` is 5.6 frames, so the first of two very fast presses can go.
- **One press alone during a redraw is not lost:** it waits in the interrupt's cell until the next poll.

## Low
**L1. E: a function's name still makes a stored array no program can use.** `LOAD "G" ARRAY abs` says LOADED, but `DIM abs(3)` is error 68. The same for the other numeric functions (`len`, `int`, `key`, `pi`, ...) and `dimn` (error 47) [P]. *Fix:* in `FA_QUAL` also ask `NAME_FN_ADDR` and refuse numeric-result names. String functions (`left`, `mid`) must stay allowed. Not urgent.

**L2. One replaced test no longer tests its case.** `tests/t2/p125b-errors.mjs:50`, "a string head, then a DIM of a numeric name...", only repeats "another dimension count". Nothing now checks a name from a PROC head followed by two `DIM`s, numeric or string, which is allowed since fix A. Add both to `fix-redim` as programs that run.

**L3. Manual notes.**
- Item 5 of the first list still says the first argument of `FILES` / `COPY` is "a literal or a variable only". It is any string expression.
- The old manual's example for error 38 (two `DIM`s) no longer gives an error. Use `DIM a(3)` then `DIM a(3, 3)`.
- After M1, add: a stored string array also keeps its width; a `DIM` with another width is error 65.

**L4. Comments.**
- `bank6-storage.asm`, the `FA_END` assert: "+18", but 826 to 839 is +13.
- `ln_modes.asm`, `GFX5_ARGS`: "(1-6)" is now 1-7. `ln_text.inc:121`: say that a seventh value lies in `S5_X0`.

**L5. An older form of M1 stays.** With no `DIM w$` in the program, only `PROC p(w$())`, a typed `:DIM w$(2, 12)` against a stored width 8 blocks later typed statements in the same way [P]. A typed `DIM` with the right width, or `RUN`, clears it. Put it in `IMPROVEMENTS.md`.

## Rulings
**1. Fix A: keep the second `DIM` without `CLEAR`. Do not restrict it.**
- The compiler cannot know whether a `CLEAR` ran between two `DIM`s. A restriction would need a run-time test, and that would break programs that work today: a `DIM` in a loop always ran many times.
- So fix A adds no new run-time path for ordinary arrays. The memory growth is the same as before [P]:

| Loop until OUT OF MEMORY | Passes |
|---|---|
| one `DIM a(n)`, n = 2000 and 10 in turn (allowed before) | 89, so about 45 of each size |
| `DIM a(2000) : DIM a(10)` (new) | 45 |
| two `DIM a(200)`, 2,000 passes | no growth |

- It ends in a clean error 64, and `CLEAR` gives everything back (`FREE()` equal before and after) [P]. It matches Sinclair BASIC, where `DIM` replaces the array [consensus].
- **Stored arrays:** same shape adopted, else error 65; right for numbers, M1 for strings.
- **PROC locals:** not touched, they left `DIM_SYM` before the removed test [R]. A local DIM'd twice in 300 calls leaves the outer array intact [P].
- **An array also passed as a parameter:** a larger `DIM` leaves the parameter on the old array; a smaller one is seen through both names [P]. Both are safe.
- **`LOAD ALL`:** it compares the dimension count only and takes the width from the file [R]; `t2:p66-session` passes.
- *Optional, not now:* the offered row "a smaller second `DIM` of a local array keeps the old block's tail" would stop this growth for all arrays.

**2. Class M (23 lines): accept.** Three named cases, only where the old answer was error 38 and the new one compiles. Every new value is written out, so a later change still fails. The count is pinned. The new results are right: two of the programs run and print nothing, and `DIM a(3)`, `a(1) = 5`, `CLEAR`, `DIM a(3)`, `PRINT a(1)` prints 0.

**3. Before the full run:** M1 with its tests, M2 with its pad, L2, L3 and L4. L1 and L5 go to `IMPROVEMENTS.md`.

## Checked, no fault found
**C** [R, P]
- `FOR_POP_TOP` keeps HL and destroys only DE and flags, which `OP_FOR_POP` reloads. The error path leaves one return address on the stack; both `VM_ERR_STOP` and the `WHEN ERROR` trap reload SP.
- The other walkers (`VM_FIND_FOR`, `VM_CS_UNWIND`, `W_FOR_POP`, `W_CLEAR`, `W_TRAP`) already test for the bottom of the stack.
- Error 7 also with a `WHEN` block on top, after `CLEAR` inside a `FOR`, and through a named `EXIT`. `WHEN ERROR` catches it and the program goes on.

**F** [R]: the cache is emptied after every bind walk, also when a shape was wrong. With an empty store there is no walk and no locator changes.

**H** [R, P]
- 10 copies in each of modes 1-6 equal a pixel model: corners in any order, source and destination off the screen, single pixels, whole cells, picture 0 and 1. The other picture is unchanged and the colour cells agree in modes 1-2.
- The seventh value shares a cell with `S5_X0` and is read before that is written. Every return path clears carry.
- The chip keeps parameter 14 after the copy. `LINE` and the scroll that uses command 5 write it themselves.

**J** [R, D]: `$52` bit 0 is "last command refused" (`SCLD2_REGISTERS.md`), cleared by the next command. After the poll's one rotate it is bit 1, as tested. Both callers have only the return address on the stack.

**B, D** [P]: `DIM a(FREE() / 16)` and `DIM a(1.5 * 2)` run; 2.5 is error 11, -1 error 10, 70000 error 64. `COPY a$ + "B.BAS" TO "CD.BAS"`, `COPY "C" + "D.BAS" TO a$ + "X.BAS"`, `FILES "c" + ":"` and `FILES LEFT$("c:zz", 2)` run.

**Tests**
- With its fix taken out (scratch copy), each of `fix-forpop`, `fix-bindcache`, `fix-arrkw`, `fix-nosprite` and `fix-copypic` fails [P].
- The renewed pins (`p21-layout`, `p64-pointer-list`, `p35-copy`, `p44-closure`) add only the new names and counts.
- Through `tests/run.mjs`, by name, 3 jobs: 57 units passed, 0 failed; 10 more were skipped as unchanged since their last pass on this build. They are the size, layout, entry, gate and watched-address units, the six new units and their neighbours. `p21-layout`, `p64-pointer-list` and `p125b-errors` had no saved pass before this and pass now.

## Addendum: stop ruling on `t2:p71-with-flip` (Opus, 2026-12-24)
An existing unit failed twice (RUNBOOK section 7). Traced in clones outside the repo; nothing in the main tree was changed except this file. Marks as above.

**Ruling: the ROM is right, the unit's way of looking for line 39 is wrong. Keep fix C. Apply patch 1 below; patches 2 and 3 are recommended.**

### Which commit
`fa98f4a` (fix C, `FOR_POP` on an empty stack) [P].

| Commit | Build | `p71-with-flip` |
|---|---|---|
| `ce702a7` | `788668f8dc1e` | passes |
| `88b2127` (fix A) | `788668f8dc1e` | passes |
| `fa98f4a` (fix C) | `3a46d53a8752` | "no write in band 39 at any of the 36 start phases" |
| `2672264` (fix E) | `3a46d53a8752` | the same |

The commits after `2672264` were not run one by one. The ROM of `33d5e81` (`a834f5413db2`) also has no write in line 39 at the unit's own pass length.

### Why
- Fix C makes `OP_FOR_POP` call `FOR_POP_TOP`: 78 T more each time a `FOR` loop ends [R]. The unit's sweep ends two inner loops in every pass, so a pass is 156 T longer. A raster line is 224 T.
- Of the 300 FLIPs in the sweep, two wrote `$46` in line 39 before, 202 T and 131 T into the line. After fix C the same two come at 368 T and 322 T, past its end, and no other write takes their place [P].
- FLIP's own code (bank 5, `.wait`) did not change, and no pad or interrupt change is involved. All pictures and camera values stay right in every run.
- The unit's wrong assumption: that 36 start phases (0-140 T) are 36 different samples. FLIP's wait locks each pass to the raster again, so in the phases measured (0, 20, 40, 60 T) a write near line 39 moved by about 130 T at most. **The length of the pass decides which lines are hit.** `p71-flip-rate` met this in P12.1 and got a second lever (`BASES`); the shared `sweepScan` did not. My P9.1 ruling (phases only) was not enough here.

### Patch 1, required: `p71-band-scan.patch`
- `tests/lib/p71.mjs`: `sweepScan` looks for a missing band, and for a mutant not yet caught, at pass lengths 21-60 first and then at the 36 phases. The real ROM must still be right in every run, and is run as a control wherever a mutant is caught away from the first start.
- `p71-with-flip` and `p72-latch` pass their own length (30 and 29) and take the scanned one.
- Nothing is removed or loosened. The band must still be reached, and 10 of the first 16 lengths (21-36) reach line 39 [P].

### Patch 2, recommended: `p71-band-scan-2-optional.patch` (on top of 1)
- **`p71-with-flip` also gets the mutant `fastAt40`,** which is wrong in line 39 only. The band check alone does not prove that line: at length 21 the write lands so late that `fastAt40` looks right too. The old passing run at `ce702a7` had the same gap [P]. With the patch it is caught at length 25, with the real ROM right there.
- **`p71-flip-rate`'s band check gets the same second lever.** At `33d5e81` it passed only through start phase 60 T.
- Cost: `p71-with-flip` goes from about 70 s to 180 s on the loaded machine.

### Patch 3, recommended: `p72-latch-end.patch` (separate fault, found on the way)
- `p72-latch` **fails at `4315f2c`**, with and without patch 1: "a command bank (5) is shown over slot 1". It passes at `33d5e81` and `fd3881c` [P].
- Cause: the unit stops its first machine in mid-program after 300 frames. About 1 frame end in 5 of that loop is inside bank 5 (60 of 340), and the end-of-unit check then reports it. This is chance, not a ROM fault.
- The patch lets the program run on to its `INPUT` before the unit ends. The samples and the check stay as they are.

### Verified [P]
- Patches 1 + 2 + 3 on `fd3881c`, through `tests/run.mjs`: `p71-with-flip`, `p71-flip-rate`, `p72-latch` pass.
- Patch 1 alone: `p71-with-flip` at `33d5e81` and `4315f2c`, `p72-latch` at `33d5e81` and `fd3881c` pass.
- Patch 3 with patch 1 at `4315f2c`, where `p72-latch` failed: passes.
- `fix-forpop` and `p71-camera` pass at `4315f2c` with patch 1. No full run, no T5. Not tried on a Pi 400.

### Rule for later
If a sweep unit misses a band after a change outside FLIP, look at the pass length, not the start phase. Do not tune the ROM to the unit.

Patches (session scratch directory, apply with `git apply` in the order 1, 2, 3): `/tmp/claude-1000/s/668423465741/scratchpad/p71trace/`. That directory does not survive a reboot.
