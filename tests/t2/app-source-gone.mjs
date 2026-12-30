// t2:app-source-gone (docs/parts/APP.md 3 item 1): the loading machine's added RAM holds zeroes (no source anywhere). A run-time error shows LINE n from
// the line map in the code banks and waits for a key: no hang, and the same message as an ordinary RUN. The second program's error is in its second code bank.
import { appEnv, exportProg, ordinary, loadOne } from '../lib/app.mjs';

const fill = (n) => Array.from({ length: n }, () => 'f = f + 1');
export default async function run(ctx) {
  const env = appEnv(ctx), bad = [], notes = [];
  for (const [label, lines] of [['small', ['a = 1', 'b = 0', 'PRINT "go"', 'PRINT a / b']],
    ['second bank', ['f = 0', 'GOTO a1', ...fill(1800), 'a1:', ...fill(1800), 'PRINT f', 'PRINT 1 / (f - 1800)']],
    ['in a PROC', ['CALL p(0)', 'END', 'PROC p(n):', 'PRINT 1 / n', 'ENDP']]]) {
    const want = ordinary(ctx, lines), r = exportProg(ctx, env, lines);
    const k = loadOne(ctx, env, r.file, { junk: 0 });
    const got = k.seen();
    if (!/ERROR \d+ LINE \d+/.test(got.rows)) bad.push(`${label}: "${got.rows}"`);
    if (got.rows !== want.rows) bad.push(`${label}: app "${got.rows}" ordinary "${want.rows}"`);
    notes.push(`${label}: ${got.rows.match(/RUNTIME ERROR.*|ERROR.*/)?.[0]} (${r.banks.length} bank(s))`);
    ctx.release(k.m);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.join('; ') : notes.join('; ') };
}
