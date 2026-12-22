# Storage brief (fpga/STORAGE_BRIEF.md, section 14): LeapNext's answers, 2026-12-22

Checked against LeapNext fe8f3ea and Hardware-IDE's working checkout (HEAD f81bc0b). Read only; nothing run or built.
Paths: `bank6` = LeapNext src/banks/bank6-storage.asm; `src/...` = LeapNext; `core/...`, `fpga/...` = Hardware-IDE.

Orchestrator check (LeapNext session): A1 verified in source (brief line 100, core/storage-part.js:119, ln_words.inc FILES page read then FS_CLOSE, FS_RUN waits first). The 90-frame figure in A2 (brief line 195) and FS_BARRIER before FLUSH were also checked. The rest is as the checking agent read it.

## A. Fix in the brief before building (found outside the ten questions)

**A1. BUSY as written hangs FILES on a folder with more than 16 files.** [read in source]
- Brief line 100 says BUSY = command runs, or handle open, no error, count 256, no EOF, and "equals isBusy()". It does not:
  core/storage-part.js:119 also returns false when the queue is empty.
- A DIR handle with more entries, after its 256 bytes are read: count 256, no EOF, nothing pending. Lab: not BUSY. Brief: BUSY for ever.
- LeapNext: FILES reads the page (src/banks/ln_words.inc:233-254), then FS_CLOSE (ln_words.inc:265). FS_CLOSE waits BUSY=0 before
  sending CLOSE (bank6 FS_RUN), so it times out after 180 frames (error 31). The unwind then runs FS_WAITQ on the same handle
  (bank6:230 on), tens of seconds; the handle stays open and BUSY until a reset.
- Fix (storage side, no LeapNext change): BUSY needs "a refill or drain is pending for this handle", not only count 256.
  Add a test: DIR with 17 files, read 256 bytes, BUSY must be 0, CLOSE must work. Check the same after ABORT of a pending refill.

**A2. INFO is LeapNext's barrier, not only its free-space call.** [read in source]
- FS_CLOSE of a written file, and FS_OPEN with another handle open, send INFO once or twice (bank6:654 on) and ignore the result.
- Brief 6.3 lets INFO wait up to 90 frames for the free count (FAT16, or bad FSInfo), on top of the queue (5.3: up to 1.5 s).
  Together this can pass the 180 frames of one FS_WAIT: ABORT, then DISCARD of a good file. Each CLOSE also pays the 90 frames
  until the count is done.
- Ask: count in the background and answer INFO at once with the count so far, or do the whole wait only once after mount, and
  keep queue + count well under 180 frames. A test with a slow card and no FSInfo.

**A3. State what m: does while it is absent (S0-S8).** [read in source] core/storage-part.js:100-102: OPEN, ERASE, DIR, INFO with
`$CD` = 1 and no m: give error 1. They must never fall back to c:. ST8 names only FORMAT_VOLUME.

**A4. `$04` bit 7 = 0 (no STORAGE.BIN): say what `$C1` reads.** [read in source] Only OPEN tests `$C0` (bank6 FS_OPEN, FS_PRESENT).
If `$C1`/`$C3` read 0, DELETE reports success and does nothing. Answering status ERROR with code 1 avoids this with no
LeapNext change. It also needs: no visit ever, BUSY 0.

**A5. OPEN bit.** [read in source] core/storage-part.js:374: bit 5 drops as soon as CLOSE is accepted. LeapNext's BREAK path in CLOSE
relies on it (src/banks/ln_hand.inc:79-85). The brief should keep that.

## B. The ten questions

**1. Slow look at BUSY in FS_WAIT / FS_WAITQ: no loop is hurt.** [read in source]
- FS_WAIT (bank6:126): 180-frame limit (bank6:33, 157); the 65,536-look guard is re-armed at each frame tick. FS_WAITQ (bank6:162):
  65,536 looks, so slow looks only lengthen it (brief 5.4 is right). FS_AVAIL's "three looks" guard counts looks with no BUSY, no
  data and no EOF, which the brief's BUSY does not produce.
- Frame ticks and BREAK depend on the brief's interrupt rule (3.3) [from a document].

**2. Sound or timing by instruction counting: only CBEEP.** [read in source]
- src/kernel/sound/sound.asm:47-84 (`di` at 59), called from src/banks/ln_hw.inc:235. BEEP uses the AY and frame waits; PLAY is not
  built (docs/PROJECT_PLAN.md:135).
- It can follow FPRINT with a write still queued, or a SAVE/CLOSE while old clusters are still being freed (brief 10).
- Should not call FS_BARRIER: it costs an INFO and does not cover cluster freeing, which is outside the queue. Proposal to the
  FPGA side: no frame tick visit while interrupts are off (as for tape). Whether the RTL can see IFF1: [unknown].
  Otherwise accept clicks. No LeapNext change asked.

**3. Racing the picture: no.** [read in source] The one raster wait (src/banks/ln_motion.inc:376-401, after a `$46` write) waits for
line 40 or a frame change. A visit at line 232 can only make it later, at worst by one frame. A user's own BASIC or REG timing is
not covered.

**4. Free bytes: printed only.** [read in source] src/banks/ln_words.inc:345-372: 32-bit unsigned (FW_DEC, :306-342), "n BYTES FREE",
used by FILES (src/rom/ln_modes.asm:533). The other INFO calls ignore the result. `$FFFFFE00` prints correctly.
A partial count (6.3) would be printed as if it were final; cosmetic.

**5. DIR: nothing expects a new file before CLOSE/FLUSH, more than 512 files, or a particular order.** [read in source]
FILES is the only DIR user: 16 per call by start index (src/rom/ln_modes.asm:469 on; ln_words.inc:207-269), so the order only has to
be stable between pages. A program that does OPEN for writing then FILES will not see the file (ST4). A PC name with characters
LeapNext refuses (allowed: A-Z 0-9 _ -, ln_files.inc:115) may be listed but cannot be named [from a document for what the driver lists].
See A1.

**6. m: at the first board session: LeapNext does not need it.** [read in source] No boot or internal use; only the user's RAMDISK,
"m:" names and FILES "m:". LeapNext never reads `$CD`. RAMDISK n (also 0) with FORMAT answering error 10 gives run-time
error 30, "wrong state" (ln_words.inc:95-106; docs/parts/P2.4.md:218). Access to m: gives 21, "no media", if A3 holds.
Board check 13.7 item 5 must leave m: out. Whether S9 can wait is the owner's choice.

**7. Bank numbers of 244 or more: none.** [read in source] LeapNext has command banks 0-6 (bank6 is number 6, bank6:43). Its RAM banks
are at most 223 (MGR_MAX_BANKS 224, src/include/ln_ram.inc:99). "255" in CS_L0 (ln_ram.inc:105) is an index in the logical map,
not a bank number. So no clash with pages 252-255 or slots `$00-$DF`.

**8. After a failed handle: FS_CLOSE relies on nothing else.** [read in source] Owned handle: FS_FAIL sends DISCARD (bank6:197 on).
User handle: FS_CLOSE returns the error with the handle open, then FW_CLOSE / CLOSEALL send DISCARD (ln_hand.inc:72-88, 281).
So DISCARD must work on a failed handle and clear OPEN. NEW's sweep (bank6:614 on) sends ABORT, then CLOSE to open handles.
NEW does not pass the start-up door in LeapNext (slot 0 is RAM) [from a document: docs/PLAN.md section 1.3], so the registers
are not reset under it.

**9. Interrupts off for more than a frame with a write file open: only CBEEP.** [read in source] Its length is the program's, up to
about 32 s (ln_hw.inc:148 on). The other `di` sites are boot, the refusal halt and 4 instructions in src/rom/ln_when.asm:55.
Nothing is lost: the driver's time-outs use the hardware frame count [from a document]. See question 2 for the clicks.

**10. SDXC 5 s worst FLUSH: keep FS_DEADLINE at 180; no LeapNext change.** [read in source for the waits; card times from a document]
- The limit is per wait, and LeapNext drains the queue with INFO before FLUSH (bank6:408 on), so the 5 s of brief 5.3 is split
  over two waits. A 500 ms-per-write card can still exceed one of them.
- "The old file stays" is not certain: ABORT during a FLUSH after the directory sector is written leaves the new file.
  The brief should say "old or new, whole".
- A longer time-out for FLUSH only is possible, but it is an owner decision and not recommended before S1's measured times.

## C. Other points

- "V" at brief line 100 ("equals isBusy()") is wrong: see A1.
- DIR's first scan (0.1 s a sector worst) and a card change (+1.5 s) can pass 180 frames in the worst case only. [from a document]
- The brief's "stock sets cause no visit" is right; a LeapNext set has command banks, so `gw_on` = 1 (fpga/rtl/board/ts_romctl.v:42).
  [read in source]
- How LeapNext's frame interrupt and drawing behave with real visits: [unknown] until S2/S7. Not tried on a Pi 400.

## D. What this asks of LeapNext

- Code change: none needed, if A1-A4 are fixed in the brief.
- Owner decisions: none needed now. Optional: whether m: (S9) may wait (LeapNext: yes, it can); CBEEP clicks if the hardware
  rule in question 2 is not possible.
