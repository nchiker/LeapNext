# LeapNext test plan

Source: PLAN.md rev 1, section 7 (and 1.3, 1.8, 6). Exact P0 commands and pass criteria are in `docs/parts/P0.n.md`.
Nothing here exists yet; P0 builds the harness.

## 1. Principles
- **Only the impacted tests, run once.** A unit is skipped when none of the ROM bytes it read or ran changed (section
  4).
- The machine is deterministic: zeroed RAM, a pinned core, a memory disk and pretend hosts (PLAN 7.3).
- After a run, an agent reads **only** `out/tests/summary.txt`.
- Never rerun unchanged code (section 6), and never rerun a passing test "to be sure".
- HW's own later commits never rerun LeapNext tests, because the core is a pinned copy.

## 2. Tiers and commands (PLAN 7.1)
Names: **T3c** = compile parity, **T3r** = run parity. Plain "parity" is not used.

| Tier | What | Command | Created in |
|---|---|---|---|
| T0 | build checks (R9): sizes, headers, CRC; no instruction at `$0055` (a gate from P2.1; the KTAB pairing byte is data there); no watched address run before the shim (from P1.1); no cross-bank `CALL`/`JP` (from P2.2); the `r3` check (only slot-0 code writes `$32`; allowance table in `tools/t0.mjs`) and the `crossbank` site forms (FARCALL sites found by value over HOME, EXROM and bank listings; `RST` banned in bank listings); removed names (`removed`, from P2.1, section 9). Always runs with the build | `node tools/build.mjs` (`--selftest` for the planted faults) | P0.5 |
| T1 | routine tests: one routine called with registers and memory set | `node tests/run.mjs --tier t1` | runner P0.3; the first T1 test comes with P2.2 |
| T2 | ROM behaviour: boot, type, run, screen, files, registers. From P1.1, every unit that runs LeapNext's images on a full machine with added RAM ends with the **invariant check** (slot 0 is the RAM copy and protected; `startups`, `vectors`, command door entries and errors 0; no command bank left over slot 1; the `$0055` fetch count logged, and 0 from P2.1 (owner ruling 2026-12-11; a hard check at P4.1)). It is on automatically when HOME is loaded from `out/build/leapnext-0.rom`; the only opt-out is an explicit, logged `invariant: { off: reason }` (`p0-boot-stock` runs the stock ROM on the full machine and cannot meet it) | `node tests/run.mjs --tier t2` | P0.2 (boot tests), P0.3 (invariant) |
| T3c | compile parity, one unit per case: compile error code, error line, bytecode (until P6.3) | `node tests/run.mjs --tier t3c --jobs N` | P0.4 |
| T3r | run parity, one unit per case, run exactly as Leap's `call_routine`: status, run-time error, message, line, screen rows 0-22 (Leap's glyph decoder), attributes, pixels (the stock-layout reading plus a purity count from P3.1; the chip's own picture reader on the full machine) (files written: added from P2.5). Equality rules: P0.4 step 3 | `node tests/run.mjs --tier t3r --jobs N` | P0.4 |
| T4 | torture: an interrupt at every instruction of the gate, mappers and shim; errors and `BREAK` in each bank. The interrupt is injected with `m.cpu.irq()` at an instruction boundary; the shim row is the no-interrupt-before-`$0100` check; mapper rows arrive with the parts that build them | `node tests/run.mjs --tier t4` | P2.2 |
| T5 | speed: PLAN 6.1 (frames at 1x) and 6.2 (remaps, host ms per frame); writes `docs/SPEED.md` | `node tests/speed.mjs` | **P1.2** |
| T6 | the owner types with real keys and looks at the screens (HW's rule) | by hand | **from the end of P4** (the first phase end after H1), then at every phase end, P11.2 and P12.8 |

| Runner command | Does |
|---|---|
| `node tests/run.mjs --all --jobs N` | every tier the runner knows (T5 has its own command), skipping what is unchanged |
| `node tests/run.mjs --why FILE` | what a change would rerun |
| `node tests/run.mjs --force ... --reason "text"` | reruns regardless; the reason goes in `summary.txt` and `STATUS.md` |
| `node tests/run.mjs --selftest` | proves the skip rule both ways |
| result | `out/tests/summary.txt`: one line per unit (PASS / FAIL / SKIP with its reason), then `TOTAL`, `PINS`, `BUILD` |

**Other commands:**
| Command | Does | Note |
|---|---|---|
| `node tools/pin.mjs` (`--verify`) | the pins | P0.1, P0.2 |
| `python3 -I tools/export_corpus.py vendor/leap` | exports the cases | P0.4 |
| `node tools/oracle.mjs` (`--rebuild --reason`) | the oracle | P0.4 |
| `node tools/gen-expected-diffs.mjs [--jobs N] [--check]` | writes (or with `--check` compares) `expected_diffs.json` for P2.1's 57 package cases; refuses when a case outside `tools/p21-package-cases.json` differs, a listed case does not, or a pinned field disagrees | P2.1 |
| `node tests/speed.mjs --part P2.1 --column P2-P4` | T5 for a part with no column of its own in `tests/t5/budgets.json` (`--part P2.1` alone stops); informational until P2.6 | P2.1 |

## 3. The baseline (PLAN 7.2)
Captured **once**, keyed by the Leap image hashes, the case files and `vendor/PINS.json`. It is rebuilt only in the
cases of section 7.

| Item | Where | How it is pinned |
|---|---|---|
| HW core copy | `vendor/hw-core` (`core/`, `roms/`, `tests/lib.mjs`) | `git archive 3a7dc82` (P0.1 took `51796b6`; re-pinned 2026-12-24 for the drawing commands); re-pinned only on purpose, as a recorded step that reruns everything |
| Leap copy and its build | `vendor/leap` | `git archive 29356c7`, then `make build v2-packages` in the copy. The images must equal HW `roms/leap-0/1.rom` |
| Oracle machine | `plainMachine`: `stock-48k`, `scld`, no command ROM | no new parts, so no doors |
| Cases | `out/baseline/cases.json` (exported), `excluded.json` | the corpus: **673** cases at the pin, 671 of them in `enhanced` (Leap's "667" is stale); the manual's 282 `run` examples. Excluded: 2 baseline-only corpus cases; the manual's 19 `keys` and 8 `session` examples (T2 units in P3.2) and its 20 `tape` examples (dropped). The 20 corpus `post` checks are exported with `post_lost` and come back as T2 units in P4.2, P5.2, P5.3 and P5.4 |
| Leap's own results | `vendor/leap-results/` (copied once by P0.2b, hashed in `PINS.json`) | the oracle is cross-checked against them; an unexplained mismatch is a stop |
| T3c records | `out/baseline/t3c.json` | stop at `V2_COMPILE_RUN.compiled`, a message, the command loop or a key wait `IO_READ_KEY` (200M budget): `ce`, stop, error line, code base, bytecode. Not cross-checked: Leap saved no bytecode |
| T3r records | `out/baseline/t3r.json` | `call_routine`'s loop (screen taken at the message, a per-segment budget, a return to the command loop ends the run): status, `ce`, `ve`, message, line, rows, attributes, pixel hash |
| `expected_diffs.json` | repo root | each entry gives the unit (a `*` suffix is a prefix wildcard), field, baseline value, new value (`*` = any), reason and part or decision (B1-B3, removed words, reserved names, lifted limits). The first matching entry wins; an entry that matches no unit is listed as `WARN unused` in `summary.txt`. **P2.1's entries (742, exact: no `*` field) are generated** by `node tools/gen-expected-diffs.mjs --jobs 8` from `tools/p21-package-cases.json` (never hand-edited; `--check` re-runs it and compares), and pinned independently by `t2:p21-excused-pins`. From P2.1 the file is written only by `tools/gen-expected-diffs.mjs` (refuses what no class explains); the generator now covers P2.3's cases (`tools/p23-reserved-cases.json`) and the P3.x differences by class; from P4.3 class L (changed memory sizes: `FREE`) |
| New oracle inputs (P3.2, P3.4, P3.5) | `out/baseline/examples.json` + `examples.lock.json`; `out/baseline/p34.json` + `p34.lock.json`; P3.5's recorded programs | P3.2: 27 manual `keys`/`session` examples and 24 cases of `tools/p32-cases`; P3.4: 149 programs, 3,212 lines; P3.5: recorded by `tools/oracle-p35.mjs`. Each has its own lock and refusal rules, set by the recorder named in its part note (`docs/parts/P3.2.md`, `P3.4.md`, `P3.5.md`) |

**Rules:**
- The pin hashes are printed in `summary.txt`. A mismatch is a stop (RUNBOOK 7).
- A difference from the oracle without an `expected_diffs.json` entry is a failure, not a new baseline.
- The oracle never runs LeapNext code. It holds only Leap's results.
- Limit tests name their machine: 512K by default; 1,792K for maximums (PLAN 3.3). A machine below 512K does not boot (OD19): a 128K or a stock 48K machine is used only to test the refusal screen. **Out-of-memory is not testable on a 512K machine by a corpus case** (the 11 error-64 baseline cases all fit [E review H3]): it is tested by (a) P5.1's T1 units with a reduced free-bank count, and (b) T2 units that ask for more than any machine holds, such as `DIM a(32767,32767)` giving error 64 with the program kept (PLAN 7.2).
- Cases that stop giving a Leap error because a limit is lifted are listed with their part (PLAN 7.2): ve6 at P6.4; lit.str.32 and ce70 at P5.4; ce1 and ce39 at P6.2; the error-64 cases at P5.2/P5.4. `corpus:proc.runaway` must still end in error 6 in bounded time.
- **From P2.1 a T3 unit uses LeapNext's own symbols and runs every case without its packages.** `unitRun` looks the
  build's names up **one at a time** (`ctx.sym('build-exrom', name)`, then `'build-home'`; the unit records only the
  names it used, so adding a label reruns no T3 unit) and runs `{ ...case, packages: [] }` (LeapNext has no package
  registry). The `V2_MSG_*` names still come from Leap's unchanging `.sym` files. The oracle is unchanged on purpose: it
  still installs the packages and runs Leap (`tools/oracle.mjs`, `tools/pin.mjs`, `export_corpus.py`). `makeEnv` takes an
  optional `symbols` parameter for this (absent: as before).

## 4. Skip rule: the byte footprint (PLAN 7.3; P0.3 note)
**What is recorded.** While a unit passes, the harness records every byte it **fetched or read** from a ROM image, as
(image, offset): HOME, EXROM, bank H and banks 0-7. Bytes reached through the slot-0 RAM copy count as HOME offsets.
Only the shim's copy loop is excluded.

**A unit reruns only if one of these changed** (full rule: `docs/parts/P0.3.md`):
- a byte in its footprint (the slot-0 copy bank counts as HOME in any chunk);
- the length of an image it ran with (`$35` reports the bank count);
- any input it read through `ctx`: symbol values, files, its case record, its baseline record, its `expected_diffs`
  entries;
- its unit file;
- the harness (`tests/run.mjs`, `tests/lib/`, `tools/machine.mjs`, `package.json`);
- `PINS.json` `content_sha` (dateless).

A different Node version stops the runner for a re-baseline. Units read no files directly; everything goes through
`ctx`. A DMA read of the slot-0 copy bank fails the unit.

**Why it is safe:**
- The machine is deterministic.
- The same inputs and the same bytes read give the same run, timing included.
- Boot reads only the bank headers; the full CRC is T0's job.

P0.3's `--selftest` proves both directions for HOME, EXROM and banks, and covers image lengths, recorded inputs, the
lint, the DMA rule and (from P1.1) the copy loop.

## 5. T3c vs T3r
| | T3c (compile parity) | T3r (run parity) |
|---|---|---|
| Set | every exported case | every exported case |
| Compares | compile error code, stop and line; bytecode until P6.3 | status, run-time error, message, line, rows 0-22, attributes, pixel hash; files from P2.5. `HUNG`: status only. BREAK, `timing` and `rnd` cases: status and errors only (`timing` is tagged by line content: `PAUSE`, `INKEY$`, `STICK`, `PEEK`, `USR`). Row 23 (status bar): a T2 unit from P3.2 |
| Ends | the bytecode compare ends at P6.3 (3-byte targets); the error code and line continue | never; differences go to `expected_diffs.json` |
| Machine | P0.4: plain; from P1.1: full | the same |

## 6. Never rerun unchanged code
- Run `node tests/run.mjs --all --jobs N` once per change, and trust the SKIP lines.
- Builder, reviewer and coordinator do not rerun what has passed. There is no `--force` without a recorded reason.
- A reviewer reads `summary.txt`; it does not rerun tests to check them.
- A change with no footprint effect (docs only) runs nothing.

## 7. A full re-baseline is allowed only when
- the core pin changes on purpose (a recorded step that reruns everything), or
- Node, sjasmplus or Python is upgraded, or
- the owner asks, or
- a new oracle input is added (a new case file), which builds only its new records.

Re-baselining never accepts a regression: first show that every difference is an `expected_diffs.json` entry.

## 8. Phase to tier map
T0 runs with every build. T4 also runs for any part that touches the gate, the mappers, the shim or the interrupt
rules.

| Phase | Tiers that must pass | Speed check (T5) | Notes |
|---|---|---|---|
| P0 | T0 (selftest), runner selftest, T2 boot units, T3c and T3r on Leap's images | - | the oracle exists from P0.4, cross-checked against Leap's own results |
| P1 | T0, T2 (invariant), T3c, T3r | P1.2 creates T5 and the baseline | doors 0, startups 0 over the whole suite |
| P2 | T0, T1, T2, T3c, T3r, T4 (P2.2) | P2.6, column P2-P4 | |
| P3 | T0, T1, T2, T3c, T3r | P3.7, column P2-P4 | P3.1: `pixels` are compared by the stock-layout reading plus a purity count, and the differences become generated expected diffs by class; P3.2: the row-23 T2 unit is added, and the manual's `keys`/`session` examples and `LIST` cases become T2 units; then part H1 (in HW, under HW's own tests) |
| P4 | T0, T1, T2, T3c, T3r, T4 (P4.4) | P4.6, column P2-P4 | `$0055` check in T0 (a gate since P2.1); P4.2 adds T2 units for the 4 `crash.*` `post` checks (that the program store is kept); **P4.3 (owner ruling 2026-12-12)**: `poke`/`peek`/`w16` route through the CPU's view when a chunk is a window bank (stock RAM when not; the oracle machine is unaffected); `stockAccess` is window-aware; a **shadow-agree invariant** (the `WIN_SH` cells equal the slot 2-4 registers at the end of every T2 unit and T3r case, checked once `WIN_FIT` is not 0); a named `RAM_WIN` block in the canary's `CLUSTERS` (`tests/lib/t3.mjs`) so the canary never overwrites the window cells; a second storage buffer at `$AC00`; class **L** in `expected_diffs.json` (the 3 manual `FREE` cases and `t2:p42-maxima`; `t2:p42-depth` accepts max >= 738 and records it); **P4.4b** adds a T1 unit for the paged stack paths and re-measures depth and maxima; **P4.4-1** adds `t1:p44-entries`, `t1:p44-calc-direct`, `t2:p44-compile-bank`, `t2:p44-float-literal`, `t2:p44-fence`, T0 `compilefence` and the bank-3 allowances, the bank-3 watched-address scan, and the phase fence (an instruction fetch in `$2000-$3FFF` must be an instruction start of the shown unit's listing); **`t2:p21-layout` check (6)** (slot shapes equal Leap's EXROM slot table) **is retired at P4.4-1 step 3** (owner ruling 2026-12-12: the slots are removed there; T0 `noexrom` in P4.4-2 replaces it); **P4.4-2** adds T0 `noexrom`, `t2:p44-exrom-retired`, `t4:p44-compile-far` and a typed far-call count, and rewords `t2:p25-code-exrom-range`; **P4.4b** to P4.6 speed shares are read against the `--make-ref P4.4` reference; **P4.5** builds the refusal-screen unit (below); **first T6** at the end of P4; a T2 unit boots a 128K machine (`plus-128k`) and checks the refusal screen text and the halt (the halt below 64 banks from P4.3; the text from P4.5), and a stock 48K machine, which just halts (owner, 2026-12-13); the T3 and `t2:p36-stock-out` stock-screen watches exempt one site only, the cold start's zeroing fill before the first key wait (owner, 2026-12-13). Known limit: the T3 watch does not exempt a case's own `POKE`/`PEEK`/`USR` at `$4000-$5AFF` (no case does one; `t2:p36-stock-out` shows the exemption to use if one is added) |
| P5 | T0, T1, T2, T3c, T3r | P5.6, column P5-P6 | T2 units for the other 16 `post` checks (P5.2, P5.3, P5.4); T6; P5.1's T1 units test exhaustion without a small machine (the pinned core offers only 0, 128K, 512K and 1,792K of added RAM [R config.js:33] and cannot change, PLAN 0): a T1 unit builds the manager on a 512K machine, then claims banks (or writes the bitmap) until only N free banks remain above the floor, for N = 0, 1, 2, 4, 5 [G]; it checks that a claim fails with error 64, that the floor is kept, that FILL still claims (P5.1; the editor's claim is tested at P6.1, with the first editor claim), that a statement-lifetime claim is released on an error and on `BREAK`, and that rebuilding the bitmap from the clients' maps gives the live bitmap; the same unit records the T-state cost of a claim, a release and a `MAP_DATA` hit and miss (PLAN 5.1 P5.1); the out-of-memory T2 units of P5.2, P5.4 and P6.2 |
| P6 | T0, T1, T2, T3c (bytecode ends at P6.3), T3r, T4 (P6.4 unwind and interrupts: `t4:p64-isr`; unwind `t2:p64-unwind`) | P6.7, column P5-P6 | the P6.0 spike gives a table, not a test; P6.1: the editor still claims with free banks only at the floor, which its share raises; T6 |
| P7, P8, P9, P10 | T0, T1, T2, T3c, T3r | P7.3, P8.4, P9.3, P10.4, column Final | one phase at a time; T6 at each end |
| P11 | everything, plus T6 | P11.1, Final and 6.2 (Pi 400 run by the owner) | first release |
| P12 | T0, T1, T2, T3c, T3r per design note | P12.8, Final | T6 at P12.8 |

## 9. T0 gate `removed` (from P2.1)
`tools/removed-symbols.json` lists, by intent, the Leap names that left LeapNext: `features` (the P2.1 census, by feature),
`also_lost` (names the census does not name, in groups that each give a reason), `locals` (labels of surviving routines whose
branch was deleted). The gate checks: (a) no listed name, and no `listed.x` local of one, is defined in `out/build/home.sym` or
`exrom.sym`; (b) every Leap symbol (`vendor/leap/build/exrom.sym`, `test_basic.sym`) missing from the build is listed, or is a
local `name.x` of a listed name; (c) no byte-bearing line of `home.lst` or `exrom.lst` names a listed name as a whole word
(string literals, comments, skipped `IF` bodies and unexpanded macro bodies do not count). `--selftest` plants each failure and
controls each exemption.
- **A later part that brings a name back removes it from the list in its own note, with the reason** (P2.5: the tape and
  `SAVE`/`LOAD` names; P3.3: `GFX_SET_MODE` branches; P3.5: `GFX_CIRCLE_*`, `GFX_FILL_*`; P5.3: the array-file helpers; P7.2:
  `GFX_SPRITE_*`, `SPRITE_*`). A part that removes or renames any other Leap symbol adds it to `also_lost`, with its reason.
  The code review checks both. A gate that fails is never weakened to pass.
- Limit: the list was written from P2.1's own build, so (b) is a ledger against further loss, not an independent oracle for the
  names in `also_lost`.
- Limit: a `DEFINE` of a listed name (`DEFINE STORAGE_SAVE $3000`, then `call STORAGE_SAVE`) is **not seen** by the gate: a `DEFINE` puts
  no name in a `.sym` file and the listing shows the substituted text. The code review checks for it (P2.1 code review finding 6).

## 10. Suite speed (2026-12-12, RUNBOOK 11.5; no test removed, weakened or skipped)
- **Phase fence.** It compared image path strings on every opcode fetch: a boot-and-print loop took 136 ms with it and 70 ms
  without. It now resolves the unit once per mapped chunk and only looks at fetches in `$2000-$3FFF` (79 ms against 71 ms).
  Listing parse: 21 ms per unit process.
- **`ctx.release(m)`** (t4 sel-isr units): runs that machine's end-of-unit checks and frees it. Peak memory per unit fell
  from 1.6-7.6 GB to under 250 MB.
- **`ctx.derived(bytes)`** marks a patched copy of a `ctx.file` image; `t4:p32`-`p35-sel-isr` no longer rerun on every `--all`.
- The runner saves each unit's `ms` in its state, starts the longest first, keeps the last summary as
  `out/tests/summary.prev.txt`, and writes `PASS detail:` into the unit log.
- **Measured:** `--all --jobs 4` 887 s, 2113/0/0 (the earlier record was 1,440.7 s, STATUS). Alone: `p31-sel-isr` 95 -> 62 s,
  `p32-sel-isr` 261 -> 156 s. The six sel-isr units give the same verdict, detail (boundary and control counts) and footprint.
- Not done: splitting units, narrowing the harness hash.
- **P6.2b step 1 (RUNBOOK 12.4):** `p32-`, `p33-` and `p34-sel-isr` are split by operation into 5, 5 and 3 list units (`t4:p3N-sel-isr-<shard>`), with the same cases (4,579, 4,967 and 1,915 passes) and controls; proof in `docs/parts/P6.2b.md`, check script `tools/p62b-split-check.mjs`.
