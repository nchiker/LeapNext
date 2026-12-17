# LeapNext status (2026-12-17)

Keep this file to one page (OD20). At each close, replace what changed; do not add blocks. Everything older is in
`docs/STATUS_HISTORY.md`, which also takes the part-log lines.

## Now
| Item | Value |
|---|---|
| Last closed step | **Step 2 (P6.5)**: (a) ELSEIF `fe97873`, (b) LOAD release `5c354b4` (+ bank-6 pad `659599f`), (c) number display, class Z `0cbfb33`, (d) LIST probe (no ROM change), (e) compiler size picks `913937b`, (g) slot-0 pads ended `233673b`, review fixes and speed baseline `77595a6`, tool change `0104b20`, reference `ref-p65` `ff243ba`; build `fae0e35614ef` |
| In progress | **Step 3**: P7.1 pictures built and committed (build `3923d3fd2c99`; full run 2,274 pass, 1 fail: `t4:p35-sel-isr` killed at the 20 min limit under load, then PASS alone in 6.0 min). P7.2 sprites next; Opus code review and T5 at step close. Note `docs/parts/P7.1.md` (D1, D3-D6 accepted 2026-12-17) |
| Last full run | 2,104 pass, 0 fail, 164 skip (unchanged) on the final build. Speed 13/13 inside PLAN 6.1; boot 82.26 frames (limit 90). Bank 0 free 2,753 B, bank 2 5,586 B, bank 3 about 2,037 B, bank 6 5,024 B, HOME below the shim 2,411 B |
| Pi 400 | P5 build `f49b69681e3f` checked and typed on by the owner (2026-12-15). Nothing from P6 has been tried on a Pi 400 |

## Start here (next session)
Read this file, then PLAN 5.3 for step 3 and RUNBOOK 12. Step 2 is closed. Rules: Sonnet builds; Opus only for reviews and night-rule decisions; Fable only by the P6.2b escalation or the owner's word; impacted tests only, foreground, no `pgrep` wait loops; one commit per part with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, push `main`; never touch `~/2068-Leap` or Hardware-IDE; `examples/` stays untracked. Hard stops: a unit failing twice, baseline mismatch, disk writes, more than 8 command banks, the Pi 400, T6. A bank-7 compile bank goes to the owner first. Step 3 = P7.1 Pictures + P7.2 Sprites (level F: Opus plan review and code review; `docs/PROJECT_PLAN.md` rows). Orchestration notes: name the model on every subagent call; a builder that reports "waiting on its own background work" has usually already delivered its report, so stop it with TaskStop rather than wait; `--rebuild-baseline`, `--make-ref` refusals and bank-7 are owner questions.

## Next
1. Step 3 and on. Compile-bank budget (note P6.5 "As built (f)"): bank 3 has about 2,037 B; steps 3-12 need about 1,530 B (range 1,100-2,500). Step 7 is the swing item. If the sum passes about 2,000 B: more cold code out of bank 3, then the owner decides on bank 7. When bank 3 grows past `$3D00`, re-check the watched `$3D00 $3D03 $3D06`.
2. The HOME budget is renewed at 2,411 B (the slot-0 pads are gone). Bank 0 cap 1,600 has about 50 B left of its step reserve; check at each bank-0 change.

## Blockers
- None.

## Owner decisions open
1. Offered improvements not yet picked: `docs/IMPROVEMENTS.md`.

## For the owner to know
- **OD21** (owner, 2026-12-16): results of existing programs may change. Step 2 now prints `65535` and `3.5` (class Z, 282 entries in 119 screens); step 7 adds one-line `IF`, a better `INPUT`, `^` and the other items in PLAN 0.2.
- Block `IF` nesting is 317 (Leap 212); `manual:app.cerr.ce60` now compiles (class Y); class N retired. `ELSEIF` works.
- `LOAD` releases the old program's banks at the first good read, so a big load is no longer refused too early.
- **Speed tool** (owner agreed 2026-12-17): `--make-ref` no longer enforces shares and caps for P6.2b, P6.5 and P6.6 (OD20, PLAN 6.1); they are still printed, marked "(reported, OD20)". `float-arith.run` is +656 ticks (+0.001 points of Leap) from the number-display trim. The T5 baseline was rebuilt (owner agreed): four programs' expected text changed; Leap's side keeps the untrimmed text (`expect_leap`).
- Opus review of the step: no important bug. Known nit left: class Z also excuses pixel/attribute fields of its 119 cases (each entry pins its exact output). One 1-B pad in `exrom_v2_vm_core.asm` (reason stale) was left.
- Edits for the PLAN session still pending: PLAN 7.2 lists `ce60` as "must keep its error" (now lifted, class Y); PLAN 3.3 and the PLAN 5.1 P6.5 row still say class N; IMPROVEMENTS has a wrong "error 66 at 64 levels" claim and a `LIST` row that needs no work (probe passes). Messages to that session timed out earlier; recorded in `docs/parts/P6.5.md`.
- `ext_printer_module.asm` prints through the same formatter, so it gets the trimmed text; not tested.
- A runaway recursion takes about 13 seconds to reach error 6. `BREAK` stops it at once.
- `examples/` is untracked and is never committed.

## Fable use log
Use is allowed only under RUNBOOK 3. Full entries are in `docs/STATUS_HISTORY.md`.

| Date | Part | Outcome |
|---|---|---|
| 2026-12-16 | P6.2 | speed ruling asked for by the owner, followed (`docs/parts/P6.2_fable_ruling.md`) |
| 2026-12-16 | P6 | review of five owner items, followed (`docs/parts/P6_owner_items_fable_review.md`) |

Fable was authorised by the owner (2026-12-17) for P6.2b stage B if Opus could not resolve an issue; not used.
