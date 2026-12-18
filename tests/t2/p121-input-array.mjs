// P12.1 / OD21-e t2:p121-input-array (docs/parts/P12.1.md): INPUT a(i) reads a number into an element of a declared numeric array: one and several subscripts (expressions), a prompt, a wide id (300 variables first), a float, a negative number, an empty line (0), in a FOR loop and in a SELECT arm; an undeclared array is compile error 42, the wrong number of subscripts 41.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';

const K = (s) => [...s].map((c) => c.charCodeAt(0)).concat(13);
const RUN = [
  [['DIM a(2)', 'INPUT a(1)', 'PRINT a(1)'], '42|42', K('42')],
  [['DIM a(2)', 'INPUT a (1)', 'PRINT a(1)'], '42|42', K('42')],
  [['DIM a(2,3)', 'INPUT a(1,2)', 'PRINT a(1,2)'], '7|7', K('7')],
  [['DIM a(4)', 'i = 2', 'INPUT a(i + 1)', 'PRINT a(3)'], '11|11', K('11')],
  [['DIM a(2)', 'INPUT a(1)', 'PRINT a(1) * 2'], '1.5|3', K('1.5')],
  [['DIM a(3)', 'INPUT a(2)', 'PRINT a(2)'], '-5|-5', K('-5')],
  [['DIM a(2)', 'a(1) = 9', 'INPUT a(1)', 'PRINT a(1) + 1'], '1', [13]],
  [['DIM a(2)', 'INPUT "N? "; a(0)', 'PRINT a(0) + 1'], null, K('4')],
  [[...fill(300), 'DIM q(4)', 'INPUT q(2)', 'PRINT q(2) + v299'], '9|308', K('9')],
  [['DIM a(3)', 'FOR i = 0 TO 2', 'INPUT a(i)', 'NEXT i', 'PRINT a(0) + a(1) * 10 + a(2) * 100'], '1|2|3|321', [49, 13, 50, 13, 51, 13]],
  [['DIM a(2)', 'x = 1', 'SELECT ON x', '= 1', 'INPUT a(1)', 'PRINT a(1)', 'END SELECT'], '6|6', K('6')],
  [['DIM a(2)', 'INPUT a(1)', 'INPUT b', 'PRINT a(1); " "; b'], '3|4|3 4', [51, 13, 52, 13]],
  [['DIM a(3)', 'INPUT a(1)', 'PRINT a(0); a(2)'], '8|00', K('8')],
];
const ERR = [
  [['INPUT a(1)'], 42, 0], [['DIM a(2,2)', 'INPUT a(1)'], 41, 1], [['DIM a(2)', 'INPUT a(1,1)'], 41, 1], [['DIM a(2)', 'INPUT a(1'], 41, 1],
];
const norm = (r) => (r.t3r.rows ?? []).map((x) => String(x).trim()).filter(Boolean).join('|');

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], one = (lines, keys = []) => runCase(env, { set: 'p121', id: 'x', lines, keys, maxi: 400_000_000, packages: [], tags: [] }, 'run');
  for (const [lines, want, keys] of RUN) {
    const r = one(lines, keys);
    if (r.t3c.ce !== 0 || r.t3r.ce !== 0 || r.t3r.ve !== 0) bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} ve ${r.t3r.ve}`);
    else if (want !== null && norm(r) !== want) bad.push(`${JSON.stringify(lines).slice(0, 70)}: shows "${norm(r)}", wanted "${want}"`);
  }
  for (const [lines, ce, line] of ERR) {
    const r = one(lines);
    if (r.t3c.ce !== ce || r.t3c.line !== line || r.t3c.stop !== 'message') bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} line ${r.t3c.line}, wanted ${ce} at ${line}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${RUN.length} programs run to the expected screen, ${ERR.length} programs stop at the expected compile error and line` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-input-array');
