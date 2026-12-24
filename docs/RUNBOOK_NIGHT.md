# Night runbook (2026-12-23 to 24, local time)

Owner, at bed time: windows are wanted, and the small fixes. Rules as for earlier nights: questions go to Opus and its
recommendation is used and recorded in STATUS; RUNBOOK sections 7 and 12 hold; commit and push to the private
nchiker/LeapNext (no force). Sonnet builds, Opus reviews designs and code. Share the computer with the FPGA session
(message it before a full run). If this file and STATUS disagree after a restart, check git log first.

| # | Work | State |
|---|---|---|
| 1 | Close 11b: full run, T5, documents, push, speed reference P6.6b | done 06:04 UTC, `ce702a7` |
| 2 | Fixes, one commit each, one Opus code review, one full run: (A) DIM again after CLEAR with the same dimension count; (B) DIM takes a whole-number float size; (C) OP_FOR_POP on an empty control stack gives an error; (D) FILES / COPY first argument as a string expression; (E) LOAD "x" ARRAY with a keyword name is refused; (F) after BREAK in a PROC, PRINT a(1) shows the stored array; (G) the lost N key: can the editor miss a press inside a redraw? Fix if it can | done, closed with build `a834f5413db2` |
| 2b | Added by the owner: (H) COPY x0,y0,x1,y1 TO tx,ty,picture (reserved in PLAN, gives NOT YET today); (I) the classic *sprites in LeapNext words: many sprites moved from a number array in one statement, with bouncing (short design note, Opus check, then build). *keys is not wanted. (J) TOUCH/HIT on a board without sprites: after question $83/$84 test $52 bit 0 and answer 0 if the chip refused (FPGA session, 2026-12-23; check against SCLD2_REGISTERS.md first) | done, closed with build `a834f5413db2` |
| 3 | Windows (P12.7): design note following the classic ROM's *window, *cls #n, *scroll, *pan, PRINT #n, INPUT #n (Hardware-IDE docs/COMMANDS.md, read only); measure room first; Opus design check; build; Opus code review; full run; close | done, closed 2026-12-24 with build `e041676ca8f1` |
| 4 | Manual: full draft from MANUAL_NOTES, [CHECK] points resolved; T6 checklist and pending PLAN edits tidied | done 2026-12-24 (documents only, no full run: RUNBOOK 12.1) |

Not tonight: editor redraw speed (F). The FPGA session's step EB is board-side only (engine scroll, clear, fill, copy; not letters), needs nothing from LeapNext and is not on the board (its message, 2026-12-23), Pi 400 run, typed test, release,
other IMPROVEMENTS rows.
