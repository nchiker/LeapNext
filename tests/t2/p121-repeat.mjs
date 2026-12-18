// P12.1 t2:p121-repeat (docs/parts/P12.1.md): REPEAT name ... END REPEAT name and named EXIT. Programs run on the full machine (compile + run, T3's procedure): names, nesting, EXIT at any depth, EXIT crossing FOR loops, plain END and STOP still halt, EXIT FOR skips REPEAT frames; the errors: 58 name missing (REPEAT, END REPEAT), 44 EXIT followed by neither FOR nor a name, 59 body not closed by END REPEAT of the same name / EXIT of a name not open, 64 stray END REPEAT, 63 EXIT FOR with no FOR, 56 NEXT over a REPEAT.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';


const RUN = [
  [['i = 0', 'REPEAT a', 'i = i + 1', 'IF i = 3 THEN', 'EXIT a', 'ENDIF', 'END REPEAT a', 'PRINT i'], '3'],
  [['i = 0', 'REPEAT a', 'i = i + 1', 'IF i < 5 THEN', 'ELSE', 'EXIT a', 'ENDIF', 'END REPEAT a', 'PRINT i'], '5'],
  [['i = 0: j = 0', 'REPEAT a', 'REPEAT b', 'j = j + 1', 'IF j = 4 THEN', 'EXIT b', 'ENDIF', 'END REPEAT b', 'i = i + 1', 'IF i = 2 THEN', 'EXIT a', 'ENDIF', 'j = 0', 'END REPEAT a', 'PRINT i; j'], '24'],      // inner exits, outer exits
  [['i = 0', 'REPEAT a', 'REPEAT b', 'i = i + 1', 'IF i = 3 THEN', 'EXIT a', 'ENDIF', 'END REPEAT b', 'END REPEAT a', 'PRINT i'], '3'],                                  // EXIT of the outer name from the inner body
  [['n = 0', 'FOR k = 1 TO 3', 'REPEAT a', 'FOR i = 1 TO 5', 'n = n + 1', 'EXIT a', 'NEXT i', 'END REPEAT a', 'NEXT k', 'PRINT n'], '3'],                                  // EXIT crosses a FOR; the outer FOR still runs 3 times
  [['n = 0', 'FOR k = 1 TO 3', 'REPEAT a', 'REPEAT b', 'n = n + 1', 'EXIT a', 'END REPEAT b', 'END REPEAT a', 'NEXT k', 'PRINT n'], '3'],
  [['n = 0', 'REPEAT a', 'FOR i = 1 TO 10', 'n = n + 1', 'IF i = 3 THEN', 'EXIT FOR', 'ENDIF', 'NEXT i', 'IF n >= 6 THEN', 'EXIT a', 'ENDIF', 'END REPEAT a', 'PRINT n'], '6'],   // EXIT FOR inside a REPEAT leaves the FOR only
  [['n = 0', 'FOR i = 1 TO 4', 'REPEAT a', 'n = n + 1', 'EXIT FOR', 'END REPEAT a', 'NEXT i', 'PRINT n'], '1'],                                                             // EXIT FOR across a REPEAT frame leaves the FOR
  [['PRINT 1', 'REPEAT a', 'PRINT 2', 'END', 'END REPEAT a', 'PRINT 3'], '1|2'],                                                                                           // plain END halts inside a REPEAT
  [['PRINT 1', 'REPEAT a', 'PRINT 2', 'STOP', 'END REPEAT a', 'PRINT 3'], '1|2'],
  [['n = 0', 'REPEAT a', 'n = n + 1', 'IF n = 2 THEN', 'EXIT a', 'ENDIF', 'END REPEAT a', 'REPEAT a', 'n = n + 10', 'IF n > 20 THEN', 'EXIT a', 'ENDIF', 'END REPEAT a', 'PRINT n'], '22'],   // a name is reusable after its REPEAT closes
  [['n = 0', 'REPEAT n', 'n = n + 1', 'IF n = 2 THEN', 'EXIT n', 'ENDIF', 'END REPEAT n', 'PRINT n'], '2'],                                                                // the loop name may be a variable's name
  [['REPEAT a: EXIT a: END REPEAT a', 'PRINT 8'], '8'],                                                                                                                      // one line
  [['i = 0', 'REPEAT a', 'i = i + 1', 'IF i < 4 THEN', 'REPEAT b', 'EXIT b', 'END REPEAT b', 'ELSE', 'EXIT a', 'ENDIF', 'END REPEAT a', 'PRINT i'], '4'],                    // a REPEAT inside an IF body, closed inside it
  [['CALL p(3)', 'END', 'PROC p(v)', 'n = 0', 'REPEAT a', 'n = n + 1', 'IF n = v THEN', 'EXIT a', 'ENDIF', 'END REPEAT a', 'PRINT n', 'ENDP'], '3'],                        // a REPEAT inside a PROC
];
const ERR = [
  [['REPEAT', 'END REPEAT a'], 58, 0], [['REPEAT 3'], 58, 0], [['REPEAT a', 'PRINT 1', 'END REPEAT'], 58, 2], [['PRINT 1', 'EXIT'], 44, 1], [['REPEAT a', 'EXIT', 'END REPEAT a'], 44, 1], [['EXIT 5'], 44, 0],
  [['REPEAT a', 'PRINT 1'], 59, 2], [['REPEAT a', 'PRINT 1', 'END REPEAT b'], 59, 2], [['REPEAT a', 'REPEAT b', 'END REPEAT a', 'END REPEAT b'], 59, 2], [['EXIT a'], 59, 0], [['REPEAT a', 'END REPEAT a', 'EXIT a'], 59, 2],
  [['REPEAT a', 'EXIT b', 'END REPEAT a'], 59, 1],
  [['END REPEAT a'], 64, 0], [['PRINT 1', 'END REPEAT a'], 64, 1],
  [['EXIT FOR'], 63, 0], [['REPEAT a', 'EXIT FOR', 'END REPEAT a'], 63, 1],
  [['FOR i = 1 TO 2', 'REPEAT a', 'NEXT i', 'END REPEAT a'], 56, 2], [['FOR i = 1 TO 2', 'REPEAT a', 'NEXT', 'END REPEAT a'], 56, 2],
  [['REPEAT a', 'FOR i = 1 TO 2', 'END REPEAT a', 'NEXT i'], 59, 2], [['REPEAT a', 'NEXT i', 'END REPEAT a'], 56, 1],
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
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${RUN.length} programs run to the expected screen, ${ERR.length} programs stop at the expected compile error and line (58, 59, 44, 64, 63, 56)` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-repeat');
