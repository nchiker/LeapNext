// P4.4b T2 t2:p44b-free (docs/parts/P4.4b.md 1.2, owner ruling Q1): FREE() is the free pool, V2_SOURCE_END - ARRAYS_END: at top level and inside a recursion 200 deep (the control stack is outside the pool),
// and an array that leaves 1 or 2 bytes at the pool top stays in the pool while the next goes to segment 2.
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
    return { rows: r.rows.map((x) => x.trim()), arraysEnd: w16(m, SY.get('ARRAYS_END')) };
  };
  const rec = go('recursion', ['PRINT FREE()', 'CALL r(200)', 'END', 'PROC r(n):', 'IF n > 0 THEN', 'CALL r(n - 1)', 'ENDIF', 'IF n = 0 THEN', 'PRINT FREE()', 'ENDIF', 'ENDP']);
  const free = SY.get('V2_SOURCE_END') - rec.arraysEnd;
  if (rec.rows[0] !== String(free) || rec.rows[1] !== String(free)) bad.push(`FREE() at top level "${rec.rows[0]}", 200 deep "${rec.rows[1]}", want ${free}`);
  // the array that ends at the pool top: a numeric array of N elements takes 3 + 2 N bytes; the fit is strict (needed < free)
  const prog = (n) => [`DIM a(${n})`, 'PRINT FREE(); " "; FREE(1)', 'DIM b(1)', 'PRINT FREE(); " "; FREE(1)'];
  const probe = go('probe', prog(1000)), had = SY.get('V2_SOURCE_END') - probe.arraysEnd + 2003 + 5;   // free before the two DIMs (b went to the pool too)
  const n = Math.floor((had - 4) / 2), left = had - (3 + 2 * n), top = go('top', prog(n));
  if (String(n).length !== 4) bad.push(`the probe's array length ${n} changes the program's length`);
  if (left < 1 || left > 2) bad.push(`the set-up leaves ${left} B`);
  if (top.rows[0] !== `${left} 7168` || top.rows[1] !== `${left} ${7168 - 5}`) bad.push(`the array at the pool top: "${top.rows[0]}" / "${top.rows[1]}", want "${left} 7168" / "${left} 7163"`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `FREE() ${free} at top level and 200 calls deep; DIM a(${n}) leaves ${left} B in the pool, the next array goes to segment 2` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p44b-free');
