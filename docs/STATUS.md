# LeapNext status (2026-12-22)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 8 (P12.3 `WHEN ERROR`, level F)**, closed 2026-12-22: `6774544`..`d225b38`, code review fixes `01c9f97`, build `eb94b43ee5e3`, ref `ref-p123`. FPGA board fixes before it: SC17 `6450d3f`, SC18 `ce3f3be`. Step 7 closed `15239ed`/`ref-p122` |
| In progress | Nothing. Next is step 9 (PLAN 5.3: P12.5, several parameters and locals, level F) |
| Last full run | 442 pass, 1 fail (`t2:p64-pointer-list`: frozen list renewed, passed alone; no second full run), 1,916 skipped by the runner. T5 `--part P12.3 --column Final`: 13/13, boot 82.26 frames; `proc-call`, `proc-fib` about +1.6 points against step 7 (`docs/SPEED.md`) |
| Size | Step 8: 1,011 B before the review fixes (+10 B for M1), over the 0.77K estimate, accepted by the owner. Bank-0 cap 2,200 B with 108 B left. HOME floor below the shim 893 -> 775 B (owner), 0 slack; step 9 reviews and renews both |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 or later has been tried on a Pi 400 |

## Start here (next session)
Read `docs/HANDOFF_STEP9.md`, this file, PLAN 5.3 (step 9) and 5.1 (P12.5), RUNBOOK 12, and `docs/parts/P12.3.md` (As built) with `docs/parts/P12.3_code_review.md`. Step 9 is level F (Opus plan review of the frame layout, Opus code review). The owner changed the process rules on 2026-12-22 (`b0661b2`: failing units, one full run a step, small fixes, test counts, job count). Step 9 re-pins the Spill depth and re-checks the 16-bank cap (RUNBOOK 12.5), takes the eight float temporaries (OD21-h), and renews the bank-0 cap and HOME floor. Never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Name the model on every subagent call.

## Next
1. Step 9 (PLAN 5.3).
2. Owner's typed test (T6) owed for steps 2-8 (checklist: HANDOFF_STEP7 3(a), plus step 7's words and step 8's `WHEN ERROR`). Does not block step 9.
3. FPGA: separate sessions, with meeting points after W1 (LeapNext on the board at 4x), at the storage brief (LeapNext checks it) and after W3 (8x). Source: Hardware-IDE `docs/HANDOFF_FPGA_RUN.md` (read only).
4. Review items: P8 L1 deferred to step 11 (step 11 also re-checks handle 3). Manual sentences are in `docs/MANUAL_NOTES.md` for step 13.
5. Owner may pick: the HW-ROM cross-check, `FILES` with a string expression (L6), the rest of `docs/IMPROVEMENTS.md`.

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.
2. **Class G (step 6):** a Leap array or scalar named `key`, `speed` or `maxspeed` now reads the built-in first; say if the lookup order should change.

## For the owner to know
- **Step 8**: `WHEN ERROR c, n ... ELSE ... END WHEN` is built; no new reserved word (`PLAY` is the only one left). BREAK and compile errors are not caught. Opus review: APPROVE WITH CHANGES, fixed. Not tried on a Pi 400.
- **Steps 3-7** (details in `docs/STATUS_HISTORY.md` and each part note): pictures, sprites, file words, network, sound/speed/keys, `REPEAT`, `SELECT ON` and OD21 are built; none tried on a Pi 400. Some former variable names are now words (class G). Bank 3 has crossed toward `$3D00` (604 B free [M P12.3.md]).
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
