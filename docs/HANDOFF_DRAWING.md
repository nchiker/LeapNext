# Handoff: move LeapNext's drawing to the video chip's commands

Written 2026-12-24, LeapNext `main` (ROM build `e041676ca8f1`, version 3.0.0).

## Owner decision (2026-12-24)
The FPGA session is building the chip's drawing commands. When they are built LeapNext **drops its own routines**: no
fallback and no run-time check of `$40`.

## When
- **Start now, on a branch `drawing`.** The simulator already has all the commands (`$40` reads 3).
- **Do not merge to `main`, and do not refresh Hardware-IDE's ROM, until the FPGA board has them** (its parts G1 to G4;
  recommended here, not yet said by the owner). The board reads 2 today: a ROM without the old routines would not draw
  there. No date is set; board sprites and other FPGA work come first (Hardware-IDE `fpga/HANDOFF_R2.md`).

## Read first (Hardware-IDE, read only)
1. `docs/SCLD2_DRAWING_BRIEF.md`: sections 3 to 8 (rules), 13 (what LeapNext takes out), 14 (to check), 15 (owner's
   answers, all yes, 2026-12-23), 16 (build order).
2. `docs/LEAPNEXT_CHANGES.md` rows 11 to 14, and `docs/SCLD2_REGISTERS.md`.
3. `docs/FPGA_DRAWING_BRIEF_CHECK.md`: LeapNext's answers of 2026-12-22 (find it in Hardware-IDE or this repo).

## Scope and expected gain (brief section 13; estimates, not measured here)
| Replace | Removes | Note |
|---|---|---|
| `FILL` (command 12) | about 1.8K of bank 5, 32K of scratch banks | stop with command 0 on BREAK |
| Lines and points by the colour rule | about 950 B of bank 4 | write parameter 15 before every line and point |
| Boxes, FLIP (`BLOCK`, `FRAME`, `INVERT`) | about 900 B of bank 5 | `INVERT` in modes 3-6 uses FLIP |
| Both of the above together | the 768 B colour copy at `$E800` | only when **everything** that reads it has changed (14.3) |
| `CIRCLE` (command 14) | about 400 B | keep LeapNext's negative-radius and modes 1-2 clamp steps (row 14) |
| Text string (command 13) | about 200 B | fonts loaded once into video banks 62-63 |

Do `FILL` first: it is the gain a user notices most.

## Traps
- While a `FILL` runs, touch only `$52`; stop it before anything else (row 12).
- `FILL` overwrites video banks 56-61: the manual needs a line about `MEMCOPY` data there.
- A second picture drawn on in modes 1-2 follows the colour rule too; a loaded picture does not (brief 15, D1 and D2).
- Owner decision of 2026-12-22, built with this: `FILL` in modes 3-6 spreads only over the seed's colour.
- Room to watch before the old code is out: bank 5 has 268 B free, HOME 8 B above its floor.

## How to work
`CLAUDE.md` and `docs/RUNBOOK.md` section 12: Sonnet builds, Opus reviews the design note and the code, one full run at
the end, then the speed check. Some tests compare with the Leap oracle: where pictures now differ on purpose, say why.
A full run is already pending from the 3.0.0 change. Update `docs/MANUAL.md` (`FILL`, `INVERT`, limits).

## Start prompt
> Read docs/HANDOFF_DRAWING.md and do it on a branch `drawing`, FILL first. You are the orchestrator: Sonnet builds,
> Opus reviews the design and the code. An FPGA session may be running: find it with ListAgents and share the computer.
> Commit and push the branch; do not merge to main or touch Hardware-IDE without asking me.
