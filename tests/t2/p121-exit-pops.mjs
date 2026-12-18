// P12.1 t2:p121-exit-pops (docs/parts/P12.1.md design point 3): a named EXIT that crosses FOR loops emits one OP_FOR_POP for each narrow loop and two for a wide one (id h > 0), so the run-time control stack does not grow: 10,000 exits across a narrow FOR, a wide FOR and both nested end with the right count and no run-time error (a leaked frame per exit would overflow the control stack long before).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';


import { fill } from '../lib/p62b.mjs';

const PRE = ['i = 0', 'k = 0', 'n = 0', ...fill(260)];   // i and k are narrow ids; v259 is a wide id (h 1)
const body = (inner, close) => [...PRE, 'FOR k = 1 TO 10000', 'REPEAT a', ...inner, 'n = n + 1', 'EXIT a', ...close, 'END REPEAT a', 'NEXT k', 'PRINT n'];
const RUN = [
  [body(['FOR i = 1 TO 5'], ['NEXT i']), '10000'],
  [body(['FOR v259 = 1 TO 5'], ['NEXT v259']), '10000'],
  [body(['FOR i = 1 TO 5', 'FOR v259 = 1 TO 5'], ['NEXT v259', 'NEXT i']), '10000'],
  [body(['FOR v259 = 1 TO 5', 'FOR i = 1 TO 5'], ['NEXT i', 'NEXT v259']), '10000'],
  [body(['REPEAT b', 'FOR v259 = 1 TO 5'], ['NEXT v259', 'END REPEAT b']), '10000'],
];
const ERR = [];

const norm = (r) => (r.t3r.rows ?? []).map((x) => String(x).trim()).filter(Boolean).join('|');

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], one = (lines) => runCase(env, { set: 'p121', id: 'x', lines, keys: [], maxi: 400_000_000, packages: [], tags: [] }, 'run');
  for (const [lines, want] of RUN) {
    const r = one(lines);
    if (r.t3c.ce !== 0 || r.t3r.ce !== 0 || r.t3r.ve !== 0) bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} ve ${r.t3r.ve}`);
    else if (want !== null && norm(r) !== want) bad.push(`${JSON.stringify(lines).slice(0, 70)}: shows "${norm(r)}", wanted "${want}"`);
  }
  for (const [lines, ce, line] of ERR) {
    const r = one(lines);
    if (r.t3c.ce !== ce || r.t3c.line !== line || r.t3c.stop !== 'message') bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} line ${r.t3c.line}, wanted ${ce} at ${line}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${RUN.length} programs run to the expected screen, ${ERR.length} compile-error programs (none expected here: the cases are run-time loops)` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-exit-pops');
