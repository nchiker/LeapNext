// P6.2b t1:p62b-cost (docs/parts/P6.2b.md 6.2, "Run cost of wide ops" [E, recorded only, no limit]): the T-states of the same 2,000-iteration loops with their variables at narrow and at wide ids (a FOR loop with a number
// load and store, a string store, an array store), and the compile of 1,500 names (3,000 give error 64 at the carve) against 250. The figures go to the unit's detail line; the unit passes when every program runs and the wide result equals the narrow one.
import { pathToFileURL } from 'node:url';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { ticks } from '../../tools/machine.mjs';
import { fill } from '../lib/p62b.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const T = (lines, imm) => {
    const s = session(ctx); s.F.setProgram(lines);
    const t0 = ticks(s.m); s.F.type('RUN');   // (the compile is inside RUN; the loops dominate: 2,000 iterations)
    const rows = s.F.rows().map((r) => r.trim()).filter(Boolean).join('|'); const t1 = ticks(s.m); s.F.dismiss();
    return { rows, ticks: t1 - t0 };
  };
  const loop = (gap) => [...fill(gap, 'f'), 'a = 0: b$ = "": DIM d(3)', 'FOR k = 1 TO 2000', 'a = a + k', 'd(1) = a', 'NEXT k', 'PRINT a; d(1)', 'END'];
  const n = T(loop(0)), w = T(loop(300));
  if (n.rows !== w.rows || !/2001000/.test(n.rows)) bad.push(`results differ: narrow "${n.rows}" wide "${w.rows}"`);
  // the RUN's compile and carve are in both; the difference of the two runs is the wide cost of the loop
  notes.push(`2,000-iteration loop (a load, add, store, an array store, NEXT): narrow ${n.ticks} T, wide ${w.ticks} T (compile of 300 more names included; recorded, no limit)`);
  const c250 = T([...fill(250, 'f'), 'END']), c3000 = T([...fill(1500, 'f'), 'END']);
  notes.push(`compile and carve of 250 names ${c250.ticks} T, of 1,500 names (3,000 give error 64 at the carve) ${c3000.ticks} T (recorded)`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p62b-cost');
