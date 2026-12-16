// P5.1 t2:p51-fill-floor (docs/parts/P5.1.md 7): every bank above the floor taken by a compile-space claim (P5.2: a RUN releases the data banks, not these): FILL still works (a statement claim may use the floor), in the narrow and the largest modes, with the same picture as on a fresh machine.
// The claim is made on a booted machine before the program is typed (the manager's entry, called from a stub in stock RAM, then the CPU is put back).
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, peek, poke, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const kit = () => {
    const m = ctx.machine('full', { images: 'build' }), SY = ctx.syms('build-exrom', 'build-home'), S = (x) => SY.get(x), K = textKit(m, S); K.boot();
    const iok = S('IO_READ_KEY');
    const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 900_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    const byte = (name, i = 0) => m.memory.ram[S(name) + i];
    // the manager's compile-space claim, made while the machine waits for a key; the CPU state and the stack bytes used are put back
    const claim = (b) => {
      const st = m.cpu.state, saved = { ...st }, stack = Array.from(peek(m, 0xFEC0, 0x40)), STUB = 0xF940, far = S('FARCALL'), at = S('MGR_E_CLAIM_CSP');
      poke(m, STUB, [0xCD, far & 255, far >> 8, 0, at & 255, at >> 8, 0xC9]);
      const r = K.call(STUB, { b });
      poke(m, 0xFEC0, stack); Object.assign(st, saved);
      return (r.f & 1) === 1;
    };
    return { m, S, type, byte, claim };
  };
  const grab = (m) => { const w = chipWide(m), { cols, rows } = w.shape, out = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const cl = w.cell(r, c); out.push(`${cl.bytes.join()},${cl.ink},${cl.paper},${cl.flags}`); }
    return out.join(';'); };
  for (const [mode, lines] of [[2, ['CIRCLE 120,90,60', 'FILL 120,90']], [5, ['CIRCLE 300,200,100', 'FILL 300,200']]]) {
    const prog = ['NEW', `MODE ${mode}`, 'INK 0', 'PAPER 7', 'CLS', lines[0], 'INK 5', lines[1], 'INPUT a$', 'RUN'];
    const A = kit(); prog.forEach(A.type);
    const B = kit(); prog.slice(0, -1).forEach(B.type);   // P6.1: the program is stored first (its block takes a bank and raises the floor to 5: a source claim never takes the floor)
    const all = B.byte('MGR_FREE_CNT') - B.byte('MGR_FLOOR');
    if (B.claim(all)) bad.push(`mode ${mode}: the compile-space claim of ${all} was refused`);
    if (B.byte('MGR_FREE_CNT') !== 5) bad.push(`mode ${mode}: ${B.byte('MGR_FREE_CNT')} free after the claim, want the floor of 5`);
    B.type('RUN');
    if (grab(B.m) !== grab(A.m)) bad.push(`mode ${mode}: the picture differs with every bank above the floor taken`);
    if (B.byte('MGR_FREE_CNT') !== 5 || B.byte('MGR_CSP_N') !== all || B.byte('MGR_STMT_N') !== 0) bad.push(`mode ${mode}: after FILL: ${B.byte('MGR_FREE_CNT')} free, ${B.byte('MGR_CSP_N')} compile, ${B.byte('MGR_STMT_N')} statement`);
    notes.push(`MODE ${mode}: ${all} compile-space banks claimed, 5 free (the floor with the program's block): FILL draws the same picture; statement 0 and the compile count unchanged after it`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p51-fill-floor');
