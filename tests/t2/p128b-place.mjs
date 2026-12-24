// P12.8b t2:p128b-place: MOVE s(,) [, n] with two columns places rows on sprites n+i, keeps shape and flags, writes nothing back, leaves the other sprites and the layer alone.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, fill, show } from '../lib/p128.mjs';

export default async function run(ctx) {
  const bad = [], k = kit(ctx);
  const is = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
  const r = k.run(['SPRITE 5, 1, 2, 9, 1', ...fill('s', [[100, 50], ['2.5', '-2.5'], [300, 60]]), 'MOVE s(,), 4', show('s', 0, 2), show('s', 1, 2)]);
  is('errors', [r.ce, r.ve], [0, 0]);
  is('row 0 to sprite 4', k.rec(4), [100, 50, 0, 0]);
  is('row 1 to sprite 5, shape and mirror kept, rounded', k.rec(5), [3, -2, 9, 3]);
  is('row 2 to sprite 6', k.rec(6), [300, 60, 0, 0]);
  is('sprites 3 and 7 untouched', [k.rec(3), k.rec(7)], [[0, 0, 0, 0], [0, 0, 0, 0]]);
  is('the array is not written', r.rows.filter((x) => /^(100 50|2\.5 -2\.5)$/.test(x)), ['100 50', '2.5 -2.5']);
  k.done();
  const k2 = kit(ctx), r2 = k2.run([...fill('s', [[11, 12], [13, 14]]), 'MOVE s(,)']);
  is('n left out is 0', [r2.ce, r2.ve, k2.rec(0), k2.rec(1), k2.rec(2)], [0, 0, [11, 12, 0, 0], [13, 14, 0, 0], [0, 0, 0, 0]]);
  is('the layer stays off', k2.v.sprites.on, false);
  k2.done();
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'two columns: rows placed on n+i (n 0 when left out), shape and flags kept, rounded, the array and the other sprites untouched, the layer not switched on' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p128b-place');
