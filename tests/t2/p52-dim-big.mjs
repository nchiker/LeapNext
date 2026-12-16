// P5.2 t2:p52-dim-big (docs/parts/P5.2.md 8): the corpus cases dim.big.8000 .. 32767 and dim.bigstr.* (Leap: error 64) print 7 or "end", the program is kept, and the data banks are the ones the size needs.
import { pathToFileURL } from 'node:url';
import { peek } from '../../tools/machine.mjs';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { storeBytes } from '../../tools/srcstore.mjs';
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
  for (const n of [8000, 16000, 16500, 20000, 32767]) {
    const lines = [`DIM a(${n})`, `a(${n - 1}) = 7`, `PRINT a(${n - 1})`], { m } = go(`dim.big.${n}`, lines, { out: ['7'] });
    const want = Math.ceil((32 + 5 * n) / 8192), got = peek(m, S('MGR_DATA_N'))[0];
    if (got !== want) bad.push(`${n}: ${got} data banks, want ${want}`);
    const len = lines.reduce((t, l) => t + l.length + 3, 0), end = storeBytes(m, S).length;   // P6.1: the program's bytes in the source blocks
    if (end !== len) bad.push(`${n}: the program is not kept`);
  }
  for (const [n, w] of [[1000, 32], [3000, 32], [2100, 32], [300, 255]]) {
    const id = `dim.bigstr.${n}x${w}`, lines = [`DIM s$(${n},${w})`, `s$(${n - 1}) = "end"`, `PRINT s$(${n - 1})`], { m } = go(id, lines, { out: ['end'] });
    const want = Math.ceil((32 + n * w) / 8192), got = peek(m, S('MGR_DATA_N'))[0];
    if (got !== want) bad.push(`${id}: ${got} data banks, want ${want}`);
    const len = lines.reduce((t, l) => t + l.length + 3, 0), end = storeBytes(m, S).length;   // P6.1: the program's bytes in the source blocks
    if (end !== len) bad.push(`${id}: the program is not kept`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'five arrays of 8,000 to 32,767 elements run and print 7; four string arrays of 32,000 to 96,000 B print "end"' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p52-dim-big');
