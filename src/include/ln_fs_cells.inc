; P2.4: the storage driver's RAM cells (HOME only; the EXROM and the bank get the names through build/v2_crossbank.inc). Design choice [G].
; They sit in the first six bytes of the unlabelled 17-byte block that P2.1 freed in the $8000 zone (sysvars.inc, "was STORAGE_HEADER_BUF", $810D-$811D in
; Leap and in this build: no RAM address moved). They are EQUs, not sysvars.inc labels: the EXROM includes both sysvars.inc and v2_crossbank.inc, so a
; name in both would be defined twice. MEM_COLD_INIT zeroes $8000-$BFFF at cold start; NEW zeroes FS_OWN and FS_WR through FS_RESET.
FS_OWN          EQU $810D        ; 1: bit n = handle n is statement-owned (discarded on any failure)
FS_WR           EQU $810E        ; 1: bits 0-3 = handle n opened for writing; bits 4-7 = handle n is on m:
FS_H            EQU $810F        ; 1: the handle of the call in progress (for the failure path)
FS_G            EQU $8110        ; 1: the open mode, then the no-progress counter
FS_T0           EQU $8111        ; 2: FRAMES at the start of a wait
