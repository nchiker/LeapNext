# Board pass, 2026-12-27: fixes from the Opus review

- `src/banks/ln_net.inc` FN_ABORTALL (and FN_ABORTU): returns before any register access when no net handle in its mask is set in FS_NETU. Why: cold start and NEW wrote the handle and command registers, and on the board the first network access waits for the helper. Consequence: network registers opened by `REG` are no longer aborted by NEW (manual, `REG`).
- Size: bank 6 FN_END - FWH_END 938 to 943 (+5); the ASSERT limit in `bank6-storage.asm` raised to match. HOME and EXROM unchanged, so the build id is unchanged.
- Test: `t2:p91-new` (no $D4/$D2 write at cold start or NEW with no net handle; ABORT with one marked open). `tests/lib/p91.mjs` kit takes `prep(m)`, run before the cold start.
- Docs and board tests: manual wording; `tests/board/VIDMEM.BAS` tests 4 and 5 read the bands back, tests 1-3 vary with FRAMES; README notes what was not tried or not seen.
- Not tried on the board or a Pi 400.
