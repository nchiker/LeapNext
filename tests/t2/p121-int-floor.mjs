// P12.1 / OD21-d t2:p121-int-floor (docs/parts/P12.1.md): INT rounds down: INT(-3.5) = -4, INT(-0.5) = -1, a whole negative FLOAT keeps its value, a positive number is truncated as before, an INT is unchanged, a result outside the INT range stays a FLOAT; DIV and MOD still truncate toward zero.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';

const P = (e) => ['PRINT ' + e];
const RUN = [
  ...[['INT(-3.5)', '-4'], ['INT(-2.7)', '-3'], ['INT(-3.7)', '-4'], ['INT(-0.5)', '-1'], ['INT(-0.0001)', '-1'], ['INT(-7/2)', '-4'], ['INT(7/2)', '3'], ['INT(2.7)', '2'], ['INT(5)', '5'], ['INT(-5)', '-5'], ['INT(0.9999)', '0'], ['INT(-0.9999)', '-1'],
    ['INT(-1.5)', '-2'], ['INT(-2.5*2)', '-5'], ['INT(-6/2)', '-3'], ['INT(-32768.5)', '-32769'], ['INT(-90000.5)', '-90001'], ['INT(-90000)', '-90000'], ['INT(90000.5)', '90000'], ['INT(3.7)', '3'], ['INT(-3.7)', '-4'], ['INT(7 / 2)', '3'],
    ['INT(0)', '0'], ['INT(-1)', '-1'], ['INT(-1.0001)', '-2'], ['INT(-100.25)', '-101'], ['INT(-100.75)', '-101'], ['INT(-1000000.5)', '-1000001'], ['DIV(-7, 2)', '-3'], ['MOD(-7, 2)', '-1'], ['DIV(-7.5, 2)', '-3'],
    ['DIV(7.5, 2)', '3'], ['INT(-2.5) + INT(2.5)', '-1']].map(([e, w]) => [P(e), w]),
  [['x = -3.5', 'PRINT INT(x)'], '-4'],
  [['x = -3.5', 'a = INT(x) * 2', 'PRINT a'], '-8'],
  [['DIM a(3)', 'a(1) = 7', 'x = -0.5', 'PRINT a(INT(x) + 2)'], '7'],
  [['FOR i = 1 TO 3', 'PRINT INT(-i / 2);', 'NEXT i'], '-1-1-2'],
];
const ERR = [];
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
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-int-floor');
