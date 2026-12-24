// Night fixes C, t2:fix-forpop: a FOR's pop (EXIT FOR reached by GOTO into the body) on an empty control stack is run-time error 7; before, a float variable's record there was read as a FOR frame and the program ran on.
import { pathToFileURL } from 'node:url';
import { kit, w16 } from '../lib/p123.mjs';
import { standalone } from '../lib/standalone.mjs';

const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');

export default async function run(ctx) {
  const bad = [];
  const is = (name, lines, want) => { const k = kit(ctx), r = k.exec(lines), got = printed(r.text); if (got !== want) bad.push(`${name}: "${got.slice(-90)}" (ce ${r.ce} ve ${r.ve}), want "${want}"`); return k; };
  const P = ['x = 1.5', 'GOTO b', 'FOR i = 1 TO 3', 'b:', 'EXIT FOR', 'NEXT i', 'PRINT "end"'];
  const k = is('EXIT FOR with no frame, a float first', P, 'RUNTIME ERROR 7 LINE 6');   // EXIT FOR jumps to the pop that NEXT emits: NEXT's line
  if (w16(k.m, k.S('VM_CSP')) > w16(k.m, k.S('RT_BOT'))) bad.push('VM_CSP left above the bottom of the control stack');
  is('the same, an integer first', ['x = 1', ...P.slice(1)], 'RUNTIME ERROR 7 LINE 6');
  is('the same inside a PROC (a CALL frame on top)', ['x = 1.5', 'CALL p()', 'END', 'PROC p():', 'GOTO b', 'FOR i = 1 TO 3', 'b:', 'EXIT FOR', 'NEXT i', 'ENDP'], 'RUNTIME ERROR 7 LINE 9');
  is('a FOR\'s EXIT still leaves its loop', ['x = 1.5', 'FOR i = 1 TO 3', 'IF i = 2 THEN EXIT FOR', 'NEXT i', 'PRINT i'], '2');
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'EXIT FOR with no frame is error 7 (float or integer first variable, in a PROC too), the stack pointer is not moved; an ordinary EXIT FOR works' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:fix-forpop');
