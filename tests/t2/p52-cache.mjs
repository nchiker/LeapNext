// P5.2 t2:p52-cache (docs/parts/P5.2.md 8): 9 and 17 arrays in rotation (the 8-entry cache thrashed), a numeric and a string array with the same id, DIM again and RUN again see no stale entry.
import { pathToFileURL } from 'node:url';
import { fileKit } from '../../tools/machine.mjs';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const go = (id, lines, want = {}) => {
    let m = null;
    const r = runCase(env, { set: 'p52', id, lines, keys: [], maxi: 900_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (x) => { m = x; } }).t3r;
    const rows = r.rows.map((x) => x.trim()).filter(Boolean), { ce = 0, ve = 0, out } = want;
    if (r.ce !== ce || r.ve !== ve) bad.push(`${id}: ce ${r.ce} ve ${r.ve}, want ${ce} ${ve}`);
    if (out && rows.join('/') !== out.join('/')) bad.push(`${id}: ${JSON.stringify(rows)}, want ${JSON.stringify(out)}`);
    return { r, m, rows };
  };
  for (const n of [9, 17]) {
    const ids = Array.from({ length: n }, (_, i) => i), lines = ids.map((i) => `DIM a${i}(${i % 2 ? 5000 : 4})`);
    ids.forEach((i) => lines.push(`a${i}(1) = ${i}`, `a${i}(3) = ${i * 10}`));
    lines.push('s = 0', 'FOR k = 1 TO 3');
    ids.forEach((i) => lines.push(`s = s + a${i}(1) + a${i}(3) - a${i}(0)`));
    lines.push('NEXT k', 'PRINT s');
    go(`${n} arrays`, lines, { out: [String(3 * 11 * ids.reduce((a, b) => a + b, 0))] });
  }
  go('same id', ['DIM a(3)', 'DIM a$(3)', 'a(1) = 5', 'a$(1) = "q"', 'PRINT a(1); a$(1); a(1); a$(1)'], { out: ['5q5q'] });
  // the same DIM executed again with another size: the cached entry is dropped
  go('DIM again', ['FOR i = 1 TO 3', 'n = 4 + (i = 2) * 9996', 'DIM a(n)', 'PRINT a(1); DIMN(a); " ";', 'a(1) = 9', 'x = a(1)', 'NEXT i'], { out: ['04 010000 04'] });
  go('smaller after larger', ['FOR i = 1 TO 2', 'n = 10000 - (i = 2) * 9998', 'DIM a(n)', 'IF i = 1 THEN', 'a(9999) = 2', 'ENDIF', 'PRINT a(n - 1); " ";', 'NEXT i', 'PRINT a(9999)'], { ve: 10 });
  // RUN again with another size on one machine: nothing of the first run is left in the cache
  const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, ctx.syms('build-exrom', 'build-home'));
  F.boot();
  for (const [n, v] of [[4, 1], [6000, 2], [3, 3]]) {
    F.type('NEW'); F.setProgram([`DIM a(${n})`, 'PRINT a(1); " "; DIMN(a)', `a(1) = ${v}`, 'PRINT a(1)']);
    F.type('RUN');
    const rows = F.rows().map((r) => r.trim()).filter(Boolean).slice(0, 2).join('/');
    if (rows !== `0 ${n}/${v}`) bad.push(`RUN with size ${n}: ${rows}`);
    F.dismiss();
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : '9 and 17 arrays in rotation, shared ids, DIM again and RUN again give the right values' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p52-cache');
