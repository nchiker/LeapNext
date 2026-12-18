// P12.2 t2:p122-select (docs/parts/P12.1.md, P12.2): SELECT ON expr / = v1, v2 TO v3 / ELSE / END SELECT. Programs run on the full machine (compile + run): one value, a list, a range, a list with ranges, ELSE, no match and no ELSE, the first arm that matches wins (no fall-through), nested SELECT (the hidden selector scalar is shared) and a SELECT in an arm of another, in a loop and in a PROC, a wide hidden id (260 variables first), lower case; the errors: 58 (SELECT without ON), 69 (no first arm, a body not closed by END SELECT, text after ELSE), 3 (a string selector), 64 (a stray END SELECT), END and STOP still halt inside an arm.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';


import { fill } from '../lib/p62b.mjs';

const SEL = (x, arms) => [`x = ${x}`, 'SELECT ON x', ...arms, 'END SELECT', 'PRINT "end"'];
const ARMS = ['= 1', 'PRINT "one"', '= 2, 3', 'PRINT "two-three"', '= 10 TO 20', 'PRINT "ten-twenty"', '= 30, 40 TO 45, 50', 'PRINT "mixed"', 'ELSE', 'PRINT "other"'];
const RUN = [
  ...[[1, 'one'], [2, 'two-three'], [3, 'two-three'], [10, 'ten-twenty'], [15, 'ten-twenty'], [20, 'ten-twenty'], [21, 'other'], [9, 'other'], [30, 'mixed'], [41, 'mixed'], [45, 'mixed'], [46, 'other'], [50, 'mixed'], [0, 'other'], [-1, 'other']].map(([x, w]) => [SEL(x, ARMS), `${w}|end`]),
  [SEL(5, ['= 1', 'PRINT "one"', '= 2', 'PRINT "two"']), 'end'],                                                                   // no match, no ELSE
  [SEL(2, ['= 1', 'PRINT "one"', '= 1 TO 3', 'PRINT "range"', '= 2', 'PRINT "two"']), 'range|end'],                              // the first matching arm only
  [SEL(1, ['= 1', '= 2', 'PRINT "two"']), 'end'],                                                                                 // an empty arm
  [['x = 2.5', 'SELECT ON x', '= 2', 'PRINT 2', '= 2.5', 'PRINT "half"', 'END SELECT'], 'half'],
  [['x = 1', 'SELECT ON x', 'REM arms', '= 1', 'PRINT "one"', 'END SELECT'], 'one'],   // fix pass (finding 3): a comment line between SELECT ON x and the first arm
  [['x = 1', 'SELECT ON x : REM arms', 'REM more', '= 1', 'PRINT "one"', 'END SELECT'], 'one'],                                  // a float selector
  [['x = 3', 'SELECT ON x * 2 + 1', '= 7', 'PRINT "seven"', '= 8', 'PRINT 8', 'END SELECT'], 'seven'],                            // an expression selector, an expression in an arm
  [['x = 3: y = 4', 'SELECT ON x', '= y - 1, y + 1', 'PRINT "near"', 'ELSE', 'PRINT "far"', 'END SELECT'], 'near'],
  [['x = 3', 'SELECT ON x', '= 2 + 1 TO 2 * 3', 'PRINT "r"', 'END SELECT'], 'r'],                                                  // range ends are expressions
  [['x = 5', 'SELECT ON x', '= 1 TO 3', 'PRINT 1', 'END SELECT', 'SELECT ON x + 1', '= 6', 'PRINT 6', 'END SELECT'], '6'],        // two in a row
  [['x = 1: y = 2', 'SELECT ON x', '= 1', 'SELECT ON y', '= 1', 'PRINT "y1"', '= 2', 'PRINT "y2"', 'END SELECT', 'PRINT "after"', '= 2', 'PRINT "x2"', 'END SELECT'], 'y2|after'],   // nested in an arm
  [['x = 2: y = 1', 'SELECT ON x', '= 1', 'PRINT "x1"', 'ELSE', 'SELECT ON y', '= 1', 'PRINT "y1"', 'END SELECT', 'END SELECT'], 'y1'],  // nested in ELSE
  [['t = 0', 'FOR i = 1 TO 6', 'SELECT ON i', '= 1, 2', 't = t + 1', '= 3 TO 5', 't = t + 10', 'ELSE', 't = t + 100', 'END SELECT', 'NEXT i', 'PRINT t'], '132'],   // in a FOR
  [['i = 0', 'REPEAT a', 'i = i + 1', 'SELECT ON i', '= 4', 'EXIT a', 'END SELECT', 'END REPEAT a', 'PRINT i'], '4'],               // EXIT a REPEAT from an arm
  [['CALL p(2)', 'CALL p(9)', 'END', 'PROC p(v)', 'SELECT ON v', '= 2', 'PRINT "two"', 'ELSE', 'PRINT "no"', 'END SELECT', 'ENDP'], 'two|no'],
  [['n = 0', 'x = 0', 'SELECT ON FN f(0)', '= 1', 'PRINT "one"', '= 2', 'PRINT "two"', 'END SELECT', 'PRINT n', 'END', 'DEF FN f(a) = 2'], 'two|0'],   // a FN call as the selector
  [['x = 1', 'SELECT ON x', '= 1', 'PRINT "a"', 'END', 'PRINT "b"', 'END SELECT', 'PRINT "c"'], 'a'],                               // plain END halts inside an arm
  [['x = 1', 'SELECT ON x', '= 1', 'PRINT "a"', 'STOP', 'END SELECT', 'PRINT "c"'], 'a'],
  [['x = 2', 'select on x', '= 2', 'print "lower"', 'else', 'print "no"', 'end select'], 'lower'],
  [[...fill(260), 'SELECT ON v259', '= 259', 'PRINT "wide"', '= 1', 'PRINT 1', 'END SELECT', 'SELECT ON 3', '= 3', 'PRINT "lit"', 'END SELECT'], 'wide|lit'],   // 260 variables first: the hidden scalar's id is wide
  [['SELECT ON 1', '= 1: PRINT "colon"', 'END SELECT'], 'colon'],                                                                    // the body on the arm's line
  [['x = 2', 'SELECT ON x', '= 2', 'IF x = 2 THEN', 'PRINT "in if"', 'ELSE', 'PRINT "no"', 'ENDIF', 'END SELECT'], 'in if'],        // an IF in an arm
  [['x = 1', 'IF x = 1 THEN', 'SELECT ON x', '= 1', 'PRINT "sel"', 'END SELECT', 'ELSE', 'PRINT "no"', 'ENDIF'], 'sel'],           // a SELECT in an IF body
];
const ERR = [
  [['x = 1', 'SELECT x', '= 1', 'END SELECT'], 58, 1], [['SELECT'], 58, 0], [['SELECT ON'], 3, 0],
  [['x = 1', 'SELECT ON x', 'PRINT 1', 'END SELECT'], 69, 2], [['x = 1', 'SELECT ON x', 'END SELECT'], 69, 2], [['x = 1', 'SELECT ON x', 'ELSE', 'PRINT 1', 'END SELECT'], 69, 2],
  [['x = 1', 'SELECT ON x', '= 1', 'PRINT 1'], 69, 4], [['x = 1', 'SELECT ON x', '= 1', 'PRINT 1', 'ENDIF'], 69, 4], [['x = 1', 'SELECT ON x', '= 1', 'PRINT 1', 'ELSE', 'PRINT 2', '= 2', 'END SELECT'], 69, 6],
  [['x = 1', 'SELECT ON x', '= 1', 'PRINT 1', 'ELSE', 'PRINT 2', 'ELSE', 'END SELECT'], 69, 6], [['x = 1', 'SELECT ON x', '= 1', 'PRINT 1', 'ELSEIF 1 THEN', 'END SELECT'], 69, 4],
  [['SELECT ON "a"', '= 1', 'END SELECT'], 3, 0], [['a$ = "x"', 'SELECT ON a$', '= 1', 'END SELECT'], 3, 1],
  [['END SELECT'], 64, 0], [['PRINT 1', 'END SELECT'], 64, 1],
  [['x = 1', 'IF x = 1 THEN', 'SELECT ON x', '= 1', 'ENDIF', 'END SELECT'], 69, 4],
  [['x = 1', 'SELECT ON x', '= 1', 'IF 1 THEN', 'END SELECT', 'ENDIF'], 9, 4],
  [['= 1'], 64, 0], [['CALL p(1)', 'END', 'PROC p(v)', '= 1', 'ENDP'], 16, 3], [['IF 1 THEN', '= 1', 'ENDIF'], 9, 1],
];

const norm = (r) => (r.t3r.rows ?? []).map((x) => String(x).trim()).filter(Boolean).join('|');

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], one = (lines) => runCase(env, { set: 'p121', id: 'x', lines, keys: [], maxi: 400_000_000, packages: [], tags: [] }, 'run');
  for (const [lines, want] of RUN) {
    const r = one(lines);
    if (r.t3c.ce !== 0 || r.t3r.ce !== 0 || r.t3r.ve !== 0) bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} ve ${r.t3r.ve}`);
    else if (want !== null && norm(r) !== want) bad.push(`${JSON.stringify(lines).slice(0, 70)}: shows "${norm(r)}", wanted "${want}"`);
  }
  for (const [lines, ce, line] of ERR) {
    const r = one(lines);
    if (r.t3c.ce !== ce || r.t3c.line !== line || r.t3c.stop !== 'message') bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} line ${r.t3c.line}, wanted ${ce} at ${line}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${RUN.length} programs run to the expected screen, ${ERR.length} programs stop at the expected compile error and line (58, 69, 3, 64, 16, 9)` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p122-select');
