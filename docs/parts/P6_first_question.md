# P6 first question (RUNBOOK_P6 section 9 step 1): speed shares, bank-4 room, slot-0 room
Reviewer: Opus, 2026-12-15, under the owner's nighttime rules (RUNBOOK_P6 3): owner decisions go to Opus, and Opus's
recommendations are used, except where a hard stop applies. Read-only. Nothing was built or run; the figures marked [M]
were read from the existing build output `out/build` of `f49b69681e3f` (`build.json`), which is the P5.6 build.
Read: `CLAUDE.md`; `docs/RUNBOOK_P6.md` 1, 4, 5, 9; PLAN 1.4, 1.5, 1.6, 5.1 (P5-P6 rows), 6.1, 6.2, 11; `docs/parts/P5.6.md`;
`P5.4.md` 2 and 13; `P5.3.md` 2; `P5_size_review.md`; `tests/t5/core.mjs`, `tests/t5/selftest.mjs`, `tests/t5/budgets.json`,
`tests/t5/refs.json`; `tests/t2/p21-layout.mjs`; `tests/t1/p33-banks-watched.mjs`; `src/banks/bank4-text.asm`;
`src/include/ln_text.inc`; `tools/watched-addresses.json`; `docs/SPEED.md` (Leap block); `tests/t5/programs/*.json`.
Marks: [R] read in source or listing; [D] taken from a document; [M] measured on the existing `f49b69681e3f` images;
[C] worked out by hand; [E] estimate; [G] design choice.

## Decisions
| Id | Question | Decision | Who rules | Blocks |
|---|---|---|---|---|
| **Q1** | P6 speed shares per part | **Changed from the RUNBOOK proposal** (table 1.1). The binding limit is the 2.0 cap against `ref-p37`, not the P5-P6 column: compile rows have only 0.743 (`compile-sum`) and 0.864 (`compile-long`) points left under it, and `proc-fib` has 2.754. The proposal's compile shares (8 + 12 + 3 + 2 = 25) and `proc-fib` shares (4 + 2) cannot all be spent. The new shares add up, row by row, to less than each row's headroom. **Add them to `tests/t5/core.mjs` `PART_SHARE`: yes, all P6 entries at once, in the P6.1 build**, with selftest cases. Without an entry a part is not judged, and the tool then checks neither the share nor the 2.0 cap. | Opus (night) | P6.1 step 6 |
| **Q2** | Bank-4 room for P6.1 (PLAN: 1K bank 4) | **Keep "1K bank 4"; no other bank needed.** The 1,144 B run of `$FF` at `$3B51-$3FC8` is the free gap below bank 4's downward-growing entry table (`DS B4_E_ERRVIEW - $, $FF`). It is usable for code. The "1 B tail" was measured past that table. Bank-4 cap for P6.1 is **1,024 B**, counting new entry slots and pads, so at least 120 B of the gap is left. Code that belongs to another bank by function goes there and is budgeted separately: the compile-time source reader in **bank 3** (where `CHUNK_REFILL` is), the 255-character `LOAD`/`SAVE` text path in **bank 6**. Overflow past 1,024 B goes to **bank 2**, edit-time code only, by far call, after an Opus size review (night rule 3). | Opus (night) | P6.1 note |
| **Q3** | Slot-0 room for P6.3 (0.1K) | **Holes plus chunk-1 jumps; no Opus size review up front.** The span holes are now **124 B, not 80**, because P5.4 moved `OP_STRARR_STORE`'s body to chunk 1 and left a 49 B hole. Room 2 also has 13 B and room 3 has 34 B above their guards. Slot-0 cap for P6.3: **100 B** (PLAN's 0.1K), holes first. No guard is lowered. A pinned handler that grows jumps to chunk 1 (the P5.4 pattern), and those bytes count against P6.3's HOME cap (Q5). Run an Opus size review only if the note's estimate is over 124 B of slot 0 or over its HOME cap. | Opus (night) | P6.3 note |
| **Q4** | Does the 2.0 cap bind compile rows in P6? (PLAN 6.1 still says "P4.4's gain is kept for P5-P6 (owner to rule then)") | **Tonight: yes, unchanged.** The Q1 shares fit inside it. A cap overrun after one free lever is a hard stop. **Owner question for the day:** I recommend a compile-row cap of 5.0 points against `ref-p37` for P5-P6, keeping 2.0 for run rows. Compile is about 54% faster than Leap, and PLAN budgets +25% for banked source and tables, which the 2.0 cap makes unreachable. | **Owner** (parked, not taken at night) | Does not block a start; could stop P6.2 |
| **Q5** | HOME room across P6 (557 B above the 893 B minimum; PLAN sets no HOME budget per P6 part) | **Per-part HOME caps:** P6.1 60, P6.2 40, P6.3 200, P6.4 120, P6.5 10, P6.6 60 (490 B; at least 67 B left above the minimum at P6.7). Edit, compile and file code goes in banks, so HOME gets hooks only. A note that needs more asks for an Opus size review before it builds. | Opus (night) | P6.1 note (byte budget per place) |
| **Q6** | P6.0's go/no-go has no stated criterion | **Go** if both hold: (a) compile-phase remaps stay at or under 200 a frame, averaged over the corpus and the 12 speed programs (PLAN 6.2); (b) the estimated compile cost of PLAN 1.5's design is inside the Q1 compile shares on `compile-long` and `compile-sum` (P6.1 + P6.2 = 0.60 points). Cost model: misses x 99 T plus the stated refill overhead. **Go with a lever** if (b) holds only with a named lever (1.3); that lever is then written into the P6.1 or P6.2 note. Otherwise **no-go**, which is a hard stop. | Opus (night) | P6.0 verdict |
| **Q7** | Raise the compiler nesting guard (error 66 at 64 levels) in P6.2? | **No.** It is not part of the row, and it stays offered for the phase end. P6.2's compile-stack move is its riskiest piece and its compile share is small. Once the stack is in banks, raising the guard later is a small separate change. | Opus (night) | - |

## 1. Q1: speed shares

### 1.1 Shares (points of Leap, row by row against the previous part's reference) [G]
| Part | Rows it may slow | Other run rows | Compile rows (`compile-long`, `compile-sum`) | `PART_SHARE` entry |
|---|---|---|---|---|
| P6.0 | 0 | 0 | 0 | `'P6.0': 0` (no ROM change; only if a speed run is made) |
| P6.1 | - | 0.1 | 0.25 | `{ compile: 0.25, '*': 0.1 }` |
| P6.2 | - | 0.1 | 0.35 | `{ compile: 0.35, '*': 0.1 }` |
| P6.3 | loops 2 (`int-for`, `int-goto`, `proc-call`); `proc-fib` 1.25 | 0.5 (every row loops, so every row takes jumps) | 0.05 | `{ loops: 2, 'proc-fib': 1.25, compile: 0.05, '*': 0.5 }` |
| P6.4 | `proc-call` 1, `proc-fib` 1 | 0.1 | 0 | `{ 'proc-call': 1, 'proc-fib': 1, compile: 0, '*': 0.1 }` |
| P6.5 | - | 0 | 0.05 | `{ compile: 0.05, '*': 0 }` |
| P6.6 | - | 0.1 | 0 | `{ compile: 0, '*': 0.1 }` |
| P6.7 | 0 | 0 | 0 | `'P6.7': 0` |

`shareOfRow` looks up the program id first, then the class, then `'*'` [R `core.mjs:181`], so these objects work without
any code change.

### 1.2 Why: the cap binds, not the column
- **Headroom under the 2.0 cap at P5.6** (2.0 minus vsP3.7 [D `P5.6.md` 16-28]; [C]):

  | Row | vsP3.7 | Headroom | Sum of Q1 shares (P6.1-P6.7) |
  |---|---|---|---|
  | `int-for` / `int-goto` | -4.053 / -3.847 | 6.053 / 5.847 | 2.4 |
  | `proc-call` | -2.009 | 4.009 | 3.3 |
  | `proc-fib` | -0.754 | **2.754** | **2.55** |
  | `float-arith` / `float-step` | -3.506 / -4.367 | 5.506 / 6.367 | 0.9 |
  | `str-concat` / `str-slice` | -5.654 / -1.729 | 7.654 / 3.729 | 0.9 |
  | `arr-num` / `arr-str` | -1.247 / -3.955 | 3.247 / 5.955 | 0.9 |
  | `print-scroll` | -0.091 | 2.091 | 0.9 |
  | `compile-long` | +1.136 | **0.864** | **0.70** |
  | `compile-sum` | +1.257 | **0.743** | **0.70** |

  The column headroom against Leap is larger on every row: loops 9.8-13.5 points, compile about 79 points [C from
  `P5.6.md`]. So the 2.0 cap is what binds. `vsRef44` applies it to every row of a judged part [R `core.mjs:201`].
- **The proposal cannot be met as written.** Its compile shares add up to 25 points, against 0.743 left under the cap.
  Its `proc-fib` shares (P6.3 loops 4 plus P6.4 2) are 6, against 2.754. Shares are meant to be caps that stop one part
  from spending everything, so they must add up to less than what can actually be spent.
- **The 3-byte jump cost is small per iteration** [C, E]. `int-for` is 2,000 iterations in 116.9M Leap ticks, about
  58K T an iteration [D `SPEED.md` Leap block; R `tests/t5/programs/int-for.json`]. A 3-byte target costs about 10-40 T
  per taken jump [E]: one more operand byte, plus a compare with the code bank that is shown. Each bank ends with a far
  jump, so there is no check on every fetch [D PLAN 1.5]. That is under 0.1 point on `int-for`/`int-goto`, and about
  0.1-0.3 on `proc-call`/`proc-fib` (14 B frames, 3-byte returns; `fib(14)` makes 1,219 calls) [E]. Share 2 (1.25 on
  `proc-fib`) leaves 5-20 times that. PLAN's "+8% (3-byte jumps)" is a column limit, not an estimate of the cost.
- **Compile estimates** [E; P6.0 measures]:
  - P6.1 reads each source line with two mapper misses (2 x 99 T [D PLAN 1.6]) plus a save, a restore and a chain step,
    about 300-400 T a line. On `compile-long` (360 lines; 1 point = 1,199,290 T) that is 0.09-0.12 points if each line
    is read once. Share 0.25 allows about 2 times that.
  - P6.2 adds 3-byte references on each name use and fix-up, plus a fixed cost per compile (bank claims and the
    hash-index set-up). `compile-sum` covers 12 compiles (1 point = 1,489,981 T [C, from `SPEED.md`]), so a fixed
    cost per compile counts 12 times there. Share 0.35 is tight.
  - Q6 makes P6.0 check this before P6.1 builds.
- **The "other run rows" shares** are 0.1 for a part that changes ROM code off the run path (P5's figure), 0.5 at P6.3
  (every benchmark loops), and 0 at P6.5 (compile only, existing bytecode unchanged).

### 1.3 Free levers for the compile rows (for the P6.1 and P6.2 notes to weigh; each is a design change the plan review accepts or not) [G]
1. Refill `CHUNK_BUF` (520 B) with as many whole lines as fit from one source block per map. Today it takes one record
   per map [D PLAN 1.5]. This divides the two remaps a line by the lines per fill.
2. Keep the compile-space pair shown in slots 2-3 for the whole compile, so 3-byte references are mapper hits. Only
   the refill moves slot 3.
3. Clear the symbol hash index lazily (a generation byte), so that a short compile does not pay a fixed clear.

### 1.4 `tests/t5/core.mjs`
**Yes, add the shares there** [R `core.mjs:177-183, 192-206`]. Reasons:
- With no entry, `PART_SHARE[part]` is `undefined`, so `judged` is false. The part then reports as information, and
  neither the share nor the 2.0 cap is checked (`overCap = judged && ...`, `:201`). This is why P5.6, which has no
  entry, got only an information line for its check against P5.5; its column check against Leap still ran.
- P5.3 set the pattern: one table in code, with selftest cases [D `P5.3.md:143`].

**How:** the P6.1 note adds every P6 entry of table 1.1 in one change. It adds selftest cases for one row over and one
under on (a) a program-id share (`proc-fib` at P6.3), (b) a compile share (P6.2), and (c) a `'*'` share. It also adds a
cap case where a share passes but `vsP3.7` is over 2.0. The existing `PART_SHARE['P5.2'] === undefined` assert stays.
**A later change to a P6 share in code needs a recorded Opus or owner decision**, as a share change does now.

## 2. Q2: bank 4
- **What the run is** [R]:
  - `bank4-text.asm:1949-1951` ends the code with `ASSERT $ <= B4_E_ERRVIEW` and `DS B4_E_ERRVIEW - $, $FF`.
  - The entry table follows, from `B4_E_ERRVIEW EQU $3FC9` up to `B4_E_ED_LEAVE EQU $3FFC` (`ln_text.inc:49-69`). New
    entries are added downward.
  - So `$3B51-$3FC8` (1,144 B [M]) is the bank's free room, not padding for watched addresses. Code grows into it from
    `$3B51`, and each new entry slot takes 3 B from `$3FC8` down.
  - The image check agrees: the only `$FF` runs of 64 B or more are bank 0 `$2CE9`+4,887, bank 2 `$2450`+7,088, bank 3
    `$354B`+2,741, bank 4 `$3B51`+1,144, bank 5 `$3342`+3,262 and bank 6 `$2C22`+5,086 [M].
- **Watched addresses inside the gap** [R `watched-addresses.json`, `t1:p33-banks-watched`]: `$3D00`, `$3D03` and
  `$3D06` (`RETURN_DOOR`, `CHANNEL_OUT`, `CHANNEL_IN`, kind fetch). New bank-4 code that crosses `$3D00` must put data
  (a `DB` table, which the scan skips) or a pad (9 B at most) over `$3D00-$3D08`.
- **What the P6.1 note must measure first, on the base listing `out/build/banks/4/bank.lst`:**
  1. the gap from the last code or data byte to `B4_E_ERRVIEW` (expected 1,144 B);
  2. how the three watched addresses will be covered (data or pad, and its bytes);
  3. how many new entry slots P6.1 needs (3 B each);
  4. a byte budget per place, with each piece in the bank where it runs:
     - the editor, the line store, block split and merge, and `LIST`: bank 4;
     - the compile-time source reader: bank 3. `CHUNK_REFILL` is already there (`out/build/banks/3/bank.sym`,
       `$22D5` [R]), and bank 3 is shown while the compiler runs. Its bytes count with P6.2's 1.5K in banks 2-3, against
       bank 3's 2,741 B;
     - `LOAD`/`SAVE` of 255-character `.BAS` lines: bank 6;
     - manager calls: bank 0, only if the manager itself changes;
     - HOME and slot 0: hooks only, within Q5's cap of 60 B;
  5. the L7 literal check in the compiler: bank 3.
- **Cap** [G]: bank 4 is at most **1,024 B** (PLAN's 1K), with entries and pads included. That leaves at least 120 B of
  the gap for later P6 fixes.
- **Overflow:** if the estimate is over 1,024 B, run an Opus size review first (night rule 3). Code that is still left
  over goes to **bank 2** by far call:
  - bank 2 is the largest free space (7,088 B), and P6.2 and P6.5 together take at most about 1.7K of it;
  - the code there runs only at edit time, so no speed row pays for the far call;
  - not bank 5 (graphics and `FILL`) or bank 0 (run-time heap and manager; P6.4's spill may need it).
- **PLAN meaning:** unchanged. "1K bank 4" holds. A fact line may be added to the P6.1 row: "bank 4 room: the 1,144 B
  gap below the entry table at `$3FC9` [M `f49b69681e3f`]".

## 3. Q3: slot 0
- **Span holes now** (`$FF` runs of 3 B or more in `$13D2-$161F` [M image; R `home.lst` for `$1529`]): `$13F2`+14,
  `$1427`+6, `$14CB`+15, `$1514`+18, `$1529`+49, `$15EA`+19, `$161D`+3, for **124 B**. The `$1529-$1559` hole is
  `DS $155A - $, $FF` after `OP_STRARR_STORE: jp STRARR_STORE_V`. P5.4 moved that body to chunk 1. RUNBOOK_P6's 80 B is
  P5.3's figure [D `P5.3.md:246`], so it is stale.
- **Rooms** [M; guards R `t2:p21-layout:41`]:

  | Room | Free | Guard | Spare |
  |---|---|---|---|
  | 1 | 57 B | 57 | 0 |
  | 2 | 153 B | 140 | 13 B |
  | 3 | 63 B | 29 | 34 B |

  So about 171 B of slot 0 is usable without lowering any guard, though in pieces.
- **Approach for the P6.3 note** [G]:
  1. Keep slot 0 for code that must be there:
     - code a bank calls directly. Banks reach slot 0 but not chunk 1 [D `P5_size_review.md:22`];
     - bytes inside a pinned handler (`$0CD5-$2009`, Leap addresses [D `P5_size_review.md:7`]).
  2. A pinned jump or call handler that grows becomes `jp` to chunk 1, which is the P5.4 pattern. It costs 3 B at the
     site and +10 T a taken jump, inside the Q1 loops share. Chunk 1 is shown during `RUN`, so the keep-together rule
     holds [D PLAN 5.1 P4.3].
  3. New slot-0 routines go in the holes, the largest first (49 B, 19 B, 18 B, 15 B, 14 B). New names go in
     `t2:p21-layout`'s allowed list.
  4. Slot-0 cap: **100 B** (PLAN's 0.1K). HOME bytes are counted against Q5's 200 B for P6.3.
- **Size review:** only if the note's slot-0 estimate is over 124 B, or its HOME estimate is over 200 B. A review run
  now would have nothing measured to review. The 0.1K is PLAN's estimate [G], made before the jump encoding was
  designed.

## 4. Other decisions (Q4-Q7): reasons
- **Q4.** By night, Opus does not loosen a cap the owner set (2026-12-11) and kept (2026-12-13), and that the P5.4
  code review upheld. An
  overrun of a share or cap after one lever is a hard stop that Opus cannot override (night rule 4). The Q1 shares make
  an overrun unlikely, and Q6 brings the risk forward to P6.0. For the owner by day:
  - the cap began as the total of the P4 loop-class shares (PLAN 6.1);
  - in P6, applied to compile rows, it leaves 0.74 points where PLAN planned +25%;
  - my recommendation is 5.0 points for compile rows, keeping 2.0 for run rows.
- **Q5.** At 1,450 B, HOME is 557 B above its minimum [M: the `$FF` run below `SHIM_START` `$3F7F`]. P6.3 and P6.4 are
  the run-path parts that must use HOME. The others can live in banks. Without caps, the first part could take what
  P6.3 needs. P7 onwards also needs HOME, so a size review before P7 is likely; that is noted, not decided here.
- **Q6.** Without a stated criterion, the fresh Sonnet agent at level L would have to invent one. The 200 remaps a frame
  comes from PLAN 6.2. A rough figure: 360 lines x 2 remaps in about 113 compile frames is about 6 a frame [C], far
  under 200. So the real test is (b), the compile cost. P6.0's table should include the 12 speed programs as well as
  the corpus, so (b) can be read directly.
- **Q7.** A pre-approved improvement (night rule 2) is allowed, not required. Leaving it out keeps P6.2's scope and its
  0.35 compile share.

## 5. PLAN 6.1 fact edit (insert after the "P5 shares" bullet)
```
- **P6 shares (Opus, 2026-12-15, the first question of RUNBOOK_P6 section 9, under the owner's nighttime rules;
  `docs/parts/P6_first_question.md` Q1).** Points of Leap, row by row against the previous part's reference. The 2.0
  cap per row against `ref-p37.json` still binds and is not changed; at P5.6 it leaves `compile-sum` 0.743,
  `compile-long` 0.864 and `proc-fib` 2.754 points [M P5.6.md], so each row's shares add up to less than its headroom.
  Held in `tests/t5/core.mjs` `PART_SHARE` from P6.1.

  | Part | Rows it may slow | Other run rows | Compile rows |
  |---|---|---|---|
  | P6.0 | 0 | 0 | 0 |
  | P6.1 | - | 0.1 | 0.25 |
  | P6.2 | - | 0.1 | 0.35 |
  | P6.3 | loops 2, `proc-fib` 1.25 | 0.5 | 0.05 |
  | P6.4 | `proc-call` 1, `proc-fib` 1 | 0.1 | 0 |
  | P6.5 | - | 0 | 0.05 |
  | P6.6 | - | 0.1 | 0 |
  | P6.7 | 0 | 0 | 0 |

  While the 2.0 cap binds compile rows, the P5-P6 column's compile +25% cannot be reached; whether compile rows keep
  the 2.0 cap in P5-P6 is the open owner ruling above ("P4.4's gain is kept for P5-P6") (`P6_first_question.md` Q4).
```

## 6. Corrections for RUNBOOK_P6 (facts, for the caller to apply)
- **Section 1, bank 4 row:** "1,144 B free: the gap `$3B51-$3FC8` below the entry table at `$3FC9`; the tail past the
  table has 1 B. Watched `$3D00`/`$3D03`/`$3D06` lie inside the gap" [M, R].
- **Section 1, slot-0 line:** "span holes 124 B (14, 6, 15, 18, 49, 19, 3) on `f49b69681e3f`; rooms 2 and 3 have 13 B and
  34 B above their guards" [M].
- **Section 4:** the proposal table is replaced by Q1. **Section 5, conflicts 1-3:** answered here. Conflict 1 still
  has Q4 open for the owner.
