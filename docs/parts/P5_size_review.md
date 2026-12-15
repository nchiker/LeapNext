# P5 ROM size review (before P5.4)
Reviewer: Opus, 2026-12-14, at the owner's request ("for any ROM size issues, have opus review and suggest changes; the tool z80 shrink may be helpful"). **Read-only: nothing here is applied.** Method: the `shrink-z80` skill's read-only `scan` (`~/z80-skills/skills/shrink-z80`, SKILL.md, `high-impact.md`, `hard-contract.md`, `asm-micro.md`, `z80-byte-evidence.md`, `reporting.md`). `tools/shrink-agent` was not run.
Marks: [M] measured on a scratch build; [R] read in source or listing; [C] worked out by hand; [E] estimate.

## 0. Baseline [M]
- Scratch copy of `src/`, `tools/`, `vendor/`, `tests/` taken 2026-12-14 ~23:00 (working tree on `c23aa40`, P5.3 uncommitted). Its build is `b6802d1ee744`, the same id as P5.3's "As built", so the listings match note 13.
- HOME is `$0000-$3FFF`. `$0CD5-$2009` is pinned to Leap's addresses (`t2:p21-layout` (3)), so saving bytes there only makes holes. Everything from `$200A` up to the shim moves down when bytes are saved, so **every byte saved in `$200A-$3999` adds one byte to the run below the shim.**
- That region holds 6,544 B: shell 1,749, VM core 1,528, calculator 1,199, `ln_arr` 508, float functions 384, `ln_modes` 362, formatter 315, files 251, AY beep 124, other 124.
- Free bytes:

  | Place | Free |
  |---|---|
  | HOME, run below the shim (`$399A-$3EF1`) | 1,368 |
  | HOME above the shim (`$3F73-$3FFF`, must be `$FF` by `p21-layout` (4)) | 141 |
  | Bank 0 | 5,838 |
  | Bank 1 | 8,068 |
  | Bank 2 | 7,088 |
  | Bank 3 | 2,732 |
  | Bank 5 | 3,262 |
  | Bank 6 | 5,082 |

- Banks are shown at `$2000-$3FFF`, where HOME's upper half (chunk 1) normally sits. So bank code can call slot-0 code (`$0000-$1FFF`) directly, but reaches chunk-1 code only through a far call (T0 fences). A far call costs about 410 T more than `call`/`ret`, plus 2 host remaps [C, `ln_gate.asm`].

## 1. Recommendations

**Apply before P5.4: H1, H2, H3.** They are independent, and in scratch they add up exactly: **+461 B, so the run below the shim goes from 1,368 to 1,829 B, 936 B above the 893 minimum** [M, build `144972da23d0`]. That covers P5.4's high estimate (400 B) and leaves about 536 B for P5.5. The shim currently has 475 B of headroom.

**Can wait:** H4 and H5 (more HOME, more work); H6 (decide inside the P5.5 note); H7 (not recommended); B1 (bank 0 and bank 6, at P5.6).

| Id | Change | HOME gain | Confidence | Speed | Risk | Owner yes needed |
|---|---|---|---|---|---|---|
| H1 | Move the boot shim up so it ends at `$3FFF` | **+141** | [M] | none | low | yes: pin `SHIM_START $3EF2` (`p21-layout` (3)), PLAN 1.3 |
| H2 | Float-to-text formatter into a bank | **+235** | [M] | +~410 T per float printed; every speed row ~0.000 points | low | no (a T1 harness call changes) |
| H3 | Boot chime into a bank | **+85** | [M] | boot only | low | no |
| H4 | Editor line navigation (`V2_NAV` group) into a bank | +180-220 | [E] | editor keys only | moderate | no |
| H5 | `SAVE`/`LOAD`/`VERIFY` front end into bank 6 | +120-170 | [E] | none on rows | moderate | no |
| H6 | `SIN`/`COS`/`TAN` into bank 1 with P5.5's functions | +~370 | [E] | `SIN` +~410 T a call, not on any row | depends on P5.5 | P5.5 note |
| H7 | `DIM`'s size pops into bank 0 | +~40 | [E] | 1 far call per `DIM` | moderate (see card) | no |

## 2. Candidates

**[layout] H1 - shim to the top of HOME | SAFE | EXACTO**
- Anchor: `src/rom/ln_shim.asm:4-5` (`ASSERT $ <= $3EF2`, `DS $3EF2 - $`), `:84` (`SHIM_END`); `src/rom/v2_home.asm:142`.
- Pressure target: HOME below the shim.
- Change:
  - Pad to `$4000 - SHIM_LEN`, where `SHIM_LEN EQU SHIM_END + 1 - SHIM_START`. The shim then sits at `$3F7F-$3FFF`.
  - Guard `DS V2_HOME_IMAGE_END - $` with `IF $ < V2_HOME_IMAGE_END`. Without the guard, a zero-length `DS` is refused by `build.mjs` as a short block.
  - The shim uses only `jr` and labels, so it is position-independent [R].
- Net saving: +141 B [M: 1,368 -> 1,509].
- Cost: none at run time. The shim runs once, before `V2_COLD_START`.
- Evidence [M, scratch]:
  - All 14 T0 checks pass, including "watched address before the shim", "shim containment" and "shim wiring".
  - `t2:p1-shim-reset`, `t2:p43-win-writers` and `t2:p45-refusal` pass.
  - `t2:p21-layout` fails only on "(3) SHIM_START is $3F7F, expected $3EF2".
  - No file in Hardware-IDE names `$3EF2` or `SHIM_START` (read-only grep). The T0 selftest's planted shims use their own `$3EF2` sources and are unaffected.
- Tests affected: `t2:p21-layout`.
  - Pin (3) becomes `SHIM_END = $3FFF`, which is just as strict.
  - Check (4)'s "SHIM_END+1 to $3FFF is $FF" becomes empty. Keep the 893 B minimum unchanged.
  - PLAN 1.3, R9 and the P1.1 note text name `$3EF2`.
- Owner: one yes, for the pin and the PLAN text. This does not lower any minimum: it makes 141 B usable that a test currently forbids.

**[resident->bank] H2 - `BASIC_FLOAT_TO_STRING_EXROM` into bank 0 (or bank 1) | SAFE | EXACTO**
- Anchor: `src/rom/exrom_format.asm:124-298` (236 B; the non-test branch). Its one caller is `src/rom/exrom_v2_vm_core.asm:4031` in `VM_NUM_TO_TEXT` (PRINT and STR$ of a float).
- Why it can move [R, listing graph]:
  - It is a leaf: it calls nothing in chunk 1, and reads and writes only fixed RAM (`CALC_SP $E1DE`, `CALC_STACK $E1B6`, `PRINT_BUF $E0AD`).
  - It has no error exit, and the far call returns its HL and flags.
- Change:
  - The call becomes `rst $30 / DB 0 / DW <entry>` (+1 B).
  - The body moves to a bank include, behind a new 3 B entry in the bank's table (scratch: `E_FMT` at `$20B5` after `E_ARR_COMMIT`).
- Net saving: +235 B HOME [M: 1,368 -> 1,603]; bank 0 -239 B.
- Speed [C]: about +410 T for each float turned into text.
  - `float-arith`, `float-step` and `int-for` each print one float at the end: under 0.001% of a row.
  - `compile-long`'s `PRINT a$; y` prints integers (y stays at most 4,680), so it uses the integer formatter, which stays in HOME.
  - About 0.000 points on every row; well inside the 0.1 and P5.4/P5.5 shares.
- Evidence [M, scratch]:
  - 94 T3r cases with float output (`lit.float.*`, `arith.div.*`, `fn.sin/cos/tan/sqr/deg.*`, `print.num`, `print.multi_float`, `for.float_*`, `str.str_float`, `arr.float_value`, `mem.float_store`, ...) all equal the baseline.
  - `t2:p53-elements`, `t2:p53-mem-float-store`, `t1:p52-math` and `t1:p53-element-format` pass.
- Tests affected:
  - `t1:p44-calc-direct.mjs:38` calls the routine directly with chunk 1 shown. Make it call the bank routine with that bank shown (or through the far-call record). The golden values do not change, so the test is not weakened.
  - `tools/removed-symbols.json` gains the 19 lost locals (T0 "removed names").
  - **Keep `FMT_BUF EQU CALC_STACK + 20` in HOME.** It costs 0 B, and `t2:p42-layout` needs at least 300 shared RAM names. P5.3 has exactly 300, so moving it gives 299 and the unit fails [M].
  - `t2:p21-layout` (1) needs any new HOME entry-address name added to its allowed list.
- Bank choice: bank 0 has the entry table already. Bank 1 (8,068 B free) is the alternative if the owner wants bank 0 kept for P5.4's 1K; it is also where P5.5's float functions go.

**[resident->bank] H3 - `STARTUP_CHIME` (chime C) into a bank | SAFE | EXACTO**
- Anchor: `src/rom/exrom_v2_shell.asm:237-285` (75 B code + 11 B `CHIME_REGS`); the one caller is `:59`.
- Change:
  - The call becomes `rst $30 / DB 0 / DW <entry>`.
  - The bank copy uses a 7 B local register write in place of `SOUND_EXROM`, and a local copy of `AY_WAIT_FRAMES` (keeping its `VM_HALTED` check).
  - Both HOME routines stay in HOME for `SOUND` and `BEEP`.
- Net saving: +85 B HOME [M: 1,368 -> 1,453]; bank 0 -105 B.
- Cost: once at boot, +~410 T; the same AY writes and frames.
- Evidence [M, scratch]:
  - Build passes T0 after `STARTUP_CHIME` and `CHIME_REGS` are added to `tools/removed-symbols.json` (their locals are then accepted).
  - `t2:p0-boot-leap`, `p1-shim-boot`, `p1-shim-reset`, `p21-layout`, `p21-mode0-only`, `p23-gate-cells` and `p23-shim-bank-count` pass.
- Tests affected: none changed besides the removed-names list.

**[resident->bank] H4 - `V2_NAV`, `V2_NAV_UNDO(_FULL)`, `V2_BLANK_RECORD`, `V2_NAV_COMMIT` into a bank | AGGRESSIVE | ESTIMADO**
- Anchor: `exrom_v2_shell.asm:548-645, 733-` (126 + 46 + 9 + 3 + 61 = 245 B [M listing]).
- Who calls them [R]:
  - From banks only: bank 4 far-calls `V2_NAV` once and `V2_NAV_COMMIT` twice.
  - From HOME: nothing outside the group. Only `V2_NAV` and `V2_NAV_UNDO` call `V2_NAV_COMMIT`.
- Problem: they call about 10 chunk-1 shell helpers (`V2_COUNT_LINES`, `V2_SET_EDIT_FROM_INDEX`, `V2_POS_IS_APPEND`, `V2_STORE_EDIT`, `V2_LOAD_EDIT`, `V2_FIND_INDEX`, `V2_CLEAR_ARRAYS`, `V2_POLL`, `V2_SHOW_MESSAGE`, `V2_EDIT_IS_BLANK`). Each would become a far call back to bank H (+1 B a site; about 20 sites) [E].
- Net saving: +180-220 B [E].
- Risk:
  - A new bank-to-HOME fence.
  - Editor keys get about 400 T slower for each helper call.
  - `t4` and the editor fence would need rows.
- Do after P5.4 only if H1-H3 are not enough.

**[resident->bank] H5 - `V2_FILE_CMD` front end into bank 6 | AGGRESSIVE | ESTIMADO**
- Anchor: `src/rom/exrom_files.asm` (251 B with messages; `V2_FILE_CMD` 141).
- It needs:
  - `V2_MATCH_PREFIX` (chunk 1): a bank copy of about 35 B.
  - `V2_HIST_REC`, `V2_FILE_REFRESH` and `V2_SHOW_MESSAGE`: far calls back.
  - Its message texts copied into the status buffer.
- Net saving: +120-170 B [E].
- Wait.

**[arch] H6 - the trig functions join P5.5's bank-1 functions | depends on P5.5 | ESTIMADO**
- Anchor: `src/rom/exrom_v2_float_fn.asm:19-282` (`BUILTIN_FN_SIN` 267, `TAN` 59, `SIN_COEFFS` 30, `SIN_PEEK(_POP)` ~20 [M listing]).
- They use `rst $28` calculator streams [R]. The calculator is chunk-1 code (`CALC_EXROM_ENTRY $2852`) and reads its stream after the `rst`, so a stream inside a bank cannot work.
- PLAN puts `EXP LN ASN ACS ATN` in bank 1 ("1K bank 1"). That only works if P5.5 gives bank code a way to use the calculator: far calls to `FADD`/`FMUL`/... with no `rst $28` streams.
- If the P5.5 note builds that path, moving `SIN`/`COS`/`TAN` with them frees about 370 B of HOME [E].
- If P5.5 instead puts its functions in HOME, they would use most of what H1-H3 free. **The P5.5 note should state its HOME cost and its calculator access path first.**

**[resident->bank] H7 - `ARR_DIM`'s size pops into bank 0 | AGGRESSIVE | ESTIMADO, not recommended**
- Anchor: `src/rom/ln_arr.asm:291-336` (65 B).
- `VM_POP` is in slot 0, but its underflow path goes to `VM_ERR_STACK_UNDERFLOW` (`$2595`, chunk 1). From a bank, that jump would land in bank code. No bank uses `rst $10` today.
- Saves about 40 B [E] at the cost of a new G2b-type hazard (only reachable with bad bytecode).

**[bank] B1 - banks 0 and 6 over the P5.3 note's 700 B (pressure 2) | ESTIMADO**
- Measured [M]:
  - Bank 0 P5.3 code: `ARR_B_COMMIT` 285, `ARR_B_BIND` 159, `ARR_B_FIND` 116, `ARR_B_STAGE` 106, `ARR_ST_MOVE` 99, `ARR_ST_FIND` 55, plus `ARR_B_DIM`'s adoption.
  - Bank 6: `FA_LOAD` 256, `FA_SAVE` 134, `FA_QUAL` 111, `FA_CHECK` 62, `FA_SETUP` 49, `FA_STEP` 41, `FA_CHUNK` 39.
- `FA_QUAL` is already tight. The real reduction is the `IMPROVEMENTS.md` row (one data-space/`CHUNK_BUF` copier shared by `FA_*` and `ARR_ST_MOVE`; bank 3's symbol lookups): 150-250 B [E, review].
- Both banks keep more than 5K free even after H2 and H3 go into bank 0 (5,494 B [M]), and P5.4's 1K fits. No bank change before P5.4.
- Record the measured sizes (code review M1), tighten `ASSERT FA_END - FP_END <= 900` to about 803 plus a small margin, and leave the reduction for P5.6.

**Tail** (below the 30 B threshold; micro lanes were not requested): 3 candidates, about 15 B in all [E].
- `BUILTIN_FN_FREE`'s `jp ARR_FREE` (`exrom_v2_vm_core.asm:5132`, 3 B): place `ARR_FREE` after `rst $18`.
- `V2_FILE_CMD .err`'s five compare-and-load steps as a skip-n-strings walk (`exrom_files.asm:51`, about 8 B).
- `ARR_STOREF`/`ARR_LOADF`'s shared `VM_FLOAT_ADDR` + `ldir` (about 4 B).

**Slot-0 span holes (80 B):** none of the above spends them. They are the only room for P5.4's hot string paths in slot 0. Reuse them only after P5.4's note says what it needs there.

## 3. Totals
- Confirmed independent (measured together): **H1 + H2 + H3 = +461 B HOME** (1,368 -> 1,829); bank 0 -344 B (5,838 -> 5,494).
- Confirmed dependent: none.
- Need a build: H4 +180-220, H5 +120-170, H6 +~370 (depends on P5.5's design). These are not summed.
- Excluded: H7 (risk), B1 (banks; P5.6), the tail.

## 4. Test evidence on the combined scratch build (`144972da23d0`)
Each tier was run once with `--force`, `--jobs 3`, in the scratch copy. That copy holds `out/baseline` and `out/cache`, copied read-only from the project.

| Tier | Result | Failures |
|---|---|---|
| T1 | 51 pass, 1 fail | `t1:p44-calc-direct`: it calls the formatter directly (H2 harness change, above) |
| T2 | 197 pass, 2 fail | `t2:p21-layout` (3): the H1 pin. `t2:p42-layout`: "only 299 shared symbols checked against Leap's", because the first try also moved `FMT_BUF`. |
| T4 | 12 pass, 0 fail | - |
| T3r | 94 float-output cases, all pass | (H2 build alone) |

About `t2:p42-layout`:
- Its floor is 300, so P5.3 sits exactly on it.
- With `FMT_BUF EQU CALC_STACK + 20` left in HOME (0 B), the unit passes and the build id is unchanged.
- **H2 must keep that name in HOME.**

Not run: T3c, the full T3r, T5 speed.

A first attempt at these runs was spoiled: I started three T2 runs in one scratch tree at once, and they disturbed each other. Those runs were stopped and their numbers dropped. The figures above are from single clean runs.

## 5. Coverage
- **Checked:**
  - Dead code: `production_reachability.py` over the 8 shipped listings. HOME's 657 flagged bytes (`V2_NAV`, `TXT_CELL`, `MEM_LINE_*`, `GFX_PUTCHAR*`, `V2_VER_*`, `HOME_RET` ...) are all reached from bank far-call records or through the `KTAB_` aliases, checked by grep; the bank results are noise because the bank entry tables were not roots.
  - Resident->bank moves, the skill's family 1 adapted to banks: a chunk-1 label graph with callers and callees.
  - Layout padding: the shim gap.
  - Strings: about 260 B of messages in chunk 1. A table or compression would not pay at this size.
  - Arch: calculator access from banks; the shell.
  - Bank duplication.
- **None found:** dead HOME code; a twin routine in HOME.
- **Skipped / not applicable:**
  - Need a z88dk map or SDCC output, which this project does not have: `winner_census.py`, `libpull_scan.py`, `generated_helper_scan.py`, `deadcode_scan.py`, `map_summary.py`, `preflight_scan.py`, families 3-5 (SDCC allocation, frame idioms, callee ABI) and `c-patterns.md`.
  - Micro lanes, not requested (`z80_pattern_scan.py`, `literal_dup_scan.py`, black-belt).
  - `tools/shrink-agent` (paid API).
  - `artifact_freshness.py`: replaced by a fresh scratch build whose id equals the recorded one.
- **Artifacts:** the scratch `out/build/home.lst`, `banks/*/bank.lst`, `home.sym`, images.
- **Side finding:** `t2:p42-layout`'s floor of 300 shared names is met exactly by P5.3. Any later part that drops one Leap RAM name will trip it.
- **Sandbox:** `/tmp/claude-1000/s/200745048201/scratchpad/ln*` (deleted). The four variants' source diffs are kept in `/tmp/claude-1000/s/200745048201/scratchpad/size-review-patches/`. The project tree was not written except for this file. Nothing was built or run in the project.
- Not tried on a Pi 400.
