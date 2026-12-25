# store-wait: wait for BUSY = 0 before giving a storage command up (2026-12-24)

Source: Hardware-IDE `store-wt`, `fpga/STORAGE_CODE_REVIEW.md`, "The open question" (read only). On the FPGA board a storage command moves only while its registers
are touched (read in that review). The lab finishes commands by itself. Owner approved the fix.

## Changes
| Path | Before | Now |
|---|---|---|
| `DELETE`, BREAK or time-out (`FS_ERASE`) | `FS_FAIL` returned at once (handle 3 is not owned there) | `FS_FAIL`, then `FS_WAITQ`; error and carry kept |
| User `CLOSE`, BREAK (`FW_CLOSE` `.brk`) | selected the handle and read OPEN while the part could be busy | `FS_WAITQ` first; its status gives OPEN (the handle is still selected). Then the status is read again, also when no end was seen; the handle is freed only with BUSY = 0 and OPEN = 0 (the board reads OPEN = 0 while a CLOSE still runs) |
| Close-all (`FW_CLOSE3` `.stop`), time-out | returned after the ABORT | `FS_WAITQ` first: the board's program sees the ABORT only after the running command finishes (code review) |

Error codes are unchanged (66 BREAK, 31 time-out). BREAK after CLOSE was sent: the handle is freed. BREAK in the barrier or FLUSH wait: the handle stays the user's.

## Checked in the source, no change
- Close-all (`RUN`, end of program, `LOAD`, `NEW`), BREAK or a failure: `FS_UNWIND_ONE` waits.
- Owned handles (`SAVE`, `LOAD`, `COPY`, `FILES`, and a user `OPEN` once it is sent: it is owned until it succeeds): `FS_FAIL` unwinds them, which waits.
- User `CLOSE`, time-out: `FS_UNWIND_ONE` waits.
- `NEW` (`FS_RESET`): already waits.

## Not changed (outside this fix)
BREAK still returns without a wait from `FPRINT` (`FS_WRITE`), `RAMDISK` and the free-space line (`FW_FREE`, INFO). The review names only DELETE and CLOSE.

## Size
`FS_ERASE` +5 B (the pad before `FS_END` 12 to 7, so nothing after it moves for that); `FW_CLOSE` -4 B; `FW_CLOSE3` +3 B.

## Test
`t2:store-wait`: register traffic from the BREAK, or the command of a time-out, to the key wait. Fails on the build before the fix. Not tried on the board or a Pi 400.
