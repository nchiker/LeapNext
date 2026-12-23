// P12.5b t2:p125b-strings (docs/parts/P12.5b.md 1, 3, 9.1): string parameters and locals of PROC and DEF FN: by value, the caller's string is safe; swap; recursion 800 and 3,000 deep (spilled); the argument forms
// as the third and fourth argument and the temporaries' limit; 0 and 255 characters; no leak (FREE unchanged by a second identical round). Expected output worked out by hand.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { kit } from '../lib/p123.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx);
  const go = (id, lines, want, ve = 0) => {
    const r = runCase(env, { set: 'p125b', id, lines, keys: [], maxi: 3_000_000_000, packages: [], tags: [] }, 'run').t3r;
    const rows = r.rows.map((x) => x.trim()).filter(Boolean);
    if (r.ce !== 0 || r.ve !== ve || (want && rows.join('/') !== want.join('/'))) bad.push(`${id}: ce ${r.ce} ve ${r.ve} ${JSON.stringify(rows)}, want ve ${ve} ${JSON.stringify(want)}`);
  };
  const long = (v, n) => [`${v}$ = ""`, `FOR i = 1 TO ${n}`, `${v}$ = ${v}$ + "x"`, 'NEXT i'];
  go('by value', ['a$ = "abc" : b$ = "de"', 'CALL p(a$, b$)', 'PRINT a$; b$', 'END', 'PROC p(a$, b$):', 'a$ = a$ + "!"', 'PRINT a$; b$', 'ENDP'], ['abc!de', 'abcde']);
  go('swap', ['a$ = "abc" : b$ = "de"', 'CALL sw(b$, a$)', 'PRINT a$; b$', 'END', 'PROC sw(a$, b$):', 'PRINT a$; b$', 'ENDP'], ['deabc', 'abcde']);
  go('a local starts empty', ['t$ = "out"', 'CALL p()', 'PRINT t$', 'END', 'PROC p(; t$):', 'PRINT "["; t$; "]"', 't$ = "in"', 'ENDP'], ['[]', 'out']);
  for (const n of [800, 3000]) go(`recursion ${n}`, ['s = 0 : a$ = "keep"', `CALL r(${n})`, 'PRINT s; " "; a$', 'END', 'PROC r(n; a$):', 'a$ = "xy"', 'IF n > 1 THEN', 'CALL r(n - 1)', 'ENDIF', 's = s + LEN(a$)', 'ENDP'], [`${2 * n} keep`]);
  const vars = ['x$ = "1" : y$ = "2" : z$ = "3" : d$ = "D" : e$ = "E" : f$ = "F" : n = 5'];
  const P3 = ['PROC p(a$, b$, c$):', 'PRINT a$; b$; c$', 'ENDP'], P4 = ['PROC p(a$, b$, c$, g$):', 'PRINT a$; b$; c$; g$', 'ENDP'];
  for (const [arg, val, fourth] of [['d$', 'D', true], ['d$ + e$', 'DE', true], ['"x" + d$', 'xD', true], ['d$ + e$ + f$', 'DEF', true], ['d$ + "x"', 'Dx', false], ['"(" + STR$(n) + ")"', '(5)', false]]) {
    go(`third ${arg}`, [...vars, `CALL p(x$, y$, ${arg})`, 'END', ...P3], [`12${val}`]);
    go(`fourth ${arg}`, [...vars, `CALL p(x$, y$, z$, ${arg})`, 'END', ...P4], fourth ? [`123${val}`] : null, fourth ? 0 : 2);
  }
  go('five plain variables', [...vars, 'CALL p(x$, y$, z$, d$, e$)', 'END', 'PROC p(a$, b$, c$, g$, h$):', 'ENDP'], null, 2);
  go('function names are not arrays', ['CALL p(PI(), FREE(), INKEY$())', 'END', 'PROC p(a, b, c$):', 'PRINT a > 3; " "; b > 0; " "; LEN(c$)', 'ENDP'], ['1 1 0']);
  go('a relation is a number', ['a$ = "abc"', 'CALL p(1 < 2, a$ = "abc", a$)', 'END', 'PROC p(a, b, c$):', 'PRINT a; " "; b; " "; c$', 'ENDP'], ['1 1 abc']);
  go('nested builtin', ['a$ = "abcdef" : b$ = "xy"', 'CALL p(LEFT$(a$, LEN(b$)), CHR$(65))', 'END', 'PROC p(c$, d$):', 'PRINT c$; d$', 'ENDP'], ['abA']);
  go('DEF FN', ['a$ = "abc"', 'PRINT FN n(a$); " "; FN g("hello", 2); " "; a$', 'DEF FN n(a$) = LEN(a$) * 2', 'DEF FN g(a$, k) = LEN(a$) + k'], ['6 7 abc']);
  // string ids of 256 and up (the wide opcodes and a locator past the narrow ones): a parameter, a local, a recursion
  go('wide ids', [...Array.from({ length: 260 }, (_, i) => `q${i}$ = "v"`), 'q258$ = "wide" : q259$ = "keep"', 'CALL p("in", 2)', 'PRINT q258$; " "; q259$', 'END', 'PROC p(q258$, n; q259$):', 'PRINT q258$; "["; q259$; "]"', 'q259$ = q258$ + "!"', 'IF n > 1 THEN CALL p(q259$, n - 1)', 'PRINT q258$; q259$', 'ENDP'],
    ['in[]', 'in![]', 'in!in!!', 'inin!', 'wide keep']);
  go('0 and 255 characters', [...long('a', 255), 'e$ = ""', 'CALL p(a$, e$)', 'PRINT LEN(a$); " "; LEN(e$)', 'END', 'PROC p(x$, y$; t$):', 't$ = x$ + y$', 'PRINT LEN(x$); " "; LEN(y$); " "; LEN(t$)', 'ENDP'], ['255 0 255', '255 0']);
  go('no leak', [...long('a', 41), ...long('b', 82), 'CALL round()', 'f = FREE()', 'CALL round()', 'CALL round()', 'PRINT f - FREE(); " "; LEN(a$); " "; LEN(b$)', 'END', 'PROC round(; j):', 'FOR j = 1 TO 1000', 'CALL p(a$, b$)', 'NEXT j', 'ENDP', 'PROC p(x$, y$; t$):', 't$ = x$ + y$', 'ENDP'], ['0 41 82']);
  {
    const k = kit(ctx);
    k.prog(['p$ = "pr"', 'CALL q("seed")', 'PRINT p$', 'END', 'PROC q(a$):', 'INPUT a$', 'PRINT a$', 'INPUT "name "; a$', 'PRINT a$', 'ENDP']);
    k.go();
    for (const t of ['hi', 'bo']) k.key(...Buffer.from(t, 'latin1'), 13);
    const got = k.rows().join('|');
    if (k.ce() || k.ve() || !/hi.*bo.*pr/.test(got)) bad.push(`INPUT of a parameter: ce ${k.ce()} ve ${k.ve()} "${got}"`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'by value, swap, locals, recursion, argument forms and limit, DEF FN, 0 and 255 characters, no leak, INPUT' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125b-strings');
