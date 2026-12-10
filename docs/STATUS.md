# LeapNext status (2026-12-10)

## State
- **START HERE (handoff 2026-12-10):** P0, P1.1 and P1.2 are done and committed (phase P1 closed). **Next part: P2.1 (Room,
  level F)**: design note by Sonnet, Opus plan review, Sonnet build, impacted tests, Opus code review, fix pass
  (RUNBOOK section 4). Read `CLAUDE.md`, then this file, then `docs/PROJECT_PLAN.md`, then PLAN 5.1 row P2.1.
- LeapNext is **its own git repo** (owner decision 2026-12-10), branch `main`, no remote. Commit only when the owner
  says so; never push. The owner said "commit" at the end of P1.
- The owner asked the runbook to run on and to stop only for an issue that needs the owner's input (RUNBOOK 7).
- Tests: `node tests/run.mjs --all --jobs 4` = 1,915 units, all PASS then all SKIP on rerun. T5 speed:
  `node tests/speed.mjs --part Pn.m` (not part of `--all`). Baseline (oracle) 953 cases, `expected_diffs.json` = `[]`.
- ROM state: LeapNext = Leap V2.1.2 plus the 107 B boot shim at `$3EF2` (163 B free there). It equals Leap tick for
  tick on all 12 benchmarks; boot is +3.00 frames (+4.42%), cause not analysed.
- Models: Sonnet builds, Opus reviews plan and code (authorised), fresh Sonnet for level L, Haiku routine; Fable only
  under the RUNBOOK 3 exception (not used). Name the model in every subagent call; no forks.
- Open for the owner (none blocks work): the "Owner readings to confirm" list below (P1.2 readings a-f, boot time
  has no budget), the PLAN 1.3/7.1/TEST_PLAN wording changes recorded in the P1.1 and P1.2 notes (PLAN.md is edited
  only with the owner's say-so), the Pi 400 speed run and T6 typed tests (from the end of P4).

## What exists
| File | What |
|---|---|
| `docs/survey/01_scld2_vs_leap.md` | SCLD 2 and added memory vs Leap V2 |
| `docs/survey/02_commands_vs_leap.md` | Hardware-IDE command words vs Leap |
| `docs/survey/03_packages_and_rom_space.md` | packages, ROM space, simulator options |
| `docs/PLAN_DRAFT.md` | the first plan, kept unchanged for history |
| `docs/PLAN_REVIEW_1.md` | an independent review of the draft: APPROVE WITH CHANGES. PLAN calls its findings Rev1-C1, Rev1-H1..H4, Rev1-M1..M9, Rev1-L1..L8 |
| `docs/PLAN.md` | **PLAN.md rev 1**: answers every finding (PLAN 9); owner-approved 2026-12-10; consistency pass 2026-12-10 |
| `docs/PROJECT_PLAN.md`, `RUNBOOK.md`, `TEST_PLAN.md`, `CLAUDE.md` | operating documents, made consistent with PLAN.md rev 1 |
| `docs/PLAN.md` (same file) | also updated 2026-12-10 for the P0 reviews: 673-case corpus, oracle cross-check, footprint inputs, post-check decision, the D11-DISP correction |
| `docs/parts/P0.1.md`, `P0.2.md`, `P0.2b.md`, `P0.3.md`, `P0.4.md`, `P0.5.md` | P0 design notes, precise enough to build from |
| `docs/parts/P1.1.md`, `P1.1_plan_review.md`, `P1.1_code_review.md` | P1.1 note (state done) and its Opus plan review (APPROVE WITH CHANGES, 12 findings, all answered) and code review (APPROVE WITH CHANGES, findings 1-5, fix pass done) |
| `docs/parts/P0.1-P0.2_check.md` | level-L check of P0.1 and P0.2 (fresh Sonnet agent): **PASS WITH FIXES** |
| `docs/parts/P0.2b_check.md` | level-L check of P0.2b (fresh Sonnet): **PASS** |
| `docs/parts/P0.3_code_review.md`, `P0.5_code_review.md` | Opus code reviews of P0.3 (F, APPROVE WITH CHANGES, F1-F10) and P0.5 (C, APPROVE WITH CHANGES, F1-F10) |
| `docs/parts/P0.3_plan_review.md` | Opus plan review of P0.3: **APPROVE WITH CHANGES** (10 findings, all answered in the rewritten note) |
| `docs/parts/P0.4_plan_review.md` | Opus plan review of P0.4: **REWORK (limited)** (10 findings, all answered in the rewritten note) |
| `docs/parts/P0.4_plan_review_2.md` | second Opus plan review of P0.4: **APPROVE WITH CHANGES** (8 findings, applied 2026-12-10; P0.4 may now be built) |

**Pins (from PLAN):** HW HEAD `51796b6` (clean) and LP HEAD `29356c7` (its working tree already has unrelated edits, so
it is copied with `git archive`). Neither was changed. Pinned in `vendor/` by P0.1 on 2026-12-10 (`vendor/PINS.json`,
which git ignores; the hashes are in the part log).

## Owner decisions recorded (2026-12-10; PLAN 0.2, OD1-OD18)
- **H1 APPROVED.** LeapNext becomes a ROM choice in the HW lab and Pi page. It is done as part H1 after P3.7 (P11 at
  the latest), under HW's own `CLAUDE.md` rules. No other HW change is approved.
- **Breaks accepted:**
  - B1 (stock screen addresses), B2 (system-variable addresses), B3 (fixed area not reserved);
  - old cell-sprite programs and hi-colour `MODE 1` programs;
  - words that become reserved (the P2.3 list).
- **P12 scope approved** as listed in PLAN 5.1: `REPEAT`/named `EXIT`, `SELECT ON`, `WHEN ERROR`, `PLAY`,
  multi-parameter `PROC`/`DEF FN` with locals, `INPUT "prompt"; v`, and user windows as an option.
- **`INPUT` with a prompt:** the recommendation is the prompt form with **one** variable (`INPUT "text"; v`), with
  several variables per `INPUT` staying out. Treated as approved (P12.6).
- **H2, H3, H4: NOT approved** (optional, not needed now).
- **Already approved:** the reuse of the stock names `COPY`/`DELETE`/`OPEN`/`CLOSE` (OD5), and the additions cut only
  for ROM room (OD6).
- **String ordering** needs nothing: it is already in Leap V2.1.2. So are the 9 glyphs (Q-26), bare `NEXT` and the
  big-float display fix (D11-DISP).
- **The 20 corpus `post` memory-safety checks** become T2 units against LeapNext's layout; they are not dropped:
  - P4.2: `crash.*` (4; they check that the program store is kept);
  - P5.2: `mem.oob_*` (4) and `dim.big.*` (5);
  - P5.3: `mem.float_store`;
  - P5.4: `mem.strarr_*` (2) and `dim.bigstr.*` (4).
- **Models:**
  - Opus reviews of each part's plan and code are authorised (levels F/C/L, PLAN 5.0).
  - Anything above Opus needs the owner, **except Fable** after the runbook has started, for one specific problem on
    which Opus has given a written "cannot reasonably fix" verdict.
  - Every Fable use goes in the log below.

## Next step
1. **P0.2b (L):** built and checked: PASS (`docs/parts/P0.2b_check.md`); its doc nits and the `ticks` order are fixed.
2. **P0.3 (F):** built; Opus code review APPROVE WITH CHANGES; **fix pass done** (F1-F10, plus the P0.4 builder's two requests); Opus re-check APPROVE WITH CHANGES (`P0.3-P0.5_recheck.md`, N1-N10); **final fix pass done**.
3. **P0.4 (F):** built; Opus code review APPROVE WITH CHANGES; **fix pass done** (findings 1-8); an Opus re-check is due.
4. **P0.5 (C):** built; Opus code review APPROVE WITH CHANGES; **fix pass done** (F1-F10); re-check findings N7-N9 fixed in the final fix pass. Then **P1.1** (the shim proving step) and **P1.2** (the speed baseline, which creates T5).

## Owner readings to confirm (P1.2; defaults taken, nothing is blocked; each is a one-line change in `tests/t5/budgets.json` or `tests/t5/core.mjs`)
1. **Boot time.** PLAN 6.1 has no boot budget; P1.1's shim adds 3.00 frames (+4.42% of Leap's 67.85-frame boot). Default: `boot` is `INFO` in every report, no PASS/OVER. Say if you want a limit (PLAN 6.1 would then need that row).
2. (a) Speed budgets apply **per benchmark**, not as a class average.
3. (b) "<= 0%" for `PRINT` allows a 0.01% noise allowance (24,000 ticks on `print-scroll`; 0.001% would also do).
4. (c) The 6.2 "host time per frame within 10%" is checked on the **total** over the 12 programs, with a `WATCH` line for any single benchmark above +10%.
5. (d) "HW's plain `leap-v2` machine" is read as the oracle's `plainMachine` (`stock-48k`, `scld`, no command ROM).
6. (e) The class budgets (loops, float, strings, arrays, PRINT) apply to **run ticks only**; compile is tracked separately.
7. (f) The compile class is checked on `compile-long` and on the **sum of all 12 compile ticks** (stricter than PLAN; the other 11 are not checked one by one).

## Open items for later parts
- **P2.2 duty (PLAN 6.2 far calls):** the "at most 100 far calls with a bank switch per frame" budget cannot be counted before the gate exists. P2.2's note must name where the gate counts them; T5's `--host` then reads that count (today the column is `n/a`).
- **P1.2 leftovers:** Leap without the shim stops at a message on the full machine for `proc-call` and `proc-fib` (so the "Leap on the full machine" information column is `n/a` for them; cause not traced; the screen shows `RUNTIME ERROR 3` on Leap on the full machine while plain-machine Leap runs fine, and LeapNext passes both: a named question for P2.1/P2.2 so the shim or luck is not hiding a problem). The harness-text clarification "`--all` runs every tier" (TEST_PLAN 2, PLAN 7.1: T5 has its own command) is suggested to the owner, not made.

## Still needs the owner
1. The Pi 400 speed run (P11.1, or earlier once H1 is in place).
2. T6 typed tests at the end of each phase from P4.
3. Rulings on any speed-budget overrun, or on any later need for H2-H4.
4. **Integral float display** (`PRINT 65535` showing `65535`): PLAN rev 1 listed it as "cut for room: add" under
   the wrong id (D11-DISP is a different defect, fixed in Leap). The source shows only an optional rule costing
   10-20 B. The recommendation is to **leave it out**. Please confirm (PLAN 2, 11).

## Part log
(one line per part: `date | part | step | tests | open findings`)
2026-12-10 | P0.1 | built, step 5 tests done; awaiting level-L check by a fresh Sonnet agent | `node tools/pin.mjs`: OK; 3 equalities hold (leap-0 `5d2aa71d`, leap-1 `c52f9669`, commands.bin/ts2068 ROM constants); 2nd run identical apart from date; `--verify` OK (43 hw-core files, 13 leap build files); HW `51796b6` and LP `29356c7` HEAD + status unchanged | deviation: none to behaviour (the `sjasmplus` version is read from stderr, where it prints). Pins: commands.bin `fd3cddd6`, ts2068-0 `6338f94b`, ts2068-1 `e52e861b`. Tree uncommitted at that time
2026-12-10 | P0.2 | built, step 5 tests done; awaiting level-L check by a fresh Sonnet agent | `p0-boot-stock`: PASS (boots=true, two runs identical); `p0-boot-leap`: PASS (IO_READ_KEY `$0437` hit after 831,471 instructions, two runs and `trace(m,64)` identical); `pin.mjs --verify`: OK | deviations: (1) note says Leap row 0 must be non-empty, but Leap's banner `2068 LEAP V2.1.2` is on row 23 and row 0 is empty, so the test checks row 23 (one failure, caused by the note, fixed in the test); (2) extra exports `fullSlots`, `bootsStock`, `instructions` so tests need not import `vendor/hw-core`; (3) `runUntil` checks the PC after each step (at least one instruction), `callRoutine` also clears `halted`; (4) stock test's "identical" compares RAM hash, PC and ticks after 250 frames, because `runFrame` does not go through `stepInstruction`. Tree uncommitted
2026-12-10 | P0.1 + P0.2 | level-L check (fresh Sonnet): PASS WITH FIXES (`docs/parts/P0.1-P0.2_check.md`) | `pin.mjs --verify` OK (43 hw-core, 13 leap build files); one read-only probe | fixes moved to part P0.2b: no-optional-locks git, HEAD guard replaced by a commit-exists check, Leap source tree hash, dateless `content_sha`, Leap saved results copied, `fullMachine` throws without banks, friendly vendor message, `readMapped`, `pressKeys`, `typeKeys` key rule, `leapSyms`, boot-test tidy-ups. Decision: `runFrame` does not feed `trace`/`instructions`; P0.3's fetch ring covers frame runs
2026-12-10 | P0.3 | Opus plan review: APPROVE WITH CHANGES (`docs/parts/P0.3_plan_review.md`) | - | all 10 findings answered in the rewritten note: image lengths (`$35`), recorded `ctx` inputs, hook order and attribution, copy bank in any chunk plus the DMA rule, buffers identified on first sight, copy-loop rule, self-test steps 1-10, dateless pins plus a Node check, per-unit state files
2026-12-10 | P0.4 | Opus plan review: REWORK (limited) (`docs/parts/P0.4_plan_review.md`) | - | all 10 findings answered in the rewritten note: 673/671 cases, T3r loop as `call_routine`, defined equality (rows 0-22, HUNG, BREAK, timing and RND tags), wildcard diffs, cross-check against Leap's saved results, Leap's glyph decoder plus pixel hash, BREAK procedure, exclusions, 200M T3c budget and stops, key-loss rule. **A second Opus plan review is due before building**
2026-12-10 | P0.4 | P0.4 plan review 2 (Opus): approve with changes, applied 2026-12-10; P0.4 may now be built. (`docs/parts/P0.4_plan_review_2.md`) | - | none open
2026-12-10 | P0.2b | built; pass list met (awaiting fresh Sonnet check) | `pin.mjs` x2 with same `PIN_DATE`: PINS.json identical, `content_sha` `7cb7e734…` also identical across dates (2030-01-01 vs 2026-12-10); `--verify` OK (43 hw-core, 13 leap build, source tree, 2 results files); `p0-boot-stock` PASS, `p0-boot-leap` PASS (831,471 instr); probes: missing `vendor/` gives the friendly message, `fullMachine` without banks throws, `typeKeys` delivers each key once with an interrupt pending | none open
2026-12-10 | P0.3 | built; awaiting Opus code review (level F) | `node tests/run.mjs --selftest`: 31 checks PASS, 0 FAIL (steps 1-8 and 10 as specified; step 9 also run, in a synthetic form with no shim); `--all`: 2 units PASS, then a second `--all` SKIP 2 with reasons (`footprint 1411 B in 2 images`, `no machine; 3 files`); `--why` checked. Hook cost measured: Leap boot to `IO_READ_KEY` twice (1.66M instr) 117-121 ms bare, 153 ms with the hooks (about +21 ns an instruction). Over 2,000 T3 units not measured yet | open: P0.2 boot tests now take `ctx` (they must, under the no-`vendor/` lint); see the deviations list in the builder report
2026-12-10 | P0.4 | built; awaiting Opus code review (level F) | `node tools/oracle.mjs`: 953 cases recorded (corpus 671, manual 282; 22 s on 4 jobs), T3r OK 951 / WAIT 2 (`tag.pause_float`, `tag.pause_float0`), T3c compiled 796 / message 157; determinism sample 48/48 identical; cross-check vs Leap's saved results: 953 compared, 1 field mismatch (`manual:app.cerr.ce28` row 23 `LOADED` vs banner, cause package-path), 0 UNEXPLAINED; spot checks ok; `--rebuild` guard works; `node tests/run.mjs --all --jobs 4`: 1910 units, 1909 PASS + 1 FAIL (`t3c:manual:kw.dim.1`: runner reported `child exited (0) without a result`, an exit-before-message race in `tests/lib/units.mjs:138`), rerun of `--all`: that unit PASS, 1909 SKIP | open: P0.3 needs `exit` -> `close` at `tests/lib/units.mjs:138` and `WARN unused` lines for `expected_diffs.json` in `summary.txt` (both in frozen P0.3 files, not changed here)
2026-12-10 | P0.5 | built; awaiting Opus code review (level C) | `node tools/build.mjs`: HOME `5d2aa71d…` and EXROM `c52f9669…` equal Leap's (T0: sizes, headers, CRC PASS; $0055 and shim INFO; cross-bank PASS); `--selftest`: 6 planted faults each fail only their own check, 4 controls pass; `--all`: 2 new units PASS (`t0:build-selftest`, `t2:p0-leapnext-equals-leap`); second `--all` SKIP 4 | open: listing parser and cross-bank rule are design choices for the reviewer
2026-12-10 | P0.2b | level-L check (fresh Sonnet): PASS (`docs/parts/P0.2b_check.md`) | `pin.mjs --verify` OK; probes | none required; the three doc-state lines (P0.1, P0.2, P0.2b) and the `ticks`-before-`screenText` order in `p0-boot-leap` were fixed in the P0.3/P0.5 fix pass
2026-12-10 | P0.3 | Opus code review: APPROVE WITH CHANGES (`docs/parts/P0.3_code_review.md`); fix pass by Sonnet done | `node tests/run.mjs --selftest`: 70 checks PASS, 0 FAIL; `--all --jobs 4`: 1,910 units, 1,910 PASS 0 FAIL (161 s); a second `--all`: 1,910 SKIP in 5.5 s | open: Opus re-check. Not done: the hook check still demands our wrappers exactly (P2.2 needs a ctx way for T4's own `cpuBus` wrapper). Consequence: `ctx.images()` is a whole-file input, so P0.4's T3 units (which pass those bytes on) rerun on any change to the Leap images; fix when T3 runs LeapNext's images (use `ctx.machine(..., { images })`), in P0.4's `tests/lib/t3.mjs`. Details in `docs/parts/P0.3.md` "Deviations as built" and "Fix pass"
2026-12-10 | P0.5 | Opus code review: APPROVE WITH CHANGES (`docs/parts/P0.5_code_review.md`); fix pass by Sonnet done | `node tools/build.mjs`: HOME `5d2aa71d` and EXROM `c52f9669` still equal Leap's; `--selftest`: 42 checks (planted faults assembled by the pinned sjasmplus, all variants of the review) PASS | open: Opus re-check; the far-call cross-bank rule is TBD (no far-call code yet); `$1A45` recorded as a known live door effect in `tools/watched-addresses.json` and the P0.5 note (PLAN.md not edited: owner's say-so). Bank source renamed `src/banks/bank0-dummy.asm`
2026-12-10 | P0.3 + P0.5 fix pass | read-only checks: `~/2068-Leap` HEAD `29356c7` and its pre-existing uncommitted edits, `~/Projects/2068-Hardware-IDE` HEAD `51796b6` clean: before and after the same | tree uncommitted; P0.4's files were not edited (`tests/lib/t3.mjs`, `tools/oracle*.mjs`, `tools/export_corpus.py`, `tests/t3c`, `tests/t3r`, `expected_diffs.json`, `out/baseline`)
2026-12-10 | P0.4 fix pass | Opus code review APPROVE WITH CHANGES (`docs/parts/P0.4_code_review.md`); fix pass by Sonnet done (findings 1-8; details in `docs/parts/P0.4.md` "Fix pass") | `node tools/oracle.mjs --rebuild --schema-change p0.4-review-1`: 953/953 cases, T3r OK 951 / WAIT 2, determinism 48/48, cross-check 953/953 compared, 1 mismatch (`manual:app.cerr.ce28`, package-path), 0 UNEXPLAINED, `err=` 282/282, screenshots 32/32 identical, `mem.compile.1` code/source ok; rebuild diff 5,612 differences all excused by the named schema change (row 23 out of `pixels`/`attrs`/`attrs2`, recorded as `*23`; probe: the old definitions reproduce the old baseline 953/953); `node tests/run.mjs --all --jobs 4`: 1,910 PASS 0 FAIL (166 s); second `--all`: 1,910 SKIP (5.7 s). **Baseline SHA-256: cases.json `d30c22e2…ac28` (`d30c22e28f4842895e79b55ffc9f48523b24e85303624978aef23cbb6774ac28`), t3c.json `f15863b8e8580ebdf8476c428cb77b33058ed89926d34c8b26be28ccd8eb7359`, t3r.json `52f98017931c39e2f9f92d7bbda91bfba617d5fa62bf578fccde2033f572ec13`** (also in `baseline.lock.json`) | open: Opus re-check. Not adopted: `ctx.machine('plain', {images})` in the T3 units (needs a ctx way to give a unit a machine's image key: a P0.3 file); reader-side `meta.ok` refusal (P0.3 file, not needed: a failed run installs nothing). Tree uncommitted; `~/2068-Leap` HEAD `29356c7` + its pre-existing edits and `~/Projects/2068-Hardware-IDE` HEAD `51796b6` clean: unchanged
2026-12-10 | P0.3 + P0.5 final fix pass (Sonnet) | acts on the Opus re-check `docs/parts/P0.3-P0.5_recheck.md`: N1-N10 fixed, none left open except the recorded P2.2 TBD (T4's own `cpuBus` wrapper needs a ctx route; the hook check still demands our wrappers exactly). Tables: `docs/parts/P0.3.md` and `P0.5.md` "Final fix pass" | `node tests/run.mjs --selftest`: 98 checks PASS, 0 FAIL (each new check shown to fail with its fix mutated away); `node tools/build.mjs --selftest`: all planted faults fail their own check only (new: 8 shim, 2 skipped-IF/macro-definition, 1 parser); `--all --jobs 4`: 1,910 PASS 0 FAIL 0 SKIP (166.5 s, the harness changed so all reran); second `--all`: 1,910 SKIP (5.8 s) | open: none from the re-check; an Opus look at the final pass is optional. Tree uncommitted. P0.4 baseline (`cases` d30c22e2, `t3c` f15863b8, `t3r` 52f98017), `tests/lib/t3.mjs`, `tests/t3c`, `tests/t3r`, `tools/oracle*.mjs` untouched. `~/2068-Leap` HEAD `29356c7` + its pre-existing edits and `~/Projects/2068-Hardware-IDE` HEAD `51796b6` clean: unchanged

2026-12-10 | P1.1 | design note written (Sonnet), state draft; Opus plan review (level F) next | none run (note only; shim draft measured in a scratch copy) | shim measures 107 B at `$3EF2-$3F5C` (PLAN said about 40 B; 163 B of 270 B stay free); `p0-leapnext-equals-leap` is replaced by `p1-leapnext-diff-from-leap`; T3 moves to the full machine (edits to `tests/lib/t3.mjs`, new `tools/glyphs.mjs`); open questions for the reviewer in the note. Tree uncommitted
2026-12-10 | P1.1 | plan review answered (12 findings, `docs/parts/P1.1.md` "Plan review answers"), built, step 5 tests done; awaiting Opus code review (level F) | `node tools/build.mjs`: shim `$3EF2-$3F5C` = 107 B, T0 PASS incl. gates `watched`, `shim containment`, new `shim wiring` (`no0055` still INFO); `--selftest` 60 checks PASS (42 + 18 new planted faults/controls); `node tests/run.mjs --selftest`: 120 checks PASS (98 + 22); `--all --jobs 4`: 1,915 PASS 0 FAIL 0 SKIP (182.0 s; 953 T3c + 953 T3r on the full machine with LeapNext's images, 6 new T2 units, `p0-leapnext-equals-leap` retired); second `--all`: 1,915 SKIP (6.3 s). Invariant in 1,909 unit logs with 1,912 machine lines (slot 0 = 63 in 1,910 of them, 15 and 223 once each): slot 0 = copy bank, `$19` bit 0, all door counters 0, `fetch55` = 0 in all of them. `pin.mjs --verify` OK; `~/2068-Leap` HEAD `29356c7` (status md5 `40de4293`) and `~/Projects/2068-Hardware-IDE` HEAD `51796b6` clean: unchanged | open: Opus code review. Deviations and figures in the note's "As built". PLAN.md not edited; the PLAN 1.3 changes (protect first, `$18` = 0 halts, `$27` = 0 on exit, 107 B, `commands.seen.errors` wording) are listed under "Changes to PLAN" for a later owner-approved edit. Only oracle-side file changed: `tests/lib/t3.mjs` (`makeEnv` optional `glyphFile`, `unitRun`; 8 insertions, 4 deletions); baseline, `tools/oracle*.mjs`, `tests/t3c`, `tests/t3r` untouched. Tree uncommitted

2026-12-10 | P1.2 | level-L code check (fresh Sonnet) PASS WITH FIXES (`docs/parts/P1.2_code_check.md`, all low); fixes done: stale 2.94 -> 3.00 in the note, `RUNTIME ERROR 3` question recorded in Open items, selftest uses the real `findExact` plus a limit-equality case (mutation `<=` to `<` shown to fail it) | `tests/speed.mjs --selftest` 11 PASS; `run.mjs --all` 1,915 SKIP; harnessHash unchanged `8d9f2db4`; speed.lock.json/SPEED.md/leap.json/ln.json hashes unchanged by the selftest; both existing projects unchanged | open: none. Committed on owner say-so

## Fable use log
Allowed only once the runbook has started, and only after a written Opus "cannot reasonably fix" verdict for that
specific problem (RUNBOOK section 3).

| Date | Part | Problem | Opus verdict file | Outcome |
|---|---|---|---|---|
| | | | | |
2026-12-10 | P1.1 | Opus code review (level F) APPROVE WITH CHANGES, fix pass done (Sonnet) | `node tests/run.mjs --all --jobs 4`: first `--all` reran the whole suite (the harness file `tests/lib/footprint.mjs` changed; over 180 s) = 1,914 PASS, 1 FAIL (`p1-shim-reset`, the unit lint, see below); after the revert a second `--all` reran only `p1-shim-reset` = PASS (1 PASS, 1,914 SKIP, 0 FAIL); a third `--all`: 1,915 SKIP (6.3 s). `pin.mjs --verify` OK; `~/2068-Leap` HEAD `29356c7` (status md5 `40de4293`) and `~/Projects/2068-Hardware-IDE` HEAD `51796b6` clean: unchanged | finding 1: `p1-shim-boot` now calls `readMapped` after the `IO_READ_KEY` run, boot count is the real 841,076 (the 848,135 was the test's own 196,608 ticks); finding 2: `R` 53 against the oracle's 48 and `FRAMES` 62 equal (note lines 19, 244, 318); finding 3: 1,909 logs with 1,912 machine lines, slot 0 = 63 in 1,910, 15 and 223 once each; finding 4: the map-first variant fails only `p1-shim-boot` at step 8,260, recorded under deviation 7 (P2.2 T4 is the second guard); finding 5: `invariantProblems` logs once per machine (done); real copy bank in `p1-shim-reset`: **not done** (the unit lint forbids `.added.memory`, and the invariant already checks slot 0 = `min(bankCount,224)-1` at the end of that unit), unit kept at 63; the first try failed that lint once and was reverted, then passed. Tree uncommitted | none for the owner. T3 not rerun (no change to it). Not tried on a Pi 400
2026-12-10 | P1.2 | design note plan-reviewed (fresh Sonnet, PASS WITH FIXES, `docs/parts/P1.2_note_check.md`, 10 findings all answered in the note), built, step 5 tests done; awaiting level-L code check by a fresh Sonnet agent | `node tests/speed.mjs --baseline`: 13 Leap units, `speed.lock.json` + `out/speed/leap.json`; `--part P1.2`: 13 LN units, **LN = Leap tick for tick on all 12 programs** (delta +0.00%), boot +1,408,512 ticks = +3.00 frames (+4.42%, INFO); second `--part P1.2`: 26 SKIP, `summary.txt` and `docs/SPEED.md` byte-identical; `--selftest`: 11 PASS 0 FAIL (planted faults and controls); `--host --runs 5`: LN/Leap 1.030 host ms per frame, run-phase remaps 0, ticks equal on three machines, second call SKIP; `node tests/run.mjs --all --jobs 4`: pass=0 fail=0 skip=1,915 (no harness file touched: `harnessHash` before = after `8d9f2db4`). `pin.mjs --verify` OK; `~/2068-Leap` HEAD `29356c7` (status md5 `40de4293`) and `~/Projects/2068-Hardware-IDE` HEAD `51796b6` clean: unchanged | deviation: the note's alignment left interrupts off during the run (found by the `FRAMES` cross-check); fixed (the interrupt routine is finished before the start), figures re-measured; see note "As built". Owner readings (a)-(f) and the boot question are listed above; not tried on a Pi 400. Tree uncommitted
