; The board's boot menu (docs/parts/menu.md): B5_E_HW 11 = is it there, 12 = silence and go. Register $0A of the pair (Hardware-IDE core/hwregs.js): a read gives 1 where
; it is there; $42 then $BD written to it, with no other write to $27 or $2F between, is what S1 held does.
    INCLUDE "include/ln_keys.inc"           ; NK_ANY
MENU_WAIT   EQU 250                         ; frames: the longest wait for the keys to come up (about 5 s), so a stuck key cannot hang it
MENU_IDLE   EQU 3                           ; frames in a row with no key down
B5_MENUQ:                                   ; NC = the menu is there, carry = it is not (anything but exactly 1); nothing is changed
    ld a,$0A
    out (CH_SEL),a
    in a,(CH_DAT)
    cp 1
    ret z                                   ; (Z: carry clear)
    scf
    ret
B5_MENUGO:                                  ; the caller has asked B5_MENUQ and closed the files; does not return
    call B5_HW_RESET                        ; as function 2: sound off, DMA stopped, font off, the speed at the ceiling
; A key still held (ENTER of the typed line, BREAK on the app list) would be a new press in the menu, where ENTER starts the default ROM set: wait until all are up.
    ld bc,MENU_WAIT*256+MENU_IDLE
    ei
.up:
    halt                                    ; one frame: the interrupt has read the native keys
    xor a
    in a,(PORT_ULA)                         ; every matrix row at once
    or $E0
    inc a
    jr nz,.held
    ld a,(NK_ANY)
    or a
    jr nz,.held
    dec c
    jr z,.go
    jr .next
.held:
    ld c,MENU_IDLE
.next:
    djnz .up
.go:
    di                                      ; the interrupt writes $27: none between the three writes
    ld a,$0A
    out (CH_SEL),a
    ld a,$42
    out (CH_DAT),a
    ld a,$BD
    out (CH_DAT),a
    di
    jr $
