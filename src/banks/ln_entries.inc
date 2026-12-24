; LeapNext P6.2b stage B: bank 0's HOME-visible entries, the top-down block at the very top of bank 0 (moved here from the end of ln_spill.inc so that the wide-id code
; (ln_wide.inc) sits between the spill engine and the block). One JP each at $2010 + 3k: nothing below them moves when code grows.
; P6.4 review M-3 (P6.2b stage 0): the three entries HOME names are a top-down block at the very top of bank 0 ($3FF6 / $3FF9 / $3FFC, one $FF byte after: t0 wants entry = $2010 + 3k), so code below grows freely and nothing ever moves again. A later HOME-visible entry goes below it ($3FF3, ...), with ASSERT $ <= its address.
; MGR_SRC_TAKE (P6.6, warm start): A = a free bank that holds a block of a recovered chain: taken, and counted as a source block (the first raises the floor, as a claim does). Destroys BC, E, HL.
; It is here, after all other code, so that nothing shifts (watched fetch addresses).
MGR_SRC_TAKE:
    ld c,a
    call MGR_TAKE                   ; (keeps C)
    ld a,c
    jp MGR_CLAIM_SRC.count
    ASSERT $ <= MGR_E_CSW_FIRST
    DS MGR_E_CSW_FIRST - $, $FF
E_CSW_FIRST:  JP CSW_FIRST          ; $3FD2 (P6.6b: bank 2's session file walks the symbol records)
E_CSW_NEXT:   JP CSW_NEXT           ; $3FD5
    ASSERT E_CSW_NEXT == MGR_E_CSW_NEXT && $ == MGR_E_SRC_TAKE
E_SRC_TAKE:   JP MGR_SRC_TAKE       ; $3FD8 (P6.6: warm start takes a recovered source block)
    ASSERT E_SRC_TAKE == MGR_E_SRC_TAKE && $ == WHEN_E_BASE
E_WHEN_TRAP:  JP W_TRAP             ; $3FDB (P12.3)
E_WHEN_CLEAR: JP W_CLEAR            ; $3FDE
E_WHEN_FPOP:  JP W_FOR_POP          ; $3FE1
E_WHEN_FDROP: JP W_FOR_DROP         ; $3FE4
E_WHEN_OP:    JP W_WHEN             ; $3FE7
    ASSERT E_WHEN_TRAP == WHEN_E_TRAP && E_WHEN_CLEAR == WHEN_E_CLEAR && E_WHEN_FPOP == WHEN_E_FORPOP && E_WHEN_FDROP == WHEN_E_FORDROP && E_WHEN_OP == WHEN_E_OP
E_WIDE_IN:    JP W_IN               ; $3FEA: INPUT's store into a wide target
E_WIDE_WIDE:  JP W_WIDE             ; $3FED: OP_WIDE
E_WIDE_CARVE: JP W_CARVE            ; $3FF0: VM_CARVE_PTRS
E_WIDE_SESS:  JP W_SESSION          ; $3FF3: VM_INIT_SESSION's move
E_SPILL_OUT:  JP SPILL_OUT
E_SPILL_IN:   JP SPILL_IN
E_SPILL_FREE: JP SPILL_FREE
    ASSERT E_WIDE_IN == WIDE_E_IN && E_WIDE_WIDE == WIDE_E_WIDE && E_WIDE_CARVE == WIDE_E_CARVE && E_WIDE_SESS == WIDE_E_SESSION
    ASSERT E_SPILL_OUT == SPILL_E_OUT && E_SPILL_IN == SPILL_E_IN && E_SPILL_FREE == SPILL_E_FREE && $ == $3FFF
