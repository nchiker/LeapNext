// P12.5b t2:p125b-concat (docs/parts/P12.5b.md 3, 9): a temporary on the left of + is appended to in place (no new temporary, no copy), a variable on the left is copied and stays unchanged, the 255 cap. Expected
// output worked out by hand. Control: a comparison with four temporaries in flight and a join on a temporary, which needed a fifth (error 2) before.
// String expressions take no parentheses, so nesting is through function arguments.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx);
  const go = (id, lines, want) => {
    const r = runCase(env, { set: 'p125b', id, lines, keys: [], maxi: 900_000_000, packages: [], tags: [] }, 'run').t3r;
    const rows = r.rows.map((x) => x.trim()).filter(Boolean);
    if (r.ce !== 0 || r.ve !== 0 || rows.join('/') !== want.join('/')) bad.push(`${id}: ce ${r.ce} ve ${r.ve} ${JSON.stringify(rows)}, want ${JSON.stringify(want)}`);
  };
  const AB = ['a$ = "ab"', 'b$ = "cd"'];
  go('chain, variables kept', [...AB, 'PRINT a$ + b$ + a$ + b$ + a$', 'PRINT a$; " "; b$'], ['abcdabcdab', 'ab cd']);
  go('a temporary on the left', [...AB, 'PRINT STR$(12) + b$ + a$', 'PRINT CHR$(65) + CHR$(66) + CHR$(67)'], ['12cdab', 'ABC']);
  go('nested', [...AB, 'PRINT LEFT$(a$ + b$, 4) + RIGHT$(b$ + a$, 4)', 'PRINT a$ + MID$(b$ + LEFT$(a$ + b$, 4), 1, 6)', 'a$ = a$ + a$', 'PRINT a$'], ['abcdcdab', 'abcdabcd', 'abab']);
  go('control: four live and a join', ['a$ = "abcdefgh"', 'IF a$ + a$ = LEFT$(a$, 1) + LEFT$(MID$(a$, 1, 3) + "x", 2) THEN', 'PRINT "y"', 'ELSE', 'PRINT "n"', 'ENDIF'], ['n']);
  go('empty', ['PRINT LEN("" + ""); " "; STR$(1) + ""; " "; "" + STR$(2)'], ['0 1 2']);
  go('the cap', ['a$ = ""', 'FOR i = 1 TO 200', 'a$ = a$ + "x"', 'NEXT i', 'b$ = ""', 'FOR i = 1 TO 100', 'b$ = b$ + "y"', 'NEXT i', 'c$ = a$ + b$',
    'PRINT LEN(c$); " "; RIGHT$(c$, 2); " "; LEFT$(c$, 1); " "; LEN(a$); " "; LEN(b$)', 'PRINT LEN(LEFT$(a$ + b$, 255) + a$); " "; LEN(c$ + a$); " "; LEN(LEFT$(a$, 200) + b$ + a$)'],
    ['255 yy x 200 100', '255 255 255']);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'joins in place: variables kept, nested joins, four temporaries and a join, the 255 cap' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125b-concat');
