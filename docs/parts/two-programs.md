# Two programs: LeapNext and LeapNext-C each keep their own

Revision 2, 2027-01-01 (Opus design review: APPROVE WITH CHANGES, all taken; section 9). Owner, 2027-01-01: build "Option 2", design drafted in the LeapNext session, Opus review, shared with
the LeapNext-C session. Level F. Marks: [R] read in source, [D] document, [C] design choice, [U] not known.
Status 2027-01-01: LeapNext's half built, design and code review done, impacted tests pass; not committed, no full run, not tried on the board or a Pi 400. LeapNext-C's half not built.

## 1. Fault
Owner: after `MENU` from LeapNext-C, LeapNext shows the C program as BASIC. Cause [R, not reproduced]: both ROMs sign source
blocks with `SRC_SIG $4C` / `bank XOR $A5` (`include/ln_ram.inc`) and run the same `banks/ln_warm.inc`.

## 2. Rule [C]
- Each language has its own mark. Header bytes 6-7 = `[mark][bank XOR $A5]`. LeapNext keeps `$4C`; LeapNext-C takes `$43`.
  The block layout is otherwise unchanged and the same in both, so either ROM can check the other's chain.
  The mark is still the block format's version: a later format change takes a new value for each language, and each ROM's
  list of the other's marks gains it.
- At start a ROM takes back its own chain (as today) and **reserves** the other's: its banks are marked taken in the
  manager's bitmap, and its signatures are left alone. The ROM never reads it as a program, writes it or frees it.
- One kept chain per language.

## 3. Warm start (`SRC_X_RECOVER`)
**One scan** of the banks, so a start costs little more than today: `SRC_SIGNED` checks byte 7 and returns which mark byte 6
is (own, other, neither); the scan notes the candidate heads (`SB_PREV = $FF`) of both.
1. Own candidates in bank order: the first good chain with lines is adopted (not with N held).
2. Other candidates: **headers only** (`SRC_CHECK` without the record walk: free and signed with the other mark, `SB_PREV`,
   `SB_USED`, the empty-block rule, `SB_LINES` below 3,072, at most 32,767 lines in all), so that a large hidden program
   starts within 90 frames. Trade-off: damage only inside a record stays reserved until its own ROM, which walks the
   records, rejects it. The own chain is checked as before. The first good chain with lines: each of its banks is
   reserved (bitmap bit cleared, `MGR_FREE_CNT` down; **not** counted in `SRC_NBLK`, floor unchanged).
3. Clear the signature of every bank still free that carries either mark.

**Every path goes through step 2**: N held, an empty own chain, no own chain, an adopted own chain. Today the first three
and the last jump straight to the clearing pass.

Reserving needs a far entry that takes without counting: `JP MGR_TAKE` in bank 0's free slot `$2082` (`E_MGR_CLAIM_STMT`,
`DB $C9,$C9,$C9` in both ROMs). `MGR_E_SRC_TAKE` must not be used: it raises `SRC_NBLK`, and with `SRC_HEAD = 0` typing
would then edit bank 0.

No cell records the reservation. `MGR_INIT` rebuilds the bitmap at each start and the other chain is found again from its
marks. Reserved banks are in no holder's list, so no release frees them. No mark seen at all: nothing more is done.

## 4. When a kept program is dropped
| Event | Own program | Other language's |
|---|---|---|
| `NEW` | removed (`SRC_X_FREE` clears the signatures [R]) | kept |
| `LOAD` | replaced | kept |
| N held at start | removed | **kept** (changed: today every signature is cleared) |
| `MENU`, Reset | kept | kept |
| Power off | lost (memory is noise; the checks reject it) | lost |
| Running a `.APP` | removed, as today (`APP_INIT` is `NEW`'s free, `APP.md` section 5) | kept (section 5), unless an app code bank is loaded over it |
| Another ROM set that writes that memory | checks fail or content damaged, see 6 | same |

### 4.1 Is `NEW` the right way to drop it? (owner's question)
Yes, for a program's own language: it already means "remove my program", needs no code and no new word. `NEW` should not
reach into the other language: a user typing it would lose a program they cannot see.
The cost: to get the other program's memory back you `MENU` across, `NEW`, and `MENU` back; or power off. The cost is
small in practice: a block is 8K, and a program of a few hundred lines is one or two banks of 64 (512K). Not proposed now: a
separate command to drop the hidden program (for example `NEW ALL`), or a notice that one is held. Either can be added.
Until then only a smaller `FREE()` shows one is held, so both manuals give the steps: `MENU` across, `NEW`, `MENU` back.

## 5. Effects
- `FREE()` and far memory: smaller by the reserved banks. LeapNext-C's `farbanks()` counts only free banks, so reserved ones
  drop out of far numbering and `memcopy` cannot reach them [R `lc_far.inc`, `docs/DIFFERENCES.md` of LeapNext-C]. Far bank
  numbers shift when a hidden program appears, as they already do with source size.
- `BANKS()` is the fitted count and does not change.
- LeapNext-C `memcopy` guard 3 **must** refuse both marks (guards 1 and 2 miss bitmap damage that keeps the count equal).
- **App build.** The start calls the same warm start, but after loading an `.APP` the loader copies the exporter's cells over
  `$E000` up, bitmap included, so the reservation is lost and the app's first `DIM` could claim the hidden program's banks.
  A damaged chain could then still pass the checks. So bank 2 gets a second entry, "reserve the other's" (steps 2 and 3
  only), and bank 7 calls it after that copy. Code banks are written to the numbers in the file. Only the first
  (`CODE_HEAD`) is at the top; an earlier version of this note said they all were and that a loss needed a nearly full
  memory, which was false: the others are claimed lowest first, just above the exporter's source, so a program of more
  than one code bank could overwrite a hidden program in low banks. Now the export tool (`tools/app-file.mjs`) takes the
  lower half of the banks (0-111 of 224) before the program goes in and gives them back in the saved cells, so those code
  banks are 112 up. A hidden program is lost only if it reaches bank 112, or if the `.APP` comes from an exporter without
  this change (LeapNext-IDE's must take it; `APP.md` section 6 is to say so). LeapNext-C's app build, if it has one, needs
  the same points.
- Compiled `.APP` files must be exported again (build identity changes).
- A program kept by an older LeapNext-C build is signed `$4C`: the new LeapNext still adopts it as BASIC once. After both
  ROMs are updated and a power cycle, no such block exists. Accepted, no migration code; `NEW` there would delete that
  program, so `SAVE` before updating.

## 6. Limits
- **Both ROMs must be updated.** An old ROM knows only `$4C`: an old LeapNext-C would still adopt a BASIC program, and any
  old ROM treats `$43` or `$4C` blocks it does not adopt as free memory.
- The checks are structural (chain links, record lengths, line counts), not a checksum. Text damaged inside a record by
  another ROM passes. This is true of Reset recovery today.
- LeapNext's cold start zeroes its three window banks (F-6 to F-8) before the search [R P6.6 1]; LeapNext-C takes none. A C
  program large enough to reach those banks would be lost. Blocks are claimed lowest first, so that needs nearly full
  memory.
- Before the search nothing else writes added memory: LeapNext's shim writes bank F-1 and `WIN_BOOT` F-6 to F-8;
  LeapNext-C's writes F-1 only [R, by the review]. On the board ROM sets load into another SDRAM bank than added RAM [D
  Hardware-IDE `fpga/README.md`, `HARDWARE_CONTROL.md`]. [U] whether the menu itself writes added RAM.
- Not tried on the board or a Pi 400. How `MENU` and the menu treat added memory is the owner's report plus the FPGA
  session's (kept).

## 7. Work
LeapNext (this session): `ln_warm.inc` (one scan, reserve, second entry), `ln_mgr.inc` (`$2082`), `bank7-app.asm` (the call
after the cell copy), `ln_ram.inc` (`SRC_SIG_OTHER $43`), `docs/MANUAL.md`. Bank 2 has 2,572 B free [measured, build
`14803f4ff345`].
LeapNext-C (that session): the same in `ln_warm.inc` and `ln_mgr.inc`, `SRC_SIG $43`, `SRC_SIG_OTHER $4C`, guard 3, tests
that expect `$4C`.

## 8. Tests (LeapNext)
`t2` units, blocks of both marks planted in added memory, then Reset:
- own program returns; other's banks taken, signatures and bytes intact; banks of the two chains interleaved;
- only the other's present: empty editor, banks reserved, `SRC_NBLK` 0;
- N held: own gone, other's intact; an empty own chain with a full other chain;
- `NEW`, then typing and `DIM` to the limit: other's bytes unchanged;
- a damaged other chain: its signatures cleared, banks free;
- app set: run an app that `DIM`s to the limit: other's bytes unchanged;
- a large hidden program (1,000 and 10,000 lines): start time within the boot limit (90 frames; headers only, section 3);
- an app of several code banks with a program hidden in low banks: unchanged;
- control: with the reserve step patched out, the unit fails.
- With both real ROM images (boot one, type, boot the other on the same added RAM, and back): once LeapNext-C has its half.

## 9. Opus design review (2027-01-01)
APPROVE WITH CHANGES. Taken: app build loses the reservation (5); no uncounted far entry (3); one scan for boot time (3);
early exits skip the reserve (3); guard 3 required (5); mixed-version `SAVE` advice (5); tests (8). `NEW`: right for the
ROM's own program only; N held should spare the other (agreed); no `NEW ALL` for now.

### Code review (Opus, 2027-01-01)
APPROVE WITH CHANGES, no Z80 defect. Taken: the exporter holds the low banks (5); the other chain checked by headers only,
with the 3,072-line bound (3), and the large hidden program held to 90 frames (8); the manual states that the app set
always removes the kept LeapNext program and that the protection needs both ROMs.

## 10. LeapNext-C plan review (2027-01-01, reported by that session; not checked here)
- Its port in scratch kept both programs on 512K and 1,792K. It has no app build (`.PRG` files hold no manager cells), so the
  app points of section 5 and the second entry do not apply there.
- Start time: this note's test covers 512K. On 1,792K with 215 hidden banks it measured 94.00 frames (512K, 55 banks: 87.00).
  The 90-frame limit is defined for no program; this case is a nearly full machine.
- The port needs its own pad for the watched addresses (`DS 9` does not fit there).

