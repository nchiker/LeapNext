// P6.2b t2:p62b-temps (docs/parts/P6.2b.md 3.3, Q6, D-W9, review M7): temp pressure from wide FLOAT loads. Every wide load takes a temp through VM_TEMP_PICK (never a silent reuse), so an expression with
// more than four wide floats pending gives error 2 (STACK OVERFLOW), never a wrong value. Pinned: right-nested with 2, 3 and 4 pending wide floats gives the exact sum, 5 and 6 give error 2; a left-nested chain of
// 12 wide floats (one pending at a time) works; the same right-nested expressions on NARROW floats need no temp and work at 6.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { wide, tail } from '../lib/p62b.mjs';

const fl = (n) => Array.from({ length: n }, (_, i) => `v${i} = ${i}.5`);
const right = (ids) => ids.reduceRight((a, v) => (a === null ? `v${v}` : `v${v} + (${a})`), null);

export default async function run(ctx) {
  const bad = [], notes = [];
  const chk = (what, got, want) => { if (got !== want) bad.push(`${what}: "${got}", want "${want}"`); };
  // 255 + 256 + ... : ids 255..260 (the lo 255 / 0 / 1 .. edge of page 0 / 1)
  const want = { 2: '512.0000', 3: '769.5000', 4: '1028.0000' };
  for (const k of [2, 3, 4, 5, 6]) {
    const r = wide(ctx, [...fl(262), `PRINT ${right(Array.from({ length: k }, (_, i) => 255 + i))}`, 'END']);
    if (k <= 4) chk(`${k} pending wide floats`, `${r.ve}/${tail(r.rows)}`, `0/${want[k]}`);
    else chk(`${k} pending wide floats`, `${r.ve}/${tail(r.rows, 2)}`, `2/STACK OVERFLOW LINE 263`);
    const n = wide(ctx, [...fl(10), `PRINT ${right(Array.from({ length: k }, (_, i) => i))}`, 'END']);   // the narrow twin: no limit
    chk(`${k} pending narrow floats`, n.ve, 0);
  }
  { const chain = Array.from({ length: 12 }, (_, i) => `v${250 + i}`).join(' + '); const r = wide(ctx, [...fl(262), `PRINT ${chain}`, 'END']); chk('left-nested chain of 12', `${r.ve}/${tail(r.rows)}`, '0/3072.0000'); }
  // after the error 2 an immediate statement with wide floats works (the temps are free again)
  { const r = wide(ctx, [...fl(262), `PRINT ${right([255, 256, 257, 258, 259])}`], [':PRINT v255 + v256']); chk('after the error', r.out.map((x) => x.join('|')).join(''), '512.0000'); }
  notes.push('right-nested wide floats: 2..4 pending exact, 5 and 6 give error 2; narrow twins and left-nested chains are unlimited; the temps are free after the error');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62b-temps');
