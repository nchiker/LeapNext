// P12.1 / OD21-b t2:p121-underscore (docs/parts/P12.1.md): "_" inside a name (not as its first character): scalars, strings, arrays, labels, PROC and DEF FN names; my_var and myvar are two names; a keyword followed by "_" is a name; "_x" is still a compile error.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';

const RUN = [
  [['my_var = 1', 'myvar = 2', 'PRINT my_var; " "; myvar'], '1 2'],
  [['a_b_c = 7', 'PRINT a_b_c'], '7'],
  [['n_1 = 3', 'PRINT n_1 + 1'], '4'],
  [['s_x$ = "hi"', 'PRINT s_x$'], 'hi'],
  [['DIM a_1(3)', 'a_1(2) = 9', 'PRINT a_1(2)'], '9'],
  [['DIM t_s$(3)', 'PRINT "ok"'], 'ok'],
  [['to_x = 5', 'PRINT to_x'], '5'],
  [['print_x = 6', 'PRINT print_x'], '6'],
  [['GOTO end_here', 'PRINT "skip"', 'end_here:', 'PRINT "at"'], 'at'],
  [['CALL do_it(2)', 'END', 'PROC do_it(p_a)', 'PRINT p_a * 2', 'ENDP'], '4'],
  [['DEF FN dbl_x(v_1) = v_1 * 2', 'PRINT FN dbl_x(4)'], '8'],
  [['FOR i_1 = 1 TO 3: PRINT i_1;: NEXT i_1'], '123'],
  [['i_n = 0', 'REPEAT loop_a', 'i_n = i_n + 1', 'IF i_n = 3 THEN EXIT loop_a', 'END REPEAT loop_a', 'PRINT i_n'], '3'],
  [['x_ = 4', 'PRINT x_'], '4'],
  [['a__b = 2', 'PRINT a__b'], '2'],
  [[...fill(300), 'v_x = 5', 'PRINT v_x + v299'], '304'],
];
const ERR = [
  [['_x = 1'], 64, 0],
  [['PRINT 1', '_x = 1'], 64, 1],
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
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-underscore');
