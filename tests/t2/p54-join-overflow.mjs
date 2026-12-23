// P5.4 t2:p54-join-overflow (docs/parts/P5.4.md 1.4, 8): joins past 255 give the first 255 and leave the neighbours alone; four temporaries are live at once, a fifth is error 2 (STACK), as before.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx);
  const go = (id, lines, want) => {
    const r = runCase(env, { set: 'p54', id, lines, keys: [], maxi: 900_000_000, packages: [], tags: [] }, 'run').t3r;
    const rows = r.rows.map((x) => x.trim()).filter(Boolean);
    if (r.ce !== 0 || r.ve !== (want.ve ?? 0)) bad.push(`${id}: ce ${r.ce} ve ${r.ve}, want ${want.ve ?? 0}`);
    else if (want.out && rows.join('/') !== want.out.join('/')) bad.push(`${id}: ${JSON.stringify(rows)}, want ${JSON.stringify(want.out)}`);
  };
  go('past 255', ['a$ = ""', 'FOR i = 1 TO 250', 'a$ = a$ + "x"', 'NEXT i', 'n$ = "left"', 'b$ = "yyyyyyyyyy"', 'm$ = "right"', 'c$ = a$ + b$', 'd$ = c$ + c$', 'e$ = "z" + c$',
    'PRINT LEN(c$); " "; RIGHT$(c$, 5); " "; LEN(d$); " "; LEN(e$); " "; LEFT$(e$, 2)', 'PRINT n$; " "; m$; " "; LEN(a$); " "; LEN(b$)'], { out: ['255 yyyyy 255 255 zx', 'left right 250 10'] });
  go('four live', ['a$ = "abcdefgh"', 'IF a$ + a$ = LEFT$(a$, 1) + LEFT$(MID$(a$, 1, 3), 2) THEN', 'PRINT "y"', 'ELSE', 'PRINT "n"', 'ENDIF'], { out: ['n'] });
  // P12.5b: a join on a temporary takes no new one, so the fifth is the copy of a$
  go('a fifth', ['a$ = "abcdefgh"', 'IF a$ + a$ = LEFT$(a$, 1) + LEFT$(MID$(a$, 1, 3) + LEFT$(a$ + "x", 9), 2) THEN', 'PRINT "y"', 'ENDIF'], { ve: 2 });
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'joins cut at 255 with the neighbours intact; four temporaries live, a fifth is error 2' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p54-join-overflow');
