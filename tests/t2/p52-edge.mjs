// P5.2 t2:p52-edge (docs/parts/P5.2.md 8): a small string array of width 255 across a bank boundary (L and L+1 through the pair), a large numeric array read across several banks, and an array whose L+1 has no bank.
import { pathToFileURL } from 'node:url';
import { peek } from '../../tools/machine.mjs';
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
  const s = go('string across L/L+1', ['DIM f(1200)', 'DIM s$(32, 255)', 'FOR i = 0 TO 31', 's$(i) = STR$(i) + "abcdefgh"', 'NEXT i', 'bad = 0', 'FOR i = 0 TO 31', 'IF s$(i) <> STR$(i) + "abcdefgh" THEN', 'bad = bad + 1', 'ENDIF', 'NEXT i', 'PRINT bad; " "; s$(8); " "; s$(31)'], { out: ['0 8abcdefgh 31abcdefgh'] });
  if (peek(s.m, S('MGR_DATA_N'))[0] !== 2) bad.push('the string array does not reach the second bank');
  go('large across banks', ['DIM c(32767)', 'FOR i = 0 TO 32000 STEP 1000', 'c(i) = i / 1000', 'NEXT i', 'c(4087) = 11', 'c(4088) = 12', 'c(32766) = 13', 'n = 0', 'FOR i = 0 TO 32000 STEP 1000', 'IF c(i) <> i / 1000 THEN', 'n = n + 1', 'ENDIF', 'NEXT i', 'PRINT n; " "; c(4087) + c(4088) + c(32766)'], { out: ['0 36'] });
  go('large strings', ['DIM s$(1000, 255)', 's$(0) = "first"', 's$(999) = "last"', 's$(32) = "x32"', 'PRINT s$(0); s$(32); s$(999)'], { out: ['firstx32last'] });
  const one = go('no L+1', ['DIM a(8)', 'a(7) = 3', 'PRINT a(7)'], { out: ['3'] });
  if (peek(one.m, S('MGR_DATA_N'))[0] !== 1) bad.push('one data bank expected');
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'strings across a bank edge, 32,767 elements over 8 banks, a single data bank' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p52-edge');
