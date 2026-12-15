// P5.2 t2:p52-free (docs/parts/P5.2.md 1.8, 8): FREE() before and after DIM and with only the floor free, against the manager's count: min(32767, free banks above the floor x 8192 + the rest of the last data bank).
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
  const check = (what, program, leave, expect) => {
    fresh(null);
    if (leave !== null) claim(leave);
    F.setProgram(program);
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
  check('a fresh machine', ['PRINT FREE()'], null, '32767');
  check('after DIM, many banks free', ['DIM a(100)', 'PRINT FREE()'], null, '32767');
  check('3 banks above the floor', ['PRINT FREE()'], 3, '24576');
  check('3 banks, DIM takes one', ['DIM a(100)', 'PRINT FREE()'], 3, String(2 * 8192 + (8192 - 544)));
  check('1 bank', ['PRINT FREE()'], 1, '8192');
  check('1 bank, taken by DIM', ['DIM a(100)', 'PRINT FREE()', 'DIM b(10)', 'PRINT FREE()'], 1, `${8192 - 544} ${8192 - 544 - 80}`);
  check('only the floor', ['PRINT FREE()'], 0, '0');
  check('4 banks', ['PRINT FREE()'], 4, '32767');
  check('FREE(1) is FREE()', ['DIM a(100)', 'PRINT FREE(1)'], null, '32767');
  check('FREE(1) is FREE() below the cap', ['PRINT FREE(1); " "; FREE()'], 3, '24576 24576');
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'FREE() equals the manager\'s figure before and after DIM, down to the floor, capped at 32,767' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p52-free');
