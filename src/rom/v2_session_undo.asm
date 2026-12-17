; V2_SESSION_UNDO -- RC: back to the symbol table and run-time tables saved in SESS_SAVE (an immediate
; statement that failed to compile, or whose new slots did not fit). Flags are preserved.
V2_SESSION_UNDO:                        ; (in the old KTAB space of the production HOME image)
        ld hl,SESS_SAVE_H
        ld de,SYM_COUNTS_H
        ld bc,SYM_BLOCK_LEN             ; P6.2b: the count high bytes ride in the same run
        ldir
                                        ; P6.2 (D5): the log's terminator and a stale hash are repaired by COMPILER_INIT_SESSION (bank 3)
        ld hl,(RT_SYMTAB_PTR)
        ld (RT_BOT),hl                  ; the lowest table's base (P4.4b)
        ret
