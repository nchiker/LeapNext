# LeapNext runbook: the rest of P5 (P5.3 to P5.6)

Written 2026-12-14, after P5.2. `docs/RUNBOOK.md` still rules (sections 1-8, appendices A and B); this file adds the P5
order, carried items, budgets and stops. Where the two differ on P5, this file applies. It replaces
`docs/HANDOFF_P5.md` as the start point.

## 1. Where things stand
| Item | Value |
|---|---|
| Done | P5.1 (memory manager), P5.2 (arrays): committed and pushed |
| Build | `174017f9520e`; speed reference `tests/t5/ref-p52.json` |
| HOME below the shim | 1,554 B free, minimum 893, so **661 B for P5.3-P5.5 together** |
| Slot-0 span `$13D2-$161F` | 86 B in holes |
| Bank 0 / bank 3 | 6,947 B / 2,732 B free |
| Not done | P5.2 not tried on a Pi 400; Hardware-IDE and the Pi card are on P4.10; `examples/` not committed |

Order: **P5.3 -> P5.4 spike -> P5.4 -> P5.5 -> P5.6 -> phase end.** One builder at a time.

## 2. Start of a session
1. `CLAUDE.md`, this file, `docs/STATUS.md` (newest first), the part's row in PLAN 5.1, its note if it exists.
2. `git status` shows only `examples/`, unless STATUS says a part is in progress.
3. Find the first part in section 5 not marked done in `docs/PROJECT_PLAN.md`.

## 3. Standing rules
- Sonnet builds; Haiku does routine work; **Opus plan and code reviews are approved** (P5.3-P5.5, level F). Any other
  Opus use (advice, design questions) is asked first. P5.6 is level L: fresh Sonnet. Name the model in every call; no fork.
- One full run per change: `node tests/run.mjs --all --jobs 4`; read only `out/tests/summary.txt`. `--force` needs a
  recorded reason.
- Commit a part when its tests pass and its review findings are fixed; push `main`. No force push, no visibility change.
- After the commit: `node tests/speed.mjs --make-ref <part>`, then commit the reference and push.
- **Owner's yes first:** any change to an existing expectation or recorded Leap screen not already named and approved; any
  new class of expected diff; any edit to Hardware-IDE (never pushed); lowering the HOME minimum.
- The Pi 400 is visited only when the owner asks or the phase ends.

## 4. The loop for each F part
| Step | Who | Output | Gate |
|---|---|---|---|
| 1 Note | Sonnet | `docs/parts/P5.n.md`: appendix A, plus a **HOME byte budget**, speed estimate per row, list of existing tests and recorded screens that will change | - |
| 2 Plan review | Opus | `P5.n_plan_review.md` | - |
| 3 Owner | - | all decisions and expectation changes in **one** question | wait |
| 4 Note fix and build | Sonnet | code, units, "As built" | stop on any failure outside the approved list |
| 5 Speed | Sonnet | `node tests/speed.mjs --part P5.n --column P5-P6`, judged against the previous reference | over a share: one free-lever attempt, then ask |
| 6 Code review | Opus | `P5.n_code_review.md` | owner items in one question |
| 7 Close | Sonnet | STATUS, PROJECT_PLAN row, commit, push, `--make-ref` | - |

`speed.mjs` does not hold the P5 shares (P5.2 was judged by hand). P5.3's note should say whether to add them.

**Speed shares** (PLAN 6.1; points of Leap, against the previous part's reference)
| Part | Rows it may slow | Other run rows | Compile rows |
|---|---|---|---|
| P5.3 | arrays 8, `proc-fib` 3 (P5.2 used none of either cap) | 0.1 | 5 |
| P5.4 | strings 6, `arr-str` 6 (provisional until the spike) | 0.1 | 5 |
| P5.5 | float 0.5 | 0.1 | 5 |
| P5.6 | 0 | 0 | 0 |

## 5. The parts

### P5.3 Elements and Array Store (F; PLAN budget 0.8K)
- **Build:** full-number (5 B) elements; `SAVE`/`LOAD ARRAY` and `.ARR` files (PLAN line for `NAME.ARR`, `"LNA1"`); the
  Array Store in the data space, lifetime until `NEW`, its own logical range (PLAN 1.5); error 65.
- **Carried from P5.2:** bring back the Store bind (and the `t2:p44-compile-bank` check that was dropped); the
  multi-dimension speed-ups (`P5.2.md` 13.3: each extra dimension costs about 1,850 T [M]); decide `FREE(1)` once the
  Store leaves segment 2.
- **Accept:** `SAVE`/`LOAD ARRAY` round trip; the Store survives `RUN`; `mem.float_store` unit.
- **Review focus:** format and persistence rules.
- **Watch:** 5-byte elements were estimated at about 120-200 T more an access [E]. Full numbers may change printed output
  against Leap; the note must list every recorded screen affected before the build.

### P5.4 spike: string heap (design B), before the P5.4 note is reviewed
- Sonnet measures the cost of an allocation against `str-concat`, and the string-record waste in the corpus. No ROM change.
- **Stop:** the owner decides go or no-go (PLAN 11 item 5), and confirms or changes the P5.4 shares.

### P5.4 Strings and `INSTR` (F; PLAN budget 1K bank 0)
- **Build:** 255-character records; at most 4 temporaries; string arrays to width 255 (still 1-D); `INSTR`.
- **Carried:** the shared prologue of `STR$`, `UPPER$`, `LOWER$`, `RIGHT$` (about 25 B [E], not approved, moderate risk).
- **Accept:** 255-length edge cases; join overflow; `INSTR` table; `mem.strarr_*` (2); string-growth out of memory
  (error 64); `corpus:lit.str.32` and `manual:app.cerr.ce70` stop giving their compile error.
- **Review focus:** temporary sizing and copy paths.
- **Watch:** this part is likely the largest HOME user (200-400 B [E]). Check `print-scroll` against its 0.1.

### P5.5 Numbers (F; PLAN budget 1K bank 1)
- **Build:** `EXP LN ASN ACS ATN`; `FREE()` with the real figure (the 32,767 cap goes; the free space does not fit an
  integer); `BANKS()`.
- **Carried:** `FREE()` slack ignores the next descriptor's 16 B (`P5.2_code_review.md`).
- **Owner decision before the note:** integral float display (`PRINT 65535` without `.0000`). Recommendation: leave out,
  as it changes the output of existing programs.
- **Accept:** values against a host reference to 9 digits.
- **Review focus:** accuracy and calculator reuse.

### P5.6 Speed check (L)
- `node tests/speed.mjs --part P5.6 --column P5-P6` against PLAN 6.1: loops +8%, float +5%, strings +10%, arrays +10%,
  print 0%, compile +25%. No code change. Fresh Sonnet checks the note and the output. `--make-ref P5.6`.

## 6. Phase end (after P5.6)
1. All 16 `post` memory-safety units for P5.2-P5.4 present and passing (TEST_PLAN, P5 row).
2. Tell the owner the build id and what to type: arrays of 1-4 dimensions with full numbers, `SAVE`/`LOAD ARRAY` on `c:`,
   long strings, `INSTR`, the new functions, `FREE()` and `BANKS()`, `BREAK` in a loop using arrays.
3. With the owner's yes: copy the three ROM files to Hardware-IDE, run its `tests/leapnext.mjs`, commit there (not
   pushed). Then the card image and the Pi 400 run (RUNBOOK 11.3).
4. Record what was tried, with the build id. Do not start P6 before P5.6 passes; the typed test does not block it.

## 7. Stop and ask
RUNBOOK section 7, plus: a speed share or cap exceeded after one attempt; a part's HOME budget exceeded; the run below
the shim under 893 B; a review verdict of REWORK; a design that no longer matches its approved note.

## 8. Lessons from P5.2
- The test lint rejects some method names (`.peek(`, `.added.memory`), even inside longer expressions.
- A change to banks 3-5 can move an instruction onto a fetch-watched address; a T1 unit can also count a bank fetch as a
  memory access.
- Do not run `sjasmplus` by hand in `src/`. New symbols go in the allowed list in `tests/t2/p21-layout.mjs`.
- Open, not blocking: insert line and delete line do not end the `RUN` session; PLAN 1.4 should say the undo copy lives
  in `F5_TCH`.

## 9. Overnight run (owner's order, 2026-12-14: an overnight section like P4's)
Sections 1-8 and RUNBOOK 7 apply. The owner may be away: **never guess a decision**; park it and carry on with work that
does not depend on it.

**Order**
1. **P5.3 note**, then its Opus plan review.
2. If the note and review need **no** owner decision and no unapproved change to an expectation or recorded screen:
   build, test, speed, code review, fix, commit, push, `--make-ref P5.3` (section 4).
3. Otherwise P5.3 parks at step 3. Write the one question in STATUS, then do the preparation below. No P5.3 code.
4. **Preparation (documents and measurement only):** the P5.4 string-heap spike (no ROM change; the go/no-go stays with
   the owner); the P5.4 note, both ways if the spike leaves it open, and its Opus plan review; the P5.5 note and its
   Opus plan review, assuming integral float display stays out. Notes cite names and interfaces, not addresses an
   earlier part has not fixed, and are re-checked against that part's "As built" before any build.
5. If P5.3 was committed, continue to the spike. **STOP before building P5.4:** it needs the owner's go/no-go.

**Stop the run and wait**
- a test failing twice; a baseline mismatch; a review verdict REWORK; a finding Opus calls "cannot reasonably fix" (no
  Fable without the RUNBOOK 3 exception);
- a speed share or cap still exceeded after the one free-lever attempt; a HOME budget exceeded;
- any need to change `~/2068-Leap` or Hardware-IDE, or to write a disk.

A part stopped half-built stays uncommitted on `main`, with STATUS saying exactly what fails; nothing else is built on it.

**Hard limits**
- Push only committed, passing parts and documents to `main`. No force push. Nothing in Hardware-IDE, no Pi.
- Models as section 3; finished agents are stopped once their report is in.
- One full `--all --jobs 4` per change, no reruns of unchanged code. A run killed for low memory: restart once, fewer jobs.
- No test removed, weakened or skipped; no speed share or HOME minimum changed; `.claude/`, `out/`, `vendor/` and
  `examples/` are never committed.

**At every stop, and at the end of the night:** STATUS "START HERE" with what was done, build id, commits, and the owner's
questions first, each with a recommendation; update `docs/PROJECT_PLAN.md`.
