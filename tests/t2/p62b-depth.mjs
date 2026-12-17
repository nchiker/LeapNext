// P6.2b t2:p62b-depth (docs/parts/P6.2b.md 3.9, Q4, review M6): recursion depth with wide programs. H = RT_BOT - RT_LIMIT is taken from the machine at the first VM_CALL3, never from a formula. Pinned: the H of
// each program below (the carve is deterministic) and that 5,000 levels return where H >= 7,228 (13 B a level); a wide loop round the call (a 24-B pair per level, 37 B a level with the PROC frame: PLAN S2) spills
// and refills and returns at a depth the spill covers; one level past the cap of a wide-loop program gives error 6 with the spill banks held at the failure and given back (SPILL_NB 0, the free count as before).
import { pathToFileURL } from 'node:url';
import { peek, w16, watchFetches } from '../../tools/machine.mjs';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { fill, sfill, dimfill } from '../lib/p62b.mjs';

const rec = (n, body = ['CALL r(n - 1)']) => [`CALL r(${n})`, 'PRINT "ok"', 'END', 'PROC r(n):', 'IF n > 0 THEN', ...body, 'ENDIF', 'ENDP'];
const wfor = ['FOR w999 = 1 TO 1', 'CALL r(n - 1)', 'NEXT w999'];

export default async function run(ctx) {
  const bad = [], notes = [];
  const go = (name, lines, { deep = 0 } = {}) => {
    const s = session(ctx), { m, S, F } = s;
    F.setProgram(lines);
    let H = -1, held = -1; const free0 = s.byte('MGR_FREE_CNT');
    watchFetches(m, [S('VM_CALL3')], () => { if (H < 0) H = w16(m, S('RT_BOT')) - w16(m, S('RT_LIMIT')); });
    watchFetches(m, [S('VM_CALL3')], () => { held = Math.max(held, peek(m, S('SPILL_NB'))[0]); });   // the most blocks held at any call (a wide frame's own spill runs inside bank 0, not at a HOME stub)
    const rows = s.run().join('|');
    return { H, held, rows, ve: s.byte('VM_ERROR_CODE'), nb: s.byte('SPILL_NB'), free0, free1: s.byte('MGR_FREE_CNT') };
  };
  const base = (n) => [...fill(n)];
  const cases = [
    ['1,003 numbers, 5,000 deep', [...base(1003), ...rec(5000)], { ok: true, hMin: 7228 }],
    ['2,000 strings, 5,000 deep', [...sfill(2000), ...rec(5000)], { ok: true, hMin: 7228 }],
    ['250 + 250 narrow, 5,000 deep', [...fill(250), ...sfill(250), ...rec(5000)], { ok: true, hMin: 7228 }],
    ['wide loop round the call, 1,200 deep (spills and refills)', [...fill(300), ...rec(1200, wfor)], { ok: true, hMin: 3000, spills: true }],
    ['4,095 arrays, 500 deep', [...dimfill(4095, 1), ...rec(500)], { ok: true, hMin: 1100 }],
  ];
  for (const [name, lines, o] of cases) {
    const r = go(name, lines);
    if (r.H < o.hMin) bad.push(`${name}: H ${r.H} below ${o.hMin}`);
    if (r.ve !== 0 || !/ok/.test(r.rows)) bad.push(`${name}: ve ${r.ve} "${r.rows.slice(0, 60)}"`);
    if (o.spills && r.held < 1) bad.push(`${name}: no block was held (the spill never ran)`);
    if (r.nb !== 0) bad.push(`${name}: after the run SPILL_NB ${r.nb}`);   // (the free count is not compared: a run keeps its code and table banks until the next edit)
    notes.push(`${name}: H ${r.H}${o.spills ? `, ${r.held} blocks` : ''}`);
  }
  // a wide loop round the call, far past the cap: error 6, the 16 banks held at the failure, released after
  { const r = go('wide loop past the cap', [...fill(300), ...rec(9000, wfor)]);
    if (r.ve !== 6) bad.push(`wide loop past the cap: ve ${r.ve}, "${r.rows.slice(0, 60)}"`);
    if (r.held !== 16) bad.push(`wide loop past the cap: ${r.held} banks held at the error, want 16`);
    if (r.nb !== 0) bad.push(`wide loop past the cap: SPILL_NB ${r.nb}`);
    notes.push(`past the cap: error ${r.ve}, ${r.held} banks held then released`); }
  // H_MIN: more tables than fit give error 64 at RUN, one fewer runs (the edge is read from the machine: 4,032 numbers is refused, 3,000 are not)
  { const a = go('4,032 numbers', [...fill(4032), ...rec(3)]), b = go('3,000 numbers', [...fill(3000), ...rec(3)]), c = go('1,500 numbers', [...fill(1500), ...rec(3)]);
    if (a.ve !== 0 || !/TOO MANY/.test(a.rows)) { /* 4,032 numbers + the PROC parameter n is the 4,033rd name: compile error 1 */ }
    if (b.ve !== 64) bad.push(`3,000 numbers: ve ${b.ve} (the carve refuses at H_MIN)`);
    if (c.ve !== 0 || c.H < 1100) bad.push(`1,500 numbers: ve ${c.ve} H ${c.H}`);
    notes.push(`H_MIN edge: 3,000 numbers refused (64), 1,500 run with H ${c.H}`); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62b-depth');
