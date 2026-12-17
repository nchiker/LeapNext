# LeapNext status (2026-12-17)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 1, P6.2b WIDE ids** (4,032/4,095 names, ce1/ce39, class W): stage 0 `3708aab`, stage A `0e7103e`, P2.1 pins removed `c3bc58a` (free run below the shim 2,295 B), test split `6c41c4d`, stage B `2403443`, review fixes `77c57ac`; reference `ref-p62b`; build `660db9370e6e` |
| In progress | **Step 2** (P6.5). Done: (a) `ELSEIF`, commit `fe97873` (block `IF` 317 deep, class N ended, classes X and Y); (d) `LIST` probe passes, no ROM change. Left: (b) `LOAD` release, (c) number display with class Z, (e) compiler size review (Opus), (f) compile-bank budget, (g) slot-0 pads, then the step-close full run, speed run, Opus code review, `--make-ref` |
| Last full run | 2,260 pass, 0 fail, 0 skip. Speed 13/13 inside PLAN 6.1; boot 82.26 frames. Bank 0 grew 1,547 B of a 1,600 B cap |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 has been tried on a Pi 400 |

## Start here (next session)
Read this file, then `docs/parts/P6.5.md` ("As built" sections). Resume step 2 at part (b). Rules: Sonnet builds; Opus only for reviews and night-rule decisions; Fable only by the P6.2b escalation or the owner's word; impacted tests only, foreground, no `pgrep` wait loops; one commit per part with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, push `main`; never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Hard stops: a unit failing twice, baseline mismatch, disk writes, more than 8 command banks, the Pi 400, T6.

## Next
1. **Step 2 rest** (note `docs/parts/P6.5.md`, check `P6.5_check.md`; PLAN 5.3, RUNBOOK 12.5): (b) `LOAD` release at `FP_RESET` (bank 6, far call to bank-0 `ARR_E_RESET` then bank-3 `B3_E_SYM_RESET`; release at the first good read, not at open; leave `LN_CHUNK_BUF` and the handle alone; one T2 unit), each part its own commit; (c) number display in the bank-0 formatter (`65535`, `3.5`, `-0.00001` prints `0`; zero test after the integer loop; STR$ shares the site; class Z from a generator); (e) compiler size review by Opus (first candidate `COMPILE_STATEMENT_LIST`, 2-byte dispatch table); (f) compile-bank budget (bank 3 free is 1,134 B; steps 3-12 need about 1,835 B, so something moves; a bank-7 compile bank goes to the owner first).
2. At step 2's close: the HOME budget (2,295 B free now) and the two temporary slot-0 pads (116 B unused) are renewed or ended.

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## For the owner to know
- **OD21** (owner, 2026-12-16): results of existing programs may change. Step 2 prints `65535` and `3.5`; step 7 adds one-line `IF`,
  a better `INPUT`, `^` and the other items listed in PLAN 0.2.
- **Compiler size review** in step 2, before new words are added (RUNBOOK 12.5). Bank 3 has 1,620 B free; banks 1, 2 and 6
  have 5.0K to 6.7K each.
- **Boot limit: 90 frames** (owner, 2026-12-16). Boot is 82.26 now; Leap takes 67.85.
- Block `IF` nesting is now 317 (Leap 212). Bank 3 free is 1,134 B (was 1,620).
- Edits for the PLAN session: PLAN 7.2 lists `ce60` as "must keep its error" (now lifted, class Y); PLAN 3.3 and PLAN 5.1 P6.5 row still say class N; IMPROVEMENTS has a wrong "error 66 at 64 levels" claim and a `LIST` row that needs no work. Two messages to that session timed out.
- `LOAD` can be refused too early when memory is nearly full. Step 2 fixes it.
- A runaway recursion takes about 13 seconds to reach error 6. `BREAK` stops it at once.
- `examples/` is untracked and is never committed.

## Fable use log
Use is allowed only under RUNBOOK 3. Full entries are in `docs/STATUS_HISTORY.md`.

| Date | Part | Outcome |
|---|---|---|
| 2026-12-16 | P6.2 | speed ruling asked for by the owner, followed (`docs/parts/P6.2_fable_ruling.md`) |
| 2026-12-16 | P6 | review of five owner items, followed (`docs/parts/P6_owner_items_fable_review.md`) |

Fable was authorised by the owner (2026-12-17) for P6.2b stage B if Opus could not resolve an issue; not used.
