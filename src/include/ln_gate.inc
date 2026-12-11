; LeapNext P2.2: the gate's RAM cells and constants (one place, so P4.2 can move them). Design choice [G].
GATE_CELLS      EQU $F500        ; P2-P3: in the spare run $F400-$F7FF (PLAN 1.4 keeps $F500-$F7FF spare); the shim initialises them
GATE_SHOWN      EQU GATE_CELLS   ; 1: shadow of register $32 = the bank shown over slot 1 ($FF = bank H). The shim sets $FF
GATE_NEW        EQU GATE_CELLS+1 ; 1: the target bank, transient inside the gate (must follow GATE_SHOWN: LD HL,(GATE_SHOWN))
GATE_JP         EQU GATE_CELLS+2 ; 3: C3 lo hi = JP target, written by the gate; the shim stores the C3
GATE_REG        EQU $32          ; HW register: bank shown over slot 1 (R3: only slot-0 code writes it)
CTX_BANK        EQU $FF          ; P2-P3: every context is HOME (bank H); P4 makes it a cell
