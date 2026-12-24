# LeapNext status (2026-12-24)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Night 2026-12-23/24, rows 2 and 2b**, closed 2026-12-24: small fixes (`9452697`), size pick 6 (`4315f2c`), P12.8b `MOVE s(,)` (`fd3881c`) and its Opus code review's fixes (`feaff05`, `1aad9e0`), build `a834f5413db2`, `ref-p128b`. Before it step 11b (`0306b73`..`6a1f950`) |
| In progress | Step 12 (P12.7 windows), built in a separate worktree on branch `windows` |
| Full run | The night fixes' full run is **no longer pending**. On `a834f5413db2`: `--all` 492 pass, 2 fail (`t2:p32-row23`, `t2:p52-dims`: old expectations of the second `DIM`, renewed), then `--all` 30 pass, 0 fail, 2,382 skip. t3c + t3r 1,906 pass. T5 `--part P12.8b --column Final` 13/13, boot 84.26 frames |
| Size \(free\) | On `a834f5413db2`: HOME below the shim 812 (floor 704), bank 0 1,542 (floor 1,500), bank 1 4,735, bank 2 2,584, bank 3 644 (floor 150), bank 4 643, bank 5 1,388, bank 6 1,063. Boot with a kept program 100 at 1,000 lines, 143 at 10,000 (measured at 11a) |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 or later has been tried on a Pi 400 |

## Start here (next session)
Step 12 (P12.7, user windows), PLAN 5.3. Never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Name the model on every subagent call.

## Next
1. Step 12 (P12.7), then step 13 (final speed check, Pi 400 run, typed test, release).
- Lead from the FPGA 8x session: one `N` press held 120 ms after ENTER was lost on the board. A rare way to lose a press was found and fixed (night fix G); it does not explain that report well.
2. Owner's typed test (T6) owed for steps 2-10, P12.9, 11a and 11b (`docs/T6_CHECKLIST.md`; the 11a and 11b lines are in `docs/MANUAL_NOTES.md` and need build `788668f8dc1e` or later, the sprite lines `a834f5413db2`; the FPGA session reported the lab holds `529648463a2b`). PC Shift+6 gets `^` in the lab's next change (Hardware-IDE). Does not block the next step.
3. FPGA: separate sessions, with meeting points after W1 (LeapNext on the board at 4x), at the storage brief (LeapNext checks it) and after W3 (8x). Source: Hardware-IDE `docs/HANDOFF_FPGA_RUN.md` (read only).
4. Manual sentences are in `docs/MANUAL_NOTES.md` for step 13.
5. Owner may pick: the HW-ROM cross-check, the rest of `docs/IMPROVEMENTS.md`.

## Known faults (not fixed)
- Array elements past subscript 32,767 cannot be reached (error 11), though `DIM` accepts sizes up to 65,535 (older than 11b).

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## Owner decisions taken, not yet built
- 2026-12-22: `FILL` in modes 3-6 will spread only over the seed's colour. Recommended: switch when the chip command arrives (the timing is still open).
- 2026-12-23: step 11 variables also load after a ROM update (`P6.6.md`).

## For the owner to know
- **Night 2026-12-24**: `MOVE s(,) [, n]` moves many sprites from one array. The review also found an older fault, now fixed: a `PAUSE 1` loop of `MOVE n`, `SPRITE`, `SHOW` or `HIDE` could lose every update. `$62` is now read and written by LeapNext (the FPGA session has been told). Not tried on a Pi 400 or the board.
- **Step 11b**: `SAVE "x" ALL` keeps the program, variables and arrays in `x.LNS`; `LOAD "x" ALL` brings them back; after a ROM update the variables still load. A variable made by a typed statement and not used in the program is not brought back. After an edit the file holds the program and `LOAD ... ARRAY` arrays only (`SAVED, NO VARIABLES`). With 1,000 variables `SAVE` takes about 3 s and `LOAD` 10 s at 1x. Opus design and code review, fixed. Not tried on a Pi 400 or the board.
- **Step 11a**: after Reset the program comes back with `PROGRAM KEPT`; variables and the screen do not; `NEW` removes it; hold N until the picture appears to start empty; a Reset at the exact moment a line is stored or deleted, or during `LOAD`, gives an empty program. Reset also closes files and links. `LOAD` of 3,000 lines is about 2% slower. Boot 84.26 frames (82.26 before). Not tried on a Pi 400 or the board.
- **P12.9**: built-in function names before `(` show in dark green capitals (finished lines and `LIST`). `SOUND` follows `PLAY`'s stop rules on both chips: BREAK, errors, `RUN` and `NEW` silence it; at program end a dying sound finishes and a steady one stops; typed `SOUND` keeps playing. Opus reviews done and fixed. Not looked at, not heard, not tried on a Pi 400.
- **Step 10**: `PLAY a$[, b$[, c$]]` plays in the background on the second sound chip; `PLAY ""` stops, `PLAY()` is 1 while playing. At program end a tune without `))` finishes and a looped one stops; errors and BREAK stop all. The deepest recursion is now 10,043. `^` is SYMBOL SHIFT + H. Silent on the FPGA board (no second chip). Opus code review done and fixed. Not heard, not tried on a Pi 400.
- **Step 9b**: `PROC`, `CALL`, `DEF FN` and `FN` take strings (copied) and arrays (shared, `a()`); `PROC` has string and array locals; `DEF FN name$` returns a string. One rare fault is left as a manual line: `CLEAR` in a PROC whose local array has the name of an array loaded by `LOAD ... ARRAY` makes the local write into the loaded one (manual: do not use `CLEAR` in a PROC with local arrays). Opus code review: APPROVE. Not tried on a Pi 400.
- **Step 9a**: `PROC`, `CALL`, `DEF FN` and `FN` take up to 8 numbers, `PROC` also up to 8 locals after `;`; errors 26 and 27. "At least 739" levels now means a one-parameter `PROC`. A `DEF FN` with a decimal parameter now returns the right value. Opus review: APPROVE. Not tried on a Pi 400.
- **Step 8**: `WHEN ERROR c, n ... ELSE ... END WHEN` is built; no new reserved word (`PLAY` is the only one left). BREAK and compile errors are not caught. Opus review: APPROVE WITH CHANGES, fixed. Not tried on a Pi 400.
- **Steps 3-7** (details in `docs/STATUS_HISTORY.md` and each part note): pictures, sprites, file words, network, sound/speed/keys, `REPEAT`, `SELECT ON` and OD21 are built; none tried on a Pi 400. Some former variable names are now words (class G). Bank 3 has crossed toward `$3D00` (316 B free after 9a).
- **Speed tool** (2026-12-17): `--make-ref` reports, and no longer enforces, the P6.2b, P6.5 and P6.6 shares and caps (OD20).
- Edits for the PLAN session still pending: PLAN 7.2 lists `ce60` as "must keep its error" (now class Y); PLAN 3.3 and the 5.1 P6.5 row still say class N; IMPROVEMENTS has a wrong "error 66 at 64 levels" claim and a `LIST` row that needs no work.
- A runaway recursion takes about 13 seconds to reach error 6; `BREAK` stops it at once. `ext_printer_module.asm` gets the trimmed number text (not tested).
- `examples/` is untracked and is never committed.

## Fable use log
Use is allowed only under RUNBOOK 3. Full entries are in `docs/STATUS_HISTORY.md`.

| Date | Part | Outcome |
|---|---|---|
| 2026-12-16 | P6.2 | speed ruling asked for by the owner, followed (`docs/parts/P6.2_fable_ruling.md`) |
| 2026-12-16 | P6 | review of five owner items, followed (`docs/parts/P6_owner_items_fable_review.md`) |

Fable was authorised by the owner (2026-12-17) for P6.2b stage B if Opus could not resolve an issue; not used.
