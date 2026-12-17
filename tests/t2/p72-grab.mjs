// P7.2 t2:p72-grab: the shape bytes of GRAB s,x,y (top left), outside the picture reads 0, drawing still works after it, shapes survive RUN and NEW.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, shape } from '../lib/p71.mjs';

export default async function run(ctx) {
  const bad = [], k = kit(ctx);
  const rows = (s, f) => { const got = shape(k, s); for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) if (got[r * 16 + c] !== f(c, r)) return `shape ${s} at ${c},${r}: ${got[r * 16 + c]} want ${f(c, r)}`; return null; };
  k.program(['INK 2 : BLOCK 40, 30, 43, 32', 'GRAB 0, 40, 30', 'GRAB 255, 248, 184', 'GRAB 7, 0 - 4, 0 - 2', 'INK 4 : BLOCK 100, 100, 103, 103 : LINE 0, 120 TO 50, 120', 'GRAB 8, 100, 100', 'INPUT a$']); k.run();
  for (const e of [
    rows(0, (c, r) => (c < 4 && r < 3 ? 2 : 7)),
    rows(255, (c, r) => (c < 8 && r < 8 ? 7 : 0)),
    rows(7, (c, r) => (c < 4 || r < 2 ? 0 : 7)),
    rows(8, (c, r) => (c < 4 && r < 4 ? 4 : 7)),
  ]) if (e) bad.push(e);
  if (k.px(0, 25, 120) !== 4) bad.push('LINE after GRAB');
  const before = shape(k, 0).join();
  k.enter(); k.enter(); k.program(['INPUT a$']); k.run();
  if (shape(k, 0).join() !== before) bad.push('RUN loses the shape');
  k.enter(); k.enter(); k.type('NEW'); k.program(['MODE 1', 'INPUT a$']); k.run();
  if (shape(k, 0).join() !== before) bad.push('NEW or MODE loses the shape');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : 'shape bytes at the middle and past each edge; drawing goes on; shapes survive RUN, NEW and MODE' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p72-grab');
