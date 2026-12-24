// P12.8b t2:p128b-numbers: rounding floor(v + 0.5), whole FLOAT elements, the limits of positions and changes, sums past 16 bits, and n cut as MOVE's.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, fill, show } from '../lib/p128.mjs';

export default async function run(ctx) {
  const bad = [];
  const is = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
  {
    const k = kit(ctx);
    const rows = [['-2.5', '2.5'], ['0.5', '-0.5'], ['100 / 2', '99.4999'], ['-99.5001', '-1.4']];
    const r = k.run([...fill('s', rows), 'MOVE s(,), 4 / 2']);
    is('errors', [r.ce, r.ve], [0, 0]);
    is('rounded placements from sprite 4 / 2', [2, 3, 4, 5].map((n) => k.rec(n).slice(0, 2)), [[-2, 3], [1, 0], [50, 99], [-100, -1]]);
    k.done();
  }
  {
    // dx 0.5 is 1, -0.5 is 0; a whole FLOAT (100 / 2) moves as a whole number; written back whole
    const k = kit(ctx), r = k.run([...fill('s', [['100 / 2', '40', '0.5', '-0.5'], [50, 40, '-2.5', '2.5']]), 'MOVE s(,)', show('s', 0, 4), show('s', 1, 4)]);
    is('fraction speeds', [r.ce, r.ve, r.rows.includes('51 40 1 0'), r.rows.includes('48 43 -2 3')], [0, 0, true, true]);
    k.done();
  }
  {
    const k = kit(ctx), r = k.run([...fill('s', [[32767, -32768, 255, -255], [-32768, 32767, -255, 255], ['32766.5', '-32768.5', 0, 0]]), 'MOVE s(,)', show('s', 0, 4), show('s', 1, 4), show('s', 2, 4)]);
    is('limits', [r.ce, r.ve], [0, 0]);
    for (const line of ['240 0 -255 255', '0 160 255 -255', '240 0 0 0']) if (!r.rows.includes(line)) bad.push(`limits: no row "${line}" in ${JSON.stringify(r.rows.slice(0, 4))}`);
    k.done();
  }
  for (const [name, row] of [['x 32768', [32768, 0]], ['y -32768.6', [0, '-32768.6']], ['x 32767.5', ['32767.5', 0]], ['x 70000', [70000, 0]], ['x 40000', [40000, 0]], ['dx 256', [0, 0, 256, 0]], ['dy -256', [0, 0, 0, -256]], ['dx 255.5', [0, 0, '255.5', 0]]]) {
    const k = kit(ctx), r = k.run([...fill('s', [row]), 'MOVE s(,)']);
    is(name, [r.ce, r.ve], [0, 14]);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'floor(v + 0.5) for positions and changes, whole FLOATs, -32768..32767 and -255..255, sums past 16 bits bounce, a fraction as n is cut' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p128b-numbers');
