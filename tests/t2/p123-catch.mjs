// P12.3 t2:p123-catch (docs/parts/P12.3.md, acceptance tests): the code and line for errors raised in HOME, bank 0 and bank 6; no error; n equals the uncaught message's line; n = 0 for an immediate statement; a handler in another code bank; error in the handler; nesting; after a finished block.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';
import { kit } from '../lib/p123.mjs';

const CATCH = (body, extra = []) => ['WHEN ERROR c, n', ...body, 'ELSE', 'PRINT c; " "; n', 'END WHEN', ...extra];
export default async function run(ctx) {
  const bad = [], s = kit(ctx);
  // run the lines; the screen's rows joined by '|' must be exactly 'want'
  const is = (name, lines, want) => { const r = s.exec(lines); if (r.text !== want) bad.push(`${name}: "${r.text}" (ce ${r.ce} ve ${r.ve}), wanted "${want}"`); return r; };
  // raisers: HOME (5, 10, 2), bank 0 (7 from a wide NEXT without its FOR, 64 from DIM), bank 6 (a missing picture file)
  is('5', CATCH(['PRINT 1 / 0']), '5 2');
  is('10', ['DIM a(3)', ...CATCH(['PRINT a(9)'])], '10 3');
  is('bank 6', CATCH(['LOAD "nofile" PICTURE']), '22 2');
  is('64', CATCH(['DIM a(60000, 9)']), '64 2');
  is('bank 0: 7', [...fill(260), ...CATCH(['GOTO inside', 'FOR v259 = 1 TO 2', 'inside: NEXT v259'])], '7 264');
  is('error 2, then float and string expressions', ['DEF FN f(x) = x + FN f(x + 1)', ...CATCH(['PRINT FN f(1)'], ['PRINT 1.5 * 2.5', 'a$ = "ab" + "cd" : PRINT a$'])], '2 1|3.75|abcd');
  is('no error', ['c = 9 : n = 8', 'WHEN ERROR c, n', 'PRINT "ok"', 'ELSE', 'PRINT "no"', 'END WHEN', 'PRINT c; " "; n'], 'ok|0 8');
  // n equals the line of the uncaught message
  for (const [name, lines] of [['plain', ['x = 1', '', 'PRINT 1 / 0']], ['in a PROC', ['CALL p(0)', 'END', 'PROC p(v)', 'PRINT 1 / v', 'ENDP']], ['in a FOR', ['FOR i = 3 TO 0 STEP 0 - 1', 'x = 6 / i', 'NEXT i']], ['after ":"', ['x = 0 : y = 1 :', 'PRINT y : PRINT y / x']]]) {
    const plain = s.exec(lines), m = /RUNTIME ERROR 5 LINE (\d+)/.exec(plain.text);
    if (!m) { bad.push(`${name}: no uncaught message: "${plain.text}"`); continue; }
    const end = lines.indexOf('END'), at = end < 0 ? lines.length : end;
    const guarded = ['WHEN ERROR c, n', ...lines.slice(0, at), 'ELSE', 'PRINT "L"; n', 'END WHEN', ...lines.slice(at)];
    const got = s.exec(guarded), want = `L${Number(m[1]) + (Number(m[1]) > at ? 4 : 1)}`;
    if (!got.text.endsWith(want)) bad.push(`${name}: "${got.text}", wanted ${want} (uncaught: line ${m[1]})`);
  }
  // an immediate statement has no line
  const imm = s.out(':WHEN ERROR c, n : PRINT 1 / 0 : ELSE : PRINT c; " "; n : END WHEN').join('|');
  if (imm !== '5 0') bad.push(`immediate: "${imm}", wanted "5 0"`);
  // an immediate block round a CALL into the stored program has the line; after an edit the map is stale: 0
  s.exec(['END', 'PROC p(v)', 'PRINT 1 / v', 'ENDP']);
  const called = s.out(':WHEN ERROR c, n : CALL p(0) : ELSE : PRINT c; " "; n : END WHEN').join('|');
  if (called !== '5 3') bad.push(`immediate CALL: "${called}", wanted "5 3"`);
  s.out('REM an edit');
  const stale = s.out(':WHEN ERROR c, n : PRINT 1 / 0 : ELSE : PRINT c; " "; n : END WHEN').join('|');
  if (stale !== '5 0') bad.push(`immediate after an edit: "${stale}", wanted "5 0"`);
  // the handler in another code bank than the failing statement, then a CALL and an array access
  {
    const pad = Array.from({ length: 48 }, (_, i) => `PRINT "${'x'.repeat(196)}"`);
    const r = is('a handler in another code bank', ['DIM a(3)', 'a(2) = 7', 'WHEN ERROR c, n', 'PRINT 1 / 0', ...pad, 'ELSE', 'CALL p(c)', 'PRINT a(2)', 'END WHEN', 'END', 'PROC p(v)', 'PRINT v; " "; n', 'ENDP'], '5 4|7');
    if (s.byte('EMIT_IDX') < 1) bad.push(`the long program has one code bank (ce ${r.ce}): the case tests nothing`);
  }
  is('an error in the handler stops with its own line', ['WHEN ERROR c', 'PRINT 1 / 0', 'ELSE', 'PRINT "h"', 'DIM b(1) : PRINT b(5)', 'END WHEN'], 'h|RUNTIME ERROR 10 LINE 5');
  is('nested: the outer catches the inner handler\'s error', ['DIM b(1)', 'WHEN ERROR c', 'WHEN ERROR d', 'PRINT 1 / 0', 'ELSE', 'PRINT b(5)', 'END WHEN', 'PRINT "no"', 'ELSE', 'PRINT c; " "; d', 'END WHEN'], '10 5');
  is('nested: the inner catches, the outer goes on', ['WHEN ERROR c', 'WHEN ERROR d', 'PRINT 1 / 0', 'END WHEN', 'PRINT d', 'ELSE', 'PRINT "no"', 'END WHEN', 'PRINT c'], '5|0');
  is('after END WHEN', ['WHEN ERROR c', 'PRINT "in"', 'ELSE', 'PRINT "no"', 'END WHEN', 'PRINT 1 / 0'], 'in|RUNTIME ERROR 5 LINE 6');
  // after a finished block an uncaught error leaves the variables as without WHEN (no unwind: the parameter keeps the inner value)
  const vals = [];
  for (const head of [['WHEN ERROR c', 'PRINT 0', 'END WHEN'], ['PRINT 0']]) {
    s.exec(['x = 1', ...head, 'CALL p(7)', 'END', 'PROC p(x)', 'PRINT 1 / 0', 'ENDP']);
    vals.push(s.out(':PRINT x').join('|'));
  }
  if (vals[0] !== vals[1] || vals[0] !== '7') bad.push(`after a finished block x is ${vals[0]}, without WHEN ${vals[1]} (wanted 7)`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join(' | ') : 'codes 2, 5, 7, 10, 22, 64 from HOME, bank 0 and bank 6 with their lines; n = the uncaught line, 0 immediate and after an edit; a handler in another code bank; errors in the handler; nesting; a finished block changes nothing' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p123-catch');
