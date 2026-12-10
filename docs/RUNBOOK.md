# LeapNext runbook: building the ROM session by session

Applies to every Claude session in this folder.
- Architecture and parts: `docs/PLAN.md` (**PLAN.md rev 1**). Do not copy it into notes; cite its sections.
- Part list and states: `docs/PROJECT_PLAN.md`.
- Tests: `docs/TEST_PLAN.md`.
- Current state: `docs/STATUS.md`.

Ids follow PLAN 0.1: H1-H4 are Hardware-IDE changes only, and review findings are Rev1-xx.

## 1. Hard rules
- Nothing is committed or pushed unless the owner has said so (in this session, or in `STATUS.md` as a standing
  order).
- **No change is ever made to `~/2068-Leap` or `~/Projects/2068-Hardware-IDE` without the owner's approval.** Both are
  read-only here: no edit, build, test run, `git` write or file creation inside them. LeapNext builds from its
  `vendor/` copies (P0.1), never from the live trees.
- **The one approved exception is part H1** (approved 2026-12-10). It is done after P3.7, in the HW repo, under HW's
  own `CLAUDE.md`. It covers only the files listed in PLAN 8's H1 row. H2, H3 and H4 are **not** approved.
- Write only inside `~/Projects/LeapNext`.
- Do not invent facts. Mark each claim as PLAN does: read in source, taken from review or survey, or a design choice.
- Do not rerun tests whose inputs have not changed (TEST_PLAN section 5).

## 2. Start of a session
Read in this order, stop reading when you have the state:
1. `CLAUDE.md` (project root)
2. `docs/STATUS.md` (where the work stands, open decisions, Fable use log)
3. `docs/PROJECT_PLAN.md` (the status table: find the first part not "done")
4. The current part: its row in PLAN section 5.1, the PLAN sections it cites, and its design note `docs/parts/Pn.m.md`
   if it exists.

Then check, before touching anything:
- [ ] `git status` in LeapNext: is the tree as STATUS.md says?
- [ ] Pins (after P0.1): `vendor/hw-core` and `vendor/leap` hashes match those recorded in STATUS.md.
- [ ] Is a decision for the owner open that blocks this part? If yes, stop and ask (section 7).

## 3. Model policy (exact)
| Role | Model |
|---|---|
| Build every part | **Sonnet** |
| Routine work: surveys, doc sweeps, status lines, running the test commands and reading `summary.txt` | **Haiku** |
| Review each part's design note (before coding) and each part's code (before commit), at the part's level | **Opus** (the owner authorised both, PLAN 5.0) |
| Light checks (level L) and the note check of level C | **Sonnet**, a fresh agent that is not the builder |
| Anything above Opus (Fable) | **needs the owner's approval**, with the one exception below |

**Review levels** (PLAN 5.0; each part's level is in PROJECT_PLAN section 4):
| Level | Plan review | Code review |
|---|---|---|
| **F** | Opus | Opus |
| **C** | fresh Sonnet: checks the note against appendix A | Opus |
| **L** | fresh Sonnet: checks the note | fresh Sonnet: checks the output against the note's pass criteria |

Level L parts: P0.1, P0.2, P0.2b, P1.2, every speed check (P2.6, P3.7, P4.6, P5.6, P6.7, P7.3, P8.4, P9.3, P10.4, P11.1,
P12.8), P6.0 and P11.2. Level C: P0.5. Every other part, H1 included, is level F.

**Exception for Fable.** Only once the runbook has started (the first part has begun), and only when Opus has given a
**written "cannot reasonably fix" verdict for a specific problem**, Fable may be used for that problem alone.
- Put Opus's verdict in the part's review file (`docs/parts/Pn.m.review.md`) and quote the problem in one sentence.
- Record the use in the "Fable use log" of `docs/STATUS.md` (date, part, problem, Opus verdict file, outcome).
- It covers that problem only; the next problem needs a new Opus verdict.
- No verdict, no Fable. Anything else above Opus is asked first.

Owner's global rules still apply: name the model in every subagent call (never leave it to default); no fork without
asking; no model above Sonnet in a call except the Opus reviews and the exception above.

## 4. The per-part loop
```
design note -> plan review (by level) -> Sonnet build -> impacted tests only -> code review (by level) -> fix -> commit (only if owner has allowed)
```
| Step | Who | What | Output |
|---|---|---|---|
| 1 Design note | Sonnet | `docs/parts/Pn.m.md` from the template (appendix A); cite PLAN sections; list absolute addresses, budgets, risks, acceptance tests by name | the note |
| 2 Plan review | Opus (F) or fresh Sonnet (C, L) | review request (appendix B) with the note and PLAN row only | review file, verdict |
| 3 Fix the note | Sonnet | answer each finding in the note; if a finding needs an owner decision, stop (section 7) | updated note |
| 4 Build | Sonnet | code, build (`node tools/build.mjs`, which runs T0), add the tests named in the note | working tree change |
| 5 Test | Haiku or Sonnet | impacted tests only: `node tests/run.mjs --all --jobs N`; read only `out/tests/summary.txt` | summary lines |
| 6 Code review | Opus (F, C) or fresh Sonnet (L) | review request with the diff, the note, the summary; not the builder's conclusion | review file |
| 7 Fix | Sonnet | fix findings; rerun only what the change affects (the runner decides) | updated tree |
| 8 Close | Sonnet | STATUS.md line, PROJECT_PLAN status row; commit only if the owner has allowed | state "done" |

A part is **done** when its acceptance tests pass and its review findings are fixed (PLAN 5.0).

**Review depth:** reviewers use the "Focus" column of PLAN 5.1 (plan focus / code focus). Where a side says "-", the
reviewer checks the note's pass criteria and says what it checked.

**Order rules:**
- Parts run in PROJECT_PLAN order, one at a time: P0 ... P3.7, H1, P4 ... P10.4, P11, then P12.
- P2.3 allocates every word and opcode of P2-P12 once; later parts only fill handlers.
- Only one builder works at a time. A parallel Haiku sweep may read source, but not write it.
- Each phase's speed check (P2.6, P3.7, P4.6, P5.6, P6.7, P7.3, P8.4, P9.3, P10.4, P11.1, P12.8) must meet its
  PLAN 6.1 column before the next part starts.
- **T6:** from the end of P4 on, ask the owner for the typed test at each phase end (PLAN 7.1). Record the result in
  `STATUS.md`.

**Part H1 (in the HW repo):**
- Follow HW's `CLAUDE.md`, including its own two Opus reviews and its impacted tests.
- Change only what PLAN 8's H1 row lists.
- Copy the three ROM files from `out/build/`.
- Record HW's new HEAD in `STATUS.md`.
- Commit in HW only as the owner allows.

## 5. Running tests
- One command picks the impacted tests and skips the rest: `node tests/run.mjs --all --jobs N`.
- Details, tiers, baseline, skip rule: `docs/TEST_PLAN.md`.
- After the run an agent reads **only** `out/tests/summary.txt` (one line per unit: PASS / FAIL / SKIP with reason, then totals, pins and build id).
- `node tests/run.mjs --why FILE` shows what a change would rerun. `--force` is for a stated reason only.
- A full re-baseline is allowed only in the cases in TEST_PLAN section 7.

## 6. Recording results
After each step update, in this order:
1. `docs/STATUS.md`: one line per part, `date | part | step reached | tests (summary.txt totals) | open findings`.
2. `docs/PROJECT_PLAN.md` status row: plan rev / code rev (`-`, `ok`, `fix`) and state (`not started`, `in progress`, `done`, `blocked`).
3. Review files stay in `docs/parts/` (`Pn.m.review.md`); keep each reviewer's verdict at the top.
4. Any divergence from PLAN (a changed budget, address or part) goes into the part's note under "Changes to PLAN" and
   into STATUS.md. PLAN.md itself is changed only with the owner's say-so.
5. Measured budgets replace estimates in the note (PLAN marks them [G] until measured).

Docs rule (as HW): one STATUS line per part; the rest of the docs at a phase's end.

## 7. Stop rules
Stop, write the state into STATUS.md, and tell the owner when any of these happens:
- [ ] A decision is needed that PLAN or the owner has not made (including PLAN 11 items that block the part).
- [ ] A test fails **twice** (same unit, after a fix attempt). Do not loop.
- [ ] **Baseline mismatch:** the pins do not match, the stock ROM + HW `commands.bin` or Leap no longer reaches its prompt
  on the pinned core, the oracle differs from a recorded run without an `expected_diffs.json` line.
- [ ] **Any need to change the two existing projects** (`~/2068-Leap`, `~/Projects/2068-Hardware-IDE`) other than
  part H1, even a doc fix. H2-H4 are not approved.
- [ ] More than 8 command banks would be needed (that would need H3, which is not approved).
- [ ] A phase is over its speed budget (PLAN 6.1/6.2): fix or owner ruling.
- [ ] A reviewer finding needs an owner decision, or Opus gives a "cannot reasonably fix" verdict (section 3: only then may Fable be used).
- [ ] A needed hardware behaviour would not be buildable in an FPGA, or would not work on a Pi 400 (HW rules).

## 8. Handoff checklist (end of every session)
- [ ] STATUS.md: date, part and step reached, what changed, what is next, tests run (summary totals), open findings.
- [ ] PROJECT_PLAN.md status row updated.
- [ ] No half-written part: either the working tree builds and its tests pass, or STATUS.md says exactly what is broken.
- [ ] Fable use log updated if Fable was used.
- [ ] Decisions waiting for the owner listed in STATUS.md (not only in chat).
- [ ] `~/2068-Leap` and `~/Projects/2068-Hardware-IDE`: `git status` and HEAD are unchanged.
  - LP HEAD is `29356c7`; its tree was already dirty.
  - HW HEAD is `51796b6` and clean, or, after part H1, the HEAD recorded in `STATUS.md`.
  - The pinned copy in `vendor/hw-core` stays at `51796b6` unless the owner re-pins it.
- [ ] Nothing committed or pushed unless the owner said so; say in STATUS.md that the tree is uncommitted.

---

## Appendix A: design note template (`docs/parts/Pn.m.md`)
```
# Pn.m <name>
State: draft | plan-reviewed | built | tested | code-reviewed | done
PLAN row: section 5.1 row Pn.m. Sections used: ...
## Goal and interfaces
(what it does; entry points, registers in/out, banks, tokens/opcodes it fills)
## ROM and RAM budget
(PLAN budget; this note's estimate; measured later)
## Absolute addresses touched
(every fixed address, slot register, port; confirm none is a watched address, PLAN 1.3 and R9)
## Switch and interrupt rules
(which of R1-R9 apply; mapper shadow discipline; $27 use)
## Compatibility and expected diffs
(what changes versus the oracle; lines for expected_diffs.json)
## Risks
## Acceptance tests (by name)
(tier, name, machine: 128K / 512K / 1,792K, expected result)
## Tiers to run
(which of T0-T6, and why)
## Changes to PLAN
(none, or what and why)
```

## Appendix B: review request template (send to Opus)
```
Review type: PLAN (design note) | CODE (diff)
Part: Pn.m <name>. Review focus from PLAN 5.1: "<plan focus / code focus>"
Read: docs/parts/Pn.m.md, PLAN section 5.1 row, the PLAN sections the note cites
       [CODE only] the diff (git diff / file list), out/tests/summary.txt
Do not read or edit ~/2068-Leap or ~/Projects/2068-Hardware-IDE except to check a cited fact (read-only).
Questions:
1. Does it meet the goal and the budget? Is any address, register or bank use wrong or unverified?
2. Which rules R1-R9 (PLAN 1.8) and the slot-0 invariant (PLAN 1.3) does it touch, and does it keep them?
3. [PLAN] Are the acceptance tests enough and named? [CODE] Do the tests prove what the note says?
4. Is each claim marked as read, taken from a document, or a design choice?
Output: verdict (APPROVE / APPROVE WITH CHANGES / REJECT); findings ranked critical / high / medium / low, each with
evidence (file:line) and a fix; list "could not verify". If a finding cannot reasonably be fixed, say
"CANNOT REASONABLY FIX" and name the specific problem (this is the only trigger for Fable use, RUNBOOK section 3).
Write to docs/parts/Pn.m.review.md (PLAN or CODE heading).
```

## Appendix C: STATUS.md line (format example, not a real result)
`2026-12-10 | P0.1 | step 5 tests | summary: 12 PASS 0 FAIL 9 SKIP | open: P0.1 review finding 1 (fixed)`
