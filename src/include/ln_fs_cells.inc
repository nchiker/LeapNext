; P2.4: the storage driver's RAM cells (HOME only; the EXROM and the bank get the names through build/v2_crossbank.inc). Design choice [G].
; They sit in the first six bytes of the unlabelled 17-byte block that P2.1 freed in the $8000 zone (sysvars.inc, "was STORAGE_HEADER_BUF", $810D-$811D in
; Leap; at SYSVARS_BASE + $10D since P4.2 = $E10D). They are EQUs, not sysvars.inc labels: the EXROM includes both sysvars.inc and v2_crossbank.inc, so a
; name in both would be defined twice. MEM_COLD_INIT zeroes $E000-$F227 and $8000-$BFFF at cold start; NEW zeroes FS_OWN and FS_WR through FS_RESET.
FS_OWN          EQU SYSVARS_BASE + $10D        ; 1: bit n = handle n is statement-owned (discarded on any failure)
FS_WR           EQU SYSVARS_BASE + $10E        ; 1: bits 0-3 = handle n opened for writing; bits 4-7 = handle n is on m:
FS_H            EQU SYSVARS_BASE + $10F        ; 1: the handle of the call in progress (for the failure path)
FS_G            EQU SYSVARS_BASE + $110        ; 1: the open mode, then the no-progress counter
FS_T0           EQU SYSVARS_BASE + $111        ; 2: FRAMES at the start of a wait
; P8.1: the file words' cells, in the 11 bytes the P2.4 block still had free ($113-$11D).
FS_USER         EQU SYSVARS_BASE + $113        ; 1: bit n = user handle n (0-2) is open (P8.3)
FS_DH           EQU SYSVARS_BASE + $114        ; 1: COPY's destination handle
FS_PBF          EQU SYSVARS_BASE + $115        ; 1: bit n = user handle n holds a byte read ahead (P8.3, FLINE$ after a CR)
FS_PB           EQU SYSVARS_BASE + $116        ; 3: that byte, one for each user handle
; P9.1: the network part's cells, in the 5 bytes the P2.4 block had left ($119-$11D; $11D is free). Design choice [G].
FS_NETU         EQU SYSVARS_BASE + $119        ; 1: bit h = handle h (0-2 user, 3 the statements') is a net handle (bank 6, banks/ln_net.inc)
FS_NETL         EQU SYSVARS_BASE + $11A        ; 1: bit h = net handle h is a link (P9.2; cleared with the bits above)
FN_P            EQU SYSVARS_BASE + $11B        ; 2: the address of a net name's text (the name is never copied: it ends at the closing quote)
; P2.5: the file command's parse cells, in cells P2.1 freed in the $BE7C zone (RAM_SHELL + $0C from P4.2) ("did not reuse", exrom_v2_shell.asm). They cannot overlap the six above (SYSVARS_BASE + $10D..$112). Design choice [G].
FS_KIND         EQU RAM_SHELL + $0C        ; 1: 0 program, 1 CODE; bit 7 = VERIFY
FS_VOLN         EQU RAM_SHELL + $0D        ; 1: 0 c:, 1 m:
FS_CSTART       EQU RAM_SHELL + $0E        ; 2: CODE start ($BE7E-$BE7F)
FS_CLEN         EQU RAM_SHELL + $11        ; 2: CODE length ($BE81-$BE82)
FS_TOUCH        EQU RAM_SHELL + $13        ; 1: 1 when the stored program was replaced (the EXROM then refreshes the editor)
