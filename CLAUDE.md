# LeapNext

A new Leap V2 BASIC ROM for the Hardware-IDE machine (SCLD 2 only, banked ROM and RAM, SD card `c:`, no tape, no ULAplus,
packages built in). Architecture: `docs/PLAN.md` (PLAN.md rev 1, owner-approved 2026-12-10). Procedure: `docs/RUNBOOK.md`.
Ids follow PLAN 0.1: H1-H4 = Hardware-IDE changes only; Rev1-xx = review findings; OD1-OD18 = owner decisions.

## Read order
1. `docs/STATUS.md` (current state, open decisions, Fable use log)
2. `docs/PROJECT_PLAN.md` (part status table)
3. The current part's row in `docs/PLAN.md` section 5.1 and its note `docs/parts/Pn.m.md`

## Hard rules
- **Never change `~/2068-Leap` or `~/Projects/2068-Hardware-IDE`** (build, edit, run tests in, or `git` write) without the
  owner's approval. Read-only access is fine. Build from `vendor/hw-core` and `vendor/leap` (copies of HW `3a7dc82`
  and Leap `29356c7`; the pins are in `tools/pin.mjs`).
- The only approved change there is **part H1** (LeapNext as a lab/Pi ROM choice, approved 2026-12-10): after P3.7,
  under HW's own `CLAUDE.md`, limited to PLAN 8's H1 row. H2, H3 and H4 are not approved.
- **Do not commit or push** unless the owner has said so.
- Write only inside `~/Projects/LeapNext`.
- Do not invent facts; mark claims as read in source, taken from a document, or a design choice (PLAN's marks).
- Stop and ask on: an owner decision, a baseline mismatch, any need to change the two existing projects (RUNBOOK section 7).
- A test failing twice goes to Opus first, and a new test still being written may be corrected (RUNBOOK section 7).

## Models
- The main session is the orchestrator: it plans, hands work to agents, checks their key claims and reports (owner,
  2026-12-22).
- Sonnet builds every part. Routine work (searches, code sweeps, test runs, wording) goes to lower-cost agents such as
  Haiku.
- An Opus session reviews **all design work**, at every part level (owner, 2026-12-22).
- An issue the orchestrator cannot resolve goes to Opus for review (owner, 2026-12-22).
- Code review follows the part's level (PLAN 5.0): F and C = Opus; L = light check by a fresh Sonnet agent (tooling and
  speed-check parts). Where PLAN 5.0 has Sonnet checking a design note, Opus reviews it instead.
- Anything above Opus (Fable) needs the owner's approval. Exception: after the runbook has started, and only for a
  specific problem Opus has called "cannot reasonably fix" in writing; record it in the STATUS.md Fable use log.
- Name the model in every subagent call. No fork without asking the owner.

## Tests
- Impacted tests only, run once: `node tests/run.mjs --all --jobs N`. Read only `out/tests/summary.txt`.
- One full run a step, after the code review fixes; small fixes between steps wait for it (RUNBOOK 12.1).
- Choose N by measuring the load first; 6 only when the machine is idle (RUNBOOK section 5).
- Never rerun unchanged code; `--force` only with a recorded reason. Details: `docs/TEST_PLAN.md`.

## Conventions (only as PLAN states)
- Assembler: sjasmplus, via `node tools/build.mjs`. Tools and tests: Node `.mjs` scripts (`tests/run.mjs`, `tests/speed.mjs`).
- The HW core is pinned in `vendor/hw-core`; no simulator change is needed for LeapNext (PLAN 0 item 1).
- Nothing else about style is fixed yet; do not assume.

## Machine rules from Hardware-IDE (its CLAUDE.md)
- FPGA feasibility is required: LeapNext adds no hardware and must stay FPGA-neutral (PLAN 1.3).
- One machine, three forms: browser simulator, Pi 400, FPGA. Every feature must work on a Pi 400 (top speeds optional).
  Say "not tried on a Pi 400" until it has been.
- Hardware facts come from HW docs and the TS2068 Technical Manual; mark documented, consensus or unknown.
- Owner's typed test with real keys and screens looked at (T6) is kept: from the end of P4 (the first phase end after
  H1), at every phase end.
