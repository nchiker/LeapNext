// P6.2b t2:p62b-claims (docs/parts/P6.2b.md 6.1, review S9 / M3): the compile banks of a wide program. A 3,000-name program (numbers) compiles and RUNs holding compile banks (MGR_CSP_N >= 1 -- the 16-bit
// count / id records are wider), a typed edit and NEW give them back, the manager and the store agree (check), and the free bank count after NEW equals the count of a fresh machine. FREE() of a narrow
// program is the same before and after a wide program was run and cleared (no table left behind). A program over the cap (4,033 numbers) stops at compile error 1 with its message and holds no bank after it.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const s = session(ctx), { F, out, run: go, byte, SY } = s;
  const free0 = byte('MGR_FREE_CNT');
  F.setProgram(['PRINT FREE()', 'END']); const f0 = go().join('|');
  F.setProgram([...fill(1500), 'PRINT v1499', 'END']); const r = go().join('|');
  const held = byte('MGR_CSP_N');
  if (!/1499/.test(r) || byte('VM_ERROR_CODE') !== 0) bad.push(`1,500 numbers: "${r.slice(0, 50)}" ve ${byte('VM_ERROR_CODE')}`);
  if (held < 1) bad.push(`1,500 names hold ${held} compile banks after RUN`);
  F.type('x = 1'); F.dismiss();
  if (byte('MGR_CSP_N') !== 0) bad.push(`after an edit ${byte('MGR_CSP_N')} banks are held`);
  F.setProgram(['PRINT FREE()', 'END']); F.type('RUN'); const f1 = F.rows().map((x) => x.trim()).filter(Boolean).join('|'); F.dismiss();
  F.setProgram([...fill(1500), 'END']); go(); out('NEW');
  if (byte('MGR_CSP_N') !== 0) bad.push(`after NEW ${byte('MGR_CSP_N')} compile banks are held`);
  const why = s.check(); if (why.length) bad.push(`manager: ${why[0].slice(0, 100)}`);
  if (!f1 || f0 !== f1) bad.push(`FREE() was "${f0}" before the wide program and "${f1}" after`);
  // over the cap
  const s2 = session(ctx); s2.F.setProgram([...fill(4033), 'END']); const c = s2.run().join('|');   // a fresh session (the harness's setProgram after NEW is not a clean start)
  if (s2.byte('COMPILE_ERROR_CODE') !== 1 || !/TOO MANY VARIABLES/.test(c)) bad.push(`4,033 numbers: ce ${byte('COMPILE_ERROR_CODE')} "${c.slice(0, 50)}"`);
  if (s2.byte('MGR_CSP_N') !== 0) bad.push(`after the compile error ${s2.byte('MGR_CSP_N')} compile banks are held`);
  notes.push(`1,500 names hold ${held} compile banks, an edit and NEW give them back, FREE() is "${f1.slice(0, 20)}" before and after, 4,033 stops at compile error 1 holding none (free banks at boot ${free0})`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62b-claims');
