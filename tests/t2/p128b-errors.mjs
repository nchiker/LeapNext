// P12.8b t2:p128b-errors (the note's section 3): every refusal, and that nothing is written then. Mutant: the first pass's refusals removed (rows are written before a bad one is found).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, fill, patchBank } from '../lib/p128.mjs';

export default async function run(ctx) {
  const bad = [];
  const is = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
  const err = (name, lines, ce, ve) => { const k = kit(ctx), r = k.run(lines); is(name, [r.ce, r.ve], [ce, ve]); };
  const S = fill('s', [[1, 2], [3, 4]]);
  err('never declared', ['MOVE s(,)'], 42, 0);
  err('s() of a two-dimension array', [...S, 'MOVE s()'], 41, 0);
  err('s(,,)', [...S, 'MOVE s(,,)'], 41, 0);
  err('s() of a one-dimension array', ['DIM a(3)', 'MOVE a()'], 41, 0);
  err('s(,) of a one-dimension array', ['DIM a(3)', 'MOVE a(,)'], 41, 0);
  { const k = kit(ctx), r = k.run(['DIM w$(2, 8)', 'MOVE w$()']); is('a string array is a compile error', r.ce !== 0 && r.ve === 0, true); is('its code', r.ce, 3); }
  err('not DIM\'d yet', ['GOTO m', 'DIM s(2, 2)', 'm: MOVE s(,)'], 0, 10);
  err('1 column', ['DIM s(2, 1)', 'MOVE s(,)'], 0, 14);
  err('3 columns', ['DIM s(2, 3)', 'MOVE s(,)'], 0, 14);
  err('65 rows', ['DIM s(65, 2)', 'MOVE s(,)'], 0, 14);
  err('n + rows 65', ['DIM s(2, 2)', 'MOVE s(,), 63'], 0, 14);
  err('n -1', [...S, 'MOVE s(,), -1'], 0, 14);
  err('n 64', [...S, 'MOVE s(,), 64'], 0, 14);
  err('n 256', [...S, 'MOVE s(,), 256'], 0, 14);
  err('n 65536', [...S, 'MOVE s(,), 65536'], 0, 15);
  { const k = kit(ctx), r = k.run(['DIM s(64, 2)', 'MOVE s(,)', ...fill('t', [[9, 9]]), 'MOVE t(,), 63']); is('64 rows, and one row at 63', [r.ce, r.ve, k.rec(63).slice(0, 2)], [0, 0, [9, 9]]); k.done(); }
  // a bad last row: nothing is written, to the chip or the array
  const lastBad = (patch) => {
    const k = kit(ctx, { patch }), r = k.run([...fill('s', [[10, 10, 1, 1], [20, 20, 1, 1], [30, 30, 999, 1]]), 'MOVE s(,)']);
    const out = [r.ve, k.rec(0).slice(0, 2), k.rec(1).slice(0, 2)];
    k.key(32); k.end();
    out.push(k.out(':PRINT s(0, 0); " "; s(1, 1)').includes('10 20'));
    return out;
  };
  is('bad last row', lastBad(null), [14, [0, 0], [0, 0], true]);
  const nop = (b, home, c) => { for (let i = 0; i < 4; i++) patchBank(1, 'B1_SPRS', 260, [0xCD, null, null, 0xDA], [null, null, null, 0x21])(b, home, c); };   // "jp c" after each read becomes "ld hl,nn": the refusal is gone
  if (JSON.stringify(lastBad(nop)) === JSON.stringify([14, [0, 0], [0, 0], true])) bad.push('the mutant that writes before every row is checked passes');
  // caught by WHEN ERROR, then the same statement again
  {
    const k = kit(ctx), r = k.run([...fill('s', [[5, 6]]), 's(0, 0) = 99999', 'n = 0', 'again: WHEN ERROR c', 'MOVE s(,), 7', 'PRINT "ok "; n', 'ELSE', 'PRINT "caught "; c', 's(0, 0) = 55 : n = 1', 'GOTO again', 'END WHEN']);
    is('WHEN ERROR then again', [r.ce, r.ve, r.rows.includes('caught 14'), r.rows.includes('ok 1'), k.rec(7).slice(0, 2)], [0, 0, true, true, [55, 6]]);
    k.done();
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : 'codes 42, 41, 10, 14, 15 as the note says, a string array refused at compile, a bad last row writes nothing (mutant seen), 14 caught and the statement run again' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p128b-errors');
