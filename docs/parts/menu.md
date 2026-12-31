# MENU: back to the FPGA board's boot menu

Built 2026-12-31 (owner approved; design from an Opus design review). Marks: [S] read in source, [Doc] taken from a document, [D] design choice.

## Hardware
Register `$0A` of the `$27`/`$2F` pair [S Hardware-IDE `core/hwregs.js`, `fpga/rtl/board/ts_gw.v`] [Doc `docs/HARDWARE_CONTROL.md`, `docs/LEAPNEXT_CHANGES.md` row 53]. Present: a read gives exactly 1. The current lab also reads 1 and resets the machine, having no menu [Doc]. Request: `DI`; select `$0A`; `$42` then `$BD` to `$2F` with no other write to `$27` or `$2F` between; `DI` / `JR $`. The frame interrupt writes `$27`, hence `DI` [S].

## Design [D]
- `MENU`: a typed line that is that word alone (any case, trailing spaces), matched as `RUN` is. Not a token or reserved word, so a program cannot do it and `menu = 1` works. Without the menu: `HOLD S1 FOR MENU`, nothing changed, no error number. With it: `VM_HALTED` and `VM_ERROR_CODE` cleared, `FS_E_RESET` (user files closed, links aborted), then bank 5 silences as `B5_E_HW` 2 does and writes the request. No Y/N question.
- Bank 5 (`banks/ln_menu.inc`): `B5_E_HW` 11 = is it there (carry = no), 12 = silence and go.
- Before the request, after silencing: wait until no matrix or native key is down for 3 frames, at most 250 frames. A held ENTER would be a new press in the menu and start the default ROM set (code review).
- A file that cannot be flushed (card full or removed) is lost without a message.
- App build (bank 7): BREAK on the list, "no files" and `CARD ERROR`; footer `BREAK: BOARD MENU` or `Hold S1 2 seconds for menu`. A BREAK held from a running program stops at the list: the list zeroes `KBD_REPEAT` and `KBD_KEYHIT`, so only a new press counts.
- The app set has no editor, so the typed command is left out of it (`IFNDEF LN_APP`; with it the app HOME would have had 667 B free, floor 704).
- The match sits in `rom/exrom_files.asm` at the end of the `V2_DISPATCH` chain (after `SAVE` / `LOAD` / `VERIFY`), so fewer addresses move.

## Board
Owner's test, 2026-12-31: after going to the menu with S1 and starting LeapNext again, the program was kept and still ran. That was S1, not `MENU`. **Not tried on the board (the `MENU` trigger and the app list BREAK) or on a Pi 400.** Starting another ROM set in between can lose the program.

## Board check list
- `MENU` + ENTER: the menu appears and stays; no ROM set starts by itself, also when ENTER is held a second.
- ENTER held more than 5 seconds: note what the menu does (the wait gives up).
- App list: Esc (BREAK) goes to the menu and stays there; from a running program the first Esc stops at the list.
- A file written and left open before `MENU` is on the card.
- After the menu, start LeapNext again: the program is kept and runs.

## Tests
`t2:menu`, `t2:app-menu` (the pinned core has no `$0A`: `tests/lib/menu.mjs` models it on the port pair); `t2:app-behave` (footer rows), `t1:p33-regs` (`$0A` allowed in bank 5); T0 R3 rows `B5_MENUQ`, `B5_MENUGO`.

## Sizes (free bytes, before -> after)
| | Ordinary | App |
|---|---|---|
| HOME below the shim (floor 704) | 821 -> 751 | 737 -> 737 |
| Bank 5 | 3,562 -> 3,517 | the same bank |
| Bank 7 | none | 6,734 -> 6,613 |

The ROM change changes the build identity: every `.APP` file must be exported again.
