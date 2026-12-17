// P6.5 t2:p65-equiv (docs/parts/P6.5.md section 2): ELSEIF c THEN ... compiles to the SAME bytecode as the nested ELSE IF c THEN ... ENDIF ENDIF, so the VM and the decompiler change nothing.
// Each pair is compiled alone (one code bank, T3c's record) and its bytecode compared byte for byte; the program run (T3r) shows the same screen. Deliberate difference, pinned: `ELSEIF c THEN GOTO l`
// makes GOTO l the first statement of the arm and needs ENDIF, so it is NOT the one-line `ELSE IF c THEN GOTO l` (that has no ENDIF); the two compile to different bytecode.
// Planted control: a nested form with a changed condition differs (the compare is not vacuous).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

// [elseif form, nested form]
const PAIRS = [
  [['x = 2', 'IF x = 1 THEN', 'PRINT 1', 'ELSEIF x = 2 THEN', 'PRINT 2', 'ENDIF'], ['x = 2', 'IF x = 1 THEN', 'PRINT 1', 'ELSE', 'IF x = 2 THEN', 'PRINT 2', 'ENDIF', 'ENDIF']],
  [['x = 3', 'IF x = 1 THEN', 'PRINT 1', 'ELSEIF x = 2 THEN', 'PRINT 2', 'ELSE', 'PRINT 3', 'ENDIF'], ['x = 3', 'IF x = 1 THEN', 'PRINT 1', 'ELSE', 'IF x = 2 THEN', 'PRINT 2', 'ELSE', 'PRINT 3', 'ENDIF', 'ENDIF']],
  [['x = 3', 'IF x = 1 THEN', 'PRINT 1', 'ELSEIF x = 2 THEN', 'PRINT 2', 'ELSEIF x = 3 THEN', 'PRINT 3', 'ELSEIF x = 4 THEN', 'PRINT 4', 'ELSE', 'PRINT 5', 'ENDIF', 'PRINT 6'],
   ['x = 3', 'IF x = 1 THEN', 'PRINT 1', 'ELSE', 'IF x = 2 THEN', 'PRINT 2', 'ELSE', 'IF x = 3 THEN', 'PRINT 3', 'ELSE', 'IF x = 4 THEN', 'PRINT 4', 'ELSE', 'PRINT 5', 'ENDIF', 'ENDIF', 'ENDIF', 'ENDIF', 'PRINT 6']],
  [['s$ = "b"', 'IF s$ = "a" THEN', 'PRINT 1', 'ELSEIF s$ = "b" THEN', 'PRINT 2', 'ENDIF'], ['s$ = "b"', 'IF s$ = "a" THEN', 'PRINT 1', 'ELSE', 'IF s$ = "b" THEN', 'PRINT 2', 'ENDIF', 'ENDIF']],
  [['x = 1', 'y = 2', 'IF x = 2 THEN', 'PRINT 1', 'ELSEIF x = 1 THEN', 'IF y = 2 THEN', 'PRINT 2', 'ELSEIF y = 3 THEN', 'PRINT 3', 'ENDIF', 'ELSE', 'PRINT 4', 'ENDIF'],
   ['x = 1', 'y = 2', 'IF x = 2 THEN', 'PRINT 1', 'ELSE', 'IF x = 1 THEN', 'IF y = 2 THEN', 'PRINT 2', 'ELSE', 'IF y = 3 THEN', 'PRINT 3', 'ENDIF', 'ENDIF', 'ELSE', 'PRINT 4', 'ENDIF', 'ENDIF']],
  [['FOR i = 1 TO 3', 'IF i = 1 THEN', 'PRINT 1', 'ELSEIF i = 2 THEN', 'PRINT 2', 'ELSE', 'PRINT 3', 'ENDIF', 'NEXT i'], ['FOR i = 1 TO 3', 'IF i = 1 THEN', 'PRINT 1', 'ELSE', 'IF i = 2 THEN', 'PRINT 2', 'ELSE', 'PRINT 3', 'ENDIF', 'ENDIF', 'NEXT i']],
  [['x = 1', 'IF x = 1 THEN : PRINT 1 : ELSEIF x = 2 THEN : PRINT 2 : ENDIF'], ['x = 1', 'IF x = 1 THEN : PRINT 1 : ELSE : IF x = 2 THEN : PRINT 2 : ENDIF : ENDIF']],
];
const GOTO = [['IF 0 THEN', 'PRINT 1', 'ELSEIF 1 THEN GOTO l', 'PRINT 5', 'ENDIF', 'PRINT 6', 'l:', 'PRINT 7'], ['IF 0 THEN', 'PRINT 1', 'ELSE IF 1 THEN GOTO l', 'PRINT 5', 'ENDIF', 'PRINT 6', 'l:', 'PRINT 7']];

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], one = (lines) => runCase(env, { set: 'p65', id: 'x', lines, keys: [], maxi: 200_000_000, packages: [], tags: [] }, 'run');
  const rows = (r) => (r.t3r.rows ?? []).map((x) => String(x).trim()).filter(Boolean).join('|');
  let n = 0;
  for (const [a, b] of PAIRS) {
    const ra = one(a), rb = one(b);
    n += ra.t3c.bytecode.length / 2;
    if (ra.t3c.ce !== 0 || rb.t3c.ce !== 0 || ra.t3c.bytecode === '' ) bad.push(`${JSON.stringify(a).slice(0, 60)}: ce ${ra.t3c.ce}/${rb.t3c.ce} or no one-bank bytecode`);
    else if (ra.t3c.bytecode !== rb.t3c.bytecode) bad.push(`${JSON.stringify(a).slice(0, 60)}: bytecode differs from the nested form`);
    else if (rows(ra) !== rows(rb)) bad.push(`${JSON.stringify(a).slice(0, 60)}: screens differ`);
  }
  const g = [one(GOTO[0]), one(GOTO[1])];
  if (g.some((r) => r.t3c.ce !== 0 || r.t3c.bytecode === '')) bad.push('the ELSEIF ... THEN GOTO pair does not compile');
  else if (g[0].t3c.bytecode === g[1].t3c.bytecode) bad.push('ELSEIF c THEN GOTO l compiled like the one-line ELSE IF c THEN GOTO l (the pinned difference is gone)');
  const ctl = one(PAIRS[0][1].map((x) => x.replace('x = 2 THEN', 'x = 3 THEN')));
  if (ctl.t3c.bytecode === one(PAIRS[0][0]).t3c.bytecode) bad.push('control: a nested form with a changed condition has the same bytecode (the compare is vacuous)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${PAIRS.length} ELSEIF programs have the bytecode of their nested ELSE IF form (${n} bytes) and the same screen; ELSEIF c THEN GOTO l differs from ELSE IF c THEN GOTO l (pinned); the control differs` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p65-equiv');
