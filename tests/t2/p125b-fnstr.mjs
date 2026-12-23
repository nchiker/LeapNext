// P12.5b t2:p125b-fnstr (docs/parts/P12.5b.md 1, 5, 9.1): DEF FN name$ returns a string: in every string place, nested, as an argument, a comparison; f and f$ are two functions; a forward call; 200 calls
// without a leak; names of 30 characters. Expected output worked out by hand.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx);
  const go = (id, lines, want, ve = 0) => {
    const r = runCase(env, { set: 'p125b', id, lines, keys: [], maxi: 3_000_000_000, packages: [], tags: [] }, 'run').t3r;
    const rows = r.rows.map((x) => x.trim()).filter(Boolean);
    if (r.ce !== 0 || r.ve !== ve || (want && rows.join('/') !== want.join('/'))) bad.push(`${id}: ce ${r.ce} ve ${r.ve} ${JSON.stringify(rows)}, want ve ${ve} ${JSON.stringify(want)}`);
  };
  const F = ['DEF FN f$(s$) = s$'];
  go('identity and places', ['a$ = "ab" : b$ = "cd"', 'PRINT FN f$(a$)', 'c$ = FN f$(a$) + FN f$(b$)', 'PRINT c$; LEN(FN f$(c$))', 'PRINT FN f$(a$) = "ab"; FN f$(a$) <> "ab"', 'IF FN f$(b$) = "cd" THEN PRINT "yes"', 'PRINT a$; b$', ...F], ['ab', 'abcd4', '10', 'yes', 'abcd']);
  go('forward and defined first', ['DEF FN g$(x$, n) = x$ + STR$(n)', 'PRINT FN g$("v", 3); FN h$(2)', 'DEF FN h$(k) = CHR$(64 + k)'], ['v3B']);
  go('nested and as an argument', ['a$ = "n"', 'PRINT FN f$(FN f$(a$) + "m")', 'CALL p(FN f$(a$), LEFT$(FN f$("xyz"), 2))', 'END', 'PROC p(x$, y$):', 'PRINT x$; y$', 'ENDP', ...F], ['nm', 'nxy']);
  go('f and f$ are two', ['PRINT FN f(2); FN f$(2)', 'DEF FN f(a) = a * 3', 'DEF FN f$(a) = "s" + STR$(a)'], ['6s2']);
  go('the parameter is the caller\'s name', ['s$ = "keep" : n$ = FN f$("in")', 'PRINT s$; " "; n$', ...F], ['keep in']);
  go('an array parameter', ['DIM w$(2, 5)', 'w$(1) = "hi"', 'PRINT FN j$(w$())', 'DEF FN j$(a$()) = a$(1) + "!"'], ['hi!']);
  go('wide function', [...Array.from({ length: 260 }, (_, i) => `q${i}$ = "v"`), 'PRINT FN f$(q259$ + "w")', 'DEF FN f$(q258$) = q258$'], ['vw']);
  go('200 calls, no leak', ['a$ = ""', 'FOR i = 1 TO 40', 'a$ = a$ + "x"', 'NEXT i', 'CALL round()', 'f = FREE()', 'CALL round()', 'CALL round()', 'PRINT f - FREE(); " "; LEN(a$)', 'END', 'PROC round(; j, r$):', 'FOR j = 1 TO 200', 'r$ = FN f$(a$)', 'NEXT j', 'ENDP', ...F], ['0 40']);
  go('a name of 30 characters', [`PRINT FN ${'q'.repeat(30)}$(1)`, `DEF FN ${'q'.repeat(30)}$(a) = "long"`], ['long']);
  go('a dollar string with no parameters', ['PRINT FN n$()', 'DEF FN n$() = "z" + "z"'], ['zz']);
  // 31 characters and the '$' are 32: compile error 61
  {
    const r = runCase(env, { set: 'p125b', id: '31', lines: [`DEF FN ${'q'.repeat(31)}$(a) = "x"`], keys: [], maxi: 3_000_000_000, packages: [], tags: [] }, 'run').t3r;
    if (r.ce !== 61) bad.push(`31 characters: ce ${r.ce}, want 61`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'string functions: identity, forward, nested, as arguments, f and f$, array parameter, wide, no leak, 30 characters' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125b-fnstr');
