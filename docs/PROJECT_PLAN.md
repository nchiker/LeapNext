# LeapNext: project plan (2026-12-10)

Where things are:
- the state of the work: `docs/STATUS.md`;
- how a session runs: `docs/RUNBOOK.md`;
- tests: `docs/TEST_PLAN.md`;
- the architecture, part list and budgets: `docs/PLAN.md` (**PLAN.md rev 1**, owner-approved 2026-12-10).

This file points into PLAN and does not copy it. Ids follow PLAN 0.1. In particular, H1-H4 are Hardware-IDE changes
only; review findings are Rev1-xx.

**Paths:** HW = `~/Projects/2068-Hardware-IDE`, LP = `~/2068-Leap`.

## 1. Goal
A new Leap V2 BASIC ROM, **LeapNext**, for the Hardware-IDE "full machine": SCLD 2, banked ROM and RAM, SD card
storage as `c:`, packages built in, no tape, no ULAplus. It uses the added memory natively and lifts the limits that
exist only because of memory.

## 2. Scope and non-goals
| In scope | Where |
|---|---|
| Leap VM, compiler, editor and calculator re-homed into slot 0 plus command ROM banks | PLAN 1.2-1.6 |
| Slot-0 RAM copy shim that makes the stock doors inert | PLAN 1.3 |
| Chip text and graphics, modes 1-6, palette, sprites, pictures | PLAN 3.1-3.2, P3, P7 |
| Files on `c:`/`m:`/`w:`/`n:`, handles, `.BAS` text programs | PLAN 4, P2, P8, P9 |
| Native arrays, strings up to 255, data space, banked source and code | PLAN 1.5, P5, P6 |
| Added words (`INSTR`, `ELSEIF`, `ASN ACS ATN EXP LN`, and P12's `REPEAT`, `SELECT ON`, `WHEN ERROR`, `PLAY`, multi-parameter `PROC`, `INPUT "prompt"`) | PLAN 2, P5, P6, P12 |
| Tests with a pinned core and a byte-footprint skip rule | PLAN 7, `TEST_PLAN.md` |
| H1: LeapNext as a ROM choice in the HW lab and Pi page (approved) | PLAN 8, part H1 |

| Non-goals | Where |
|---|---|
| Any change to LP, or any HW change other than H1 | PLAN 8 |
| Reading Leap V2 tapes; stock-screen code; printer `LPRINT`/`LLIST`; the package ABI | PLAN 3.1, 4 |
| New hardware: LeapNext adds none and must stay FPGA-neutral | PLAN 1.3, 10 item 6 |
| Deliberately dropped stock words and Leap's own design choices (line numbers, `LET`, `GOSUB`, `READ/DATA`, `MERGE`, `DRAW`, `SCREEN$`...) | PLAN 2 |
| A fallback for machines without the needed hardware (there is a refusal screen only) | PLAN 1.9 |

## 3. Owner decisions (all 2026-12-10; PLAN 0.2 has the full list, OD1-OD18)
| # | Decision | PLAN |
|---|---|---|
| OD1-OD16 | the brief and its updates: native memory, functions, no re-added dropped words, packages built in, HW rules, streamlined tests, lifted memory limits, `*`/`@` features adopted, tape dropped (`c:` only), SCLD 2 only with no fallback, no ULAplus, free layout | 0.2 |
| OD5 | `COPY`, `DELETE`, `OPEN` and `CLOSE` are reused with new meanings (a deliberate exception; `OPEN` is a function) | 2 |
| OD6 | items cut only for ROM room are added (`INSTR`, `ELSEIF`, `ASN`/`ACS`/`ATN`, ...). String ordering, the 9 glyphs, bare `NEXT` and the big-float display fix (D11-DISP) are already in Leap and need nothing. **Correction (2026-12-10):** the integral float display (`65535` without decimals) was listed as "cut for room" under the wrong id; it is an optional rule, so the owner is asked to confirm leaving it out (section 6) | 2 |
| OD10 | Sonnet builds; Haiku does routine work; Opus reviews each part's plan and code (levels F/C/L in PLAN 5.0). Above Opus needs the owner, **except Fable** after the runbook has started, for one problem Opus has called "cannot reasonably fix" in writing (each use recorded in `STATUS.md`) | 5.0 |
| OD17 | **H1 APPROVED** (do it after P3, P11 at the latest). **Breaks accepted:** B1-B3, old cell-sprite and hi-colour `MODE 1` programs, and words that become reserved. **P12 scope approved** as listed in PLAN 5.1. **`INPUT "prompt"; v`** (one variable): recommended and approved. **The 20 corpus `post` memory-safety checks** become T2 units (P4.2: `crash.*`, which check that the program store is kept; P5.2: `mem.oob_*`, `dim.big.*`; P5.3: `mem.float_store`; P5.4: `mem.strarr_*`, `dim.bigstr.*`), not dropped | 0.2, 1.7, 2, 5.1, 7.2, 8 |
| OD18 | **H2, H3 and H4 NOT approved** (optional, not needed now) | 8 |
| OD21 | **Results of existing programs may change; limits without a technical reason go** (2026-12-16). The items and their steps are in PLAN 0.2 | 2, 5.3 |

## 4. Parts (status table)
- Source: PLAN 5.1 (goals, budgets, tests) and 5.2 (P0 steps). Design notes: `docs/parts/Pn.m.md`; P0.1, P0.2, P0.2b,
  P0.3, P0.4 and P0.5 are written. Review files: `docs/parts/P0.1-P0.2_check.md`, `P0.3_plan_review.md`,
  `P0.4_plan_review.md`.
- **Order:** P0.1 to P6.4 ran one part at a time, in table order. **From P6.2b on, the order is the 13 steps of PLAN 5.3
  (OD20, 2026-12-16)**; the State column gives each part's step. The "Depends on" column is the old order.
- **"Lvl"** is the review level (PLAN 5.0):
  - F = Opus plan review and Opus code review;
  - C = Opus code review only;
  - L = a light check by a fresh Sonnet agent.
- **Review columns:** `-` = not yet; later `ok`, `fix` or `n/a`.
- **States:** P0 is closed (every part built, reviewed, fixes made; see `STATUS.md`); P1.1 is done (built, tested, Opus code review APPROVE WITH CHANGES, fix pass done); P1.2 is done (level-L check PASS WITH FIXES, fixed; committed); P2.1 is done (census, design note, Opus plan review APPROVE WITH CHANGES, build, tests, Opus code review APPROVE WITH CHANGES, fix pass; committed `62769de`); P2.2 is done (note, Opus plan review APPROVE WITH CHANGES, build, `--all`, Opus code review APPROVE WITH CHANGES, fix pass; uncommitted until the coordinator commits); P2.3 is done (note, Opus plan review APPROVE WITH CHANGES, build, `--all`, Opus code review APPROVE WITH CHANGES, fix pass; uncommitted until the coordinator commits); P2.4 is done (note, Opus plan review APPROVE WITH CHANGES, build, `--all`, Opus code review APPROVE WITH CHANGES, fix pass, `--all` pass=1954 fail=0; uncommitted until the coordinator commits); P2.5 is done (level-C note check PASS WITH FIXES, fixed; build; Opus code review APPROVE WITH CHANGES; fix pass: real stock interop both ways, `$F228-$FEFF` refusal, `--all` pass=1968 fail=0; uncommitted until the coordinator commits); P2.6 is done; P3.1 is done (note, Opus plan review APPROVE WITH CHANGES, build, `--all`, Opus code review APPROVE WITH CHANGES, fix pass, `--all` pass=1996 fail=0, T5 13/13; uncommitted until the coordinator commits); P3.2 is done (note, Opus plan review APPROVE WITH CHANGES, build, `--all`, Opus code review APPROVE WITH CHANGES, fix pass, `--all` pass=2 fail=0 skip=2054 after the first full run; T5 left to P3.7; uncommitted until the coordinator commits); P3.3 is done (note, Opus plan review APPROVE WITH CHANGES, build, `--all`, Opus code review APPROVE WITH CHANGES, fix pass; T5 left to P3.7; uncommitted until the coordinator commits); P3.4 is done (note, Opus plan review APPROVE WITH CHANGES, build, `--all`, Opus code review APPROVE WITH CHANGES, fix pass, `--all` pass=50 fail=0 skip=2029 after the fix; T5 and the graphics far-call question left to P3.7; uncommitted until the coordinator commits); P3.5 is done (note, Opus plan review APPROVE WITH CHANGES, build, `--all`, Opus code review APPROVE WITH CHANGES, fix pass, `--all` pass=2086 fail=0 skip=0 after the fix; T5 left to P3.7; one owner decision open: FILL write-back BREAK latency; uncommitted until the coordinator commits); P3.6 is done (note, Opus plan review APPROVE WITH CHANGES, build, `--all`, Opus code review APPROVE WITH CHANGES, fix pass, `--all` pass=2087 fail=0 skip=0; T5 left to P3.7; M1 decided: string temporaries capped at 4; committed `545c77f`); P3.7 is done (level L: note checked by a fresh Sonnet, built, T5 13/13 PASS, code check by a fresh Sonnet PASS WITH FIXES, fixed; selftest 15 PASS; the real loop-class margin is about 2 points, see `docs/parts/P3.7.md`; committed `ed11476`), so **phase P3 is done**; the rest are **not started**. H1 is built (HW commits `3c48019` and `a91a811`, local, not pushed; awaiting the owner's Pi 400 run). Next: P4.1.

| Id | Name | Lvl | Depends on | Budget (ROM / RAM) | Plan rev | Code rev | State |
|---|---|---|---|---|---|---|---|
| P0.1 | Pins | L | - | none | ok | fix (P0.2b) | done |
| P0.2 | Machine and I/O | L | P0.1 | none | ok | fix (P0.2b) | done |
| P0.2b | Fixes from the P0 checks | L | P0.2 | none | - | ok | done |
| P0.3 | Runner | F | P0.2b | none | fix (note rewritten) | fix (done; re-check due) | done |
| P0.4 | Oracle | F | P0.3 | none | ok | fix (done) | done |
| P0.5 | Build and T0 | C | P0.1, P0.3 | none | n/a | fix (done; re-check due) | done |
| P1.1 | Shim (proving step) | F | P0.4, P0.5 | about 40 B of 270 B free (measured: 107 B, 163 B left) | ok | fix (done) | done |
| P1.2 | Speed baseline (creates T5) | L | P1.1 | none | ok | ok (check: PASS WITH FIXES, fixed) | done |
| P2.1 | Room | F | P1.2 | frees about 0.7K + 0.4K + more (measured: HOME +1,737 B, EXROM +2,370 B; 4,304 B free in both images) | fix (done) | fix (done) | done |
| P2.2 | Gate | F | P2.1 | 70 B slot 0 (measured 87 B + 8 B shim) | fix (done) | fix (done) | done |
| P2.3 | Registry (owns names and opcodes) | F | P2.2 | 1.2K bank 2 (measured 1,104 B) | fix (done) | fix (done) | done |
| P2.4 | Storage driver | F | P2.3 | 1.2K bank 6 (measured 993 B) | fix (done) | fix (done) | done |
| P2.5 | Files (`.BAS`, `CODE`) | C | P2.4 | 0.8K bank 6 (measured 1,286 B, EXROM +216 B; PLAN edit collected) | ok (level C check: PASS WITH FIXES, fixed) | fix (done) | done |
| P2.6 | Speed check | L | P2.5 | none | - | ok (check: PASS WITH FIXES, fixed) | done |
| P3.1 | Text driver | F | P2.6 | 1K bank 4, 0.3K slot 0 (measured: bank 4 811 B, slot 0 0.68K = 657 B room 2 + 18 B `CHIP_ERR_RESET` + 3 B) | fix (done) | fix (done) | done |
| P3.2 | Editor on the chip | F | P3.1 | 0.5K (measured: slot 0 283 B = `ln_keys.asm` in room 3, `$0EDB-$0FF5`, 29 B left; slot 0 with P3.1 961 B) | fix (done) | fix (done) | done |
| P3.3 | Modes | F | P3.2 | 0.6K bank 5 (measured: bank 5 331 B, bank 4 +598 B, slot 0 +0 B) | fix (done) | fix (done) | done |
| P3.4 | Pixels | F | P3.3 | 0.4K (measured: slot 0 net -336 B, bank 4 1,335 B, chunk 1 -10 B; over the estimate) | fix (done) | fix (done) | done |
| P3.5 | Built-in graphics | F | P3.4 | 3K bank 5 (measured: bank 5 +4.5K to `$333A`, accepted by the owner O4; slot 0 +15 B) | fix (done) | fix (done) | done |
| P3.6 | Stock screen out | F | P3.5 | frees about 0.5K (measured 439 B, 57 B in slot 0) | fix (done) | fix (done) | done |
| P3.7 | Speed check | L | P3.6 | none | check (done) | check (done) | done |
| H1 | Lab ROM choice (in HW, **approved**) | F (HW process) | P3.7 | HW: one ROM choice, 3 files | - | - | built, awaiting owner's Pi 400 run |
| P4.1 | Re-home census | F | H1 | none | - | - | built, Opus code review answered (fix pass done) |
| P4.2 | Fixed RAM (Part A only) | F | P4.1 | slot 7 | - | - | done (build `b4af1a7a6904`); Part B moved to P4.4b by the owner ruling of 2026-12-12 |
| P4.3 | Windows | F | P4.2 | about 0.13K slot 0 | - | - | code-reviewed (Opus APPROVE WITH CHANGES), fix pass done (id e4ef5f60fa04), not committed |
| P4.4 | Code into banks | F | P4.3 | 0.3K RST rewrite | - | - | P4.4-1 committed `a51092c`; P4.4-2 (steps 4-5) built `e579239e6b13`, Opus code review answered, tests and speed pass, commit pending |
| P4.4b | Run-time region and paged operand stack (Part B of P4.2) | F | P4.4 | slots 5-6, 1K | - | - | built 2026-12-13, build `2ccf954f89fd`, committed and merged; code review APPROVE WITH CHANGES; speed 13/13 within 0.1 |
| P4.5 | Address view and 512K refusal screen | F | P4.4b | 0.2K | - | - | built 2026-12-13, build `5bba6f62fd90`, committed and merged; code review APPROVE WITH CHANGES; speed 13/13 within 0.1; 48K halts with no text and `$4000-$5AFF` zeroed at cold start (owner 2026-12-13) |
| P4.6 | Speed check (then the first T6) | L | P4.5 | none | - | - | closed 2026-12-13: 13/13, +0 ticks against P4.5 (build `5bba6f62fd90`); ref-p45/p46 recorded |
| P4.7 | 64-column editor (owner, 2026-12-12) | F | P4.6 | note | - | - | P4.7a, P4.7b built and reviewed; P4.7c (display: status row kept, scroll by copy, `COL`, colours, `LIST` page end) built 2026-12-14, build `96996ff36e24`, Opus code review APPROVE WITH CHANGES, fixes tested; P4.7d (Shift+EDIT undo of a line delete, Shift+F1 go to definition) built 2026-12-14, build `f1eb853f9515`, reviewed; auto-indent not built (owner decision) |
| P4.8 | Run-time error cursor | F | P4.7 | - | - | - | built and reviewed 2026-12-14, build `50a5866b9646`: after a run-time error the cursor goes to the failing line |
| P4.9 | Faster drawing in modes 1-2 (`LINE`, `FRAME`, `BLOCK`, `INVERT`) | C | P4.7 | bank 4 405 B, bank 5 103 B (prototype) | - | - | built and reviewed 2026-12-14: `LINE`, `FRAME`, `BLOCK`, `INVERT` faster in modes 1-2, same output (differential and suite) |
| P4.10 | Compile error: jump at once, show `LINE n` (usability, owner 2026-12-14) | C | P4.9 | - | - | - | built and reviewed 2026-12-14, build `1c3e2d45a0d9`, committed `08fe79f` |
| P4.11 | `LINE n` on run-time errors (usability) | C | P4.10 | - | - | - | built and reviewed 2026-12-14, build `49bba4a186ac` |
| P4.12 | Auto-indent (usability; was P4.7d's K) | C | P4.11 | - | - | - | built and reviewed 2026-12-14, build `49bba4a186ac` |
| P5.1 | Allocator | F | P4.5 | bank 0 about 0.4K, slot 0 about 20 B | ok | - | built; code review APPROVE WITH CHANGES; low findings fixed (not committed) |
| P5.2 | Arrays | F | P5.1 | bank 0 6,947 B free after, chunk 1 net -8 B | ok | ok | done; committed; not tried on a Pi 400 |
| P5.3 | Elements and Array Store | F | P5.2 | about 2.1K (HOME 189, bank 0 1,137, bank 6 820; owner to accept) | ok | ok | done 2026-12-15, build `a6114b78d84e`; Opus code review answered; committed; not tried on a Pi 400 |
| P5.3b | HOME room (size review H1-H3: shim to `$3FFF`, formatter and chime to bank 0) | L | P5.3 | +461 B HOME | ok | ok | done 2026-12-15, build `3913fa3426f5`; committed; not tried on a Pi 400 |
| P5.4 | Strings, `INSTR` | F | P5.3 | bank 0 3,233 B; HOME 339 B of 400 | ok | ok | done 2026-12-15, build `c4b0f4739bb9`; Opus plan and code reviews answered; committed; not tried on a Pi 400 |
| P5.5 | Numbers | F | P5.4 | 1.4K bank 1 (owner D1; 1,369 B built) | build `f49b69681e3f` | 2,192 pass, 0 fail | **done 2026-12-15**: Opus code review applied (exhaustive accuracy proof of the hot binades: worst `ASN` 9.536e-10, `LN` 9.199e-10, limit 1e-9); `docs/parts/P5.5.md` 17 |
| P5.6 | Speed check | L | P5.5 | none | build `f49b69681e3f` | speed 13/13 PASS | **done 2026-12-15**: all rows inside PLAN 6.1 P5-P6 limits; `docs/parts/P5.6.md`. Phase 5 end: Pi 400 checks 7 of 7 passed and the owner's typed test (T6) done on `f49b69681e3f` (2026-12-15); phase 6 runbook `docs/RUNBOOK_P6.md` |
| P6.0 | Window spike | L | P5.6 | none | no ROM change | GO (conditional: lever 2 fall-back planned in P6.2) | **done 2026-12-15**: `docs/parts/P6.0.md`, check `P6.0.review.md` PASS WITH FIXES (applied) |
| P6.1 | Source blocks | F | P6.0 | 1K bank 4 (the store 1,349 B in bank 2 by ruling; bank 4 964 B FF run left; HOME net -216 B) | HOME `4fe811ca288a` | 2,190 pass, 0 fail, 15 skip; speed 13/13 | **done 2026-12-15**: `docs/parts/P6.1.md` "As built"; Opus plan and code reviews, bank-2 and cursor rulings applied; compile rows -7.05 / -8.68 points (explained); not tried on a Pi 400 |
| P6.2 | Compile space (stage A) | F | P6.1, P6.0 go | 1.5K banks 2-3 (+620 B built; HOME net -4 B; bank 0 about +92 B) | HOME `c8acd3d5fd5b` | 2,203 pass, 0 fail, 16 skip; T3c 953/953; speed 13/13 (compile +0.108 / +0.167 points vs `ref-p61`, share 0.35) | **done 2026-12-16** (committed, pushed; reference `ref-p62`): Fable ruling lever (F1 + L1 + L2); Opus code review APPROVE WITH CHANGES (H1, CR-2, M1, L1-L7 applied); `docs/parts/P6.2.md` "As built" |
| P6.3 | Code banks | F | P6.2 | HOME +233 of 260, bank 3 +419, bank 0 +88, slot 7 +6, slot 0 none | HOME `ee0fc3e57312` | 2,227 pass, 0 fail; speed: compile-long +0.422 / compile-sum +0.469 vs `ref-p62` (share 0.40, allowed by F-5) | **done 2026-12-16** (reference `ref-p63`): Opus plan review, straddle ruling, code review (fixes applied); block-IF nesting 212 -> 159 (class N); `docs/parts/P6.3.md` "As fixed"; next P6.4 |
| P6.4 | Spill | F | P6.3 | HOME +64 of 120, bank 0 +338 of 360 | HOME `ae4b48366c62` | 2,236 units 0 fail; speed 13/13, compile rows tick-identical, run +216 ticks | **done 2026-12-16** (`3d07205`, ref `5590fe6` `ref-p64`): `docs/parts/P6.4.md`, plan review, code review APPROVE WITH FIXES applied (tests/docs only); class V; spill 587,500 T, runaway 12.7 s; **M-3 (spill entries to a top-down block at `$3FF7`) is the first step of the next bank-0 part** |
| P6.2b | WIDE ids (4,032/4,095 capacity; ce1, ce39) | F | P6.4 | HOME cap 120 B | - | - | **in progress (step 1)**: stage 0 committed `3708aab`, stage A being built; split out of P6.2 by Opus (`P6.2_plan_review.md`); needs its own note and plan review; order: after P6.4, before P6.5; **`tools/prof-compile.mjs` and one retro profile of P6.3 come first** (Fable review item 3; tool done and retro profile in `docs/parts/P6.3.md`, 2026-12-16) |
| P6.5 | `ELSEIF` | C | P6.4 | 0.2K bank 2 | - | - | not started (step 2); requirements (Fable review, followed): **at least 212 IF levels** (thread the open IF slots through the 3-byte placeholders, one head cell), `ELSEIF` arms in a loop (500-arm chain), class N ends here, one unit pinning all three nesting maxima; M-3 first if bank 0 changes |
| P6.6 | Session file, warm start | F | P6.5 | 1K | - | - | **11a warm start closed 2026-12-23** (`65f2fcf`..`ee6bb7b`, `parts/P6.6.md` section 12); **11b session file closed 2026-12-24** (`0306b73`..`6a1f950`, sections 13-14); requirements: boot at most 90 frames (owner, 2026-12-16); **done in step 2, not here:** `LOAD` fix at `FP_RESET` in bank 6 (code chain, compile banks, run data banks; about 12 B; one T2 unit); M-3 at the latest |
| P6.7 | Speed check | L | P6.6 | none | - | - | dropped as a separate part (OD20): every step runs T5 |
| P7.1 | Pictures | F | P6.7 | 0.4K bank 5 (as built: bank 5 330 B, HOME 225, bank 4 60, bank 3 11) | ok | - | **done 2026-12-17** (step 3; code review `P7.1_code_review.md`, fixes `8f81468`, faster FLIP wait `1b3bfcc`); `docs/parts/P7.1.md` |
| P7.2 | Sprites | F | P7.1 | 0.8K (as built: bank 5 458 B, HOME 82, bank 3 45, bank 4 4) | ok | - | **done 2026-12-17** (step 3, `ref-p72`, build `d8e4d1f4c1a0`); `docs/parts/P7.1.md` |
| P7.3 | Speed check | L | P7.2 | none | - | - | dropped as a separate part (OD20): every step runs T5 |
| P8.1 | File words | F | P7.3 | 0.8K bank 6 (as built: bank 6 586 B, HOME 280, bank 3 67) | ok | - | **done 2026-12-18** (step 4; code review `P8.1_code_review.md`, fixes in the step-4 fix commit); FILES, DELETE, COPY a$ TO b$, RAMDISK; `docs/parts/P8.1.md` |
| P8.2 | Picture files | F | P8.1 | 0.6K | ok | - | **done 2026-12-18** (step 4): bank 6 +1,064 B (module 1,058 B), bank 3 +55, HOME +139; code review fixes (M2 `t2:p82-hw-file`) |
| P8.3 | Handles | F | P8.2 | 0.8K | ok | - | **done 2026-12-18** (step 4): bank 6 -515 B free (module 381 B), HOME -210, bank 3 -17; T5 13/13; code review fixes H1, M1 (bank 6 free 2,837 B) |
| P8.4 | Speed check | L | P8.3 | none | - | - | dropped as a separate part (OD20): every step runs T5 |
| P9.1 | Web | C | P8.4 | 0.6K | - | - | done, `7c6ada4` (step 5) |
| P9.2 | Link | C | P9.1 | 0.9K | - | - | done, `f83e720` (step 5) |
| P9.3 | Speed check | L | P9.2 | none | - | - | dropped as a separate part (OD20): every step runs T5 |
| P10.1 | Sound | F | P9.3 | 0.3K bank 7 | - | - | done (step 6, bank 5: B5_E_HW, VM-exit hook, `SOUND chip,r,v`), `eb8b532`, fixes `0786a6b` |
| P10.2 | Speed words | F | P10.1 | 0.3K | - | - | done (step 6: `SPEED n`, `SPEED()`, `MAXSPEED()`, `CBEEP`), `5080d0f`, fixes `0786a6b` |
| P10.3 | Keys, `REG`, `MEMCOPY` | F | P10.2 | 0.5K | - | - | done (step 6: `KEY()`, `REG`, `MEMCOPY`), `60c47ce`, fixes `0786a6b`, T5 13/13, `ref-p103` |
| P10.4 | Speed check | L | P10.3 | none | - | - | dropped as a separate part (OD20): every step runs T5 |
| P11.1 | Final speed check, Pi 400 run | L | P10.4 | none | - | - | not started (step 13) |
| P11.2 | Release (first) | L | P11.1 | - | - | - | not started (step 13) |
| P12.1 | `REPEAT`, named `EXIT` | C | P11.2 | 0.2-0.5K | - | - | done (step 7), `4c4f421`, fixes `645be75` |
| P12.2 | `SELECT ON` | C | P12.1 | 0.2-0.5K | - | - | done (step 7), `a796ffe`, fixes `645be75`, `ref-p122` |
| P12.3 | `WHEN ERROR` | F | P12.2 | 0.2-0.5K | - | - | done (step 8), `6774544`..`d225b38`, fixes `01c9f97`, `ref-p123`; 1,011 B before fixes (accepted) |
| P12.4 | `PLAY` | F | P12.3 | 0.2-0.5K | - | - | done (step 10), `3898ac0`..`792340b`, test fixes `86a5a88`, build `8d3694378e2e`; bank 1 free 5,423, HOME 704, `N_CAP` 10,043; `ref-p124`; not pushed |
| P12.5a | several numeric parameters and locals of `PROC`/`DEF FN` | F | P12.3 | 0.3K | - | - | done (step 9a), `74c6e9f`..`8937a0e`, review fixes `153c09e`; bank 3 288 B; `N_CAP` 10,584; `ref-p125` |
| P12.5b | strings by value, arrays by reference, locals of both, `FN f$` results if room | F | P12.5a | 0.25-0.42K | ok | ok (APPROVE, fix pass done) | done (step 9b), `79d1421`..`54aa2bd`, expectations `1cf63fd`; free: bank 3 285 B, bank 0 1,590 B; pushed, `ref-p125b` |
| P12.9 | Function colour in the editor, `SOUND` stop rules | C | P12.4 | small | ok | ok (M1 fixed) | done (short step), `256d408`..`8b494dd`, build `529648463a2b`; HOME 704, bank 0 1,590, bank 4 723, bank 5 1,467; `ref-p129`; not pushed |
| P12.6 | `INPUT "prompt"; v` | - | - | none | - | - | **nothing to build**: already in Leap and kept (found 2026-12-16; `corpus:input.prompt`) |
| P12.7 | User windows (option, if room) | C | P12.5 | 0.5K | - | - | built on branch `windows`, not reviewed or merged (step 12) |
| P12.8 | Speed check and T6 | L | P12.7 | none | - | - | not started (step 13) |

Notes:
- **"Depends on"** is the single sequential order of PLAN 5.0. Two rules are explicit: P6.2 needs P6.0's "go", and
  P2.3 allocates every name and opcode for P2-P12.
- **Speed budgets** are in PLAN 6.1. Its columns apply as follows: P2-P4 to P2.6, P3.7 and P4.6; P5-P6 to P5.6 and
  steps 1 and 2; Final to steps 3 to 13. A step over its PLAN 6.1 limit stops for a fix or an owner ruling. Per-part shares
  are reported, not enforced (OD20).
- **Recursion:** never below 739 (PLAN 1.4).

## 5. Changes to the existing projects (PLAN 8)
| # | Project | Change | State |
|---|---|---|---|
| H1 | HW | LeapNext as a dev ROM choice (`SLOTS.rom`/`ROM_LABELS`, 3 files in `roms/`, a "needs" rule, the Leap keyboard profile, no video ROM) | **APPROVED 2026-12-10.** Done as part H1 after P3.7, under HW's `CLAUDE.md` rules. Refreshing the 3 ROM files at later phase ends is part of H1 |
| H2 | HW | doors act only when the stock HOME is fitted | **not approved** (not needed) |
| H3 | HW docs | FPGA command-ROM budget above 64K | **not approved**. LeapNext stays within 8 banks |
| H4 | HW docs | fix "Leap V2: slot 5 safe" (`HARDWARE_CONTROL.md:129`) | **not approved**. LeapNext does not rely on it |
| SIM1-SIM6 | HW | survey 03's simulator changes | not needed |
| LP1 | LP | none; build from `git archive 29356c7` | none |

## 6. Still needs the owner (PLAN 11)
- [ ] The Pi 400 speed run, at P11.1 or earlier once H1 is in place.
- [ ] T6 typed tests at the end of each phase from P4.
- [ ] Rulings on any speed-budget overrun, or on any later need for H2-H4.
- [x] Whole-number display: the owner chose to add it (2026-12-16); built in step 2 (PLAN 2, 5.3).

## 7. Not verified (PLAN 10)
- host remap cost on a Pi 400;
- the slot-0 and bank budgets (estimates until P2 and P4.4);
- T3r coverage (reviewed in P0.4);
- that Leap's saved results came from exactly the release images (P0.4's cross-check measures it);
- chip text speed for a 64x48 redraw;
- how stable HW's picture file format is (P8.2 pins it);
- FPGA timing;
- the 49 ms shim copy at boot;
- that `make build` of the clean `29356c7` tree reproduces the release images (P0.1).
