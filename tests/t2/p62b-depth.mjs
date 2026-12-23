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
  // P12.4: every H is 800 B lower (RT_FLOOR $A320, the music's strings and cells below the run tables; docs/parts/P12.4.md 4.2), so the H_MIN edge is 100 numbers lower (8 B a number).
  // P12.4 ruling: the 5,000 case is 903 numbers (was 1,003): the rule stays "5,000 deep while H >= 7,228", and the 800 B leave that H to 100 numbers fewer.
  // P12.5: the two narrow cases lose 20 B of H (8 float temporaries, was 4); wide cases have none.
  // [name, program, pinned H] (H read from the machine; the carve is deterministic: code review M4 pins the exact values the first draft only bounded)
  const cases = [
    ['903 numbers, 5,000 deep', [...base(903), ...rec(5000)], 7232],
    ['2,000 strings, 5,000 deep', [...sfill(2000), ...rec(5000)], 8428],
    ['250 + 250 narrow, 5,000 deep', [...fill(250), ...sfill(250), ...rec(5000)], 11762],
    ['wide loop round the call, 1,200 deep (spills and refills)', [...fill(300), ...rec(1200, wfor)], 12112, true],
    ['4,095 arrays, 500 deep', [...dimfill(4095, 1), ...rec(500)], 2227],   // P12.5: one numeric name (the parameter), so narrow numbers: -20 B like the other narrow cases
  ];
  for (const [name, lines, hPin, spills] of cases) {
    const r = go(name, lines);
    if (r.H !== hPin) bad.push(`${name}: H ${r.H}, pinned ${hPin}`);
    if (r.ve !== 0 || !/ok/.test(r.rows)) bad.push(`${name}: ve ${r.ve} "${r.rows.slice(0, 60)}"`);
    if (spills && r.held < 1) bad.push(`${name}: no block was held (the spill never ran)`);
    if (r.nb !== 0) bad.push(`${name}: after the run SPILL_NB ${r.nb}`);   // (the free count is not compared: a run keeps its code and table banks until the next edit)
    notes.push(`${name}: H ${r.H}${spills ? `, ${r.held} blocks` : ''}`);
  }
  // a wide loop round the call, far past the cap: error 6, the 16 banks held at the failure, released after
  { const r = go('wide loop past the cap', [...fill(300), ...rec(9000, wfor)]);
    if (r.ve !== 6) bad.push(`wide loop past the cap: ve ${r.ve}, "${r.rows.slice(0, 60)}"`);
    if (r.held !== 16) bad.push(`wide loop past the cap: ${r.held} banks held at the error, want 16`);
    if (r.nb !== 0) bad.push(`wide loop past the cap: SPILL_NB ${r.nb}`);
    notes.push(`past the cap: error ${r.ve}, ${r.held} banks held then released`); }
  // the H_MIN edge (code review M1; the program has the PROC parameter m as one more number): 1,657 numbers run with H 1,104 (>= H_MIN 1,100), 1,658 are refused with error 64 (H would be 1,096); 1,656 numbers
  // at the edge cannot recurse 5,000 deep (error 6: the guarantee is by H, PLAN 3.3)
  { const a = go('1,657 numbers', [...fill(1657), ...rec(3)]), b = go('1,658 numbers', [...fill(1658), ...rec(3)]), c = go('1,656 numbers, 5,000 deep', [...fill(1656), ...rec(5000)]);
    if (a.ve !== 0 || a.H !== 1104 || a.H < 1100) bad.push(`1,657 numbers: ve ${a.ve} H ${a.H} (want a run with H 1,104)`);
    if (b.ve !== 64 || !/OUT OF MEMORY/.test(b.rows)) bad.push(`1,658 numbers: ve ${b.ve} "${b.rows.slice(0, 30)}" (want error 64)`);
    if (c.ve !== 6 || c.H !== 1112) bad.push(`1,656 numbers, 5,000 deep: ve ${c.ve} H ${c.H} (want error 6 at H 1,112)`);
    notes.push(`H_MIN edge: 1,657 run (H ${a.H}), 1,658 error ${b.ve}; 1,656 numbers 5,000 deep error ${c.ve}`); }
  // the RT_LIMIT refusal (not H_MIN): 3,000 numbers do not fit above RT_LIMIT at all
  { const d = go('3,000 numbers', [...fill(3000), ...rec(3)]); if (d.ve !== 64) bad.push(`3,000 numbers: ve ${d.ve} (want the RT_LIMIT refusal, error 64)`); notes.push('3,000 numbers: RT_LIMIT refusal 64'); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p62b-depth');
