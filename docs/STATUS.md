# LeapNext status (2026-12-22)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 9a (P12.5a, several numeric parameters and locals, level F)**, closed 2026-12-22: `74c6e9f`..`8937a0e`, code review fixes `153c09e`, build `9023037d0653`. Step 8 closed `d225b38`, `01c9f97`, `ref-p123` |
| In progress | Nothing. Next is **9b** (strings by value, arrays by reference), which **starts with an Opus size review of bank 3** |
| Pushed | Step 9a pushed to `nchiker/LeapNext`; speed reference `tests/t5/ref-p125.json` (build `9023037d0653`) |
| Last full run | On `153c09e`: 456 pass, 4 fail, 1,906 skip. The four (`p32-row23`, `p62b-wide-narrow`, `p63-bytecode-translate`, `p64-isr`) were test expectations, fixed in `8937a0e` and passed alone; no second full run. T5 `--part P12.5 --column Final`: 13/13, boot 82.26 frames (`docs/SPEED.md`) |
| Size (free) | Bank 3 316 B (604 before; 9a used 288); bank 0 2,238 (floor 1,500); HOME below the shim 775; bank 1 6,696; 2 5,561; 4 900; 5 1,634; 6 1,694. `N_CAP` 10,584 |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 or later has been tried on a Pi 400 |

## Start here (next session)
Read `docs/HANDOFF_STEP9B.md` first, then this file, `docs/parts/P12.5.md` (section 12 "For the 9b note", and As built), the last section of `docs/parts/P12.5_plan_review.md` (9b design and prototype figures), `docs/parts/P12.5_code_review.md`, PLAN 5.1 (P12.5b) and 5.3, RUNBOOK 12. 9b gets its own note, Opus plan review and Opus code review (level F). Its bank-3 estimate is about 325 B (250-420) against 316 free, and steps 10 and 12 also need room, so the Opus size review comes first. 9b must add the compare of the label record's signature bytes. Never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Name the model on every subagent call.

## Next
1. Step 9b (PLAN 5.3): Opus size review, then the note. Step 9a is pushed and its speed reference is set.
2. Owner's typed test (T6) owed for steps 2-9a (checklist: HANDOFF_STEP7 3(a), plus step 7's words, step 8's `WHEN ERROR` and the T6 lines of P12.5 10.3). Does not block 9b.
3. FPGA: separate sessions, with meeting points after W1 (LeapNext on the board at 4x), at the storage brief (LeapNext checks it) and after W3 (8x). Source: Hardware-IDE `docs/HANDOFF_FPGA_RUN.md` (read only).
4. Review items: P8 L1 deferred to step 11 (step 11 also re-checks handle 3). Manual sentences are in `docs/MANUAL_NOTES.md` for step 13.
5. Owner may pick: the HW-ROM cross-check, `FILES` with a string expression (L6), the rest of `docs/IMPROVEMENTS.md`.

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.
2. **Class G (step 6):** a Leap array or scalar named `key`, `speed` or `maxspeed` now reads the built-in first; say if the lookup order should change.

## For the owner to know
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
