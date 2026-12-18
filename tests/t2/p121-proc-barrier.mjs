// P12.1 t2:p121-proc-barrier (docs/parts/P12.1.md design point 4): a PROC body is a barrier on the compile stack. EXIT name, EXIT FOR and NEXT inside the body do not reach a loop outside the PROC (they were compiled across it before, leaving the call stack wrong); a FOR left open at ENDP is compile error 65 at the FOR; loops and REPEATs wholly inside a PROC, and a PROC inside a loop body, still work.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';


const RUN = [
  [['n = 0', 'FOR i = 1 TO 3', 'CALL p(i)', 'NEXT i', 'PRINT n', 'END', 'PROC p(v)', 'FOR j = 1 TO v', 'n = n + 1', 'NEXT j', 'ENDP'], '6'],
  [['n = 0', 'REPEAT a', 'CALL p(2)', 'IF n > 5 THEN', 'EXIT a', 'ENDIF', 'END REPEAT a', 'PRINT n', 'END', 'PROC p(v)', 'REPEAT a', 'n = n + v', 'EXIT a', 'END REPEAT a', 'ENDP'], '6'],   // the same name inside and outside
  [['n = 0', 'FOR i = 1 TO 2', 'CALL p(1)', 'NEXT i', 'PRINT n', 'END', 'PROC p(v)', 'FOR i = 1 TO 5', 'n = n + 1', 'IF i = 2 THEN', 'EXIT FOR', 'ENDIF', 'NEXT i', 'ENDP'], '2'],   // a loop of the same variable inside the PROC: it leaves i = 2, so the outer loop ends after one pass
  [['CALL p(1)', 'PRINT "x"', 'END', 'PROC p(v)', 'PRINT v', 'ENDP'], '1|x'],
];
const ERR = [
  [['FOR i = 1 TO 3', 'CALL p(1)', 'NEXT i', 'END', 'PROC p(v)', 'NEXT i', 'ENDP'], 56, 5],                                  // NEXT of an outer FOR from a PROC body
  [['FOR i = 1 TO 3', 'CALL p(1)', 'NEXT i', 'END', 'PROC p(v)', 'NEXT', 'ENDP'], 56, 5],
  [['FOR i = 1 TO 3', 'CALL p(1)', 'NEXT i', 'END', 'PROC p(v)', 'EXIT FOR', 'ENDP'], 63, 5],                               // EXIT FOR of an outer FOR
  [['REPEAT a', 'CALL p(1)', 'END REPEAT a', 'END', 'PROC p(v)', 'EXIT a', 'ENDP'], 59, 5],                                   // EXIT of an outer REPEAT
  [['CALL p(1)', 'END', 'PROC p(v)', 'FOR j = 1 TO 2', 'ENDP'], 65, 3],                                                        // a FOR open at ENDP, reported at the FOR
  [['CALL p(1)', 'END', 'PROC p(v)', 'REPEAT a', 'ENDP'], 59, 4],                                                              // a REPEAT open at ENDP: the body list ended at ENDP
  [['FOR i = 1 TO 2', 'PROC p(v)', 'NEXT i', 'ENDP', 'NEXT i'], 56, 2],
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
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${RUN.length} programs run to the expected screen, ${ERR.length} programs stop at the expected compile error and line (56, 59, 63, 65)` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-proc-barrier');
