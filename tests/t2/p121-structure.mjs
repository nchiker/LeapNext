// P12.1 t2:p121-structure (docs/parts/P12.1.md design point 5): a REPEAT inside an IF body must close inside it. The body list ends at ENDIF, ELSE or ELSEIF, so a REPEAT left open there is error 59 (and a block IF left open inside a REPEAT is error 9); a FOR opened inside an IF and closed after ENDIF is unchanged (no check); NEXT over a REPEAT frame is 56 (t2:p121-repeat).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';


const RUN = [
  [['IF 1 THEN', 'FOR i = 1 TO 2', 'ENDIF', 'PRINT i', 'NEXT i'], '1|2'],                                  // a FOR opened inside an IF, closed after it: unchanged
  [['IF 1 THEN', 'REPEAT a', 'EXIT a', 'END REPEAT a', 'ELSE', 'PRINT 5', 'ENDIF', 'PRINT 6'], '6'],
  [['IF 0 THEN', 'PRINT 5', 'ELSEIF 1 THEN', 'REPEAT a', 'PRINT 7', 'EXIT a', 'END REPEAT a', 'ENDIF'], '7'],
];
const ERR = [
  [['IF 1 THEN', 'REPEAT a', 'ENDIF', 'END REPEAT a'], 59, 2],
  [['IF 0 THEN', 'PRINT 1', 'ELSE', 'REPEAT a', 'ENDIF', 'END REPEAT a'], 59, 4],
  [['IF 0 THEN', 'REPEAT a', 'ELSEIF 1 THEN', 'END REPEAT a', 'ENDIF'], 59, 2],
  [['IF 1 THEN', 'REPEAT a', 'ELSE', 'END REPEAT a', 'ENDIF'], 59, 2],
  [['REPEAT a', 'IF 1 THEN', 'END REPEAT a', 'ENDIF'], 9, 2],
  [['REPEAT a', 'IF 1 THEN', 'PRINT 1', 'ELSE', 'END REPEAT a', 'ENDIF'], 9, 4],
  [['IF 1 THEN', 'REPEAT a', 'PRINT 1', 'END REPEAT a'], 9, 4],
];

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
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${RUN.length} programs run to the expected screen, ${ERR.length} programs stop at the expected compile error and line (59 REPEAT open at ENDIF, ELSE, ELSEIF; 9 for a block IF open at END REPEAT)` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-structure');
