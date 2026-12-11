; P2.4: the storage driver's RAM cells (HOME only; the EXROM and the bank get the names through build/v2_crossbank.inc). Design choice [G].
; They sit in the first six bytes of the unlabelled 17-byte block that P2.1 freed in the $8000 zone (sysvars.inc, "was STORAGE_HEADER_BUF", $810D-$811D in
; Leap and in this build: no RAM address moved). They are EQUs, not sysvars.inc labels: the EXROM includes both sysvars.inc and v2_crossbank.inc, so a
; name in both would be defined twice. MEM_COLD_INIT zeroes $8000-$BFFF at cold start; NEW zeroes FS_OWN and FS_WR through FS_RESET.
FS_OWN          EQU $810D        ; 1: bit n = handle n is statement-owned (discarded on any failure)
FS_WR           EQU $810E        ; 1: bits 0-3 = handle n opened for writing; bits 4-7 = handle n is on m:
FS_H            EQU $810F        ; 1: the handle of the call in progress (for the failure path)
FS_G            EQU $8110        ; 1: the open mode, then the no-progress counter
FS_T0           EQU $8111        ; 2: FRAMES at the start of a wait
; P2.5: the file command's parse cells, in cells P2.1 freed in the $BE7C zone ("did not reuse", exrom_v2_shell.asm). They cannot overlap the six above ($810D-$8112). Design choice [G].
FS_KIND         EQU $BE7C        ; 1: 0 program, 1 CODE; bit 7 = VERIFY
FS_VOLN         EQU $BE7D        ; 1: 0 c:, 1 m:
FS_CSTART       EQU $BE7E        ; 2: CODE start ($BE7E-$BE7F)
FS_CLEN         EQU $BE81        ; 2: CODE length ($BE81-$BE82)
FS_TOUCH        EQU $BE83        ; 1: 1 when the stored program was replaced (the EXROM then refreshes the editor)
