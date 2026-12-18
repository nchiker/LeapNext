// P12.1 / OD21-a t2:p121-oneline-if (docs/parts/P12.1.md): the one-line IF. A token other than a line end or ":" after THEN starts a body that runs to the line end (or to an ELSE / ELSEIF / ENDIF on it); THEN GOTO, `IF 1 THEN PRINT "y" ENDIF` and `THEN :` keep their meaning; nested one-line IFs, one inside a FOR, a REPEAT, a PROC and a block IF; NEXT over an outer FOR is error 56; a FOR left open in the body is error 65; a stray ENDIF after a one-line IF is error 64.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';

const RUN = [
  [['IF 1 THEN PRINT 5', 'PRINT "after"'], '5|after'],
  [['IF 0 THEN PRINT 5', 'PRINT "after"'], 'after'],
  [['IF 0 THEN PRINT 1 ELSE PRINT 2', 'PRINT "a"'], '2|a'],
  [['IF 1 THEN PRINT 1 ELSE PRINT 2', 'PRINT "a"'], '1|a'],
  [['x = 1', 'IF x = 1 THEN PRINT "a": PRINT "b"', 'PRINT "c"'], 'a|b|c'],
  [['x = 0', 'IF x = 1 THEN PRINT "a": PRINT "b"', 'PRINT "c"'], 'c'],
  [['IF 1 THEN PRINT "y" ENDIF'], 'y'],
  [['IF 1 THEN PRINT "y" ENDIF', 'PRINT "z"'], 'y|z'],
  [['IF 1 THEN : PRINT "y" : ENDIF'], 'y'],
  [['IF 1 THEN', 'PRINT "y"', 'PRINT "z"', 'ENDIF', 'PRINT "w"'], 'y|z|w'],
  [['x = 2', 'IF x = 1 THEN PRINT "one" ELSEIF x = 2 THEN PRINT "two" ELSE PRINT "other"', 'PRINT "end"'], 'two|end'],
  [['x = 3', 'IF x = 1 THEN PRINT "one" ELSEIF x = 2 THEN PRINT "two" ELSE PRINT "other"', 'PRINT "end"'], 'other|end'],
  [['x = 1', 'IF x = 1 THEN PRINT "one" ELSEIF x = 2 THEN PRINT "two"', 'PRINT "end"'], 'one|end'],
  [['IF 1 THEN IF 1 THEN PRINT "n"', 'PRINT "after"'], 'n|after'],
  [['IF 1 THEN IF 0 THEN PRINT "n" ELSE PRINT "m"', 'PRINT "after"'], 'm|after'],
  [['IF 0 THEN IF 1 THEN PRINT "n"', 'PRINT "after"'], 'after'],
  [['IF 1 THEN GOTO l', 'PRINT "skip"', 'l:', 'PRINT "at"'], 'at'],
  [['FOR i = 1 TO 3', 'IF i = 2 THEN PRINT i', 'NEXT i', 'PRINT "e"'], '2|e'],
  [['FOR i = 1 TO 3', 'IF i = 2 THEN FOR j = 1 TO 2: PRINT j: NEXT j', 'NEXT i'], '1|2'],
  [['i = 0', 'REPEAT a', 'i = i + 1', 'IF i = 3 THEN EXIT a', 'END REPEAT a', 'PRINT i'], '3'],
  [['FOR i = 1 TO 5', 'IF i = 3 THEN EXIT FOR', 'NEXT i', 'PRINT i'], '3'],
  [['CALL p(1)', 'CALL p(0)', 'END', 'PROC p(v)', 'IF v THEN PRINT "t" ELSE PRINT "f"', 'ENDP'], 't|f'],
  [['x = 1', 'IF x = 1 THEN', 'IF x = 1 THEN PRINT "in"', 'PRINT "tail"', 'ENDIF'], 'in|tail'],
  [['IF 1 THEN PRINT 1', 'IF 1 THEN PRINT 2', 'IF 0 THEN PRINT 3', 'PRINT 4'], '1|2|4'],
  [['IF 1 THEN PRINT 7'], '7'],
  [['IF 1 THEN PRINT "q" ELSE PRINT "r"'], 'q'],
  [['IF 1 THEN x = 5', 'PRINT x'], '5'],
  [['a$ = "x"', 'IF a$ = "x" THEN PRINT "str"'], 'str'],
  [['IF 1 THEN REPEAT a: PRINT "r": EXIT a: END REPEAT a', 'PRINT "e"'], 'r|e'],
  // fix pass (review finding 1): the body ends at its source line, whatever crosses the line end
  [['IF 0 THEN PRINT "a": REM c', 'PRINT "b"', 'PRINT "z"'], 'b|z'],
  [['IF 0 THEN REM x', 'PRINT "b"', 'PRINT "z"'], 'b|z'],
  [['IF 0 THEN PRINT "a":', 'PRINT "b"', 'PRINT "z"'], 'b|z'],
  [['IF 1 THEN PRINT "a":', 'PRINT "b"'], 'a|b'],
  [['IF 0 THEN REM x:', 'PRINT "b"'], 'b'],
  [['FOR i = 1 TO 2', 'IF i = 1 THEN PRINT "a": REM x', 'PRINT "b"', 'NEXT i'], 'a|b|b'],
  [['FOR i = 1 TO 2', 'IF i = 1 THEN PRINT "a":', 'PRINT "b"', 'NEXT i'], 'a|b|b'],
  [['i = 0', 'REPEAT a', 'IF i >= 3 THEN EXIT a: REM done', 'i = i + 1', 'END REPEAT a', 'PRINT i'], '3'],
  [['i = 0', 'REPEAT a', 'IF i >= 3 THEN EXIT a:', 'i = i + 1', 'END REPEAT a', 'PRINT i'], '3'],
  [['IF 1 THEN PRINT 1 ELSE', 'PRINT 2', 'PRINT 3'], '1|2|3'],   // a bare ELSE at a line end is an empty ELSE body (it closes at the line end)
  [['IF 0 THEN PRINT 1 ELSE', 'PRINT 2', 'PRINT 3'], '2|3'],
];
const ERR = [
  [['FOR i = 1 TO 2', 'IF i THEN NEXT i', 'NEXT i'], 56, 1],
  [['IF 1 THEN FOR i = 1 TO 2 : PRINT i : ENDIF', 'PRINT 2'], 65, 0],
  [['IF 1 THEN PRINT 1', 'ENDIF'], 64, 1],
  [['IF 1 THEN PRINT 1', 'PRINT 2', 'ELSE'], 64, 2],
  [['IF 1 THEN', 'PRINT 1'], 9, 2],
  [['x = 0', 'IF 1 THEN IF x THEN', 'PRINT "p"', 'ENDIF'], 9, 1],   // fix pass (finding 2): a block IF straight inside a one-line IF is error 9, at the IF
  [['IF 1 THEN PRINT 1 ELSE IF 1 THEN', 'PRINT 2', 'ENDIF'], 9, 0],
];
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
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p121-oneline-if');
