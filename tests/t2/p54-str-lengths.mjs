// P5.4 t2:p54-str-lengths (docs/parts/P5.4.md 1.4, 1.5, 8; review L4, M2): strings of 0, 254 and 255 characters through assignment, joins, LEN, CODE, UPPER$, LOWER$, LEFT$, RIGHT$, MID$ (starts 255, 256, 30000),
// comparison, PRINT of 255 and INPUT of 255 with a 256th key dropped. VAL of 250 digits ends in a defined error (67, risk 3). A join into the fourth temporary leaves $E800-$E8FF alone (review M2).
import { pathToFileURL } from 'node:url';
import { peek } from '../../tools/machine.mjs';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const fill = (v, n, ch = 'x') => [`${v}$ = ""`, `FOR i = 1 TO ${n}`, `${v}$ = ${v}$ + "${ch}"`, 'NEXT i'];

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx);
  const go = (id, lines, want = {}) => {
    let m = null;
    const r = runCase(env, { set: 'p54', id, lines, keys: want.keys ?? [], maxi: 900_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (x) => { m = x; } }).t3r;
    const rows = r.rows.map((x) => x.trim()).filter(Boolean), { ce = 0, ve = 0, out } = want;
    if (r.ce !== ce || r.ve !== ve) bad.push(`${id}: ce ${r.ce} ve ${r.ve}, want ${ce} ${ve}`);
    else if (out && rows.join('/') !== out.join('/')) bad.push(`${id}: ${JSON.stringify(rows)}, want ${JSON.stringify(out)}`);
    return { r, m, rows };
  };
  go('lengths', [...fill('a', 254), 'b$ = a$ + "y"', 'c$ = b$ + "z"', 'e$ = ""', 'f$ = "q"', 'f$ = ""',
    'PRINT LEN(a$); " "; LEN(b$); " "; LEN(c$); " "; LEN(e$); " "; LEN(f$)', 'u = c$ = b$', 'v = a$ < b$', 'w = b$ > a$', 'x = e$ = f$', 'y = e$ = ""', 'PRINT u; v; w; x; y', 'PRINT CODE(b$); " "; CODE(RIGHT$(b$, 1)); " "; CODE(e$)',
    'PRINT LEN(UPPER$(b$)); " "; CODE(UPPER$(b$)); " "; CODE(LOWER$("ABC")); " "; LEN(LEFT$(b$, 300));', 'PRINT " "; LEN(RIGHT$(b$, 255)); " "; LEN(RIGHT$(b$, 254))',
    'PRINT LEN(MID$(b$, 255, 5)); " "; CODE(MID$(b$, 255, 5)); " "; LEN(MID$(b$, 256, 5)); " "; LEN(MID$(b$, 30000, 5));', 'PRINT " "; LEN(MID$(b$, 2, 300)); " "; LEN(MID$(b$, 0, 300))'],
  { out: ['254 255 255 0 0', '11111', '120 121 0', '255 88 97 255 255 254'.replace(/ 255 254$/, '') + ' 255 254', '1 121 0 0 254 255'] });
  const p = go('print 255', [...fill('a', 254), 'b$ = a$ + "y"', 'PRINT b$', 'PRINT "end"']);
  if (p.rows.length < 9 || p.rows[p.rows.length - 1] !== 'end' || !p.rows.some((r) => r.endsWith('y'))) bad.push(`print 255: ${JSON.stringify(p.rows.slice(-3))}`);
  go('empty', ['a$ = "x"', 'a$ = ""', 'b$ = ""', 'c$ = "k"', 'u = a$ = b$', 'v = a$ = ""', 'PRINT LEN(a$); LEN(b$); LEN(c$); u; v', 'a$ = "abc"', 'PRINT LEN(a$); a$'], { out: ['00111', '3abc'] });
  go('val 250', ['a$ = "1"', 'FOR i = 1 TO 250', 'a$ = a$ + "0"', 'NEXT i', 'PRINT VAL(a$)'], { ve: 67 });
    { const q = go('input 255', ['INPUT b$', 'PRINT LEN(b$); " "; CODE(RIGHT$(b$, 1))'], { keys: [...Array(256).fill(120), 13] }); if (q.rows[q.rows.length - 1] !== '255 120') bad.push(`input 255: ${q.rows.slice(-1)}`); }
  // the fourth temporary: "a" + x$ (254) = temporary 1; LEFT$(y$, 254) temporary 0; "b" temporary 2; the join is temporary 3 and holds 255
  let m = null, before = null;
  const lines = [...fill('x', 253), 'y$ = x$ + "p"', 'IF "a" + x$ + "b" = LEFT$(y$, 254) + "b" THEN', 'PRINT "same"', 'ELSE', 'PRINT "diff"', 'ENDIF', 'IF LEFT$("a" + x$, 254) + "b" = "a" + x$ + "b" THEN', 'PRINT "same"', 'ELSE', 'PRINT "diff"', 'ENDIF'];
  const r = runCase(env, { set: 'p54', id: 'fourth', lines, keys: [], maxi: 900_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (x) => { m = x; } }).t3r;
  const rows = r.rows.map((x) => x.trim()).filter(Boolean);
  if (r.ve !== 0 || rows.join('/') !== 'diff/same') bad.push(`fourth temporary: ${JSON.stringify(rows)} ve ${r.ve}`);
  // review M2: the join's 255 bytes end at $E7FF; the attribute copy at $E800-$E8FF must equal that of the same program with short strings
  {
    const short = runCase(env, { set: 'p54', id: 'fourth-short', lines: [...fill('x', 3), 'y$ = x$ + "p"', 'IF "a" + x$ + "b" = LEFT$(y$, 4) + "b" THEN', 'PRINT "same"', 'ELSE', 'PRINT "diff"', 'ENDIF', 'IF LEFT$("a" + x$, 4) + "b" = "a" + x$ + "b" THEN', 'PRINT "same"', 'ELSE', 'PRINT "diff"', 'ENDIF'], keys: [], maxi: 900_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (x) => { before = x; } }).t3r;
    void short;
    const a = Buffer.from(peek(m, 0xE800, 256)), b = Buffer.from(peek(before, 0xE800, 256));
    if (!a.equals(b)) bad.push(`fourth temporary: $E800-$E8FF differ from the short-string run (first at +${a.findIndex((v, i) => v !== b[i])})`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'lengths 0/254/255 through assign, join, LEN, CODE, case, slices, compare, PRINT, INPUT; VAL of 250 digits is error 67; the fourth temporary holds 255' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p54-str-lengths');
