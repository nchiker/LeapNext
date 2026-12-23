# LeapNext status (2026-12-23)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 9b (P12.5b, strings and arrays as parameters and locals, `FN f$`, level F)**, closed 2026-12-23: `79d1421`..`54aa2bd`, test expectations `1cf63fd`, build `0be93adf9d31`. Step 9a closed `74c6e9f`..`8937a0e`, `153c09e`, `ref-p125` |
| In progress | **Step 10** (P12.4 `PLAY`, level F): built in four parts, not pushed. Waiting: Opus code review, fixes, full run (with T3c, T3r), T5. `docs/parts/P12.4.md` 14 |
| Pushed | Step 9b pushed to `nchiker/LeapNext`; speed reference `tests/t5/ref-p125b.json` (build `0be93adf9d31`) |
| Last full run | On the reviewed code: 466 pass, 3 fail, 1,906 skip. The three (`p41-census`, `p32-row23`, `p62b-wide-narrow`) were test expectations, fixed in `1cf63fd` (no ROM byte) and passed alone; no second full run. t3c + t3r 1,906 pass. T5 `--part P12.5b --column Final`: 13/13, boot 82.26 frames (`docs/SPEED.md`) |
| Size (free) | Bank 3 285 B (316 before; size picks freed 557); bank 0 1,590 (floor 1,500: **90 B left**); HOME below the shim 800; bank 1 6,696; 2 4,942; 4 900; 5 1,634; 6 1,694. `N_CAP` 10,584 |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 or later has been tried on a Pi 400 |

## Start here (next session)
Read this file, then `docs/LOOKAHEAD_10-13.md`, PLAN 5.1 (P12.4) and 5.3, RUNBOOK 12, and `docs/parts/P12.5b.md` (As built). Step 10 should measure bank 0 first (90 B above its floor). Never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Name the model on every subagent call.

## Next
1. Step 10 (PLAN 5.3): `PLAY`.
2. Owner's typed test (T6) owed for steps 2-9b (checklist: HANDOFF_STEP7 3(a), step 7's words, step 8's `WHEN ERROR`, P12.5 10.3 and the P12.5b T6 lines). Does not block step 10.
3. FPGA: separate sessions, with meeting points after W1 (LeapNext on the board at 4x), at the storage brief (LeapNext checks it) and after W3 (8x). Source: Hardware-IDE `docs/HANDOFF_FPGA_RUN.md` (read only).
4. Review items: P8 L1 deferred to step 11 (step 11 also re-checks handle 3). Manual sentences are in `docs/MANUAL_NOTES.md` for step 13.
5. Owner may pick: the HW-ROM cross-check, `FILES` with a string expression (L6), the rest of `docs/IMPROVEMENTS.md`.

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## Owner decisions taken, not yet built
- 2026-12-22: `FILL` in modes 3-6 will spread only over the seed's colour. Recommended: switch when the chip command arrives (the timing is still open).

## For the owner to know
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
