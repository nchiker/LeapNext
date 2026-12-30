; The app build's HOME half (docs/parts/APP.md section 2). Assembled only with -DLN_APP, after the last HOME include and before the shim, in the
; free run, so no earlier address moves. Only what must run with chunk 1 visible is here: stack, display reset, the far calls to bank 7, the carve,
; the run steps and the loop.
; APP_GO is the label the exporter stops at (tools/app-file.mjs): its first instruction must stay the first thing done.
APP_E_INIT EQU $2010             ; bank 7's entry table (app/bank7-app.asm asserts these)
APP_E_LOAD EQU $2013
APP_E_END  EQU $2016
APP_GO:
    ld sp,V2_MACHINE_STACK_TOP
    rst $30
    DB 7
    DW APP_E_INIT                ; once a cold start: the kept program and the Array Store go, as NEW does
APP_PASS:
    ld sp,V2_MACHINE_STACK_TOP
    call V2_RESET_DISPLAY
    rst $30
    DB 7
    DW APP_E_LOAD                ; returns only with a program loaded
    call APP_RUN
    rst $30
    DB 7
    DW APP_E_END                 ; messages, the key wait
    jr APP_PASS
; APP_RUN: VM_RUN_SP first (the copied cell holds the exporter's SP, and a carve refusal returns through it).
APP_RUN:
    ld (VM_RUN_SP),sp
    call VM_CARVE_TABLES
    ld a,(VM_ERROR_CODE)
    or a
    ret nz
; A COPY of V2_COMPILE_RUN.go (rom/exrom_v2_shell.asm), from .base: any change there must come here too. It is a copy because .go shows "BREAK",
; waits for a key and loads the source line.
    ld hl,VM_CODE_BASE
    ld a,(CODE_HEAD)
    ld (VM_IP),hl
    ld (WIN_CODE),a
    rst $30
    DB 4
    DW B4_E_ED_LEAVE
    call VM_SETX
    call CHIP_IDLE
    ld a,(WIN_CODE)
    ld e,a
    call MAP_S4
    call KTAB_VM_RUN
    call V2_SPILL_EXIT
    jp MAP_POOL
; INPUT's key in the app build (called by OP_INPUT_NUM and OP_INPUT_STR): on BREAK (the interrupt has set VM_HALTED, 66) the run ends here.
; The handlers are entered by jp (hl), not by a call: pop hl drops the return into the handler, and ret then returns to VM_RUN's caller
; (APP_RUN's call KTAB_VM_RUN), not to VM_RUN.loop (docs/parts/APP.md section 5).
APP_INPUT_KEY:
    call IO_READ_KEY
    cp KEY_BREAK
    ret nz
    pop hl                       ; not back into the INPUT handler
    ret
