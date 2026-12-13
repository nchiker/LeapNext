# Improvement ideas noticed during the work (owner, 2026-12-12: "those should be considered")
Add an entry when a part, review or test turns one up: what it helps, rough cost, part it would fit. **Listed here is not
approved:** nothing is built until the owner picks it.

| Date | Idea | Helps | Cost (estimate) | Fits | State |
|---|---|---|---|---|---|
| 2026-12-12 | `[ ] \` on a bare 2068 keyboard (SYMBOL SHIFT+Y/U/D) | typing without the new keys | 0 B ROM | P4.7b | approved, in PLAN |
| 2026-12-12 | Go to the definition of the `PROC` under the cursor | finding code | about 120 B | P4.7c | approved, in PLAN |
| 2026-12-12 | Static check: no pointer to chunk-1 ROM data is passed into a bank call (the P4.4-2 status-message bug) | catches G2b bugs without a test reaching them | tool only, about half a day | P4.6 | offered |
| 2026-12-12 | Remove the unused editor hook RAM cells | tidier sysvars, a few RAM bytes | 0 B ROM | P4.6 | offered |
| 2026-12-12 | One harness rule for chunk-1 addresses shared with bank code (fetch watches still need `homeShown` by hand) | stops tests passing or failing by address aliasing | harness only | P4.6 | offered |
| 2026-12-13 | Raise the compiler's nesting guard (error 66 stops at 64 bracket levels, about 97 operand entries, though the operand stack now holds 340) | deeper expressions, PLAN 3.3's "about 300" | compile-stack room in the pool; size not estimated | P6.2 | offered |
| 2026-12-13 | A speed reference per part (take one after each part) so a later part is not charged an earlier one's change | honest shares (P4.4b review L6) | tool only, small | P4.5 | offered |
| 2026-12-13 | `t2:p44-exrom-retired` should not POKE into the live operand stack ($DFFE) | a less fragile unit | test only | P4.6 | offered |
| 2026-12-13 | Boot takes 13.2% longer than Leap (two window clears and the hidden-stock fill): clear with a faster fill or fewer bytes | quicker start | slot-0 bytes; not estimated | P4.6 | offered |
| 2026-12-13 | Extend the `OUT` guard to `$F4`/`$FF` after finding out what they do with the windows mapped (not verified) | fewer ways to crash from BASIC | about 6 B | P4.6 | offered |
| 2026-12-13 | `t2:p43-win-writers`: the first session types lines into an `INPUT`, so not every typed line runs; make its program session explicit | a less loose unit | test only | P4.6 | offered |
| 2026-12-13 | Faster statement claim and release: take bitmap bits directly instead of a count-and-shift per bank (measured 5,263 T to claim 4, 2,073 T to release; the plan review guessed about 1K T in all) | cheaper `FILL` and later `LOAD` claims; nothing in the speed budgets today | some bank-0 bytes, no slot-0 bytes | P5.2 | offered |
| 2026-12-13 | Faster full redraw in the 64-column editor: draw a row's cells with fewer register selects per cell (measured 28 frames for a full screen, 12 for 600 characters; about 1.1K T a cell) | scrolling and returning from RUN feel quicker | bank 4 only, no slot-0 bytes; not estimated | P4.7b or later | offered |
| 2026-12-13 | `LIST` drops the rest of a wrapped line at a page end: a line starting on row 22 never shows its second row (pre-existing; P4.7a code review L1) | a complete listing | bank H shell; not estimated | P4.7c | offered |
