# LeapNext status (2026-12-23)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Short step P12.9 (built-in function names in dark green, `SOUND` stop rules)**, closed 2026-12-23: `256d408`..`8b494dd`, build `529648463a2b`, `ref-p129`. Step 10 closed `3898ac0`..`719b28d` |
| In progress | **Step 11a** (warm start): built, reviewed by Opus and fixed (`65f2fcf`..`ee6bb7b`). **Not closed: the one full run and T5 are owed.** T0, the new and touched units, t3c and t3r (953 + 953) pass on `ee6bb7b` |
| Pushed | All of `main`, step 11a included |
| Last full run | On `8b494dd`: 2,313 pass, 0 fail, 73 skip. (The run at `d843e17` had 968 harness-only failures, fixed with no ROM byte; `docs/parts/P12.9.md`.) `t1:p62-isr` takes about 15 min alone and nearly hits the runner's 20-minute limit under load. T5 `--part P12.9 --column Final`: 13/13, boot 82.26 frames (`docs/SPEED.md`) |
| Size \(free\) | On `ee6bb7b`: HOME below the shim 732 (floor 704), bank 0 1,579 (floor 1,500), bank 2 4,431, bank 3 250, bank 4 647, bank 6 1,676; bank 1 and 5 unchanged. Boot with no program 84-86 frames (limit 90); with a kept program 100 at 1,000 lines, 143 at 10,000 |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 or later has been tried on a Pi 400 |

## Start here (next session)
Close step 11a: `node tests/run.mjs --all --jobs N` (N by load; tell the FPGA session first), then `--part P6.6 --column Final` for T5, then the close: `STATUS_HISTORY.md` line, PLAN edits (`P6.6.md` section 9), record the FPGA answer in `P6.6.md` (2026-12-23, read from HW docs and source, not tried: lab and Pi 400 Reset closes every handle and drops buffered data; the board has no storage yet, its design closes them too), correct the old "On the FPGA board today" lines in `docs/MANUAL.md`, commit, push, `--make-ref`, commit, push. Never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Name the model on every subagent call.

## Next
1. Close 11a, then 11b (session file, after a short Opus check of P6.6 section 3). 11b plans at least 110 B of HOME and only 28 B are above the floor: its note must find the room or ask the owner.
- Lead from the FPGA 8x session (not reproduced, cause unknown): one `N` press held 120 ms after ENTER was lost on the board back in the editor. Check whether the editor can miss a press that starts and ends during a redraw.
2. Owner's typed test (T6) owed for steps 2-10 and P12.9 (`docs/T6_CHECKLIST.md`, build `529648463a2b`; the FPGA session reports the lab holds it too). PC Shift+6 gets `^` in the lab's next change (Hardware-IDE). Does not block the next step.
3. FPGA: separate sessions, with meeting points after W1 (LeapNext on the board at 4x), at the storage brief (LeapNext checks it) and after W3 (8x). Source: Hardware-IDE `docs/HANDOFF_FPGA_RUN.md` (read only).
4. Review items: P8 L1 deferred to step 11 (step 11 also re-checks handle 3). Manual sentences are in `docs/MANUAL_NOTES.md` for step 13.
5. Owner may pick: the HW-ROM cross-check, `FILES` with a string expression (L6), the rest of `docs/IMPROVEMENTS.md`.

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## Owner decisions taken, not yet built
- 2026-12-22: `FILL` in modes 3-6 will spread only over the seed's colour. Recommended: switch when the chip command arrives (the timing is still open).
- 2026-12-23: step 11 variables also load after a ROM update (`P6.6.md`).

## For the owner to know
- **Step 11a** (not closed): after Reset the program comes back with `PROGRAM KEPT`; variables and the screen do not; `NEW` removes it; hold N until the picture appears to start empty; a Reset at the exact moment a line is stored or deleted, or during `LOAD`, gives an empty program. Reset also closes files and links. `LOAD` of 3,000 lines is about 2% slower. Not tried on a Pi 400 or the board.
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
