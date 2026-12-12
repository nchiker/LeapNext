# Proposed edits to PLAN.md and TEST_PLAN.md (state after P3.5, 2026-12-11)

Purpose: make PLAN match what was built and measured in P1.1-P3.5. Nothing in this file has been applied. PLAN.md,
TEST_PLAN.md and every other file are unchanged. Drafted by a Sonnet doc drafter from `docs/STATUS.md`,
`docs/parts/P1.1-P3.5.md` ("Changes to PLAN", "Owner items", "Code review answers") and the `*_review.md` files.

**Status words used:**
- **approved (session)**: the owner decided it in this session (2026-12-11): O4 (bank 5 about 4.5K), O5 (512K minimum),
  the SPEED 8 far-call ruling, the block/UDG `PUTCHAR` +28 T acceptance, and "PLAN edit batch approved as a set"
  (STATUS.md line 5: the owner reads this file before PLAN.md changes).
- **batch**: approved as part of that batch.
- **DECIDE**: needs an owner decision (a choice of wording or a conflict between notes; marked in the entry).

**Marks:** [R file:line] read by me in the file named. [D] taken from the note named, not re-checked in source. [M] figure
measured and recorded in the note. [G] design choice. Line numbers: PLAN.md and TEST_PLAN.md as they are now; note
lines as they are now (STATUS.md was being edited while this was written).

Entries run in PLAN order (section 1 to 7), then TEST_PLAN. Part B lists items that are NOT PLAN edits.

---

## Part A. PLAN.md

### Section 1.2 ROM images

**1. PLAN 1.2, line 132 (EXROM row)**
- Current: `P1-P3: Leap's EXROM as LeapNext builds it (P2.1 removes tape and ULAplus code from it).`
- Proposed: `P1-P3: Leap's EXROM as LeapNext builds it (P2.1 removed the tape code from HOME and EXROM, and the package ABI, registry, `$F400` window and cell sprites from HOME; ULAplus had no code in the built images).`
- Reason: ULAplus was three `EQU` lines in `hardware.inc` and a package word, not code [D].
- Evidence: `docs/parts/P2.1.md:228` (Changes to PLAN table).
- Status: batch. **[applied 2026-12-11]**

**2. PLAN 1.2, line 136 (boot check)**
- Current: `` `$2010`. At boot the ROM checks only `$35` >= N and each header's signature, bank number and build id. The full CRC ``
- Proposed: add after the sentence: `In P2-P3 the shim checks only that `$35` is at least `BANKS_NEEDED` (7 now) and at most 8; the header check starts at P4.`
- Reason: the P2-P3 boot check is the `$35` count only; `BANKS_NEEDED` is checked by T0 against the number of bank sources. Value 7 since P2.4 [D].
- Evidence: `docs/parts/P2.3.md:300` and 176-178; `docs/parts/P2.4.md:221` (N = 7); STATUS.md part log P2.4 (`BANKS_NEEDED` 7). PLAN 1.9 lines 331-332 are already scoped "Cold start (from P4)": no edit there.
- Status: batch. **[applied 2026-12-11]**

**3. PLAN 1.2, lines 154-155 (slot-0 room before P4)**
- Current: `These figures are for the P4 layout and are measured at P4.4. Until P4, slot 0 holds Leap's own HOME chunk 0, and new` / `code fits only in the room P2.1 frees, starting from Leap's 304 B (1.1).`
- Proposed: replace the second line with `code fits only in the room P2.1 freed: 1,900 B of HOME (slot 0 803 B in four runs, chunk 1 1,097 B) and 2,404 B of EXROM. Use by later parts is in the STATUS.md part log (after P3.4: slot-0 rooms free 21 / 51 / 483 / 29 B; after P3.5 room 2 free 468 B, chunk 1 largest free run 893 B, EXROM free 2,310 B).`
- Reason: the figures are measured; the P2.1 note's "P3.1 uses room 3" is superseded (P3.1 built all of its driver in room 2, `P3.1.md:296`; room 3 went to P3.2).
- Evidence: `docs/parts/P2.1.md:229`; `docs/parts/P3.4.md:122`; `docs/parts/P3.5.md:147`. The slot-0 ledger idea is `P3.3.md:178`.
- Status: batch. The P3.5 room figures are the last measured; later parts will change them. **[applied 2026-12-11]**

**4. PLAN 1.2, line 164 (slot-0 budget table, "Key read and letter primitive")**
- Current: `| Key read and letter primitive | 0.5K |`
- Proposed: `| Key read and letter primitive | 0.5K planned; built 0.96K (961 B) at P3.2: text driver 678 B (657 B in room 2, 18 B `CHIP_ERR_RESET`, 3 B call) + keys 283 B [M] |`
- Reason: PLAN's P3.1 row said 0.3K and P3.2 0.5K (0.8K together). The built figure for the pair is 961 B. P3.4 then freed 336 B of slot 0 and P3.5 added a 15 B mapper, so the table's "Spare 2.3K" falls by less than 0.16K; its figure is for P4.4 to measure (the table says so at line 153).
- Evidence: `docs/parts/P3.1.md:257` (0.68K) and 290; `docs/parts/P3.2_code_review.md:32` and `P3.2.md:191` (283 B); STATUS.md line 7 (961 B); `docs/parts/P3.4.md:122`; `docs/parts/P3.5.md:147`.
- Status: batch. Note: 678 + 283 = 961 is my sum of two measured values; STATUS.md gives the same sum. **[applied 2026-12-11]**

### Section 1.3 Boot shim

**5. PLAN 1.3, step 1, lines 174-176**
- Current: `If the pair is missing: in P1-P3 go on as plain Leap; from P4, show the refusal` / `screen (1.9).`
- Proposed: `If the pair is missing: halt (P2.3 on; before P2.3 go on as plain Leap); from P4, show the refusal screen (1.9). `$18` = 0 (pair present, no added RAM) also halts. The shim halts if `$35` is below `BANKS_NEEDED` or above 8.`
- Reason: P1.1 made `$18` = 0 a halt (it was unspecified); P2.3 replaced the plain-Leap fallback by a halt because the names live in bank 2.
- Evidence: `docs/parts/P1.1.md:350` ("PLAN 1.3 step 1"); `docs/parts/P2.3.md:298`.
- Status: batch. **[applied 2026-12-11]**

**6. PLAN 1.3, steps 3-4, lines 179-182 (order, gate cells, exit state)**
- Current: `3. Write `$10` = that bank, then `$19` = `%00000001`. Execution carries on unbroken, because the bytes are identical.` / `   Put `$12` back to `$FF`.` / `4. Continue: `JP $0100` (P1) or into bank H (P4).`
- Proposed: `3. Write `$19` = `%00000001` first, then `$10` = that bank (no instruction boundary at which slot 0 is writable RAM). Execution carries on unbroken, because the bytes are identical. Put `$12` back to `$FF`. Initialise `GATE_SHOWN` = `$FF` and the `C3` of `GATE_JP` (P2.2).` and `4. Leave register 0 selected (`$27` = 0), as Reset does. Continue: `JP $0100` (P1) or into bank H (P4).`
- Reason: P1.1 proved the protect-first order and the exit state; P2.2 added three shim instructions for the gate cells.
- Evidence: `docs/parts/P1.1.md:349` (order), 351 (exit state); `docs/parts/P2.2.md:276` (gate cells). The reviewer built PLAN's old order in scratch: only `p1-shim-boot` fails (`P1.1.md` deviation 7).
- Status: batch. **[applied 2026-12-11]**

**7. PLAN 1.3, lines 195-199 (`$0055`) and R9 line 323**
- Current (197-199): `In P1-P3 (Leap's HOME, `xor d` at `$0055`) it is harmless, because Leap opens no link. The fetch count` / `(`commands.seen.errors`) is logged.` / `From P4 `$0055` holds data. T0 rejects any build that fetches an instruction there.` Current (323, R9): `no instruction at `$0055` (from P4)`.
- Proposed: `From P2.1 `$0055` holds the KTAB pairing byte as data; nothing fetches it, and T0 `no0055` is a gate from P2.1. The fetch count is taken with `bus.watchFetches([0x0055], ...)` and logged.` R9: `no instruction at `$0055` (a gate from P2.1)`.
- Reason: (a) `commands.seen.errors` counts only while a door is open [R command-hw.js:205-206, from `P1.1.md:352`], so PLAN's wording is wrong; (b) P2.1 made `$0055` data earlier than P4 (owner-assumed Q1, one line to undo).
- Evidence: `docs/parts/P1.1.md:352`; `docs/parts/P2.1.md:230`; STATUS.md lines 119 (Q1).
- Status: batch. PLAN 7.1 T2 row line 637 says "`$0055` count logged (and 0 from P4)": make it "(and 0 from P2.1)"; TEST_PLAN line 21 says "0 from P4.4" and needs the same fix (entry 49). I did not find a note that says which is right for the invariant check itself; the T0 gate is from P2.1, the logged count in the invariant is 0 in every unit already [D `P1.1.md` As built]. **[applied 2026-12-11 (1.3 bullets and R9)]** [APPLIED 2026-12-11] (T2 row, TEST_PLAN 21, PLAN 73-74 and the P4.4 row: owner ruling 2026-12-11, `$0055` is 0 from P2.1; no entry 49)

**8. PLAN 1.3, line 205 (cost)**
- Current: `- **Cost:** one RAM bank and about 40 bytes. It is FPGA-neutral: it uses only existing registers.`
- Proposed: `- **Cost:** one RAM bank and 129 B in HOME chunk 1 (107 B at P1.1; 115 B with P2.2's gate cells; 129 B with P2.3's halt and bank-count check; `SHIM_END` `$3F72`). It is FPGA-neutral: it uses only existing registers.`
- Reason: measured.
- Evidence: `docs/parts/P1.1.md:348` (107 B); `docs/parts/P2.2.md:276` (115 B, `$3F64`); `docs/parts/P2.3.md:176-178`, 186 (129 B); `docs/parts/P3.1.md:284` (`SHIM_END $3F72`, still current at P3.1).
- Status: batch. I did not check the shim size after P3.1; no note since reports a change. **[applied 2026-12-11]**

### Section 1.4 Memory-slot map

**9. PLAN 1.4, lines 211-212 (slots 2 and 3), and 1.6 mappers list (lines 281-287)**
- Current (212): `| 3 | `$6000-$7FFF` | window B: A's next logical bank, or a source block during `CHUNK_REFILL` | `$13` | cached by a shadow |`
- Proposed: in the "Holds" cells of slots 2 and 3 add `; FILL's scratch banks for the statement only (P3.5)`, and add a sentence under "Why this map": `P4's mappers must save and restore the window shadows around FILL's slot use (a slot-0 mapper of 15 B is used from P3.5).`
- Reason: slots 2 and 3 get a third use (FILL scratch: four fixed high banks, mapped for the statement only). The owner chose a fixed high bank (O1).
- Evidence: `docs/parts/P3.5.md:125` and 7; STATUS.md line 4 ("FILL's slot mapper must save and restore the window shadows").
- Status: batch (O1 is an owner decision recorded in the P3.5 note). **[applied 2026-12-11]**

**10. PLAN 1.4, lines 223-224 (user characters and spare, for P2-P3)**
- Current: `| 7 | `$F180-$F4FF` | user characters, codes 144-255. **Leap's address 61824 is kept** | stock | never |` and `| 7 | `$F500-$F7FF` | spare 768 B | stock | never |`
- Proposed: note under the table: `In P2-P3 (before P4.2) Leap's user-character table is `$F180-$F227` (21 characters) [R sysvars.inc:2439-2448, from P2.2]; `$F180-$F4FF` is P4's map. The gate cells are at `$F500-$F504` (P4.2 moves them to `$E000-$E3FF`). Cells in the spare run: P3.1 `$F510-$F51A`, P3.2 `$F520-$F526`, P3.4 `$F540-$F556` (23 B).`
- Reason: recorded addresses of cells that P4.1 must census. P3.3 and P3.5 also added cells; their addresses are not in the notes I read in detail, so they are not listed here.
- Evidence: `docs/parts/P2.2.md:277`; `docs/parts/P3.1.md:260`; `docs/parts/P3.2.md:191` and 129-134 (cells `$F520-$F526`, P3.2 "Risks" 8); `docs/parts/P3.4.md:72` (23 B, `$F540-$F556`).
- Status: batch. Optional, as P4.1's census will find them anyway. **[applied 2026-12-11]**

### Section 1.6 Far calls and mappers

**11. PLAN 1.6, lines 273-281 (form, FARJP, contract)**
- Current: `- **FARJP** is the same without the return.` (line 279)
- Proposed: `- **Form (P2-P3):** `CALL FARCALL / DB bank / DW target`, unconditional `CALL` only; bank `$FF` = bank H; the target is any HOME address. The register contract, the callee row and the `GATE_ERR` precondition are in `docs/parts/P2.2.md` (contract table). Cost 419 T (far) / 189 T (near) [M]. `GATE_ERR` is the error entry (A = code).` and `- **FARJP** is the same without the return. It is **not built** (P2.2 does not list it): the first part that needs a bank-to-bank tail jump builds it (about 25 B [est]); it must not be used from HOME code (no return frame restores the bank).`
- Reason: PLAN lists FARJP as part of the gate; it was not built in P2.2.
- Evidence: `docs/parts/P2.2.md:273`.
- Status: batch. I point to the P2.2 contract table instead of copying it; copying is a choice for the PLAN editor. **[applied 2026-12-11]**

### Section 1.8 Interrupt and switch rules

**12. PLAN 1.8 table, R1 (line 316)**
- Current: `It may read the new keys `$20-$23` and OR them into a RAM latch, **reading and restoring `$27`**`
- Proposed: `It samples the new keys `$20-$23` every frame, keeps one latch slot (level sample, not an OR-latch), **reading and restoring `$27`**, and uses no alternate registers.`
- Reason: R1 as realised in P3.2. The new G rule "the ISR uses no alternate registers" goes with it.
- Evidence: `docs/parts/P3.2.md:129-130`; ISR cost: entry 41.
- Status: batch. **[applied 2026-12-11]**

**13. PLAN 1.8, R3 (line 319), and a new line for G rules**
- Current: `| R3 | Only slot-0 code writes `$32`. Banks reach each other only through the gate. Checked at build time from the listing |`
- Proposed: R3: append `The T0 check `r3` finds writes to `$32` by pattern at opcode positions, with an allowance table in `tools/t0.mjs` (bank 6 has 11 rows); a run-time port (`OUT` by a computed value) is outside it (guarded in P4.5). A bank may reach another bank only through a slot-0 far-call stub, which is a nested gate call and re-shows the calling bank on return (G2b; first use `B5_PRINT` to `B4_SCROLL`).` Add under the table: `Rules G1-G9 (P2.2 note) and G2b are the gate's contract; an error raised by slot-0 or HOME code while a bank is shown is forbidden in P2-P3 (G2b).`
- Reason: the method and its limit were recorded in P2.2; G2b wording was proposed in P3.3 (review L8).
- Evidence: `docs/parts/P2.2.md:274` and 172 (G2); `docs/parts/P2.4.md:223` (11 allowance rows); `docs/parts/P3.3.md:179` ("Proposed wording only").
- Status: batch for the P2.2 part; **DECIDE** for G2b: P3.3 labels it "proposed wording only". **[applied 2026-12-11 (R3 `r3` text, G1-G9 line)]** [APPLIED 2026-12-11] (G2b sentences, owner "accept all")

**14. PLAN 1.8, R5 (line 318), R6 (line 320), and the new `hold` rule**
- Current R5: `` `$27` belongs to its writer until that routine's next call: select, then access at once ``. Current R6 (excerpt): `...wait for the engine and select the ROM's register set; DMA STOP; AY 2 silent; `$08` back to the user's speed; handles opened by the failing statement DISCARDed [R STORAGE.md:49]`
- Proposed: R5: append `One routine may poll on its own earlier select (P3.1; `t4:p31-sel-isr` is the proof).` R6: add `P2.2 builds steps 1-2 for errors a bank routine raises by `jp GATE_ERR`, under a live `VM_RUN_SP`; each later step is added to `GATE_ERR` by the part that creates what it undoes; the chip-text reset (step 4) is a slot-0 call at the head of `VM_ERR_COMMON`; the handle DISCARD (last step) is built by P2.4 in `GATE_ERR` (`FS_UNWIND` when `FS_OWN` is not 0, 14 B). The order on the `GATE_ERR` path is `FS_UNWIND` before `CHIP_ERR_RESET`; they touch different parts.` New rule: `**hold** (`$45` = 9) only around the driver's own stock writes: no gate call or error exit inside it.`
- Reason: as built.
- Evidence: `docs/parts/P2.2.md:274`; `docs/parts/P2.4.md:222`; `docs/parts/P3.1.md:262-263`.
- Status: batch. **[applied 2026-12-11 (the `hold` rule added as a line under the R table, not as R10)]**

### Section 1.9 Boot, `NEW`

**15. PLAN 1.9, lines 341-342 (`NEW` sets)**
- Current: `- mode default, palette 0-15, sprites hidden and cleared, pictures 0/0, view 0, windows reset;` and `- `$4A` = the ROM's register set, `$45` = 0;`
- Proposed: `palette 0-15` becomes `the reset palette`; add `(P2-P3: `$45` stays 1, watch only; `$45` = 0 is P4's)`. Add to the `NEW` list: `storage statements' open handles closed by `FS_RESET` (P2.4)`.
- Reason: the palette reset restores all 256 entries when the palette was changed; `$45` = 0 is P4's.
- Evidence: `docs/parts/P3.3_plan_review.md:289`; `docs/parts/P3.3.md:178` (item 4), plan review answer 11; `docs/parts/P2.4.md:222` (`NEW` far-calls `FS_RESET`).
- Status: batch. **[applied 2026-12-11]**

### Section 3 Feature map

**16. PLAN 3.1, lines 395-399 (rows for pixels, `CIRCLE`/`FILL`/`INVERT`, `BLOCK`)**
- Current (398): `| `CIRCLE`, `FILL`, `INVERT` | software over the chip. `FILL` and `INVERT` work on pixels directly through `MAP_VIDEO` |` and (399) `| `BLOCK`, `FRAME`, `CPLOT` | chip boxes and lines |`
- Proposed: 398: `software over the chip. `FILL` and `INVERT` do not use `MAP_VIDEO`: they use the chip's `$81` colour question and per-cell command 10, because writing video RAM directly bypasses the cell records (I1) and Leap's clash rule. `FILL` works in all modes (O1), scratch in four fixed high banks.` 399: `chip boxes and lines in the wide modes (commands 4 and 10); in the narrow path `BLOCK`, `FRAME` and `CPLOT` use `$81` questions and per-cell command 10 (command 4 cannot do the clash). `CPLOT` is a 4 x 4 block on a grid of width/4 by height/4 (128 x 48 or 128 x 96 in the wide modes), values clamped.` Row 395: add `PIXEL()` `returns the colour number; it is separate from `POINT`; off-screen it clamps like `POINT`; in the wide modes y counts from the top with clamping`.
- Reason: deviations accepted in P3.4 and P3.5.
- Evidence: `docs/parts/P3.5.md:124` (and plan review answer on `$81`, `P3.5_plan_review.md:53`), 62 (O3), 60 (O1); `docs/parts/P3.4.md:44` (Q5) and 114 (owner information).
- Status: batch. PLAN's "chip commands 8 and 7, question `$80`" in row 395 was not checked against the built use of `$81`; I changed nothing there. **[applied 2026-12-11]**

### Section 3.3 Limits and the 512K minimum (O5)

**17. PLAN 3.3 (lines 431, 436), 1.9 (line 331), 5.1 P5.1 (line 530), H1 row (line 732); TEST_PLAN line 64**
- Current: line 431 `Limit tests name their machine: 128K for boot, refusal and out-of-memory; 512K by default; 1,792K for maximums` / (432) `(Rev1-L8).`; line 436 `all free banks: about 90K on a 128K machine, about 470K on 512K [G]`; line 331 `` `$18` >= 16 banks; ``; line 530 `allocate and free until full, then recover; 128K machine`; line 732 `(SCLD 2, at least 128K)`.
- Proposed: add `LeapNext assumes at least 512K (owner, O5, 2026-12-11).` to 3.3. Line 431: `Limit tests name their machine: 512K by default; 1,792K for maximums.` Line 436: `about 470K on 512K [G]`; drop the 128K figure. Line 530: `...then recover; 512K machine`. P5.1 row also: `reserves the four scratch banks `$18`-2 .. -5 (32K) for FILL, or makes the reservation a statement-time allocation`. Lines 331 and 732, and the refusal and out-of-memory tests that need a small machine: see below.
- Reason: owner decision O5. On a 128K machine the four banks would leave about 88K (PLAN says about 90K).
- Evidence: `docs/parts/P3.5.md:11` (O5), 126-127 (items 3, 4), 7; STATUS.md line 4.
- Status: approved (session) for the principle and for the P5.1 reservation. **DECIDE** for (a) line 331, `$18` >= 16 banks (128K): raise to 64 banks (512K) or keep 16 as the refusal threshold? The notes do not say; (b) the "128K for boot, refusal and out-of-memory" tests (RUNBOOK.md:214 and TEST_PLAN line 64 too): keep a 128K machine only to test the refusal screen, or drop it; (c) line 732, the H1 "needs" rule in HW (`at least 128K`): that is HW's rule and H1 is not started; whether it becomes 512K is for H1's note. **[applied 2026-12-11 in part (O5 sentence in 3.3, line 436, P5.1 row); lines 331, 431, 732 and TEST_PLAN 64: DECIDE, open]**
- **Tick 2026-12-11: (a) line 331 and (b) 431 / TEST_PLAN 64 / RUNBOOK 214 applied (512K refusal, 64 banks; 128K machine only for refusal tests), per MEMORY_MANAGER entries 10, 13, 21; (c) the H1 "needs" rule: skipped, no PLAN edit (H1's note). Entry 17 closed.** [APPLIED 2026-12-11] (17(c): H1 row now "SCLD 2 and at least 512K added memory", owner ruling 2026-12-11)

### Section 4 File formats

**18. PLAN 4, line 455 (program row) and line 456 (`CODE` row)**
- Current (455): `Leap's source lines as stored, `CR` between lines, ASCII.` Current (456): `a 17-byte header of type 3, then the data, as stock `SAVE "c:x" CODE` writes it`.
- Proposed (455): `... `CR` after each line (the last one too; a file without a final `CR` still loads); `LOAD` also accepts `LF` and `CRLF`, skips empty lines, refuses `$00`, limit 127 characters a line until P6 (255 from P6). An empty line made by the editor's insert key is written as a lone `CR`, so the reloaded program has one line less.` (456): `a 17-byte header of type 3 (21 bytes on file with the 2-byte length and parity), then the data ... `.TAP` is the default extension for `CODE`, `.BAS` for programs; the command, not the extension, decides the format.`
- Reason: as built. "CR after each line" is the wording the owner's list names.
- Evidence: `docs/parts/P2.5.md:211` and 217 (6b); `docs/parts/P2.5_code_review.md:71` (L4); `docs/parts/P2.5_note_check.md:11` (17-byte header is bytes 3-19; 21-byte layout in the note).
- Status: batch (the "CR after each line" wording is named in the batch brief). **[applied 2026-12-11]**

### Section 5.1 Parts table (budgets and acceptance, in row order)

Rows keep their cells; only the named cell changes.

**19. P1.1 row, line 508, budget cell**
- Current: `about 40 B of 270 B`
- Proposed: `107 B of 270 B (163 B free)`
- Reason: measured at P1.1 (45 B probe, 4 B halt guard, 3 B `$27` exit). Later parts grew the shim (entry 8).
- Evidence: `docs/parts/P1.1.md:348`.
- Status: batch. **[applied 2026-12-11]**

**20. P2.1 row, line 510, budget and acceptance cells**
- Current: `frees about 0.7K ABI + 0.4K tape + more [Survey 03]` and `no removed symbol in the listing; T3c, T3r`
- Proposed: `frees HOME 1,737 B and EXROM 2,370 B (HOME free 1,900 B, EXROM free 2,404 B); about 10.9K of RAM unreferenced until P4.2` and `no name of `tools/removed-symbols.json` in `home.sym`, `exrom.sym` or a byte-bearing listing line, and every lost Leap symbol is listed (T0 gate `removed`); T3c, T3r`
- Reason: as built.
- Evidence: `docs/parts/P2.1.md:231-232`; STATUS.md line 19-23.
- Status: batch. **[applied 2026-12-11]**

**21. P2.2 row, line 511, budget cell**
- Current: `70 B in slot 0`
- Proposed: `87 B in slot 0 (gate 67, error entry 20), shim +8 B in chunk 1, 5 B RAM`
- Evidence: `docs/parts/P2.2.md:272` and 122. After P3.1 `GATE_END` moved `$BB` to `$CD` (the 18 B `CHIP_ERR_RESET` sits in the gate file; `P3.1.md:296`), so the gate file is 87 B + that; the 87 B stays the P2.2 figure. The "gate 70 B -> 87 B (67 + 20 GATE_ERR)" in the batch brief is confirmed.
- Status: batch. **[applied 2026-12-11]**

**22. P2.3 row, line 512, budget cell**
- Current: `1.2K bank 2`
- Proposed: `1.1K bank 2 (1,104 B, 125 rows)`
- Evidence: `docs/parts/P2.3.md:303` and 161 (125 rows = 44 + 32 existing + 49 new, line 80). Acceptance cell: add `compile error 72 `NOT YET`` and, per the registry rules, `a new reserved head word after P2.3 goes to the owner (rule f)`.
- Status: batch. See Part B item 8 for the open WINDOW word. **[applied 2026-12-11]**

**23. P2.4 row, line 513, budget and acceptance cells**
- Current: `1.2K bank 6` and `media off (error 1), disk full (4), slow host (x100); a failed handle never loops [R STORAGE.md:33-35]`
- Proposed: `993 B bank 6` and `media off, disk full (the part's codes 1 and 4, BASIC run-time codes 21 and 24), ...`; add `BASIC run-time codes 21-31 are reserved for storage (`FS_TO_BASIC`: part code + 20; 66 BREAK unchanged)`.
- Reason: the first fixed draft was 981 B; after the code review fixes bank 6 is 993 B. BASIC 1 is the illegal-opcode error and 4 was retired, so PLAN's "error 1 / 4" can only be read as the part's codes.
- Evidence: `docs/parts/P2.4.md:220` and 218; STATUS.md lines 104, 153 (993 B).
- Status: batch. **[applied 2026-12-11 (993 B, per Part C 7)]**

**24. P2.5 row, line 514, budget cell (the combined bank 6 figure)**
- Current: `0.8K bank 6`
- Proposed: `1,286 B bank 6 (+216 B EXROM); bank 6 combined with P2.4 is 2,279 B (about 2.28K) against 1.2K + 0.8K = 2.0K (2,047 B): +232 B, +11%`
- Evidence: `docs/parts/P2.5.md:210`; STATUS.md line 155 (2,279 B). Bank 6 has 5,913 B free [calc 8,192 - 2,279, from P2.5.md:210].
- Status: batch ("bank 6 about 2.0K -> about 2.28K" in the brief). The note body still carries older figures (2,240 B; see Part C, contradiction 3). **[applied 2026-12-11 (2,279 B, per Part C 3)]**

**25. P3.1 row, line 516, budget and acceptance cells**
- Current: `1K bank 4, 0.3K slot 0` and `T3r equals the oracle (the pixel hash moves to `expected_diffs.json` here)`
- Proposed: `0.68K slot 0 (678 B), bank 4 per its note` and `T3r equals the oracle apart from `expected_diffs.json` (generated by class; `pixels` are compared by the stock-layout reading plus a purity count)`
- Reason: as built; the bank 4 size for P3.1 alone is not stated in the notes I read (bank 4 code ended at `$233A` at P3.1), so I leave that figure out.
- Evidence: `docs/parts/P3.1.md:257` and 259 (Q2).
- Status: batch. **[applied 2026-12-11]**

**26. P3.2 row, line 517, budget cell**
- Current: `0.5K`
- Proposed: `0.28K slot 0 (283 B)`
- Evidence: `docs/parts/P3.2_code_review.md:32`; `P3.2.md:131` says "about 0.30K [M] against 0.5K; with P3.1 about 0.98K against 0.8K". The 0.98K is not the sum of the final figures (961 B); see Part C, contradiction 2.
- Status: batch. **[applied 2026-12-11]**

**27. P3.3 row, line 518, budget cell**
- Current: `0.6K bank 5`
- Proposed: `bank 5 331 B; the mode-switch core is in bank 4 (bank 4 grew 598 B)`
- Evidence: `docs/parts/P3.3.md:175`. Superseded in size by P3.5 (bank 5 about 4.5K, entry 29).
- Status: batch. **[applied 2026-12-11]**

**28. P3.4 row, line 519, budget cell**
- Current: `0.4K`
- Proposed: `bank 4 pixel code 1,335 B (slot 0 net -336 B, chunk 1 -10 B, RAM 23 B)`
- Reason: PLAN's 0.4K was an estimate. The first build was 1,212 B; the code review fixes brought it to 1,335 B (`PX_END` `$2AC7`).
- Evidence: `docs/parts/P3.4.md:111`, 122, 72; `P3.4_code_review` answer L5 ("code length 1,335 B", P3.4.md in the "Code review answers" table).
- Status: batch ("0.4K -> bank 4 pixel code 1,335 B" in the brief). **[applied 2026-12-11 (1,335 B, per Part C 8)]**

**29. P3.5 row, line 520, budget cell**
- Current: `3K bank 5`
- Proposed: `about 4.5K bank 5 (shared pixel primitives 796 B, FILL about 1.5K); owner accepted (O4)`
- Evidence: `docs/parts/P3.5.md:10` (O4), 131 (item 1), 147. The final last code byte is `$333A` (not `$332E`: see Part C, contradiction 1), so I give no address.
- Status: approved (session). **[applied 2026-12-11 (no end address, per Part C 1)]**

**30. P3.6 row, line 521, budget cell**
- Current: `frees about 0.5K [G]`
- Proposed: none now. P3.1 already deleted 472 B of old text bodies, so what is left for P3.6 to free is smaller than PLAN says; P3.6's own note (being written) must set the figure.
- Evidence: `docs/parts/P3.1.md:261` (Changes to PLAN 5).
- Status: **DECIDE** (defer to the P3.6 note). **[DECIDE: open]** [APPLIED 2026-12-11] (P3.6 row: "frees about 0.45K (57 B in slot 0)" per P3.6.md:200; "from P3.6" note on B1; the acceptance-cell text of P3.6.md:section 12 item 2 NOT applied)

**31. P5.1 row, line 530: the four FILL scratch banks**
- Covered in entry 17 (the same row). Acceptance gains `P5.1 must not hand out banks `$18`-2 .. -5 (O1)`; I list it once, under entry 17.
- Status: approved (session). **[applied 2026-12-11]**

**32. P8.3 row, line 549: handles**
- Current: `a text log; four handles; an error on a fifth` and (focus) `handle ownership with `SAVE` (the ROM keeps handle 3)`
- Proposed: **conflict, no text proposed.** P2.5 reserves handle 3 for the storage statements and says P8.3's user handles are 0-2, which makes three user handles, not four.
- Evidence: `docs/parts/P2.5.md:212` (item 3); `docs/parts/P2.4.md:203` (four handles in the driver); PLAN 549.
- Status: **DECIDE**: three user handles and an error on a fourth, or the ROM frees handle 3 between statements so four are available. **[DECIDE: open]** [APPLIED 2026-12-11] (three user handles 0-2, error 27 on a fourth, the ROM keeps handle 3; PLAN P8.3 row)

### Section 6 Speed budget

**33. PLAN 6.1, line 606 (`PRINT` and scroll row)**
- Current: `| `PRINT` and scroll heavy | <= 0% (the chip is faster) | <= 0% | <= 0% |`
- Proposed: keep the numbers; add a note under the table: `Measured at P3.1: every `PRINT` string case is at or under Leap; `print-scroll` is -78.2%. The one exception is `PUTCHAR` of a block graphic or a UDG, +28 T a call over Leap, accepted for now; the P3.7 phase check confirms it.`
- Evidence: `docs/parts/P3.1.md:258` and 198, 223; STATUS.md line 6.
- Status: approved (session) for "accepted for now". **[applied 2026-12-11]**

**34. PLAN 6.2, lines 616-628 (far calls, remaps, ceiling at SPEED 8)**
- Current: `- at most 100 far calls with a bank switch, and at most 200 remaps in all, per 60 Hz frame, averaged over the` / `benchmark set;`
- Proposed: add after the Budgets bullets: `- The far-call count is a fetch watch at `FARCALL_FAR` in the harness (0 B and 0 T in the ROM). One far call is 2 remaps, until the mappers arrive (P4.3). 100 far calls a frame is a ceiling, not a load: the +3% budget (P2-P4) allows about 4 far calls or 9 near calls a frame on average. The ceiling applies at normal speed (SPEED 1). At SPEED 8 graphics loops are not held to it (owner ruling 2026-12-11; top speeds are optional): P3.4's `PLOT`/`POINT`/`ATTR` loops make 110-121 far calls a frame there, P3.5's `CIRCLE x,y,0`, `CPLOT` and one-cell `BLOCK` loops 88, 51 and 44. Slot-0 fast paths for `POINT`, `PIXEL`, `ATTR` and same-attribute `PLOT` (about 190 B of slot-0 room 2) stay an option if P3.7 or T6 shows a need. At SPEED 1 the worst is 15.4 (P3.4).`
- Reason: as built and ruled.
- Evidence: `docs/parts/P2.2.md:275`; `docs/parts/P3.4.md:144-147`; `docs/parts/P3.5.md:98`, 164; STATUS.md line 4 (the ruling).
- Status: approved (session). The counted rate in a T5 benchmark: `print-scroll` 178 far calls a run, 1.61 per frame, mean over the benchmarks 0.19 [M, `P3.1.md` As built; `P2.6.md:37` for why it was 0 before P3.1]; no PLAN edit proposed for that. **[applied 2026-12-11]**

**35. PLAN 6.x, ISR cost**
- Current: PLAN 6.1 has no line for the key ISR.
- Proposed: add under 6.1: `The native-key ISR costs +392 T (0.67%) a frame with the part present (+89 T when absent), about +450 T while a key is tracked [M]; every later budget pays it. P3.7's T5 confirms `print-scroll` stays near -78%.`
- Evidence: `docs/parts/P3.2.md:132`; section 10 risk 6 and section 11 Q7, Q9 of the same note.
- Status: batch. **[applied 2026-12-11]**

### Section 7 Tests

**36. PLAN 7.1, T2 row (line 637) and T3r row (line 639)**
- Current (637): `` `$0055` count logged (and 0 from P4) ``. Current (639): `attributes, pixel hash; files written from P2.5`.
- Proposed: 637: see entry 7 (`0 from P2.1`). 639: `attributes, pixels (stock-layout reading plus a purity count from P3.1); files written from P2.5`.
- Evidence: `docs/parts/P3.1.md:259`.
- Status: batch for 639; 637 per the open point in entry 7. **[applied 2026-12-11 for row 639]** [APPLIED 2026-12-11] (row 637: `0 from P2.1`)

**37. PLAN 7.1, T4 row (line 640) and the `--all` bullet (line 644)**
- Current (640): `an interrupt at every instruction of the gate, mappers and shim; errors and `BREAK` in each bank`. Current (644): `- `node tests/run.mjs --all --jobs N` runs every tier and skips what is unchanged.`
- Proposed (640): append `The interrupt is injected with `m.cpu.irq()` at an instruction boundary; the shim row is the no-interrupt-before-`$0100` check; mapper rows arrive with the parts that build them.` (644): `runs every tier the runner knows (T5 has its own command, `node tests/speed.mjs`) and skips what is unchanged.`
- Evidence: `docs/parts/P2.2.md:278`; `docs/parts/P1.2.md:310` (item 3: "suggested to the owner, not made").
- Status: batch for 640; **DECIDE** for 644 (P1.2 wrote that the text "can be read as every tier the runner knows" and left it for the owner). **[applied 2026-12-11 for row 640]** [APPLIED 2026-12-11] (line 644 `--all` wording)

**38. PLAN 7.2, lines 689-690 (`expected_diffs.json`)**
- Current: `- **`expected_diffs.json`:** each entry gives the unit (a `*` suffix is a prefix wildcard), the field, the values and` ... `entry wins; `"*"` for a value matches any value; an entry that matches no unit is reported as a warning.`
- Proposed: add `From P2.1 the file is written only by `tools/gen-expected-diffs.mjs`, which refuses any difference that no class explains (classes in `tests/lib/classes.mjs`: B, F, H, E, W, P, O, I; P2.3 pins are generated from `tools/p23-reserved-cases.json`). Entries are exact (one per field, want/got).`
- Evidence: `docs/parts/P3.1.md:179`; `docs/parts/P2.3.md:341` (M1); `docs/parts/P3.3.md` review answer M2 (class order); `docs/parts/P3.5.md:150` ("the only writer"). The `"*"` rule stays in PLAN (P2.1 row "no change", `P2.1.md:235`); the generator does not use it.
- Status: batch. **[applied 2026-12-11]**

**39. PLAN 7.2 (baseline inputs), new oracle inputs**
- Current: PLAN 7.2 lists Leap's release images, the corpus and the manual as the oracle's inputs; `keys`/`session` examples "come back as T2 units in P3.2" (line 668 area).
- Proposed: add `New oracle inputs, each with its own lock and refusal rules: `out/baseline/examples.json` + `examples.lock.json` (P3.2: 27 manual `keys`/`session` examples and 24 cases of `tools/p32-cases`), `p34.json` + `p34.lock.json` (P3.4: 149 programs, 3,212 lines), and P3.5's recorded programs (`tools/oracle-p35.mjs`).`
- Evidence: `docs/parts/P3.2.md:133` and line 81; `docs/parts/P3.2_plan_review.md:88` (lock discipline); `docs/parts/P3.4.md:123`; `docs/parts/P3.5.md:150` area. The lock file name for P3.5 is not in the notes I read.
- Status: batch. **[applied 2026-12-11]**

---

## Part A2. TEST_PLAN.md

**40. TEST_PLAN section 2, line 30 (`--all`)**
- Current: `| `node tests/run.mjs --all --jobs N` | every tier, skipping what is unchanged |`
- Proposed: `every tier the runner knows (T5 has its own command), skipping what is unchanged`.
- Evidence: `docs/parts/P1.2.md:310` (item 3). Same wording question as entry 37.
- Status: **DECIDE** (with entry 37). **[DECIDE: open]** [APPLIED 2026-12-11] (TEST_PLAN line 30 `--all` wording)

**41. TEST_PLAN section 2, T0 row (line 16) and T4 row (line 24)**
- Current (16, excerpt): `no cross-bank `CALL`/`JP` (from P2.2); removed names (`removed`, from P2.1, section 9).`
- Proposed: T0 row: add `the `r3` check (only slot-0 code writes `$32`; allowance table in `tools/t0.mjs`) and the `crossbank` site forms (FARCALL sites found by value over HOME, EXROM and bank listings; `RST` banned in bank listings)`. T4 row: as entry 37 (injection method).
- Evidence: `docs/parts/P2.2.md:278` and Build order step 8.
- Status: batch. **[applied 2026-12-11]**

**42. TEST_PLAN section 2, T3r row (line 23)**
- Current: `attributes, pixel hash (files written: added from P2.5)`
- Proposed: `attributes, pixels (the stock-layout reading plus a purity count from P3.1; the chip's own picture reader on the full machine) (files written: added from P2.5)`.
- Evidence: `docs/parts/P3.1.md:259`, 287-288 (`chipPicture`, `chipText`).
- Status: batch. **[applied 2026-12-11]**

**43. TEST_PLAN section 3 table: `expected_diffs.json` row (line 52 area) and new baseline inputs**
- Current: row ends `...reason and part or decision (B1-B3, removed words, re...`
- Proposed: add `written only by `tools/gen-expected-diffs.mjs` (refuses what no class explains)`; add rows for `out/baseline/examples.json` (+ lock), `out/baseline/p34.json` (+ lock) and P3.5's recorded programs, each with its recorder tool. Add the P2.3 / P3.x generator coverage (P2.3 note: "the generator now covers P2.3's cases").
- Evidence: `docs/parts/P2.3.md:301`; `docs/parts/P3.2.md:133`; `docs/parts/P3.4.md:123`; `docs/parts/P3.1.md:179`.
- Status: batch. TEST_PLAN section 7's rule "a new oracle input is added" already covers the rebuilding rule: no edit there. **[applied 2026-12-11 (recorder tool not named in the notes for examples.json and p34.json: rows point to the part notes)]**

**44. TEST_PLAN section 4 footprint list (line 75) and section 2 harness helpers**
- Current (75): `(image, offset): HOME, EXROM, bank H and banks 0-7.`
- Proposed: **no change needed** for P2.3's "footprint list gains bank 2": the line already says banks 0-7. Optional: one line listing the harness helpers `diskHost` (with a `flush` recorder), `part()` and `selDisturb` in `tools/machine.mjs` (P2.4 said "TEST_PLAN section 2"; section 2 lists no helpers).
- Evidence: `docs/parts/P2.3.md:241`, 301; `docs/parts/P2.4.md:224`.
- Status: **DECIDE** (optional; I propose skipping the helper line). **[DECIDE: open]** [APPLIED 2026-12-11] (owner: no change)

**45. TEST_PLAN section 8, row P3 (line 129)**
- Current: `P3.1: the pixel hash becomes an expected diff;`
- Proposed: `P3.1: `pixels` are compared by the stock-layout reading plus a purity count, and the differences become generated expected diffs by class;`
- Evidence: `docs/parts/P3.1.md:259`.
- Status: batch. **[applied 2026-12-11]**

**46. TEST_PLAN line 21 (T2 row) and line 64 (128K)**
- Current (21): `the `$0055` fetch count logged, and 0 from P4.4`. Current (64): `Limit tests name their machine: 128K for boot, refusal and out-of-memory; 512K by default; 1,792K for maximums`.
- Proposed: 21: see entry 7 (open). 64: as entry 17.
- Status: line 21 **DECIDE** (with entry 7); line 64 approved (session) for the principle, **DECIDE** for the 128K refusal tests (entry 17 (b)). **[DECIDE: open]** [APPLIED 2026-12-11] (line 21: `$0055` 0 from P2.1)
- **Tick 2026-12-11: line 64 applied (MEMORY_MANAGER entry 21); line 21 (`$0055` 0 from P4.4) left: open, DECIDE.**

---

## Part B. Items that are NOT PLAN edits (stay open for the owner)

1. **FILL write-back after BREAK is not interruptible (P3.5 review M1).** After a BREAK, or at the normal end, the painted cells are written back with no BREAK poll. Mode 2: about 1.5 M T. Mode 5: 14.7 M T (250 frames) for a fill that touches the whole screen. The note says "about 5 s at SPEED 1, 0.6 s at SPEED 8"; 250 frames at 60 Hz is about 4.2 s (Part C, contradiction 5). The sweep itself polls every cell (gap 0.3-0.6 M T). Options in the note: (a) accept, (b) a second-BREAK check (about 25-30 B, a flag race to prove, not built), (c) a cheaper write-back (about 150 B, not tried). **Recommendation (STATUS.md / the brief): accept (a).** No PLAN text changes under (a); under (b) PLAN 1.8 R6 gains a line. Evidence: `docs/parts/P3.5.md:135`; STATUS.md line 4.
2. **A hardware FILL command in SCLD-2.** A proposed H item (changes to `~/Projects/2068-Hardware-IDE`). **Not approved, not started.** PLAN 8 lists H2-H4 as not approved; this would be a new H item or an addition to one. Source: STATUS.md line 5 ("PROPOSED H item, not approved, not started").
3. **HW doc vs simulator on stale storage names.** `docs/STORAGE.md:60-61` says a second name replaces an unused one; the pinned `storage-part.js:209, 361` ignores a second name and keeps the first over ABORT. Which is right matters for the FPGA part. No change made (H2-H4 not approved). Evidence: `docs/parts/P2.4.md:964`; STATUS.md line 108.
4. **PLAN 3.1 line 400 vs P2.3.** PLAN says printer `LPRINT`/`LLIST` are dropped; P2.3 kept them as P2.1 left them (compile errors 32 and 64). No PLAN edit proposed; the P2.1 STATUS item is closed as "kept" (`P2.3.md:341` L9, `Q1`).
5. **For H1 / the first T6 (owner will want to know):** F1-F4 type nothing (`$24` bit 0), F5 no longer reloads the page, 1-frame taps are lost, `[ ] \` type nothing (`P3.2.md:134`, STATUS.md line 7); one `OUT 47,n` crashes the machine after a compile or `LIST` until P4.5's guard (`P2.3.md` Open items, STATUS.md line 105); the mode-switch cost figures and the hi-colour `MODE 1` removal (STATUS.md line 8). These go into the H1 note and T6 hand-off, not PLAN.
6. **P3.4 statement costs** (PLOT +56%, +113% recolouring, POINT +58%, ATTR +53%; LINE 26-52% faster clean and 74-82% slower recolouring): owner information. No budget class exists for graphics and T5 has no PLOT/LINE program; whether to add an informational graphics benchmark is open (`P3.4.md:146`, "Owner question").
7. **For P4 (STATUS.md line 4):** FILL's slot mapper must save and restore the window shadows; every user of the clear colours (parameters 29-31, window bytes 6-8) must rewrite them before reading (P3.5 review L7). `F5_CAP` is clamped to 1-2048.
8. **P12.7 head word (rule f, P2.3).** A user-window statement needs a head word, which is a new reserved word and goes to the owner. `WINDOW` is not reserved. Open in `P2.3.md:347`.
9. **P2.2 open items still open** that touch PLAN only when decided: FARJP (entry 11), G2b (entry 13), test routines out before P11.2 (`P2.2.md:280`), and whether the watched-address hygiene check for bank code becomes a T0 gate.

---

## Part C. Contradictions found between notes

1. **Bank 5 end address.** The owner's message (quoted in `P3.5.md:10`) and the first build text give `$332E`; `P3.5.md:147` says the final last code byte is `$333A` after the review fixes (`$332B` at the review) and calls `$332E` wrong. Proposed PLAN text uses no address.
2. **P3.1 + P3.2 slot-0 total.** `P3.2.md:131` says "about 0.98K against 0.8K"; the final figures (678 + 283) give 961 B (STATUS.md line 7). P3.1.md:257 also gives 0.68K; the 0.98K looks like a stale pre-review sum.
3. **Bank 6 combined size.** `P2.5.md:99, 181, 242, 287` and `P2.5_code_review.md:106` still say 2,240 B (+193 B, +9%); the final figure is 2,279 B (+232 B, +11%; `P2.5.md:210`, STATUS.md line 155). The proposed text uses 2,279 B.
4. **P2.1 says P3.1 uses room 3.** P3.1 built entirely in room 2 (`P3.1.md:296`); P3.2 used room 3.
5. **FILL write-back time.** 14.7 M T is 250 frames; the notes say "about 5 s at SPEED 1", which is true at 50 Hz and 4.2 s at 60 Hz (the 60 Hz basis of PLAN 6.2). Mode 2's "under 0.6 s" is about 0.4 s.
6. **P8.3 handles.** PLAN's "four handles; an error on a fifth" against P2.5's "user handles are 0-2" (entry 32).
7. **P2.4 bank 6.** `P2.4.md:220` still says "0.96K (981 B)"; the final figure is 993 B (STATUS.md line 153).
8. **P3.4 pixel code.** `P3.4.md:61, 72, 122` give 1,212 B (the first build); the Code review answers (L5) give 1,335 B. The proposed text uses 1,335 B.

---

## How to apply

1. One Sonnet run applies the entries marked approved (session) or batch, in order, one `Edit` per entry, quoting the "Current" text exactly. Entries marked **DECIDE** wait for the owner (17(a)-(c), 13 G2b, 30, 32, 37/40, 44, 7/36/46 for the `$0055` count). Part B and Part C change nothing in PLAN.
2. Do not edit `~/2068-Leap` or `~/Projects/2068-Hardware-IDE`; do not commit (the owner says when).
3. **Revision convention (read in the files).** PLAN.md line 1 is `# LeapNext: PLAN.md rev 1 (2026-12-10)`, and line 6 says rev 1 was approved on 2026-12-10, "the same day it had a consistency pass, and a pass applying the P0 reviews" (lines 6-9). STATUS.md lines 41 and 43 record those passes without a revision bump. So the precedent is: keep "rev 1", add a pass line. The rev number is also quoted in `CLAUDE.md:4`, `docs/RUNBOOK.md:4`, `docs/PROJECT_PLAN.md:7` and `docs/TEST_PLAN.md:3`.
   - **Recommended:** keep `rev 1`. Edit PLAN.md line 1 to `PLAN.md rev 1 (2026-12-10; build-state pass 2026-12-11)` and add a sentence to lines 6-9: `A further pass on 2026-12-11 made PLAN match the build after P3.5 (docs/PLAN_EDITS_PROPOSED.md; owner-approved as a batch).` Add a STATUS.md line recording the pass.
   - **Alternative (DECIDE):** bump to `rev 2` in PLAN.md lines 1 and 6 and in the four other files above. This asks the owner to re-approve a revision, which the precedent did not.
4. After applying: record the pass in STATUS.md (what was applied, which entries are still DECIDE), keep this file as the record, and run no tests (documentation only; the footprint rule skips everything).
