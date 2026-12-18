// P12.1 / OD21-c t2:p121-pow (docs/parts/P12.1.md): the power operator ^ (fn_index 49). Precedence tighter than * and /, right-associative (2^3^2 = 512), -2^2 = -4, 2^-1 = 0.25; a whole INT exponent by repeated multiplication (an INT result while it fits), any other exponent by EXP(y LN x); 0^0 = 1, 0^-1 error 5, a negative base with a fractional exponent error 15, overflow error 67; `^` with no operand is compile error 3.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';

const P = (e) => ['PRINT ' + e];
const RUN = [
  ...[['2 ^ 10', '1024'], ['2^0', '1'], ['(-2)^3', '-8'], ['-2^2', '-4'], ['2^3^2', '512'], ['2^-1', '0.5'], ['0^0', '1'], ['3^2 * 2', '18'], ['2 * 3^2', '18'], ['2 + 3^2', '11'], ['(2 + 3)^2', '25'], ['10^4', '10000'],
    ['2^15', '32768'], ['2^16', '65536'], ['2^31', '2147483648'], ['1.5^2', '2.25'], ['2^0.5', '1.4142'], ['2^-2', '0.25'], ['0^2', '0'], ['0^3', '0'], ['7^2^0', '7'], ['1/2^2', '0.25'], ['(-2)^2', '4'], ['(-2)^-1', '-0.5'],
    ['-2^-2', '-0.25'], ['- 2 ^ 2', '-4'], ['2 ^ 2 ^ 3', '256'], ['2^3 = 8', '1'], ['3^2 < 10', '1'], ['ABS(-3)^2', '9'], ['(1+1)^(1+2)', '8'], ['5^1', '5'], ['1^1000', '1'], ['(-1)^3', '-1'], ['0.5^2', '0.25'], ['10^-1', '0.1'],
    ['100^0.5', '10'], ['1^0.5', '1'], ['0^0.5', '0'], ['(-3)^3', '-27'], ['-3^3', '-27'], ['2^126 > 1000000', '1']].map(([e, w]) => [P(e), w]),
  [['a = 3: b = 2', 'PRINT a^b'], '9'],
  [['a = 3: b = 2', 'PRINT a^(b + 1)'], '27'],
  [['a = 3', 'PRINT -a^2'], '-9'],
  [['a = 3', 'PRINT a ^ 2 ^ 2'], '81'],
  [['DIM a(10)', 'a(2) = 3', 'PRINT a(2)^2'], '9'],
  [['x = 2.5', 'PRINT x^2'], '6.25'],
  [['x = 1.5', 'y = 2', 'PRINT x^y; " "; y^x'], '2.25 2.8284'],
  [['DIM a(2^3)', 'a(2^2) = 5', 'PRINT a(4); " "; DIMN(a)'], '5 8'],
  [['IF 2^3 = 8 THEN PRINT "y" ELSE PRINT "n"'], 'y'],
  [['FOR i = 1 TO 3', 'PRINT 2^i;', 'NEXT i'], '248'],
  [['x = 3', 'PRINT x^2 + x^2'], '18'],
  [['PRINT 1' + '^1'.repeat(100)], '1'],
  [['DEF FN s(x) = x^2', 'PRINT FN s(4)'], '16'],
  [['x = 2', 'IF x^2 = 4 THEN PRINT "four"'], 'four'],
];
const VERR = [
  [['PRINT (-8)^0.5'], 15], [['PRINT 0^-1'], 5], [['x = 0', 'PRINT x^-2'], 5], [['PRINT 10^39'], 67], [['PRINT 3^100'], 67], [['PRINT 5^200'], 67], [['x = -2', 'PRINT x^0.5'], 15], [['PRINT 0^(-0.5)'], 5],
];
const ERR = [
  [['PRINT 2^'], 3, 0], [['PRINT ^2'], 3, 0], [['x = 2 ^ ^ 3'], 3, 0], [['PRINT 1', 'PRINT (2^)'], 3, 1],
];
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
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${RUN.length} programs run to the expected screen, ${ERR.length} programs stop at the expected compile error and line, ${VERR.length} programs stop at the expected run-time error (15, 5, 67)` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-pow');
