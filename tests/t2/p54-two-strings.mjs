// P5.4 t2:p54-two-strings (docs/parts/P5.4.md 1.3, 1.4, 7 risk 1, 8): heap variables in different data banks with a string array between them: compare, b$ = a$, INSTR, w$(i) = a$, a join of both, PRINT. A second string
// is shown in slot 3 only, so the first stays valid (R4). The locators name at least two logical banks.
import { pathToFileURL } from 'node:url';
import { peek, w16 } from '../../tools/machine.mjs';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const long = (v, n, ch) => [`${v}$ = ""`, `FOR i = 1 TO ${n}`, `${v}$ = ${v}$ + "${ch}"`, 'NEXT i'];

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  let m = null;
  // four 200-character strings fill the first page (256 B blocks); the array takes banks; e$ and f$ are on a later page, in a later bank
  const lines = [...long('a', 200, 'a'), 'b$ = a$ + "1"', 'c$ = a$ + "2"', 'd$ = a$ + "3"', 'DIM w$(120, 255)', ...long('e', 200, 'e'), 'f$ = e$ + "9"',
    'u = a$ < e$', 'v = f$ > b$', 'w = e$ = e$', 'PRINT u; v; w', 'g$ = e$', 'h$ = b$', 'PRINT LEN(g$); " "; LEN(h$); " "; RIGHT$(h$, 1)',
    'PRINT INSTR(f$, e$); " "; INSTR(b$, f$); " "; INSTR(e$ + a$, a$)', 'w$(0) = a$', 'w$(119) = f$', 'w$(7) = d$ + "-"', 'PRINT LEN(w$(0)); " "; RIGHT$(w$(119), 1); " "; RIGHT$(w$(7), 2)',
    'IF w$(0) = a$ AND w$(119) = f$ THEN', 'PRINT "same"', 'ENDIF', 'PRINT LEN(a$ + e$); " "; LEN(g$ + h$)'];
  const r = runCase(env, { set: 'p54', id: 'two', lines, keys: [], maxi: 900_000_000, packages: [], tags: [] }, 'run', { onRunMachine: (x) => { m = x; } }).t3r;
  const rows = r.rows.map((x) => x.trim()).filter(Boolean);
  const want = ['111', '200 201 1', '1 0 0', '200 9 3-', 'same', '255 255'];
  // (a$ + e$ and g$ + h$ are cut at 255)
  if (r.ce !== 0 || r.ve !== 0 || rows.join('/') !== want.join('/')) bad.push(`program: ce ${r.ce} ve ${r.ve} ${JSON.stringify(rows)}, want ${JSON.stringify(want)}`);
  const base = w16(m, S('RT_STRTAB_PTR')), banks = new Set();
  for (let i = 0; i < 8; i++) { const loc = peek(m, base + 3 * i, 3); if (loc[1] >> 5) banks.add(loc[2]); }
  if (banks.size < 2) bad.push(`the string blocks are in ${banks.size} logical bank(s), want at least 2`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : `blocks in ${banks.size} data banks with a string array between: compare, copy, INSTR, element store, join, PRINT` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p54-two-strings');
