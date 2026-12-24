// Night fixes F, t2:fix-bindcache: a program stopped inside a PROC whose local array has a stored array's name; the next typed statement binds the name to the store again and reads the stored elements (the descriptor cache kept the PROC's, P6.6b review L3).
import { pathToFileURL } from 'node:url';
import { session, int, str, lna } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [];
  const s = session(ctx, { files: { 'G.ARR': lna(2, [3], 5, [int(11), int(22), int(33)]), 'S.ARR': lna(3, [2], 8, [str('kept', 8), str('b', 8)]) }, memory: 'plus-512k' });
  const { F, run, out } = s;
  for (const l of ['LOAD "G" ARRAY a', 'LOAD "S" ARRAY w$']) if (F.cmd(l) !== 'LOADED') bad.push(`${l} failed`);
  F.setProgram(['DIM a(3)', 'DIM w$(2, 8)', 'CALL p()', 'END', 'PROC p(; a(), w$()):', 'DIM a(6)', 'DIM w$(4, 8)', 'a(1) = 99 : w$(1) = "proc"', 'PRINT a(1); " "; w$(1)', 'PRINT 1 / 0', 'ENDP']);
  const r = run();
  if (!r.join('|').includes('99 proc')) bad.push(`the program: ${JSON.stringify(r)}`);
  for (const [line, want] of [[':PRINT a(1); " "; w$(1)', '22 b'], [':PRINT a(0) + a(2)', '44']]) {
    const got = out(line);
    if (!got.includes(want)) bad.push(`${line}: ${JSON.stringify(got.slice(-3))}, want "${want}"`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'after a stop in a PROC, typed statements read the stored arrays, numeric and string' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:fix-bindcache');
