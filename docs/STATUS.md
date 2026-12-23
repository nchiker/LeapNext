# LeapNext status (2026-12-23)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 10 (P12.4 `PLAY` with background music, level F)**, closed 2026-12-23: `3898ac0`..`792340b`, `^` on SYMBOL SHIFT + H `61a38ac`, test fixes `86a5a88`, build `8d3694378e2e`. Step 9b closed `79d1421`..`54aa2bd`, `1cf63fd`, `ref-p125b` |
| In progress | Nothing. Next is the short step (green built-in names, `SOUND` stop rules), then **step 11** (P6.6) |
| Pushed | Up to the step 10 design note (`3898ac0`). **Step 10 is not pushed**; its speed reference is `tests/t5/ref-p124.json` |
| Last full run | On `684cef2`: 379 pass, 5 fail, 2,000 skip. The five were fixed in `86a5a88` (no ROM byte) and passed alone; no second full run. Force reason: "step 10 full-run failures: fixes; p62-isr killed (SIGKILL) in the full run, rerun to find out why". `t1:p62-isr` takes about 15 min alone and nearly hits the runner's 20-minute limit under load. t3c + t3r 1,906 pass at `61a38ac`. T5 `--part P12.4 --column Final`: 13/13, boot 82.26 frames (`docs/SPEED.md`) |
| Size (free) | Bank 3 250 B (285 before); bank 0 1,590 (floor 1,500: **90 B left**); HOME below the shim 704; bank 1 5,423; 2 4,930; 4 900; 5 1,619; 6 1,694. `N_CAP` 10,043 |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 or later has been tried on a Pi 400 |

## Start here (next session)
Read this file, then `docs/IMPROVEMENTS.md` (the two owner-approved items at the end) for the short step, then `docs/parts/P6.6.md` and PLAN 5.3, RUNBOOK 12. Never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Name the model on every subagent call.

## Next
1. Short step: built-in function names before `(` green capitals in the editor; `SOUND` follows `PLAY`'s stop rules. Then step 11a (warm start), 11b (session file, after a short Opus check of P6.6 section 3).
2. Owner's typed test (T6) owed for steps 2-10 (`docs/T6_CHECKLIST.md`, build `8d3694378e2e`; the lab does not hold it yet). PC Shift+6 gets `^` in the lab's next change (Hardware-IDE). Does not block the next step.
3. FPGA: separate sessions, with meeting points after W1 (LeapNext on the board at 4x), at the storage brief (LeapNext checks it) and after W3 (8x). Source: Hardware-IDE `docs/HANDOFF_FPGA_RUN.md` (read only).
4. Review items: P8 L1 deferred to step 11 (step 11 also re-checks handle 3). Manual sentences are in `docs/MANUAL_NOTES.md` for step 13.
5. Owner may pick: the HW-ROM cross-check, `FILES` with a string expression (L6), the rest of `docs/IMPROVEMENTS.md`.

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## Owner decisions taken, not yet built
- 2026-12-22: `FILL` in modes 3-6 will spread only over the seed's colour. Recommended: switch when the chip command arrives (the timing is still open).
- 2026-12-23: built-in function names followed by `(` show green capitals in the editor. `SOUND` follows `PLAY`'s stop rules: BREAK, errors, `RUN` and `NEW` silence it; at program end a sound that dies away by itself finishes and a steady one stops; typed `SOUND` keeps playing. Both are one short step, next.
- 2026-12-23: step 11 variables also load after a ROM update (`P6.6.md`).

## For the owner to know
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
