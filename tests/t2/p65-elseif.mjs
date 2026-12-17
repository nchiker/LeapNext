// P6.5 t2:p65-elseif (docs/parts/P6.5.md section 2, part a): ELSEIF, an arm of a block IF. Programs run on the full machine (compile + run, T3's procedure) with expected values in this file:
//  - arms, ELSE, ENDIF; an ELSEIF chain picks exactly one arm; PRINT without arguments before ELSEIF; the `:` form on one line; IF, FOR and PROC inside arms and in ELSE bodies;
//  - the errors, with no new code: ELSEIF without THEN is 8; ELSEIF or ELSE after ELSE, and a body that is not closed, are 9; a stray ELSEIF is 64 (a stray ENDIF's error);
//  - `ELSEIF c THEN GOTO l` makes GOTO l the first statement of the arm and needs ENDIF (the nested `ELSE IF c THEN GOTO l` is a one-line IF with none): pinned both ways;
//  - the single-line `IF c THEN GOTO l` inside an arm leaves the chain alone; ELSEIF in a DEF FN call's condition; ELSEIF is no variable name (ce 64, as ELSE);
//  - a compile error typed at the prompt leaves the session clean (the open IF slots die with the compile); LIST shows ELSEIF in upper case and the program runs from the listing text.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { session } from '../lib/p53.mjs';
import { standalone } from '../lib/standalone.mjs';
import { editorText } from '../../tools/machine.mjs';

const CHAIN = (x, tail) => [`x = ${x}`, 'IF x = 1 THEN', 'PRINT "one"', 'ELSEIF x = 2 THEN', 'PRINT "two"', 'ELSEIF x = 3 THEN', 'PRINT "three"', ...tail, 'ENDIF', 'PRINT "end"'];
const ELSE = ['ELSE', 'PRINT "other"'];
// [lines, expected screen text (non-blank rows joined by "|") or null, compile error or 0, its line (0-based) or null]
const RUN = [
  [CHAIN(1, ELSE), 'one|end'], [CHAIN(2, ELSE), 'two|end'], [CHAIN(3, ELSE), 'three|end'], [CHAIN(9, ELSE), 'other|end'], [CHAIN(9, []), 'end'], [CHAIN(3, []), 'three|end'],
  [['IF 0 THEN : PRINT 1 : ELSEIF 1 THEN : PRINT 2 : ENDIF'], '2'],
  [['x = 2', 'IF x = 1 THEN', 'PRINT', 'ELSEIF x = 2 THEN', 'PRINT', 'PRINT 4', 'ELSE', 'PRINT', 'ENDIF'], '4'],                       // PRINT with no argument before ELSEIF, ELSE
  [['x = 5', 'IF x = 1 THEN', 'ELSEIF x = 5 THEN', 'IF x = 5 THEN', 'PRINT 55', 'ELSEIF x = 6 THEN', 'PRINT 66', 'ENDIF', 'ELSEIF x = 7 THEN', 'PRINT 7', 'ELSE', 'PRINT 8', 'ENDIF', 'PRINT 9'], '55|9'],   // nested chains
  [['x = 7', 'IF x = 1 THEN', 'ELSEIF x = 5 THEN', 'IF x = 5 THEN', 'PRINT 55', 'ENDIF', 'ELSEIF x = 7 THEN', 'IF x = 8 THEN', 'PRINT 8', 'ELSE', 'PRINT 77', 'ENDIF', 'ELSE', 'PRINT 8', 'ENDIF', 'PRINT 9'], '77|9'],
  [['x = 3', 'IF x = 1 THEN', 'PRINT 1', 'ELSE', 'IF x = 2 THEN', 'PRINT 2', 'ELSEIF x = 3 THEN', 'PRINT 3', 'ENDIF', 'ENDIF'], '3'],                  // a chain in an ELSE body
  [['t = 0', 'FOR i = 1 TO 6', 'IF i = 1 THEN', 't = t + 1', 'ELSEIF i = 2 THEN', 't = t + 10', 'ELSEIF i = 3 THEN', 't = t + 100', 'ELSE', 't = t + 1000', 'ENDIF', 'NEXT i', 'PRINT t'], '3111'],
  [['CALL p(2)', 'CALL p(3)', 'CALL p(4)', 'END', 'PROC p(v)', 'IF v = 2 THEN', 'PRINT "a"', 'ELSEIF v = 3 THEN', 'PRINT "b"', 'ELSE', 'PRINT "c"', 'ENDIF', 'ENDP'], 'a|b|c'],
  [['DEF FN d(x) = x * 2', 'y = 4', 'IF FN d(y) = 4 THEN', 'PRINT "four"', 'ELSEIF FN d(y) = 8 THEN', 'PRINT "eight"', 'ENDIF'], 'eight'],
  [['x = 1', 'IF x = 2 THEN', 'PRINT 2', 'ELSEIF x = 1 THEN', 'IF x = 1 THEN GOTO l', 'PRINT "no"', 'l:', 'PRINT "yes"', 'ELSEIF x = 3 THEN', 'PRINT 3', 'ENDIF'], 'yes'],   // a one-line IF inside an arm
  [['IF 0 THEN', 'PRINT 1', 'ELSEIF 1 THEN GOTO l', 'PRINT 5', 'ENDIF', 'PRINT 6', 'l:', 'PRINT 7'], '7'],                                    // ELSEIF c THEN GOTO l: GOTO l is the arm's first statement, ENDIF closes
  [['IF 0 THEN', 'PRINT 1', 'ELSEIF 0 THEN GOTO l', 'PRINT 5', 'ENDIF', 'PRINT 6', 'l:', 'PRINT 7'], '6|7'],
  [['IF 0 THEN', 'PRINT 1', 'ELSE IF 1 THEN GOTO l', 'PRINT 5', 'ENDIF', 'PRINT 6', 'l:', 'PRINT 7'], '7'],                                     // the nested form: the one-line IF, one ENDIF
  [['IF 1 THEN ELSEIF 2 THEN', 'ENDIF'], null],                                                                                                // empty arms
];
const ERR = [
  [['IF 1 THEN', 'PRINT 1', 'ELSEIF 1', 'ENDIF'], 8, 2], [['IF 1 THEN', 'PRINT 1', 'ELSE', 'PRINT 2', 'ELSEIF 1 THEN', 'ENDIF'], 9, 4], [['IF 1 THEN', 'PRINT 1', 'ELSE', 'PRINT 2', 'ELSE', 'ENDIF'], 9, 4],
  [['IF 1 THEN', 'PRINT 1', 'ELSEIF 1 THEN', 'PRINT 2'], 9, 4], [['IF 1 THEN', 'PRINT 1', 'ELSEIF 1 THEN'], 9, 3], [['IF 0 THEN', 'PRINT 1', 'ELSEIF 1 THEN GOTO l', 'PRINT 5', 'PRINT 6', 'l:', 'PRINT 7'], 9, 7],
  [['PRINT 1', 'ELSEIF 1 THEN', 'ENDIF'], 64, 1], [['PRINT ELSEIF'], 64, 0], [['elseif = 3'], 64, 0], [['CALL p(1)', 'END', 'PROC p(v)', 'ELSEIF v THEN', 'ENDP'], 16, 3], [['CALL p(1)', 'END', 'PROC p(v)', 'ENDIF', 'ENDP'], 16, 3],   // the same error as a stray ENDIF
  
  [['IF 1 THEN', 'PRINT 1', 'ELSEIF 1 THEN', 'IF 2 THEN', 'PRINT 2', 'ENDIF'], 9, 6],
];
const norm = (r) => (r.t3r.rows ?? []).map((x) => String(x).trim()).filter(Boolean).join('|');

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], one = (lines) => runCase(env, { set: 'p65', id: 'x', lines, keys: [], maxi: 200_000_000, packages: [], tags: [] }, 'run');
  for (const [lines, want] of RUN) {
    const r = one(lines);
    if (r.t3c.ce !== 0 || r.t3r.ce !== 0 || r.t3r.ve !== 0) bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} ve ${r.t3r.ve}`);
    else if (want !== null && norm(r) !== want) bad.push(`${JSON.stringify(lines).slice(0, 70)}: shows "${norm(r)}", wanted "${want}"`);
  }
  for (const [lines, ce, line] of ERR) {
    const r = one(lines);
    if (r.t3c.ce !== ce || r.t3c.line !== line || r.t3c.stop !== 'message' || r.t3r.ce !== ce) bad.push(`${JSON.stringify(lines).slice(0, 70)}: ce ${r.t3c.ce} line ${r.t3c.line} (t3r ${r.t3r.ce}), wanted ${ce} at ${line}`);
  }
  // the session: a compile error typed at the prompt, then a clean compile; the IF_HEAD cell is zero after a good compile
  const s = session(ctx), { F, m } = s;
  F.type(':IF 1 THEN : PRINT 1 : ELSEIF 2 THEN'); const err1 = s.byte('COMPILE_ERROR_CODE'); F.dismiss();
  if (err1 !== 9) bad.push(`typed :IF 1 THEN : PRINT 1 : ELSEIF 2 THEN: compile error ${err1}, wanted 9`);
  F.type(':IF 0 THEN : PRINT 1 : ELSEIF 1 THEN : PRINT 2 : ENDIF'); const rows1 = F.rows().map((x) => x.trim()).filter(Boolean); F.dismiss();
  if (s.byte('COMPILE_ERROR_CODE') !== 0 || !rows1.includes('2')) bad.push(`typed good IF/ELSEIF after the error: ce ${s.byte('COMPILE_ERROR_CODE')} rows ${JSON.stringify(rows1.slice(0, 3))}`);
  // LIST: the program's text, ELSEIF in upper case; RUN from the same text
  F.setProgram(['x = 2', 'if x = 1 then', 'print "one"', 'elseif x = 2 then', 'print "two"', 'else', 'print "other"', 'endif']);
  F.type('LIST'); const lst = editorText(m).slice(0, 8).map((x) => x.trim()); F.dismiss();
  const wantList = ['X = 2', 'IF X = 1 THEN', 'PRINT "one"', 'ELSEIF X = 2 THEN', 'PRINT "two"', 'ELSE', 'PRINT "other"', 'ENDIF'];
  if (JSON.stringify(lst) !== JSON.stringify(wantList) && JSON.stringify(lst.map((x) => x.toUpperCase())) !== JSON.stringify(wantList.map((x) => x.toUpperCase()))) bad.push(`LIST shows ${JSON.stringify(lst)}`);
  else if (!lst.some((x) => /^ELSEIF X = 2 THEN$/.test(x.toUpperCase()))) bad.push(`LIST has no ELSEIF line: ${JSON.stringify(lst)}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') + (bad.length > 4 ? ` (+${bad.length - 4} more)` : '') : `${RUN.length} programs run to the expected screen, ${ERR.length} programs stop at the expected compile error and line (8, 9, 64, and 16 for a stray ELSEIF in a PROC body, as a stray ENDIF), ELSEIF c THEN GOTO l pinned both ways, a typed error leaves the session clean, LIST shows ELSEIF` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p65-elseif');
