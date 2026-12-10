# LeapNext plan: independent review 1 (2026-12-10)

**Reviewed:** `docs/PLAN_DRAFT.md` (480 lines) and surveys 01-03, checked against the source code.
**Read-only:** HW = `~/Projects/2068-Hardware-IDE` (HEAD `51796b6`) and LP = `~/2068-Leap` (HEAD `29356c7`). I edited,
built and ran nothing in either. I ran `sha256sum`, `xxd` and `grep` on files that were already there, and one
read-only Python dump of the stock ROM's token table.

## Verdict: APPROVE WITH CHANGES (P1-P3 need rework before any code)

The central idea is sound and I verified it: put the ROM's feature code in command-ROM banks switched by `$32` over
slot 1, and keep the simulator unchanged. Two load-bearing safety claims are wrong, though, and either one makes
P1-P3 fail as written:
- Leap's release HOME runs an instruction at `$0D31`.
- "Bank H" is run with `$32 = $FF`.

The fix for both is cheap, and it also makes most of rule R11 unnecessary (C1).

---

## Findings, ranked

### C1 (critical). `$0D31` is `MATH_COMPARE16` in Leap's release HOME, so the start-up door resets the machine on every integer compare
- **Evidence:**
  - LP `build/test_basic.lst` line 233-234: `0D31 MATH_COMPARE16: B7 or a`. It comes straight after an unconditional
    `jr` at `$0D2F`, so it is an entry point.
  - That listing is the listing of `rom/v2_home.asm` (LP `Makefile`:16 at `29356c7`). The build wrote it together
    with `v2_home.bin`, and `v2_home.bin` has SHA-256 `5d2aa71d...`, the same as HW `roms/leap-0.rom`. The plan's
    unverified item 6.1 is therefore settled, and settled against it.
  - The door: HW `core/doors.js`:341 installs `STARTUP` with `home: 0b01`, which checks **chunk 0 only**
    (`homeIn`, doors.js:292-297). So it fires whatever slot 1 shows.
  - What it does: `startup()` is `ports.reset()` (config.js:134), which resets every part (hwregs.js:420). For the
    mapper that is `slots.fill(STOCK); command = null` (mapper.js:448).
- **Effect in P1:**
  1. The shim's `$32 = 0` is undone at the first integer compare. Slot 1 then shows the HOME again.
  2. `stockInFirst16K()` (command-hw.js:116) becomes true, so every stock door is live.
  3. `$13CD` is an instruction start in Leap (`call VM_PARAM_SAVE_POP`, listing line 1508). When it runs, the close
     door patches `JP $2009` over it (command-hw.js:150,187-188,237). `$2009` in Leap is `jp (hl)`, so Leap crashes.
  4. `seen.startups` counts up on every compare, which breaks P1's acceptance test "doors counters all 0".
- **Effect in P2-P3:** worse. The bank is taken away from under bank code that is running.
- **Fix (recommended, and general):** in the boot shim:
  1. copy HOME `$0000-$1FFF` into a RAM bank through a window;
  2. map that bank into slot 0 with `$10`;
  3. write-protect slot 0 with `$19` (mapper.js:425).

  After that, `homeIn` is false for chunk 0 (`mapper.slots[0] !== STOCK`, doors.js:296), so these doors go dead:
  `$0D31`, `$0EC8`, the character-read door at `$001B`/`$007B` (command-hw.js:226), the word-offset read latch at
  `$1946-$1949` (command-hw.js:222), and the tape/arm doors (`exromInChunk0`, doors.js:304). Only `$0055` still
  acts (`home: 0`).

  The copy costs one 8K bank and about 30 bytes. Mapped slots carry no slow-door tags (mapper.js:428), so this also
  makes the tag-range placement rule unnecessary. It needs no hardware beyond a slot register (FPGA-neutral).
- **Fallback fix:** rebuild Leap's HOME so that `MATH_COMPARE16` moves off `$0D31`.
- Either way, add `$0D31` to P1's risk list and add a T0 check that no instruction starts at any watched address.

### H1 (high). Bank H shown with `$32 = $FF` breaks the "doors cannot fire" invariant of decision 2
- **Evidence:**
  - The plan says bank H shows "only while `$32` = `$FF`" (§1.2), and that "`RST $30` with bank H writes `$FF`"
    (§1.5).
  - With `$FF`, slots 0 and 1 are both stock, so `homeIn(0b11)` is true (doors.js:292-297). Every stock door is then
    live while bank H runs: during cold start, the memory test, allocator init, warm-start recovery and every far call
    to H.
  - The doors affected:

    | Where | Addresses | Source |
    |---|---|---|
    | Bank H itself | `$3D00`, `$3D03`, `$3D06`, `$2AAD`, `$25C8`, `$25D4` | command-hw.js:181-186 |
    | Slot-0 code running at the same time | `$13CD`, `$1A73`, `$146C`/`$146E` | command-hw.js:160-177 |

  - The `word` latch is set by any **data read** of `$1946-$1949` while chunk 0 is HOME, whatever slot 1 shows
    (command-hw.js:222). It survives until a fetch at `$1A45`. A later `RST $08` while bank H is shown then patches
    `JP $2015` over `$0008` (command-hw.js:165).
  - Cold-start step 1, "`$32` = bank H straight away", cannot be done: H is not a command bank.
- **Fix:** make H an ordinary command bank (N+1), and keep in HOME `$2000-$3FFF` only a boot stub that runs before
  the first `$32` write. Alternatively, copy HOME chunk 1 into a RAM bank mapped with `$11`, as in C1. The invariant
  to state is: "from the shim on, slot 0 or 1 is never stock HOME".

### H2 (high). The `RST $30` gate collides with Leap's use of every RST in P2-P3
- **Evidence:** in LP `test_basic.lst` around lines 3727-3770, Leap uses every RST:

  | RST | Leap's use |
  |---|---|
  | `$08` | `LEX_NEXT_TOKEN` |
  | `$10` | `VM_POP` |
  | `$18` | `VM_POP_COERCE_INT` |
  | `$20` | `EMIT_BYTE` |
  | `$28` | the calculator |
  | `$30` | `inc sp; inc sp; jp COMPILE_RAISE_ERROR` (a byte-saving "QUAL shrink") |
  | `$38` | the ISR |

  Only `$0004-$0007` is free.
- **Effect:** while P2-P3 still use Leap's HOME (about 304 bytes free, S03), a gate on `RST $30` means rewriting
  every one-byte compile-error site as a 3-byte jump. The plan has no budget for that.
- **Fix:**
  - In P2-P3 the gate is `CALL FARCALL` followed by 3 inline bytes (6 bytes a site).
  - Assign the RSTs only in P4, when the code is re-homed, and give that assignment a budget line.
  - Related: the "12-byte shim at `$0000`" would overwrite Leap's RST `$08` at `$0008`. Instead, retarget the
    `JP` at `$0001` to a shim placed in HOME free space.

### H3 (high). `POKE`, `PEEK` and `USR` land in the data and code windows
- **Evidence:**
  - Leap documents `30720` (`$7800`) as the machine-code area: LP `docs/manual/03_keywords.md`, the USR entry
    (`USR(30720)` example) and the POKE entry (`POKE 30720`).
  - `include/v2_layout.inc` says "$7800-$7FFF stays free for machine code".
  - Under the plan's map, `$7800` is data window B (slot 3). `POKE` would write into a data-space bank, and
    `USR 30720` would run array or string bytes.
  - R10 covers only what `USR` code does to the slots, not where BASIC's addresses land. `REG` can also start a
    DMA (`$F0-$FF`) into slots 5-7 or into data banks.
- **Fix:**
  - Define the BASIC address view: `PEEK`/`POKE`/`USR` at `$2000-$9FFF` either give an error, or reach hidden stock
    RAM with slots 2-4 shown as stock for that one access.
  - List "machine code moves from 30720 to slot 7" as a compatibility break, with a decision number.
  - Add the manual's examples `kw.usr.1` and `kw.poke.1` to the expected-difference list.

### H4 (high). The tests would still re-run unchanged code, and the "667-program corpus" is a compile corpus
- **Evidence:**
  - T2 depends on slot 0, which nearly every change touches. T3 depends on all the ROM bytes. Every unit depends on
    the HW `core/` hash (plan §3.1), and HW changes `core/` often (recent HW commits are about the Pi step-down).
  - LP `docs/TESTING.md` (about lines 140-152 at `29356c7`): `qbytecode.py` checks that "the 667 qualification
    programs compile to the same bytecode and error code", in about 9 minutes. They are compile tests, some of them
    deliberately broken programs. They have no run output to compare against.
- **Fix:**
  - (a) Use a **pinned HW core**: `git archive <sha> core/` into `LeapNext/vendor/hw-core`, re-pinned only on
    purpose. This also settles §6.9 (nothing is written into the HW tree).
  - (b) **Coverage-keyed skip:** at pass time, record the set of (bank, address) the test executed, using the
    harness trace or `bus.watchFetches` (bus.js `watchFetches`). Skip while none of those bytes, the test file or
    the fixtures have changed. Leap already has the same idea in `tools/qual/qcov_changed.py`.
  - (c) Split T3:
    - **compile parity:** error code, error line, and the decompiled `LIST` text, for all 667 programs;
    - **run parity:** a curated subset with defined output, typed input and timeouts.

    Bytecode parity ends at P6, when the operands widen.
  - (d) Keep an `expected_diffs.json` in which each line names the decision (E-number) that explains it.

### M1. Stock keywords are revived despite E5's claim
- **Evidence:** the token table of HW `roms/ts2068-0.rom` at `$0098` (dumped) holds `COPY`, `DELETE`, `OPEN #`,
  `CLOSE #`, `CAT`, `ERASE`, `FORMAT`, `MOVE`, `DRAW`, `RESET` and `ON ERR`.
- The plan adds `COPY`, `DELETE`, `OPEN()` and `CLOSE`. E5 says "`FILES`, `DELETE` ... no stock token revived",
  which is false for `DELETE`.
- Survey 02:270-271 found no Leap reason for dropping them, so it is unknown whether they were dropped deliberately
  (owner requirement 4).
- **Fix:** ask the owner explicitly, or use names that are not stock words (for example `PIXCOPY`, `FOPEN()`,
  `FCLOSE`, `KILL`/`REMOVE`).

### M2. "Deliberate" versus "ROM-room" is sorted inconsistently
- **Evidence:**
  - `INSTR`, `ELSEIF` and bare `NEXT` were in one "optional language items" ROM-budget row, with `INSTR` "as a
    package" (LP `docs/V2_OWNER_DECISIONS_REVIEW.md`:377,432).
  - `docs/V2_RC_STATUS.md`:35 says "Intentionally not in V2: `INSTR`, `ELSEIF`, ...".
  - The plan lifts `INSTR` but keeps `ELSEIF` out.
  - `ASN ACS ATN` sit with `EXP LN` in `R10_8_GAP_ANALYSIS.md` L9, yet only `EXP`/`LN` are added.
  - The ordering comparisons on strings (`<` and `>`; LP `docs/CURRENT_LIMITATIONS.md` §4) are not mentioned.
- **Fix:** a table with one row per item, each giving its evidence and class (memory / ROM / design). The owner rules
  on each row; E11 asks only about some of them.

### M3. Recursion depth goes backwards in P4-P5
- Slot 5 holds 7K, which at 12 B a frame is about 600 frames. Leap reaches 739 (LP `07_appendices.md`, Appendix D).
- Frames grow once code addresses are 3 bytes, and the spill to banks only comes in P6.
- The spill also has to fix every absolute pointer into a frame.
- **Fix:**
  - re-size the frames honestly;
  - keep a depth of at least 739 from P4 (a bank as the stack window, or a bigger fixed area);
  - make the spill a design note of its own that lists every pointer into a frame.

### M4. Array descriptors are not placed, and the compiler has too few windows
- The plan allows 4,095 array names, but the slot map gives their descriptors no home.
- A compile needs, all at once:
  - the source (window A);
  - the symbol table and the fix-ups (both "window B");
  - the output (slot 4).
- Leap's compiler and VM keep absolute pointers into these tables (`RT_*_PTR`, `v2_layout.inc`).
- **Fix:** a spike or design note on window pressure and pointer use before the P5/P6 budgets are believed.

### M5. The file formats are built three times
- P2 implements Leap's own formats, including `SAVE ... ALL`, which is a RAM image checked pointer by pointer.
- P4-P6 then change every memory format, and E6 switches programs to text in P8.
- **Fix:**
  - settle E6 now and write program text files in P2 (Leap's source is already text);
  - leave `SAVE ... ALL` until after P6.

### M6. There is no speed budget (owner requirement 13)
- Float arithmetic sits in bank 1, so the VM (bank 0) makes a far call for every float operation.
- In the simulator, every `$32` write and every slot write runs a full `bus.remap()` (HW `core/bus.js`, `remap`).
- HW has already had to tune for the Pi 400 (bus.js comment dated 2026-12-09, and its step-down mechanism).
- **Fix:**
  - put the float core with VM part 2, or in slot 0;
  - give each phase a frames target against the oracle (2068-rom-benchmarks);
  - measure host time per far call and per `MAP_DATA` on a Pi 400 at P2, not P11.

### M7. The owner cannot try LeapNext in the lab until P11
- Your own ROM files never get the command banks (HW `app/main.js`:95-96). Only `stock-commands` is bundled with
  them (:956).
- **Fix:**
  - offer H1 as a "dev ROM" choice after P2 or P3 (owner requirement 1);
  - H1 must not pass `video`, because the video ROM's doors are `home: 0` (video-rom.js:55-58);
  - the app's auto-upgrade logic (main.js:444,489) needs a look.

### M8. Opus reviews are built into every part
- §3 plans "an Opus review of the note ... then an Opus review of the code" for every part, citing "owner
  requirement 8". Requirement 8 is about storage, so the label is wrong.
- The owner's standing rule is "no Opus/Fable subagent, including reviews, without asking first".
- **Fix:** make this an owner decision. The default is Sonnet; Opus only for the gate and the mappers, if approved.

### M9. The parts are not listed, and the "parallel" phases collide
- Owner requirement 13 asks for reviewable parts, but P4 ("split into parts per subsystem") has no list and no budget.
- P7-P10 all add keywords, opcodes and compiler entries. The keyword table is 0.5K in slot 0, but about 40 new words
  plus the package words need roughly 0.8-1K.
- **Fix:** list `Pn.m` now. Add one "token/opcode registry" part that owns every allocation, and run the feature
  phases one after another.

### L (low)
1. R11's list of always-acting addresses is incomplete. It leaves out `$001B`/`$007B` (command-hw.js:226) and the
   `$1946-$1949` read latch (:222). The `$0055` door has a real effect: `network.failed()` drops link handles
   (net-part.js:296).
2. String temporaries become a fixed 6 x 256 B. Leap sizes its temporary slots per program (`RT_STR_COUNT` comment,
   `v2_layout.inc`), so this is a new limit.
3. "Operands nested ~40" comes from a 124-byte operand stack (LP `docs/R9_CUTOVER_LEDGER.md`:178). That is a memory
   limit, so it should be lifted, not kept as "not a memory complaint".
4. LP's working tree is dirty (`Makefile`, `docs/TESTING.md`, `tools/run_v2_prod_tests.sh` changed). Copy with
   `git archive 29356c7`, not from the tree.
5. Table 1.2 says the EXROM is "unchanged P1-P3", but P2 removes tape and ULAplus code from it.
6. Rule R1 is stricter than HW needs. HW allows a handler that puts `$27` back (HARDWARE_CONTROL.md:34-35). The new
   keys `$20-$23` show only keys held now, with no latch (keyboard.js:26), so a tap during a long compile or `LIST`
   is lost unless the ISR samples them.
7. The chip-mode meaning of `FLASH`, `BRIGHT`, `OVER` and `INVERSE` is not covered. Old programs with `MODE 0` get
   an error; consider treating `MODE 0` as the default mode.
8. P6's "200K-source" test against a 128K minimum machine: say which machine each limits test runs on.

---

## Claims I verified as true
- **The command-bank switch:**
  - a `$32` write shows command bank n over slot 1, and `$FF` shows none (command-hw.js:257);
  - 1-255 banks of 8K (mapper.js:376,384);
  - slot 1 is read-only, fast and untagged while a bank shows (mapper.js:430-436);
  - `$35` gives the number of banks (command-hw.js:249).
- **The doors:**
  - every door that checks `stockInFirst16K` is inert while a command bank shows (command-hw.js:116, doors.js:296);
  - `$0055` acts always (command-hw.js:201-210,223);
  - `$0D31` and `$0EC8` act whenever chunk 0 is HOME (doors.js:341; config.js:135,157; sound.js:26).
- **Reset:** start-up and Reset reset the mapper, `$32` and `$08` (config.js:134; hwregs.js:420; mapper.js:448;
  `bus.reset`).
- **Speed and slow-door tags:** mapped slots are fast and untagged (mapper.js:427-428). The slow-door tags follow
  any HOME image (memory.js:16,81). HOME must be 16K and the EXROM 8K (memory.js:10-11).
- **Parts:** DMA, the second AY, storage, network and the new keys are fitted only with a command ROM
  (config.js:133-157).
- **No hidden slot changes:** no core part changes a slot by itself. Only command-hw calls `showCommand`, and no
  part calls `mapper.show`. So user code, `REG`, DMA and the doors are the only other paths that change mappings.
- **Remap cost:** a full `remap()` runs on every switch (bus.js `remap`).
- **FPGA:** command ROM "32K now, 64K allowed" (FPGA_ARCHITECTURE.md, memory table).
- **HW's slot table is wrong for Leap V2:** HARDWARE_CONTROL.md:129 says slot 5 is safe, but Leap's bytecode is at
  `$A655-$B5FF` and its VM cells at `$B800+`. Leap also uses slots 2-3: segment 2 is `$5B00-$77FF`
  (`v2_layout.inc`). The HW doc itself says "Check before phase 7".
- **Unshimmed Leap on the full machine:** `$3D00` (`jr z`) and `$13CD` (`call`) are instruction starts, so the
  doors would bring in HW's command bank 0. Leap uses IM 1 (ISR at `$0038`), so the IM 2 vector door does not
  matter.
- **Leap docs:** `EXP`/`LN` were deferred for ROM room (V2_LANGUAGE_SPEC.md, the OPTIONAL/DEFERRED list).
  Multi-dimensional arrays were "absent ... purely for budget reasons" (CURRENT_LIMITATIONS.md). `STICK` is still
  in V2.1.2 (03_keywords.md).

## Claims I could not verify
- The slot-0 and per-bank byte budgets. Nothing is built yet, and survey 03's byte counts were not re-read.
- The host cost of a remap on a Pi 400, and the chip's text speed for a full 64x48 redraw.
- Whether Leap ever reads `$1946-$1949` as data.
- Whether the 667 programs end on their own with useful run output.
- Anything about FPGA timing: HW marks every part "NOT designed".

## Owner decisions that are mis-framed or missing
1. **E5 and the new words:** `COPY`, `DELETE`, `OPEN` and `CLOSE` are stock TS2068 words. Ask: may stock names be
   reused with new meanings? (M1)
2. **E11:** extend it to every item in M2. Do `INSTR`, `ELSEIF`, `ASN ACS ATN` and string ordering count as "ROM
   room" or as "deliberate"?
3. **E20:** offer H1 after P2/P3 so the owner can use the ROM in the lab early (M7).
4. **New:** the Opus review schedule needs the owner's approval (M8).
5. **New:** where may `PEEK`, `POKE` and `USR` reach, and where does machine code go? (H3)
6. **New:** may ROM code run from a write-protected RAM copy (C1)? It is FPGA-neutral and makes the doors safe
   without any change to HW.
7. **E6:** decide now, not in P8, so P2 does not build a binary program format that is then thrown away (M5).
8. **New:** speed targets against Leap V2.1.2: allowed slowdown per benchmark, and the Pi 400 frame budget (M6).
