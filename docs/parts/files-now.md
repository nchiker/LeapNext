# files-now: `FILES` on the append line runs at once

Approved by the owner as an Opus session decided it. Branch `files-now`, from `main` (`e2bedc2`).

## Rule
On the append line (the empty line after the last one), ENTER on a line whose first word is `FILES` (any case, leading
spaces ignored, followed by the end of the line, a space or `"`) runs it as `:FILES`. On an existing or inserted line it
is stored. `DELETE`, `COPY`, `RAMDISK` do not change.

## Build
- `src/rom/exrom_editor.asm`, `EDITOR_LOOP` (under `LN_EDITOR_BANK`): ENTER goes to `B4_ED_ENTKEY`.
- `src/banks/bank4-text.asm`, after `B4_REF_TEXT`: `B4_ED_ENTKEY` puts a `:` before the `F` with `EDITOR_INSERT_CHAR`; the
  shell then does what it does for a typed `:FILES`.
- Bank 4: 70 B (579 free to 509). HOME, the EXROM image and `V2_DISPATCH` are unchanged (the build id stays
  `e041676ca8f1`: it is HOME's).

## Behaviour to know (read in source and seen in `t2:files-now`)
- A 255-character `FILES` line has no room for the `:` and is stored.
- `FILES:PRINT 1` is stored (`:` is not in the rule's list).
- Up does nothing in an empty program (`V2_NAV`, `.up`: index 0 returns), so a first line `FILES` cannot be stored with Up.
  Type the line that follows first, then insert above it.
- After Up on the append line the cursor is on the line above the stored one: Down twice reaches the append line.

## Tests
- New: `t2:files-now`.
- Kits `tests/lib/p81.mjs` and `tests/lib/p91.mjs`: `program()` stores a `FILES` line with Up, Down, Down; a first line
  `FILES` goes in above a placeholder `REM` line. No unit changed.
- Not tried on a Pi 400 or on the board.
