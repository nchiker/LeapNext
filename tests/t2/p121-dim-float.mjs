// P12.1 / OD21-g t2:p121-dim-float (docs/parts/P12.1.md): DIM takes a whole-number FLOAT as a size (1..65,535): a float literal, a product or quotient that is whole, in one dimension, two dimensions and a string array; a fraction is run-time error 11, zero or a negative float error 10, 65,536 or more error 64.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';

const RUN = [
  [['DIM a(3.0)', 'a(2) = 7', 'PRINT a(2); " "; DIMN(a)'], '7 3'],
  [['DIM a(2 * 1.5)', 'a(1) = 5', 'PRINT a(1)'], '5'],
  [['DIM a(6 / 2)', 'PRINT DIMN(a)'], '3'],
  [['DIM a(2.0, 3.0)', 'a(1, 2) = 4', 'PRINT a(1, 2)'], '4'],
  [['DIM a$(5.0)', 'a$(1) = "x"', 'PRINT a$(1)'], 'x'],
  [['DIM a(40000.0)', 'PRINT 1'], '1'],
  [['DIM a(65535.0)', 'PRINT 1'], '1'],
  [['n = 4.0 * 2', 'DIM a(n)', 'PRINT 1'], '1'],
  [['DIM a(2^3)', 'a(7) = 9', 'PRINT a(7)'], '9'],
  [['DIM a(FREE() / 16)', 'PRINT 1'], '1'],
];
const VERR = [
  [['DIM a(2.5)'], 11], [['DIM a(7 / 2)'], 11], [['DIM a(0.0)'], 10], [['DIM a(-3.0)'], 10], [['DIM a(65536.0)'], 64], [['DIM a(100000)'], 64], [['DIM a(FREE())'], 64], [['DIM a(3.0, 2.5)'], 11],
];
const ERR = [[['DIM a(0)'], 35, 0]];
const norm = (r) => (r.t3r.rows ?? []).map((x) => String(x).trim()).filter(Boolean).join('|');

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], one = (lines, keys = []) => runCase(env, { set: 'p121', id: 'x', lines, keys, maxi: 400_000_000, packages: [], tags: [] }, 'run');
  for (const [lines, want, keys] of RUN) {
    const r = one(lines, keys);
    if (r.t3c.ce !== 0 || r.t3r.ce !== 0 || r.t3r.ve !== 0) bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} ve ${r.t3r.ve}`);
    else if (want !== null && norm(r) !== want) bad.push(`${JSON.stringify(lines).slice(0, 70)}: shows "${norm(r)}", wanted "${want}"`);
  }
  for (const [lines, ve] of VERR) {
    const r = one(lines);
    if (r.t3c.ce !== 0 || r.t3r.ve !== ve) bad.push(JSON.stringify(lines).slice(0, 70) + ': ce ' + r.t3c.ce + ' ve ' + r.t3r.ve + ', wanted run-time error ' + ve);
  }
  for (const [lines, ce, line] of ERR) {
    const r = one(lines);
    if (r.t3c.ce !== ce || r.t3c.line !== line || r.t3c.stop !== 'message') bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} line ${r.t3c.line}, wanted ${ce} at ${line}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${RUN.length} programs run to the expected screen, ${ERR.length} programs stop at the expected compile error and line` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-dim-float');
