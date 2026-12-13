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
