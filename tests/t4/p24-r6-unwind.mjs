// P2.4 T4 t4:p24-r6-unwind (plan review finding 6): R6 step 8 in GATE_ERR. A driver owned handle is left open; a HOME routine raises `ld a,90 / jp GATE_ERR` under a live VM_RUN_SP: the run ends at the
// planted return with VM_ERROR_CODE 90 (the CODE, not the FS_OWN mask: the first draft pushed the mask), FS_OWN = 0 and the part's handle closed. With FS_OWN = 0 the hook costs exactly five
// instructions (GATE_ERR to its final jp: 14 instructions; P2.2's boundary counts grew by 5, p22-gate-exit). Two owned handles are both unwound; a user handle is left alone.
import { pathToFileURL } from 'node:url';
import { storageKit, diskHost, partHandle, peek, poke, doorCounts } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), bad = [], notes = [], files = { 'A.BIN': new Uint8Array(100).fill(6) };
  const d = diskHost({ files }), m = ctx.machine('full', { images: 'build', disk: d.host }), K = storageKit(m, S), st = K.st;
  K.boot();
  const GERR = S('GATE_ERR'), GEND = S('CHIP_ERR_RESET') /* P3.1: CHIP_ERR_RESET follows GATE_ERR's code in the gate file; it is not among the 14 counted instructions */, RUNSP = S('VM_RUN_SP'), SHOWN = S('GATE_SHOWN'), STUB = 0xFA20, END = 0xFA40, SP0 = 0xFE00, RSP = 0xFF00;
  const raise = (code) => {
    poke(m, STUB, [0x3E, code, 0xC3, GERR & 255, GERR >> 8]); poke(m, END, [0x18, 0xFE]);
    poke(m, RUNSP, [RSP & 255, RSP >> 8]); poke(m, RSP, [END & 255, END >> 8]);
    Object.assign(st, { pc: STUB, sp: SP0, halted: 0, iff1: 1, iff2: 1 });
    let n = 0, gate = 0;
    while (st.pc !== END) { const at = st.pc; m.stepInstruction(); if (at >= GERR && at < GEND && st.pc !== 0x38) gate++; /* P4.7c: a step that only accepts the frame interrupt is not an instruction of the gate (it runs again after it) */ if (++n > 4_000_000) throw new Error('GATE_ERR did not return'); }
    return { n, gate, code: peek(m, K.ERRC, 1)[0], halted: peek(m, K.HALT, 1)[0], sp: st.sp, shown: peek(m, SHOWN, 1)[0], cmd: doorCounts(m).command };
  };
  // (1) one owned handle
  let r = K.open(1, 'A.BIN', { h: 0, owned: true }); if (r.carry) bad.push(`open ${r.a}`);
  if (K.own() !== 1) bad.push(`set-up: FS_OWN ${K.own()}`);
  let e = raise(90);
  if (e.code !== 90 || e.halted !== 1 || e.sp !== RSP + 2 || e.shown !== 0xFF || e.cmd !== null) bad.push(`one owned handle: ${JSON.stringify(e)}`);
  if (K.own() !== 0 || partHandle(m, 0).state !== 'closed') bad.push(`one owned handle: FS_OWN ${K.own()}, part handle ${partHandle(m, 0).state}`);
  notes.push(`one owned handle: code ${e.code}, FS_OWN 0, handle closed, ${e.gate} gate instructions`);
  // (2) two owned handles and a user handle
  K.setHalt(0);       // the raise left VM_HALTED = 1 (R6); a statement zeroes it before the next call, and a BUSY OPEN would otherwise end at 66
  K.open(1, 'A.BIN', { h: 0, owned: true }); K.open(1, 'A.BIN', { h: 1, owned: false }); K.open(1, 'A.BIN', { h: 3, owned: true });
  e = raise(91);
  if (e.code !== 91 || K.own() !== 0 || partHandle(m, 0).state !== 'closed' || partHandle(m, 3).state !== 'closed') bad.push(`two owned handles: ${JSON.stringify(e)} FS_OWN ${K.own()}`);
  if (partHandle(m, 1).state !== 'read') bad.push(`the user handle is ${JSON.stringify(partHandle(m, 1))}, not left open`);
  notes.push('two owned handles unwound, the user handle left open');
  K.call(0x2025); K.setHalt(0);
  // (3) FS_OWN = 0: five instructions
  e = raise(92);
  if (e.code !== 92 || e.gate !== 14) bad.push(`FS_OWN = 0: code ${e.code}, ${e.gate} gate instructions (wanted 14: 9 before the hook + 5)`);
  notes.push(`FS_OWN = 0: ${e.gate} instructions in GATE_ERR (the hook costs 5)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't4:p24-r6-unwind');
