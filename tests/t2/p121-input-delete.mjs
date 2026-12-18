// P12.1 / OD21-f t2:p121-input-delete (docs/parts/P12.1.md): DELETE (key 8) in INPUT removes the last typed character: numeric and string INPUT, several deletes, DELETE with nothing typed (no effect), typing on after a delete, the screen shows the erased text, and INPUT into an array element.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';

const K = (s) => [...s].map((c) => (c === '<' ? 8 : c.charCodeAt(0))).concat(13);   // '<' is DELETE (key 8)
const RUN = [
  [['INPUT a', 'PRINT a'], '46|46', K('45<6')],
  [['INPUT a', 'PRINT a'], '5|5', K('4<5')],
  [['INPUT a', 'PRINT a'], '5|5', K('4<<<5')],
  [['INPUT a', 'PRINT a'], '4|4', K('<4')],
  [['INPUT a', 'PRINT a + 1'], '1', K('12<<')],
  [['INPUT a', 'PRINT a'], '-5|-5', K('-4<5')],
  [['INPUT a', 'PRINT a'], '1.25|1.25', K('1.2<25')],
  [['INPUT a', 'PRINT a'], '3|3', K('-<3')],
  [['INPUT a$', 'PRINT a$'], 'ac|ac', K('ab<c')],
  [['INPUT a$', 'PRINT LEN(a$)'], 'he|2', K('hello<<<')],
  [['INPUT a$', 'PRINT LEN(a$)'], '0', K('x<')],
  [['INPUT a$', 'PRINT a$'], 'z|z', K('<z')],
  [['INPUT a$', 'PRINT a$ + "!"'], 'abd|abd!', K('abc<d')],
  [['DIM a(3)', 'INPUT a(1)', 'PRINT a(1)'], '78|78', K('7<78')],
  [['INPUT "N? "; a', 'PRINT a'], null, K('3<4')],
];
const ERR = [];
const norm = (r) => (r.t3r.rows ?? []).map((x) => String(x).trim()).filter(Boolean).join('|');

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], one = (lines, keys = []) => runCase(env, { set: 'p121', id: 'x', lines, keys, maxi: 400_000_000, packages: [], tags: [] }, 'run');
  for (const [lines, want, keys] of RUN) {
    const r = one(lines, keys);
    if (r.t3c.ce !== 0 || r.t3r.ce !== 0 || r.t3r.ve !== 0) bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} ve ${r.t3r.ve}`);
    else if (want !== null && norm(r) !== want) bad.push(`${JSON.stringify(lines).slice(0, 70)}: shows "${norm(r)}", wanted "${want}"`);
  }
  for (const [lines, ce, line] of ERR) {
    const r = one(lines);
    if (r.t3c.ce !== ce || r.t3c.line !== line || r.t3c.stop !== 'message') bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} line ${r.t3c.line}, wanted ${ce} at ${line}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${RUN.length} programs run to the expected screen, ${ERR.length} programs stop at the expected compile error and line` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-input-delete');
