; kernel/memory/ln_stack.asm -- LeapNext P4.4b (docs/parts/P4.4b.md 1.3): the out-of-line paths of the paged operand stack, slot 0. VM_PUSH and VM_POP
; themselves are in rom/exrom_v2_vm_core.asm; these are here so that no pinned address after them moves.
; VM_PUSH_PAGE: from VM_PUSH when the top page is full (L was $00). H = that page, DE = value, AF on the machine stack. The next page down, or error 2.
VM_PUSH_PAGE:
        dec h
        ld a,h
        cp HIGH VM_STACK_FLOOR
        jp c,VM_ERR_SO_G          ; P6.2b S3: through GATE_ERR (a bank-0 caller is shown)
        ld l,$FC                 ; the page's highest entry
        ld (VM_SP),hl
        jp VM_PUSH.store
; VM_POP_PAGE: from VM_POP when the top page is empty (HL = VM_SP = $xxFF). The last page: underflow; else the entry at the bottom of the page above.
; Leaves CF set and ZF clear, as VM_POP's fast path does.
VM_POP_PAGE:
        ld a,h
        cp HIGH VM_STACK_TOP     ; below it: CF set, ZF clear
        jp z,VM_ERR_SU_G
        inc h                    ; (CF kept, ZF clear)
        ld l,0
        jp VM_POP.read
    ASSERT HIGH VM_STACK_TOP == $DF && (VM_STACK_TOP + 1) == $E000
