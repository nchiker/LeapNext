// P2.3 (plan review L3): the shim reads `$35` (command banks fitted) and halts unless BANKS_NEEDED <= count <= 8. BANKS_NEEDED is the build's number of bank sources (T0 checks it).
// Machines are fitted with 1, BANKS_NEEDED-1, BANKS_NEEDED, 8 and 9 banks (out/build/test-banks/N.bin from tools/build.mjs: the build's own bank images, cut or padded with $FF banks): fewer than the floor, and nine,
// stop at SHIM_HALT without reaching $0100 (slots all stock, $4000-$5FFF untouched); the others reach $0100 and then IO_READ_KEY. Invariant-exempt where the shim halts (nothing is copied).
import { pathToFileURL } from 'node:url';
import { runUntil, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const S = (n) => ctx.sym('build-home', n), halt = S('SHIM_HALT'), cold = S('V2_COLD_START'), iok = S('IO_READ_KEY'), need = S('BANKS_NEEDED');
  const fit = (n) => ctx.file(`out/build/test-banks/${n}.bin`);   // written by tools/build.mjs: the build's banks cut or padded with $FF banks, so each image has a file source (P2.3 code review L6)
  const problems = [], notes = [];
  for (const n of [1, need - 1, need, 8, 9]) {
    const goes = n >= need && n <= 8;
    const m = ctx.machine('full', { images: 'build', banks: fit(n), ...(goes ? {} : { invariant: { off: 'too few or too many command banks: the shim halts, nothing is copied' } }) }), st = m.cpu.state;
    const r = runUntil(m, [halt, cold], { maxInstr: 100_000 });
    const where = r.status === 'HIT' ? (st.pc === cold ? 'cold' : 'halt') : r.status;
    if (goes) {
      if (where !== 'cold') problems.push(`${n} banks: expected to reach $0100, got ${where} at $${st.pc.toString(16)}`);
      else { const b = runUntil(m, [iok], { maxInstr: 80_000_000 }); if (b.status !== 'HIT') problems.push(`${n} banks: IO_READ_KEY ${b.status}`); }
    } else {
      for (let i = 0; i < 2000; i++) m.stepInstruction();
      if (where !== 'halt' || !st.halted) problems.push(`${n} banks: expected SHIM_HALT, got ${where} (halted ${st.halted})`);
      if (!peek(m, 0x4000, 0x2000).every((x) => x === 0)) problems.push(`${n} banks: $4000-$5FFF written`);
    }
    notes.push(`${n}: ${goes ? 'boots' : 'halts'}`);
  }
  return { pass: problems.length === 0, detail: problems.length ? problems.slice(0, 3).join('; ') : `BANKS_NEEDED ${need}; banks fitted -> ${notes.join(', ')}` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p23-shim-bank-count');
