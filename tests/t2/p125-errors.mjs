// P12.5 t2:p125-errors (docs/parts/P12.5.md 1, 10.1): errors 26 (argument count) and 27 (head), the unchanged codes, every error exit with 1 and with 8 names or arguments already read (the editor works afterwards and SP is
// back), and the order of 57 and 26.
import { pathToFileURL } from 'node:url';
import { kit } from '../lib/p123.mjs';
import { standalone } from '../lib/standalone.mjs';

const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');

const N8 = 'a, b, c, d, e, f, g, h';
const A8 = '1, 2, 3, 4, 5, 6, 7, 8';
const list = (n) => Array.from({ length: n }, (_, i) => i + 1).join(', ');
const proc = (head, name = 'p') => [`PROC ${name}(${head}):`, 'ENDP'];
// [name, program, compile error, line]
const CASES = [];
const add = (name, lines, ce, line) => CASES.push([name, lines, ce, line]);
for (const [n, first] of [[1, 'a'], [8, N8]]) {
  add(`PROC 19 after ${n}`, proc(`${first}, 1`), 19, 1);
  add(`PROC trailing comma after ${n}`, proc(`${first},`), 19, 1);
  add(`PROC a $ name after ${n}`, proc(`${first}, q$`), 19, 1);
  add(`PROC 20 after ${n}`, proc(`${first} q`), 20, 1);
  add(`PROC 27 twice after ${n}`, proc(`${first}, a`), 27, 1);
  add(`PROC 21 after ${n}`, [`PROC p(${first}) PRINT 1`, 'ENDP'], 21, 1);
  add(`DEF FN 52 after ${n}`, [`DEF FN f(${first}, 1) = 1`], 52, 1);
  add(`DEF FN 53 after ${n}`, [`DEF FN f(${first} q) = 1`], 53, 1);
  add(`DEF FN 54 after ${n}`, [`DEF FN f(${first}) 1`], 54, 1);
  add(`DEF FN 27 after ${n}`, [`DEF FN f(${first}, a) = 1`], 27, 1);
}
add('PROC ninth name', proc(`${N8}, i`), 27, 1);
add('DEF FN ninth name', [`DEF FN f(${N8}, i) = 1`], 27, 1);
add('PROC 17', ['PROC 1(a):', 'ENDP'], 17, 1);
add('PROC 18', ['PROC p a:', 'ENDP'], 18, 1);
add('PROC 16', ['PROC p(a, b):'], 16, 2);
add('PROC() 16', ['PROC p():'], 16, 2);
add('DEF 49', ['DEF x'], 49, 1);
add('DEF FN 50', ['DEF FN 1(a) = 1'], 50, 1);
add('DEF FN 51', ['DEF FN f a = 1'], 51, 1);
add('DEF FN ; is 53', ['DEF FN f(a; b) = 1'], 53, 1);
add('DEF FN 52', ['DEF FN f(1) = 1'], 52, 1);
add('CALL 13', ['CALL 1(2)'], 13, 1);
add('CALL 14', ['CALL p 1'], 14, 1);
add('FN 50', ['PRINT FN 1(2)'], 50, 1);
add('FN 51', ['PRINT FN f 1'], 51, 1);
for (const [n, first] of [[1, '1'], [8, A8]]) {
  add(`CALL 15 after ${n}`, [`CALL p(${first} 2)`], 15, 1);
  add(`CALL a bad argument after ${n}`, [`CALL p(${first}${n === 8 ? ' + ' : ', '})`], 3, 1);
  add(`FN 53 after ${n}`, [`PRINT FN f(${first} 2)`], 53, 1);
  add(`FN a bad argument after ${n}`, [`PRINT FN f(${first}${n === 8 ? ' + ' : ', '})`], 3, 1);
}
add('CALL a string argument', ['CALL p(1, a$)', ...proc('a, b')], 3, 1);
add('CALL p(1, )', ['CALL p(1, )', ...proc('a, b')], 3, 1);
// 26: both orders, forward and backward, FN, the plain label, CALL lab()
add('26 forward CALL', ['CALL p(1)', ...proc('a, b')], 26, 2);
add('26 backward CALL', [...proc('a, b'), 'CALL p(1, 2, 3)'], 26, 3);
add('26 two calls differ', ['CALL p(1)', 'CALL p(1, 2)', ...proc('a')], 26, 2);
add('26 CALL p() of one parameter', [...proc('a'), 'CALL p()'], 26, 3);
add('26 CALL p(1) of none', [...proc(''), 'CALL p(1)'], 26, 3);
add('26 forward FN', ['PRINT FN f(1)', 'DEF FN f(a, b) = a'], 26, 2);
add('26 backward FN', ['DEF FN f() = 1', 'PRINT FN f(2)'], 26, 2);
add('26 plain label first', ['lab: PRINT 1', 'CALL lab(1, 2)'], 26, 2);
add('26 plain label later', ['CALL lab(1, 2)', 'lab: PRINT 1'], 26, 2);
add('26 CALL lab()', ['lab: PRINT 1', 'CALL lab()'], 26, 2);
for (const n of [9, 16, 17]) {
  add(`26 forward, ${n} arguments`, [`CALL p(${list(n)})`, ...proc('a')], 26, 1);
  add(`26 backward, ${n} arguments`, [...proc('a'), `CALL p(${list(n)})`], 26, 3);
  add(`26 FN, ${n} arguments`, [`PRINT FN f(${list(n)})`, 'DEF FN f(a) = a'], 26, 1);
}
add('57 before 26, PROC', ['CALL p(1)', ...proc('a'), ...proc('a, b')], 57, 4);
add('57 before 26, DEF FN', ['DEF FN f(a) = a', 'DEF FN f(a, b) = a'], 57, 2);

export default async function run(ctx) {
  const bad = [], k = kit(ctx);
  const sp = () => k.m.cpu.state.sp;
  const ok = () => { const r = k.exec(['PRINT 6 * 7']); return printed(r.text) === '42' && r.ce === 0; };
  if (!ok()) bad.push('the first program did not run');
  const sp0 = sp();
  for (const [name, lines, ce, line] of CASES) {
    const r = k.exec(lines);
    if (r.ce !== ce || !new RegExp(`SYNTAX ERROR ${ce}\\b.*LINE ${line}\\b`).test(r.text)) bad.push(`${name}: ce ${r.ce} "${r.text.slice(-60)}", want ${ce} line ${line}`);
    if (sp() !== sp0) bad.push(`${name}: SP ${sp().toString(16)}, was ${sp0.toString(16)}`);
    if (!ok()) bad.push(`${name}: the next program did not run`);
    if (bad.length > 8) break;
  }
  // immediate statements are checked against the stored record; a refused one changes nothing
  {
    k.exec(['CALL p(1, 2)', 'END', ...proc('a, b'), 'lab: PRINT "l"']);
    for (const [stmt, ce] of [[':CALL p(1)', 26], [':CALL p(1, 2, 3)', 26], [':CALL lab()', 26], [':CALL lab(1, 2)', 26], [':CALL p(1, 2)', 0]]) {
      k.out(stmt);
      if (k.ce() !== ce) bad.push(`immediate "${stmt}": ce ${k.ce()}, want ${ce}`);
    }
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${CASES.length} error programs (SP back, the next program runs) and the immediate checks` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125-errors');
