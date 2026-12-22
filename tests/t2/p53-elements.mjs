// P5.3 t2:p53-elements (docs/parts/P5.3.md 1.1-1.2, 8): full numbers in 1-4 dimensions, an element across a bank edge, eight float elements pending (a ninth is error 2; four and a fifth until P12.5), a float subscript and a string value.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx);
  const go = (id, lines, want = {}) => {
    const r = runCase(env, { set: 'p53', id, lines, keys: [], maxi: 600_000_000, packages: [], tags: [] }, 'run').t3r;
    const rows = r.rows.map((x) => x.trim()).filter(Boolean), { ce = 0, ve = 0, out } = want;
    if ((r.ce !== ce || r.ve !== ve)) bad.push(`${id}: ce ${r.ce} ve ${r.ve}, want ${ce} ${ve}`);
    if (out && rows.join('/') !== out.join('/')) bad.push(`${id}: ${JSON.stringify(rows)}, want ${JSON.stringify(out)}`);
    return r;
  };
  for (const [n, dims] of [[1, '4'], [2, '3, 4'], [3, '2, 3, 4'], [4, '2, 2, 3, 2']]) {
    const last = dims.split(', ').map((d) => +d - 1).join(', '), first = dims.split(', ').map(() => 0).join(', ');
    go(`${n}d`, [`DIM a(${dims})`, `a(${first}) = 2.5`, `a(${last}) = 100000`, `PRINT a(${first}); " "; a(${last})`, `a(${last}) = 0 - 3`, `a(${first}) = 7`, `PRINT a(${first}); " "; a(${last})`], { out: ['2.5 100000', '7 -3'] });
  }
  // element 3270 of the data from 32 straddles the second bank edge (offset 16,382); 1633 starts at the first one's
  go('bank edge', ['DIM a(4000)', 'a(3269) = 11', 'a(3270) = 2.5', 'a(3271) = 13', 'PRINT a(3269); " "; a(3270); " "; a(3271)', 'a(3270) = 0 - 12345', 'a(1632) = 0.5', 'a(1631) = 90000', 'PRINT a(3270); " "; a(1631); " "; a(1632)'], { out: ['11 2.5 13', '-12345 90000 0.5'] });
  const fill = ['DIM a(9)', 'FOR i = 0 TO 8', 'a(i) = i + 0.5', 'NEXT i'];
  const nest = (k) => `PRINT ${Array.from({ length: k - 1 }, (_, i) => `a(${i}) + (`).join('')}a(${k - 1})${')'.repeat(k - 1)}`;
  go('eight float elements pending', [...fill, nest(8)], { out: ['32'] });
  go('a ninth', [...fill, nest(9)], { ve: 2 });
  go('float subscript, store', ['DIM a(5)', 'a(1.5) = 1'], { ve: 11 });
  go('float subscript, load', ['DIM a(5)', 'PRINT a(1.5)'], { ve: 11 });
  go('float subscript, 2d', ['DIM a(2, 2)', 'a(0, 1.5) = 1'], { ve: 11 });
  const s = go('string value', ['DIM a(5)', 'b$ = "x"', 'a(0) = b$'], { ce: 3 });   // a compile error (note 13)
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 3).join('; ') : `full numbers in 1-4 dimensions and across a bank edge; eight float elements pending, a ninth error 2; subscripts and values of the wrong type (string value: ce ${s.ce} ve ${s.ve})` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p53-elements');
