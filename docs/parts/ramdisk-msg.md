# A typed RAMDISK says what it did

Request (after a real-board test): `:RAMDISK 64` gave no sign that it did anything.

## Behaviour
| Case | Screen |
|---|---|
| Typed, success | `RAM DISK 64K` (the size given) |
| Typed, size 0 | `RAM DISK REMOVED` |
| In a stored program, also a `PROC` that a typed line `CALL`s | nothing |
| Error (14, 24, 30 ...) | the error, unchanged |
| Typed inside a `FOR` loop | nothing (a frame is on the control stack) |

## Design (design choice)
- Typed = `V2_RUN_IS_STORED` is 0 and the control stack is empty (`VM_CSP` = `RT_BOT`). The flag alone would let a stored `PROC` print when a typed line calls it.
- `OP_RAMDISK` (`src/rom/ln_modes.asm`, HOME) keeps the size over the far call, builds the line at `DETOK_BUF` and prints it with `FW_PRINTLN`, as `FILES` does.
- Why HOME and not `FW_RAMDISK` in bank 6: the bank 6 budget `FW_END - FA_END <= 650` was already at 650. No limit is changed.

Known exception (Opus code review): after a typed `:GOTO` into the stored program the flag is 0 and the stack is empty, so the message shows.

Pointer list (`t2:p64-pointer-list`): `OP_RAMDISK` reads `VM_CSP` and `RT_BOT`, compares them and drops both before any call. A spill keeps the cut `T_CALL` in RAM, so an empty stack means no frames.

## Changes and size
- HOME: +126 B with the `OK` change; free below the shim 947 to 821 (floor 704). Bank 4: `B4_OK`. EXROM: the call in the shell.

## Acceptance test
`t2:p81-ramdisk-msg`: typed 1, 64, 1024 and 0; errors 24 and 14 show no line; a program and a typed `CALL` are silent.

## Added: OK after a silent typed line (owner-approved, following an Opus design review)
A typed `:` line that ends without an error and leaves the screen blank shows `OK` on the last row. A stored run, an error, or anything on the screen: no `OK`. `RAM DISK 64K` stays (the screen is not blank then).

- `B4_OK` (bank 4, entry `B4_E_OK` `$3FC0`): after a typed statement, every cell has pattern 0 and the paper of the first cell; then `B4_STATUS` writes `OK`. `exrom_v2_shell.asm` calls it on every normal end, and `B4_OK` returns at once after a stored run (no new shell label, which `t2:p21-layout` would refuse).
- Expected differences from the oracle: row 23 of `guide.sess.1` step 3, `con.sess.1` step 3, `con.sess.2` steps 1 and 3, `con.sess.5` step 0 (`t2:p32-ex`, `t2:p32-row23`); `t2:p47a-modes` expects `OK` after `:a = 1`.
- Test: `t2:typed-ok`.

Owner's typed test on the board passed (reported, 2026-12-28). Not tried on a Pi 400.
