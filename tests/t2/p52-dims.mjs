// P5.2 t2:p52-dims (docs/parts/P5.2.md 8): 1-4 dimensions, 32,767 in one, every corner and each out-of-range subscript, run-time sizes, sizes 0, negative and 32,768, DIM again in a loop (the block reused), DIMN.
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
    if (out && (want.wrapped ? rows.join('').replace(/ /g, '') !== out.join('').replace(/ /g, '') : rows.join('/') !== out.join('/'))) bad.push(`${id}: ${JSON.stringify(rows)}, want ${JSON.stringify(out)}`);
    return { r, m, rows };
  };
  const D = [3, 4, 5, 2];
  for (let n = 1; n <= 4; n++) {
    const dims = D.slice(0, n), lines = [`DIM a(${dims.join(', ')})`], corners = [];
    for (let c = 0; c < 1 << n; c++) corners.push(dims.map((d, i) => ((c >> i) & 1 ? d - 1 : 0)).join(', '));
    corners.forEach((c, i) => lines.push(`a(${c}) = ${100 + i}`));
    lines.push('s$ = ""', 'PRINT DIMN(a)');
    for (const c of corners) lines.push(`PRINT a(${c}); " ";`);
    go(`${n}d corners`, lines, { out: [String(dims[0]), corners.map((_, i) => `${100 + i} `).join('')], wrapped: true });
    for (let i = 0; i < n; i++) for (const v of [dims[i], -1]) {
      const sub = dims.map((_, j) => (j === i ? v : 0)).join(', ');
      go(`${n}d load ${sub}`, [`DIM a(${dims.join(', ')})`, `PRINT a(${sub})`], { ve: 10 });
      if (n > 1 && v !== -1) go(`${n}d store ${sub}`, [`DIM a(${dims.join(', ')})`, `a(${sub}) = 1`], { ve: 10 });
    }
  }
  go('32767', ['DIM a(32767)', 'a(0) = 1', 'a(32766) = 2', 'PRINT a(0) + a(32766); " "; DIMN(a)'], { out: ['3 32767'] });
  go('32767 over', ['DIM a(32767)', 'PRINT a(32767)'], { ve: 10 });
  go('run-time sizes', ['n = 7', 'w = 9', 'DIM a(n * 2, n)', 'DIM a$(n + 1, 9)', 'a(13, 6) = 4', 'a$(7) = "seven"', 'PRINT a(13, 6); " "; a$(7); " "; DIMN(a)'], { out: ['4 seven 14'] });
  go('size 0', ['n = 0', 'DIM a(n)'], { ve: 10 });
  go('size -1', ['n = 0 - 1', 'DIM a(3, n)'], { ve: 10 });
  go('string count 0', ['n = 0', 'DIM a$(n)'], { ve: 10 });
  go('size 32768 (a whole float: a size since OD21-g, P12.1)', ['DIM a(32768)', 'a(32767) = 3', 'PRINT a(32767)'], { out: ['3'] });
  go('size 65536 (a float of 65,536 or more)', ['DIM a(65536)'], { ve: 64 });
  go('size 1.5', ['DIM a(1.5)'], { ve: 11 });
  go('string width from a variable', ['w = 9', 'DIM a$(3, w)'], { ce: 34 });
  // night fix A: a second DIM with the same number of dimensions makes a new, empty array; another number is still error 38
  go('the same name twice', ['DIM a(3)', 'a(2) = 7', 'DIM a(4)', 'PRINT a(2); " "; DIMN(a)'], { out: ['0 4'] });
  go('the same name with more dimensions', ['DIM a(3)', 'DIM a(3, 3)'], { ce: 38 });
  go('literal 0', ['DIM a(3, 0)'], { ce: 35 });
  go('five dimensions', ['DIM a(1, 1, 1, 1, 1)'], { ce: 37 });
  go('too few subscripts', ['DIM a(2, 2)', 'PRINT a(1)'], { ce: 41 });
  go('too many subscripts', ['DIM a(2)', 'a(1, 1) = 1'], { ce: 41 });
  go('DIMN before DIM', ['IF 1 = 0 THEN', 'DIM a(3)', 'ENDIF', 'PRINT DIMN(a)'], { ve: 10 });
  go('read before DIM', ['IF 1 = 0 THEN', 'DIM a(3)', 'ENDIF', 'PRINT a(0)'], { ve: 10 });
  // the same DIM run again: the block is reused while the data is not larger, so DS_NEXT stays
  const loop = go('loop', ['FOR i = 1 TO 50', 'DIM a(1000)', 'PRINT a(999);', 'a(999) = 5', 'NEXT i', 'DIM b(4)', 'PRINT " "; DIMN(a)'], { out: ['0'.repeat(50) + ' 1000'], wrapped: true });
  const next = peek(loop.m, S('DS_NEXT'), 2);
  if (next[0] + 256 * next[1] !== 32 + 5008 + 16 + 32) bad.push(`after 50 DIMs DS_NEXT is ${next[0] + 256 * next[1]}`);
  go('growing and shrinking', ['FOR i = 1 TO 4', 'DIM a(i * 100)', 'PRINT a(0); DIMN(a); " ";', 'a(0) = 1', 'NEXT i'], { out: ['0100 0200 0300 0400'] });
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : '1 to 4 dimensions at every corner and out of range, run-time and bad sizes, DIM again reusing its block' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p52-dims');
