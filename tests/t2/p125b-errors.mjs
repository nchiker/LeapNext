// P12.5b t2:p125b-errors (docs/parts/P12.5b.md 1, 9.1; strings, part 7): a type that differs is error 26 (forward and backward, the plain label); the string shapes a number argument still refuses (error 3); the head
// errors with string names; every error exit with 1 and with 8 names or arguments already read (SP back, the next program runs).
import { pathToFileURL } from 'node:url';
import { kit } from '../lib/p123.mjs';
import { standalone } from '../lib/standalone.mjs';

const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');
const N = (n) => Array.from({ length: n }, (_, i) => `p${i}$`).join(', ');
const A = (n) => Array.from({ length: n }, () => 'a$').join(', ');
const proc = (head) => [`PROC p(${head}):`, 'ENDP'];
const CASES = [];
const add = (name, lines, ce, line) => CASES.push([name, lines, ce, line]);
add('26 forward', ['CALL p(a$)', ...proc('a')], 26, 2);
add('26 forward, the other way', ['CALL p(1)', ...proc('a$')], 26, 2);
add('26 backward', [...proc('a, b$'), 'CALL p("x", 1)'], 26, 3);
add('26 two calls differ', ['CALL p(a$)', 'CALL p(1)', ...proc('a$')], 26, 2);
add('26 eighth differs', [...proc(N(8)), `CALL p(${A(7)}, 1)`], 26, 3);
add('26 first differs', [...proc(N(8)), `CALL p(1, ${A(7)})`], 26, 3);
add('26 plain label', ['CALL lab("x")', 'lab: PRINT 1'], 26, 2);
add('26 DEF FN', ['DEF FN f(a$) = 1', 'PRINT FN f(2)'], 26, 2);
add('26 DEF FN forward', ['PRINT FN f("x")', 'DEF FN f(a) = 1'], 26, 2);
for (const n of [0, 7]) {
  const before = n ? `${A(n)}, ` : '', head = n ? `${N(n)}, ` : '';
  for (const [what, arg] of [['NOT a$', 'NOT a$'], ['(a$)', '(a$)'], ['CHR$(b$)', 'CHR$(b$)'], ['a$ * 2', 'a$ * 2'], ['a$ then junk', 'a$ b']]) {
    add(`CALL ${what} after ${n}`, [`CALL p(${before}${arg})`, ...proc(`${head}z`)], 3, 1);
    add(`FN ${what} after ${n}`, [`PRINT FN f(${before}${arg})`], 3, 1);
  }
  add(`w$(b$) after ${n}`, ['DIM w$(3, 8)', `CALL p(${before}w$(b$))`, ...proc(`${head}z$`)], 3, 2);
  add(`PROC 19 after ${n + 1}`, proc(`${head}q$, 1`), 19, 1);
  add(`PROC 20 after ${n + 1}`, proc(`${head}q$ r`), 20, 1);
  add(`PROC 27 twice after ${n + 1}`, proc(`${head}q$, q$`), 27, 1);
  add(`PROC 27 parameter and local after ${n + 1}`, proc(`${head}q$; q$`), 27, 1);
}
add('ninth name', proc(`${N(8)}, q$`), 27, 1);
add('ninth local', proc(`; ${N(8)}, q$`), 27, 1);
add('DEF FN twice', ['DEF FN f(a$, a$) = 1'], 27, 1);
// arrays (part 8)
add('26 an array for a number', ['DIM s(2)', 'CALL p(s())', ...proc('a')], 26, 3);
add('26 a number for an array', ['CALL p(1)', ...proc('a()')], 26, 2);
add('26 a number array for a string array', ['DIM s(2)', 'CALL p(s())', ...proc('w$()')], 26, 3);
add('26 a string for a string array', ['CALL p(a$)', ...proc('w$()')], 26, 2);
add('38 DIM of a parameter', ['PROC p(a()):', 'DIM a(3)', 'ENDP'], 38, 2);
add('38 DIM of a string parameter array', ['PROC p(w$()):', 'DIM w$(3)', 'ENDP'], 38, 2);
add('38 DIM of a parameter that has a DIM', ['DIM a(3)', 'PROC p(a()):', 'DIM a(3)', 'ENDP'], 38, 3);
add('38 DIM, then a head with other dimensions', ['DIM a(2, 2)', ...proc('a()')], 38, 2);
add('38 a head, then a DIM with other dimensions', [...proc('a()'), 'DIM a(2, 2)'], 38, 3);
add('38 two heads differ', [...proc('a()'), 'PROC q(a(,)):', 'ENDP'], 38, 3);
// night fix A: a second DIM of one dimension count is allowed (t2:fix-redim); another count is still 38
add('38 two DIMs of a head name, other dimensions', [...proc('a()'), 'DIM a(3)', 'DIM a(3, 3)'], 38, 4);
add('38 a string head, then a DIM of a numeric name with other dimensions', [...proc('w$()'), 'DIM w$(3)', 'DIM b(3)', 'DIM b(3, 3)'], 38, 5);
add('41 fewer commas', ['DIM s(2, 2)', 'CALL p(s())', ...proc('a()')], 41, 2);
add('41 more commas', ['DIM s(2)', 'CALL p(s(,))', ...proc('a(,)')], 41, 2);
add('41 a string array', ['DIM w$(2)', 'CALL p(w$(,))'], 41, 2);
add('42 never named', ['CALL p(s())', ...proc('a()')], 42, 1);
add('42 a string array never named', ['CALL p(s$())'], 42, 1);
for (const n of [0, 7]) {
  const head = n ? `${N(n)}, ` : '', before = n ? `${A(n)}, ` : '';
  add(`68 head pi() after ${n}`, proc(`${head}pi()`), 68, 1);
  add(`68 head inkey$() after ${n}`, proc(`${head}inkey$()`), 68, 1);
  add(`20 a(1) after ${n}`, proc(`${head}q(1)`), 20, 1);
  add(`20 w$(,) after ${n}`, proc(`${head}w$(,)`), 20, 1);
  add(`20 five dimensions after ${n}`, proc(`${head}q(,,,,)`), 20, 1);
  add(`42 after ${n}`, [`CALL p(${before}q())`], 42, 1);
}
add('53 a bad mark in DEF FN', ['DEF FN f(q(1)) = 1'], 53, 1);
add('40 a plain a$ after a head with a$()', [...proc('a$()'), 'a$ = "x"', 'PRINT a$'], 40, 4);
// local arrays (part 9)
add('38 a local, then a second DIM of other dimensions', ['PROC p(; t()):', 'DIM t(2, 2)', 'ENDP'], 38, 2);
add('38 a parameter and a local of the other shape', ['PROC p(t(); u(,)):', 'ENDP', 'PROC q(; t(,)):', 'ENDP'], 38, 3);
add('27 a local array twice', proc('; t(), t()'), 27, 1);
add('20 a local string array with two dimensions', proc('; w$(,)'), 20, 1);
// string functions (part 10)
add('3 a string function where a number goes', ['PRINT 1 + FN f$(1)', 'DEF FN f$(a) = "x"'], 3, 1);
add('3 a string function alone in a condition', ['IF FN f$(1) THEN PRINT 1', 'DEF FN f$(a) = "x"'], 3, 1);
add('3 a number function in a string place', ['a$ = FN f(1)', 'DEF FN f(a) = 1'], 3, 1);
add('3 a number body for a string function', ['DEF FN f$(a) = 1'], 3, 1);
add('26 a string FN, the wrong type', ['PRINT FN f$(1)', 'DEF FN f$(a$) = a$'], 26, 2);
add('57 a string function defined twice', ['DEF FN f$(a) = "x"', 'DEF FN f$(a) = "y"'], 57, 2);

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
  // a number and a string of one name are two names; a failed compile leaves no mark for the next
  {
    const r = k.exec(['a = 5 : a$ = "s"', 'CALL p(a, a$)', 'END', 'PROC p(a, a$):', 'PRINT a; a$', 'ENDP']);
    if (printed(r.text) !== '5s') bad.push(`a and a$ as parameters: "${r.text}" ce ${r.ce}`);
    k.exec(['CALL p(a$ b)']);
    const r2 = k.exec(['a$ = "q"', 'IF a$ = "q" THEN PRINT "y"']);
    if (printed(r2.text) !== 'y') bad.push(`after a failed argument: "${r2.text}" ce ${r2.ce}`);
  }
  // arrays: a DIM of a name a head made takes it (also a second head); a DIM inside another PROC of an outer parameter's name is allowed
  {
    const r = k.exec(['DIM s(3)', 'CALL p(s())', 'PRINT DIMN(s)', 'END', 'PROC p(a()):', 'ENDP', 'PROC q(a()):', 'ENDP', 'DIM a(4)']);
    if (r.ce !== 0 || printed(r.text) !== '3') bad.push(`DIM after the heads: ce ${r.ce} ve ${r.ve} "${r.text}"`);
    const r2 = k.exec(['PROC p(a()):', 'PRINT DIMN(a)', 'ENDP', 'DIM a(4)', 'CALL p(a())', 'PRINT DIMN(a)']);
    if (printed(r2.text) !== '4|4') bad.push(`a head, then its DIM: "${r2.text}" ce ${r2.ce} ve ${r2.ve}`);
  }
  // immediate statements are checked against the stored record's types
  {
    k.exec(['CALL p("a", 2)', 'END', ...proc('a$, b')]);
    for (const [stmt, ce] of [[':CALL p(1, 2)', 26], [':CALL p("a", "b")', 26], [':CALL p("z" + "w", 3)', 0]]) {
      k.out(stmt);
      if (k.ce() !== ce) bad.push(`immediate "${stmt}": ce ${k.ce()}, want ${ce}`);
    }
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${CASES.length} error programs (SP back, the next program runs), number and string names, the immediate checks` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125b-errors');
