// P5.2 t2:p52-free (docs/parts/P5.2.md 1.8, 8), as changed by P5.5 (docs/parts/P5.5.md 4): FREE() before and after DIM and with only the floor free, against the manager's count: the largest DIM that still fits, (free banks above the floor + MGR_DATA_BASE + MGR_DATA_N) x 8192 - DS_NEXT - 16, a multiple of 16; an INT up to 32,767, a float above (t2:p55-free pins the rest).
import { pathToFileURL } from 'node:url';
import { fileKit, textKit, peek, poke } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  let m, F;
  const fresh = (program, opts = {}) => { m = ctx.machine('full', { images: 'build', ...opts }); F = fileKit(m, SY); F.boot(); if (program) F.setProgram(program); };
  const byte = (n, i = 0) => peek(m, S(n) + i)[0];
  const lines = () => F.rows().map((r) => r.trim()).filter(Boolean);
  // the banks above the floor are taken by a compile-end claim (RUN releases only the data banks), leaving `leave` of them
  const k2 = () => { F.type('RUN'); const out = lines().join(' '); if (byte('VM_ERROR_CODE') !== 0) bad.push(`error ${byte('VM_ERROR_CODE')}`); return out; };
  const check = (what, program, expect, leave = null) => {
    fresh(null);
    F.setProgram(program);   // P6.1: the program's block first (a source claim never takes the floor): the floor is 5 and 2 banks are the program's
    if (leave !== null) claim(leave);
    const got = k2();
    if (got !== expect) bad.push(`${what}: "${got}", want "${expect}"`);
  };
  const claim = (leave) => {
    const far = S('FARCALL'), at = S('MGR_E_CLAIM_CSP'), STUB = 0xF940, st = m.cpu.state, saved = { ...st }, stack = Array.from(peek(m, 0xFEC0, 0x40));
    const n = byte('MGR_FREE_CNT') - byte('MGR_FLOOR') - leave;
    poke(m, STUB, [0xCD, far & 255, far >> 8, 0, at & 255, at >> 8, 0xC9]);
    const r = textKit(m, S).call(STUB, { b: n });
    poke(m, 0xFEC0, stack); Object.assign(st, saved);
    if (r.f & 1) bad.push(`the claim of ${n} banks was refused`);
  };
  check('a fresh machine', ['PRINT FREE()'], '442336.0000');
  check('after DIM, many banks free (505 B -> 512 B and the next descriptor 16 B)', ['DIM a(100)', 'PRINT FREE()'], '441808.0000');
  check('3 banks above the floor (3 x 8192 - 32)', ['PRINT FREE()'], '24544', 3);
  check('3 banks, DIM takes 528 B', ['DIM a(100)', 'PRINT FREE()'], String(3 * 8192 - 32 - 528), 3);
  check('1 bank', ['PRINT FREE()'], '8160', 1);
  check('1 bank, taken by DIM', ['DIM a(100)', 'PRINT FREE()', 'DIM b(10)', 'PRINT FREE()'], `${8192 - 32 - 528} ${8192 - 32 - 528 - 80}`, 1);
  check('only the floor', ['PRINT FREE()'], '0', 0);
  check('4 banks (INT: 32,736)', ['PRINT FREE()'], '32736', 4);
  check('5 banks (float: 40,928)', ['PRINT FREE()'], '40928.0000', 5);
  check('FREE(1) is FREE()', ['DIM a(100)', 'PRINT FREE(1)'], '441808.0000');
  check('FREE(1) is FREE() below the cap', ['PRINT FREE(1); " "; FREE()'], '24544 24544', 3);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'FREE() equals the manager\'s figure before and after DIM, down to the floor, an INT up to 32,767 and a float above' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p52-free');
