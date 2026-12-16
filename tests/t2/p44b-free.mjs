// P4.4b T2 t2:p44b-free (docs/parts/P4.4b.md 1.2, owner ruling Q1), as changed by P5.2 (docs/parts/P5.2.md 1.8, owner ruling Q1): FREE() is the free data space, the real figure since P5.5 (458,720 on a fresh 512K machine), at top level and inside a
// recursion 200 deep, and an array takes nothing from the program pool (the pool and symbol cells do not move). P5.3: FREE(1) gives FREE()'s figure (segment 2 is unused).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { w16 } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home');
  const go = (id, lines) => {
    let m = null;
    const r = runCase(env, { set: 'p44b', id, lines, keys: [], maxi: 400_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (mm) => { m = mm; } }).t3r;
    if (r.ce !== 0 || r.ve !== 0) bad.push(`${id}: ce ${r.ce} ve ${r.ve}`);
    return { rows: r.rows.map((x) => x.trim()), cells: ['PROG_END', 'VARS_START', 'SYM_END_V', 'RT_BOT'].map((n) => w16(m, SY.get(n))) };
  };
  const rec = go('recursion', ['PRINT FREE()', 'CALL r(200)', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 'ENDIF', 'IF n = 0 THEN', 'PRINT FREE()', 'ENDIF', 'ENDP']);
  if (rec.rows[0] !== '442336.0000' || rec.rows[1] !== '442336.0000') bad.push(`FREE() at top level "${rec.rows[0]}", 200 deep "${rec.rows[1]}", want 442336.0000`);
  // P6.1 (D11): the figures are 16,384 B (two banks: the program's block and the floor's one) under the pre-P6.1 ones as soon as a program is stored; FREE() 458,720 is the empty program.
  // two programs of the same length and symbols, with 2 and with 20,000 B of array data: the pool is the same
  const none = go('small arrays', ['DIM a(00001)', 'PRINT FREE(); " "; FREE(1)', 'DIM b(1)', 'PRINT FREE(); " "; FREE(1)']);
  const two = go('two arrays', ['DIM a(10000)', 'PRINT FREE(); " "; FREE(1)', 'DIM b(1)', 'PRINT FREE(); " "; FREE(1)']);
  if (two.rows[0] !== '392320.0000 392320.0000' || two.rows[1] !== '392288.0000 392288.0000') bad.push(`with arrays: "${two.rows[0]}" / "${two.rows[1]}", want "392320.0000 392320.0000" / "392288.0000 392288.0000" (a(10000): 50,000 B + 16; b(1): 5 B -> 16 + 16)`);
  if (JSON.stringify(none.cells) !== JSON.stringify(two.cells)) bad.push(`the arrays took pool: PROG_END, VARS_START, SYM_END_V, RT_BOT ${JSON.stringify(two.cells)}, with small ones ${JSON.stringify(none.cells)}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `FREE() 442336 (a float) at top level and 200 calls deep, 50,016 B less after DIM a(10000); DIM a(10000) leaves the pool and symbol cells and segment 2 alone` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p44b-free');
