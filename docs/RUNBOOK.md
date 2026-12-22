# LeapNext runbook: building the ROM session by session

Applies to every Claude session in this folder.
- Architecture and parts: `docs/PLAN.md` (**PLAN.md rev 1**). Do not copy it into notes; cite its sections.
- Part list and states: `docs/PROJECT_PLAN.md`.
- Tests: `docs/TEST_PLAN.md`.
- Current state: `docs/STATUS.md` (one page); everything older: `docs/STATUS_HISTORY.md`.
- **From P6.2b on, section 12 rules.** Where it differs from sections 2 to 11, section 12 applies.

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
P12.8), P6.0 and P11.2. Level C: P0.5 and P2.5 (P2.5 by the owner's say-so, 2026-12-10). Every other part, H1 included, is level F.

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
- Parts ran in PROJECT_PLAN order, one at a time, up to P6.4. From P6.2b on, the order is the 13 steps of PLAN 5.3.
- P2.3 allocates every word and opcode of P2-P12 once; later parts only fill handlers.
- Only one builder works at a time. A parallel Haiku sweep may read source, but not write it.
- **Speed-ups (owner's say-so, 2026-12-10):**
  1. A design note measures its own sizes in a scratch copy and runs a few targeted checks; it does **not** run the
     full suite in scratch (step 5 runs it once, on the built tree).
  2. When a plan review has no owner decision, steps 3 and 4 may be one Sonnet run: answer the findings in the
     note, then build. Stop (section 7) if a finding needs the owner.
  3. Design notes (documents only, no code) for the next one or two parts may be written, and their plan reviews
     run, while the current part is built or tested. A note cites names and interfaces, not addresses that the
     current part has not fixed yet, and is re-checked against the current part's "As built" before its own build.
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
- **Jobs** (owner, 2026-12-22): measure before every full run, never assume. Look at `uptime`, `nproc` and the process list (`ps -eo pcpu,pid,args --sort=-pcpu | head -15`), including other sessions' tests and FPGA benches or simulations. The machine is idle when no such work is running and the 1-minute load is below 2: then `--jobs 6`. Otherwise `--jobs` = the free cores (`nproc` minus the load, rounded), at least 2 and at most 4. A session being open is not load; a running process is. Watch memory.
- A full re-baseline is allowed only in the cases in TEST_PLAN section 7.

## 6. Recording results
After each step update, in this order:
1. `docs/STATUS.md`: replace what changed and keep it to one page. The part-log line, `date | part | step reached | tests (summary.txt totals) | open findings`, goes at the end of `docs/STATUS_HISTORY.md`.
2. `docs/PROJECT_PLAN.md` status row: plan rev / code rev (`-`, `ok`, `fix`) and state (`not started`, `in progress`, `done`, `blocked`).
3. Review files stay in `docs/parts/` (`Pn.m.review.md`); keep each reviewer's verdict at the top.
4. Any divergence from PLAN (a changed budget, address or part) goes into the part's note under "Changes to PLAN" and
   into STATUS.md. PLAN.md itself is changed only with the owner's say-so.
5. Measured budgets replace estimates in the note (PLAN marks them [G] until measured).

Docs rule (as HW): one STATUS line per part; the rest of the docs at a phase's end.

## 7. Stop rules
Stop, write the state into STATUS.md, and tell the owner when any of these happens:
- [ ] A decision is needed that PLAN or the owner has not made (including PLAN 11 items that block the part).
- [ ] A unit fails twice. **Existing unit:** it goes to Opus, whose ruling is followed and logged in `STATUS_HISTORY.md`. **New unit** (it counts as existing after its first PASS): the orchestrator may correct mistakes in the test; each corrected value must come from the note, the source or another unit, never just from the failing output; after three failed runs, or if the ROM may be wrong, it goes to Opus. The owner is asked only if Opus cannot resolve it, or a check would be removed or weakened, or approved behaviour would change (owner, 2026-12-22). Do not loop.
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

## 9. Autonomous run: P2.2 through P3.7 (owner's order, 2026-12-10)
Applies until P3.7 is done. The owner may be away; do not wait for them except at a stop in this section.

**Order of parts:** P2.2, P2.3, P2.4, P2.5 (level C), P2.6 (L), P3.1, P3.2, P3.3, P3.4, P3.5, P3.6, P3.7 (L). Then **stop**.
Do not start H1 (it is in the HW repo and needs its own say-so) or P4.

**Per part**, follow section 4 with the speed-ups of section 4:
1. Design note by Sonnet (sizes measured in a scratch copy; no full suite in scratch). A note for the next one or two
   parts may be written while the current part builds; it reads committed source (`git show HEAD:...`), not the live
   tree, and never runs the build or the tests (one builder owns `out/`).
2. Plan review by level (F: Opus; C and L: a fresh Sonnet). Name the model in every call; no fork.
3. Answer the findings in the note, then build (one Sonnet run if no finding needs the owner).
4. Haiku runs `node tests/run.mjs --all --jobs 8` once, reads only `out/tests/summary.txt`. T5 speed check at each
   phase end (P2.6, P3.7).
5. Code review by level; Sonnet fixes; rerun only what the runner says is impacted.
6. Close: note State `done`, the STATUS.md part-log line, the PROJECT_PLAN row, the START HERE block in STATUS.md
   (what is done, what is next, what is uncommitted). Then **commit in LeapNext** (standing order, STATUS.md) with a
   message in the style of the earlier commits and the attribution line the harness gives. Never push.
   A part is committed only when: the full run shows 0 FAIL, review findings are fixed, the build is clean and the tree
   holds nothing half-written. Commit the part's files and its docs together; never `.claude/`, `out/` or `vendor/`.
7. Continue with the next part without waiting.

**Review depth for P3.x:** these parts change the screen and the chip; for each, the plan reviewer checks the chip
state ownership and the R1-R9 rules (PLAN 1.8) first, and the code reviewer checks every exit path and every
interrupt-latch case. A part that moves the pixel hash or row 23 gets its `expected_diffs.json` lines made by a
generator, as P2.1 did, never by hand.

**Stop, write the state into STATUS.md START HERE, and wait for the owner when:**
- any stop rule of section 7 fires (an owner decision, a test failing twice, a baseline mismatch, a need to change
  `~/2068-Leap` or `~/Projects/2068-Hardware-IDE`, more than 8 command banks, a speed budget overrun, a finding needing
  the owner, a hardware behaviour that an FPGA or a Pi 400 could not do);
- a P2.6 or P3.7 speed check is over the PLAN 6.1 column (fix once; if still over, stop for a ruling);
- a PLAN.md edit is needed beyond the owner's say-sos so far (P2.5 level C, the speed-ups; the list under each note's
  "Changes to PLAN" waits for the owner and is only collected, not applied);
- an Opus review says "cannot reasonably fix" (section 3 Fable exception applies: record it in the Fable use log);
- the context or the session cannot continue: write START HERE first.
Do not loop on a failure and do not skip a review to save time. A skipped step is a stop.

**Finish line (P3.7 done and committed):** write the START HERE block (parts done, commit ids, free ROM by image,
speed figures, the open owner questions collected in STATUS.md, the list of "Changes to PLAN" waiting for the owner),
say H1 is next and needs the owner (HW repo, its own `CLAUDE.md`, two Opus reviews there), say T6 and the Pi 400 run
come at the end of P4, and stop.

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
(tier, name, machine: 512K / 1,792K, or 128K for a refusal test; expected result)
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

## 10. Overnight run, 2026-12-11 to 12-12 (owner's order: "make sure for the night we have a runbook")
**Goal:** finish P4.1, put LeapNext on the Pi dev card, run P4.2 to P4.5 (with P4.4b) one part at a time, stop before the P4.6 hand-off. Everything below is inside RUNBOOK sections 1-7 and the CLAUDE.md hard rules; this section only orders the work and adds stop rules.

**Order**
1. **Finish P4.1.** Wait for the one full run (`node tests/run.mjs --all --jobs 4`, never 8) and read only `out/tests/summary.txt`. Then once: `node tests/speed.mjs --part P4.1` (check "delta against P3.7" is 0 and the 13 budgets are unchanged, and that the T5 units ran, not SKIP). Write the note's "As built", the STATUS line and the PROJECT_PLAN row. Opus code review (level F), Sonnet fix pass (rerun only what changed), then a local LeapNext commit (standing order). Record in STATUS: `F5_TCH` stays through P4, P5.1 moves it (census slot-7 balance +182 B).
2. **Pi dev card (in the reader as `/dev/sdb`, disk id `eaf9aa7c`, as the last write left it (2026-12-15); the id changes with every write, and the wrapper accepts the ids its own writes left, so `--check` shows the current one, checked with `ts2068-write-card --check`).** Only after the suite has ended (memory): `sudo -n /usr/local/sbin/ts2068-build-image` (builds from committed HW files, HEAD `4eb3077` or later), then `sudo -n /usr/local/sbin/ts2068-write-card` (it refuses anything but the registered spare card and reads back). Never write any other disk. Report the image id. The card boots as the stock 2068: owner presses F9 and picks "LeapNext (new Leap V2)" (needs SCLD 2 + 512K, set by the lab). Not tried on a Pi 400 until the owner has run it.
3. **P4.2 (Part A), P4.3, P4.4, P4.4b, P4.5, one at a time** (owner ruling 2026-12-12: Part B of P4.2 is the new part P4.4b, between P4.4 and P4.5) (each: note, Opus plan review, one Sonnet run that answers findings and builds, one `--all --jobs 4`, `speed.mjs --part Pn.m`, Opus code review, fix pass, local commit). Writing a note ahead for the next part is allowed (RUNBOOK 4 speed-up 3). A parallel Haiku sweep may read, not write.
4. **STOP before P4.6.** P4.6 closes the phase: the owner's first T6 (typed test, real keys, screens looked at) and the first Pi 400 run come after it. Do not start P5.

**Speed rules for P4 (owner, 2026-12-11; STATUS rulings Q1/Q2)**
- Shares of the +3.01% loop-class limit, per part: P4.4 <= 1.3 points, P4.3 <= 0.5, P4.4b <= 0.1, P4.5 <= 0.1 (over = the part stops), P4.2 0, P4.6 0 (total 2.0). Up to and including P4.4 read "delta against P3.7". **Owner ruling 2026-12-12:** at the end of P4.4-2 run `node tests/speed.mjs --make-ref P4.4`; P4.4b and P4.5 are judged row by row against that reference; "delta vs P3.7" stays as information, with 2.0 per row as the cap.
- **Owner ruling 2026-12-13:** at each part's close run `node tests/speed.mjs --make-ref <part>` (after that part's `--part <part>` run of the same build). Each later part is judged against the previous part's reference (close order, `tests/t5/refs.json`) with its own share; the 2.0 cap against `ref-p37.json` stays and that file is not rewritten. P4.6 is judged against P4.5 (PLAN 6.1).
- P4.4 runs as P4.4-1 (steps 0-3) and P4.4-2 (steps 4-5), each with its own full run, code review and commit; T5 after steps 2, 3, 5 and at the end of each half. Step 0 counts the harness files to edit (over 30: stop).
- Over a share: ONE attempt with levers that cost no slot-0 bytes and change no behaviour (direct calls into the shown run bank G9; mapper shadows that skip the OUT; float core in the run bank; moving a hot pair together). Still over: STOP and ask the owner. Levers that spend slot-0 room (hot opcodes, gate fast paths) always need the owner first.
- Keep-together rule (ruling B): during RUN the hot set lives in slot 0 plus one slot-1 unit, reached by plain CALL; a pair crossing two slot-1 units needs a recorded owner ruling. P4.4 must fix the EXROM-to-chunk-1 pair (`VM_NUM_TO_TEXT` -> `V2_EXROM_ENTRY`, +1.32% at 189 T in `str-concat`, P4.1 census).
- P4.3 measures its own mapper with `t1:p41-mapper-cost` before it is built.

**Stop and wait for the owner (RUNBOOK 7), do not guess**
- an owner decision; a test failing twice; a baseline mismatch; any need to change `~/2068-Leap` or HW beyond H1; a speed share exceeded after the one attempt; a review verdict REWORK; a finding Opus calls "cannot reasonably fix" (Fable needs the RUNBOOK 3 exception and a STATUS log entry; do not use Fable otherwise); anything touching a disk other than the dev card.
- Opus findings that need no owner decision are fixed, not stopped for.

**Hard limits for the night**
- No push, in either repo. Commits only: LeapNext parts (standing order) and nothing in HW (H1 is committed; no further HW change without the owner).
- Models: Sonnet builds, Haiku runs/reads, Opus only for the authorised plan and code reviews; name the model in every call; no fork; stop each agent once its report is in (finished agents keep re-delivering).
- One full `--all --jobs 4` per part, only the impacted tests, no reruns of unchanged code.
- Every figure stays "not tried on a Pi 400" until the owner has run it.
- `.claude/` is never committed.

**At every stop, and at the end of the night:** update `docs/STATUS.md` (START HERE: what is done, build id, commit, what the owner must decide or do) and `docs/PROJECT_PLAN.md`; list open owner items first.

## 11. P4.4 to P4.6 around the Pi (2026-12-12; the Pi 400 is not reachable until Monday afternoon, 2026-12-14)
Sections 1-8 apply. The stop rules, speed rules, model rules and "no push" of section 10 still apply. This section
replaces section 10's order and its dev card step.

### 11.1 Weekend: no Pi needed
| Step | Work | Done when |
|---|---|---|
| 1 | P4.4-1 (steps 0-3): fix failing units, Opus code review, fix pass | full run 0 fail, `speed.mjs --part P4.4` in limits, local commit |
| 2 | P4.4-2 (steps 4-5), own full run and code review. First settle the editor's `EDITOR_REDRAW_HOOK` / `EDITOR_NAV_HOOK` calls back into the shell (gate them, or the editor stays in HOME; stop for the owner if PLAN's row cannot be met) | as step 1, then `node tests/speed.mjs --make-ref P4.4`, commit |
| 3 | P4.4b (run-time region, paged 1K stack; share 0.1) | the per-part loop (section 4), commit |
| 4 | P4.5 (address view, 512K refusal screen, `OUT 47` guard; share 0.1) | the per-part loop, commit |
| 5 | Update STATUS.md with the build id and the test list of 11.2, tell the owner, **and carry on** (11.5) | owner told |

### 11.2 Owner's typed test (T6), browser simulator on this computer
Needs P4.5 committed, or whatever is committed when the owner wants to test.
1. **ROM refresh (part of H1, in HW, under HW's `CLAUDE.md`):** copy the three `leapnext-*` files from `out/build/` to HW
   `roms/`, update the build id, hashes and known limits in HW `roms/README.md`, run HW `tests/leapnext.mjs`. If the
   bank file's size or bank count differs from 56K / seven banks, check the lab loads it; any other HW change stops.
   **No HW commit without the owner's say-so.**
2. Owner: `cd ~/Projects/2068-Hardware-IDE && node tools/serve.mjs --open`, ROM dropdown, "LeapNext (new Leap V2)".
3. Type and look:
   - boot screen; type, edit, `LIST` and `RUN` a program of 20 or more lines;
   - a compile error: the line number shown is the right one;
   - loops, `PROC`, strings, arrays, float maths (`SIN`, `SQR`, `STR$`, `VAL`);
   - `MODE` changes, `INK`/`PAPER`, `PRINT` scrolling; `PLOT`, `LINE`, `CIRCLE`, `FILL` (and `BREAK` during `FILL`);
   - `SAVE`, `LOAD`, `VERIFY` on `c:`;
   - F1-F5 and `[ ] \` (known: they type nothing);
   - `OUT 47,0` after `LIST` (from P4.5 it must not crash).
4. Each problem goes in STATUS.md with what was typed. Fix it when found, unless the owner defers it; it does not wait for a phase end.

### 11.3 Monday afternoon: Pi 400
1. **Before Monday:** the HW commit of 11.2 step 1 (owner's say-so), because the image is built from committed HW files.
   Without it the card gets the old P3.7 ROM.
2. Card in this computer's reader: check it with `sudo -n /usr/local/sbin/ts2068-write-card --check` (expect the
   registered spare, disk id `eaf9aa7c`, as the last write left it (2026-12-15); the id changes with every write, and the wrapper accepts the ids its own writes left, so `--check` shows the current one), then `sudo -n /usr/local/sbin/ts2068-build-image` and
   `sudo -n /usr/local/sbin/ts2068-write-card`. Never write another disk. Record the image id. The image holds the
   owner's Wi-Fi password: never upload it.
3. Owner: boot the Pi, F9, pick LeapNext, repeat the 11.2 list, and judge whether speed feels right.
4. Read-only look over ssh if the owner wants it (`ts2068@192.168.8.131`, key `~/.ssh/ts2068_pi_ed25519`; the address
   may have changed, and the Wi-Fi had to be joined by hand last time): temperature, throttling, kiosk service, ROM hashes.
5. Record in STATUS.md what was tried on the Pi 400, with the build id. If P4.5 is not finished, test what is committed
   and call it an early check.

### 11.4 After both
P4.6 (level L): `node tests/speed.mjs --part P4.6 --column P2-P4`, rows judged against the P4.5 reference (owner,
2026-12-13) with the 2.0 cap; `--make-ref P4.6`; fresh Sonnet check; commit. P4.6 and P5 onwards do not wait for T6 or the Pi (11.5).

### 11.5 Speed-ups (owner ruling 2026-12-12: "do 2,4,5")
These replace any earlier text that says otherwise (sections 10 and 11.1-11.4).
- **Typed tests do not block.** At a phase end, report the build id and what to type, then start the next phase. T6 and
  the Pi run are still done at every phase end; problems are fixed when found. All other stop rules (section 7) stand.
- **Related small parts share one full run and one code review.** First case: P4.4b with P4.5. Each still has its own
  build step, local commit after the shared run and review, and its own speed share (run `speed.mjs` after each build).
  Say in STATUS.md which parts are paired; do not pair a part with a speed-critical or unsettled design.
- **Test run time:** measure the slowest units first and report. Do not remove, weaken or skip a test without the
  owner's approval.

### 11.6 Overnight 2026-12-12 to 13 (owner: "yes, approve all four and the Hardware-IDE commit")
**Order:** finish the test speed-up (drop it if not clearly faster) -> P4.4-2 -> P4.4b with P4.5 -> P4.6 -> P4.7 (64-column editor) -> P5.1
onwards. While a part is stuck, write and review notes for later parts.

**For tonight these replace the matching stop rules (sections 7 and 10):**
1. A design question: take Opus's recommendation, record it in STATUS.md and the note, carry on.
2. P4.4-2: if the editor cannot move to another bank, leave it in HOME and carry on.
3. A part over its speed budget (after the one free-lever attempt) or a test failing twice: keep that work uncommitted to
   `main` on its own branch (a local commit on the branch is fine), and work only on what does not depend on it.
4. A test run killed for low memory: restart it once, with fewer jobs.

**Unchanged:** no push; never touch `~/2068-Leap`; no Fable; no test removed, weakened or skipped; no speed budget
changed; anything else needing the owner stops.

**Hardware-IDE (approved):** after P4.5, copy the three `leapnext-*` files to HW `roms/`, update `roms/README.md`
(build id, hashes, known limits), run HW `tests/leapnext.mjs`, and commit locally (not pushed). Nothing else in HW.

## 12. The remaining steps (OD20, owner, 2026-12-16)
Applies from P6.2b to the release. The steps are in PLAN 5.3. The hard rules (section 1), the models (section 3) and every
test stay as they are: no test is removed, weakened or skipped.

### 12.1 What changes
| Subject | Rule |
|---|---|
| **Note** | One note a step, `docs/parts/P<first part>.md`, at most about 2,000 words: goal, interfaces, byte budget for each place, fixed addresses, risks, acceptance tests by name. Measurements go in as a table, not as a narrative |
| **Plan review (Opus)** | Only for memory layout, file formats, interrupts or error handling, and only on the subject PLAN 5.3 names. Other steps are level C: a fresh Sonnet checks the note |
| **Code review (Opus)** | One a step, on the whole diff. Fix the findings in one pass |
| **Speed** | T5 runs once at the step's close. The only speed stops are a row over its PLAN 6.1 limit against Leap, and boot over 90 frames. Shares and the caps against `ref-p37` are reported. Add no new `PART_SHARE` entry |
| **Tests** | **One full run, last** (owner, 2026-12-22). Before the code review: T0, the new and edited units alone, then `--tier t3c --tier t3r`. After the fix pass: one `--all`, then T5. The step closes only on 0 fail. A later ROM change reruns what the runner selects, and Opus checks its diff |
| **Small fixes** | A small fix between steps gets T0, its own units and T3, and is marked "full run pending" in STATUS until the next step's full run. No card or ROM refresh is made while one is pending |
| **Test counts and lists** | If a count or address list is out of date, renew it with a reason. Move code only for a ROM reason |
| **Failing units** | Section 7 |
| **Commits** | One commit for each word or part inside a step, so a fault can be traced, with the note's short "As built" |
| **Recording** | STATUS stays one page. The part-log line goes to `STATUS_HISTORY.md` |
| **Temporary rules** | Any pin, cap, reserved gap or interim limit is written with the step that ends it. That step removes it or renews it with a reason |

### 12.2 One step
1. Write the note. The next step's note may be written while this one is built (section 4, speed-up 3).
2. Plan review or note check, by level. Answer the findings and build in one run if none needs the owner.
3. T0, new and edited units alone, T3c and T3r, then the Opus code review.
4. One fix pass, then one full run (`--all`) and T5.
5. Commit, push, `--make-ref`, and update STATUS.

At the end of steps 2 to 6 and at step 13, ask the owner for the typed test (T6). It does not block the next step.

### 12.3 Removing the P2.1 address pins (step 1, between stage A and the next stage of P6.2b)
P2.1 kept Leap's address for every symbol in `$0CD5-$2009` so that slot 0 kept usable rooms and few tests reran. Those
reasons have passed. The pins now make each changed routine jump out to chunk 1.

**Tried in a scratch copy of `3708aab` (build `466b24882af5`), not in the tree [M]:**

| Check | Result |
|---|---|
| Free run below the shim | 1,373 B to 2,295 B |
| T3c and T3r | 1,906 pass, 0 fail |
| T2 | 238 pass, 1 fail: `t2:p21-layout` check (3), which is the pin itself |
| T5 | +0 ticks on 13 of 13 rows |
| T1, T4, Pi 400 | **not run** |

**What the trial changed:**
- removed the pads (`DS`) in `exrom_v2_vm_core.asm`, the pads to `$0CD5` and `$1013` in `v2_home.asm`, and the pads that held
  addresses in `memory.asm` (5 B and 401 B), `graphics.asm` (32 B) and `interrupt.asm` (6 B and 2 B);
- removed `ASSERT $ == $0302` in `memory.asm`;
- set the count of `BUILTIN_FN_STICK` and `OP_OUT` in `R3_ALLOW` (`tools/t0.mjs`) to 0, because that code is now in slot 0.

**To build it (level C, its own commit):**
1. Make the same changes. Keep the alignment pads, `$0055`, `$0100` and `SHIM_END`.
2. Retire only the `$0CD5-$2009` part of `t2:p21-layout` check (3). Any other check that names an old address reads it from
   the symbol file instead.
3. **Keep any instruction from starting at `$1A45`**, the one watched address in the moved code that is still live
   (`tools/watched-addresses.json`). In the trial build one does (`cp '-'`); in `3708aab` none does. No check caught it: T0, T2
   and T3 all passed. A fetch there can change command scratch byte 0 from 1 or 3 to 4. Move it with a small pad, and add a
   check that fails if it comes back.
4. Full run with T1 and T4, then T5. The build must be tick-identical to `ref-p64`.
5. Opus code review. It also says whether the 120 B HOME cap of P6.2b, set for the pinned ROM, should change.

### 12.4 The three slow interrupt units
`t4:p33-sel-isr`, `t4:p32-sel-isr` and `t4:p34-sel-isr` took 834, 743 and 326 s in a run of 1,082 s [M, stage 0]. Split each into
several units that together cover exactly the same cases, so they run side by side. Check the case totals before and after.
Do it in step 1 or 2; it changes no ROM byte.

### 12.5 Duties carried into the steps
| Step | Duty | From |
|---|---|---|
| 2 | Class N ends; at least 212 `IF` levels; a 500-arm `ELSEIF` chain; one unit pins the bracket, `IF` and `FOR` maxima | Fable review, 2026-12-16 |
| 2 | `LOAD` releases the code chain, the compile banks and the run data banks at the first successful read. A failed open keeps the program and session | Fable review, 2026-12-16 |
| 2 | **Number display**, its own commit: in the bank-0 formatter, drop trailing zeros after the point, and the point when nothing is left (`65535`, `3.5`). The recorded screens that change (119 hold such a number) go into `expected_diffs.json` as one new class, each one listed; tests with literal decimals get new expected text. Pin `-0.00001`: it prints `0`, not `-0` | owner, OD21 |
| 2 | **`LIST` fix**, its own commit: a line that starts on row 22 shows its remaining rows on the next page; today they are lost (Leap has the same fault; P4.7a code review L1). Add a test with a wrapped line at a page end | owner, 2026-12-16 |
| 2 | **Compiler size review** (Opus, read-only, `shrink-z80` method), after P6.2b is closed and before the compile-bank budget. Two questions: what gets smaller with the same bytecode out, and which cold code can live in a bank with room. First candidate: the statement dispatch (`COMPILE_STATEMENT_LIST`, 603 B), where 40 words cost 430 B in tests and call/jump pairs [M count]; a 2-byte table would save about 280 B [C, not built] and make a new word cost 2 B there, not about 11. Next: one row per fixed-argument statement in place of a stub. T3c proves each change: the bytecode must not move | owner, 2026-12-16 |
| 7 | The step-7 items of OD21, if the compile-bank budget shows room. Each is its own commit, with its differences listed | OD21 |
| 7 | **Deeper bracket nesting**, if the compile-bank budget shows room: raise the compiler's guard (error 60, the Z80 stack floor, at 105 levels; an earlier text said "error 66 at 64 levels"; the operand stack holds 340). **Dropped from step 7** (P12.1 note section 6: more depth needs a compile stack moved out of the room under `$FA00`, a layout change with an Opus plan review); the bracket maximum 105 stays pinned by t2:p65-maxima | owner, 2026-12-16 |
| 2 | The compile-bank budget for steps 3 to 12 | PLAN 5.3 |
| 3 | Returning sprite names come off `tools/removed-symbols.json` | P2.1 |
| 4 | A background failure of another handle during `FS_OPEN`, `FS_CLOSE` or FLUSH; a user `OPEN` or `CLOSE` ended by `BREAK` stays queued | P2.4 code review M1 |
| 9 | Re-pin the Spill depth (10,602) and re-check the 16-bank cap | P6.4 |
| 11 | Boot stays within 90 frames (owner, 2026-12-16); the layout id covers the string heap pages and the `.ARR` format | RUNBOOK_P6 |

### 12.6 Stops
Section 7 and the hard stops of RUNBOOK_P6 section 3 still hold, with one change: "a speed share or cap still over" now
means a row over its PLAN 6.1 limit against Leap, or boot over 90 frames.
