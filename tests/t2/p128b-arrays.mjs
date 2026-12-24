// P12.8b t2:p128b-arrays: rows across bank edges, a stride over 64K, the array opcodes straight after, a stored array, a PROC parameter, an array id of 256 or more. Mutant: a 16-bit stride.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, fill, patchBank } from '../lib/p128.mjs';
import { session, int, lna } from '../lib/p53.mjs';
import { runFrames } from '../../tools/machine.mjs';

export default async function run(ctx) {
  const bad = [];
  const is = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
  const xy = (k, ns) => ns.map((n) => k.rec(n).slice(0, 2));
  {
    // 64 rows of 41 columns: 205 B a row, rows and numbers cross the 8K bank edges
    const k = kit(ctx), r = k.run(['DIM s(64, 41)', 'FOR i = 0 TO 63 : s(i, 0) = i : s(i, 1) = 100 + i : s(i, 2) = 1 : s(i, 3) = 1 : s(i, 40) = i : NEXT i', 'MOVE s(,)', 'PRINT s(39, 0); " "; s(39, 1); " "; s(63, 40)']);
    is('64 x 41', [r.ce, r.ve, r.rows.includes('40 140 63')], [0, 0, true]);
    is('its records', xy(k, [0, 39, 40, 63]), [[1, 101], [40, 140], [41, 141], [64, 160]]);
    k.done();
  }
  const wide = ['DIM s(2, 20000)', 's(0, 0) = 5 : s(0, 1) = 6 : s(1, 0) = 77 : s(1, 1) = 88', 'DIM a(3, 3)', 'DIM w$(2, 8)', 'a(2, 2) = 4', 'MOVE s(,)', 'w$(1) = "after"', 'PRINT a(2, 2); " "; w$(1); " "; s(1, 1)'];
  {
    const k = kit(ctx), r = k.run(wide);
    is('2 rows of 20,000 columns, then an array read and a string assigned', [r.ce, r.ve, r.rows.includes('4 after 88')], [0, 0, true]);
    is('its records', xy(k, [0, 1]), [[5, 6], [77, 88]]);
    k.done();
    const m = kit(ctx, { patch: patchBank(1, 'SPR_NEXT', 40, [0x21, null, null, 0x8E], [0x00, 0x00, 0xCE, 0x00]) });
    m.run(wide);
    if (xy(m, [1])[0].join() === '77,88') bad.push('the mutant with a 16-bit stride passes');
  }
  {
    const k = kit(ctx), r = k.run(['CALL q()', 'END', ...[], 'PROC q():', 'DIM s(1, 2)', 's(0, 0) = 3 : s(0, 1) = 4', 'CALL p(s(,), 9)', 'INPUT z$', 'ENDP', 'PROC p(t(,), n):', 'MOVE t(,), n', 'ENDP']);
    is('a PROC parameter', [r.ce, r.ve, k.rec(9).slice(0, 2)], [0, 0, [3, 4]]);
  }
  {
    // 256 arrays first: s's id has a high byte
    const many = Array.from({ length: 256 }, (_, i) => `DIM q${i}(1)`);
    const k = kit(ctx), r = k.run([...many, ...fill('s', [[21, 22], [23, 24]]), 'MOVE s(,), 1']);
    is('an array id of 256', [r.ce, r.ve, ...xy(k, [1, 2])], [0, 0, [21, 22], [23, 24]]);
    k.done();
  }
  {
    const s = session(ctx, { files: { 'M.ARR': lna(2, [2, 4], 5, [0, 1].flatMap((i) => [int(50 + i), int(60 + i), int(2), int(-2)])) }, memory: 'plus-512k' });
    if (s.F.cmd('LOAD "M" ARRAY s') !== 'LOADED') bad.push('the LOAD failed');
    s.F.setProgram(['DIM s(2, 4)', 'MOVE s(,)', 'PRINT s(1, 0); " "; s(1, 1)', 'INPUT z$']);
    s.F.type('RUN'); runFrames(s.m, 3);
    const v = s.m.added.video, rec = (n) => { const r = v.sprite(n, true); return [r[0] | (r[1] << 8), r[2] | (r[3] << 8)]; };
    is('a stored array', [rec(0), rec(1), s.F.rows().map((x) => x.trim()).includes('53 59')], [[52, 58], [53, 59], true]);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'rows across banks, 100,000 B a row (16-bit stride mutant seen), arrays right afterwards, a PROC parameter, id 256, a stored array' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p128b-arrays');
