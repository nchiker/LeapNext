// P12.3 t2:p123-unwind (docs/parts/P12.3.md, acceptance tests): an error inside FOR (narrow, wide), REPEAT, nested PROC, DEF FN, recursion and a DEF FN in mid-expression; parameters get their old values; 10,000 trapped errors and 10,000 GOTO passes leave the depth and the free banks as they were; FOR round and inside blocks. Controls: no parameter restore; WHEN_ON without the re-entry removal.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';
import { kit, bankSym, patchAt } from '../lib/p123.mjs';

const WIDE = fill(260);
export default async function run(ctx) {
  const bad = [], s = kit(ctx);
  // run the lines; the screen's rows joined by '|' must be exactly 'want'
  const is = (name, lines, want) => { const r = s.exec(lines); if (r.text !== want) bad.push(`${name}: "${r.text}" (ce ${r.ce} ve ${r.ve}), wanted "${want}"`); return r; };
  const clean = (name) => { const csp = s.word('VM_CSP'), bot = s.word('RT_BOT'); if (csp !== bot) bad.push(`${name}: the control stack holds ${bot - csp} B after the run`); };
  const G = (body, then = []) => ['WHEN ERROR c', ...body, 'END WHEN', 'PRINT c', ...then];
  is('FOR', ['FOR i = 1 TO 3', 'WHEN ERROR c', 'FOR j = 1 TO 5', 'PRINT 1 / 0', 'NEXT j', 'END WHEN', 'PRINT i; c', 'NEXT i'], '15|25|35'); clean('FOR');
  is('wide FOR', [...WIDE, 'FOR v258 = 1 TO 3', 'WHEN ERROR c', 'FOR v259 = 1 TO 5', 'PRINT 1 / 0', 'NEXT v259', 'END WHEN', 'PRINT v258; c', 'NEXT v258'], '15|25|35'); clean('wide FOR');
  is('REPEAT', ['i = 0', 'REPEAT r', 'i = i + 1', 'WHEN ERROR c', 'REPEAT q', 'PRINT 1 / 0', 'END REPEAT q', 'END WHEN', 'IF i = 3 THEN EXIT r', 'END REPEAT r', 'PRINT i; c'], '35'); clean('REPEAT');
  const PROCS = ['END', 'PROC p(a)', 'CALL q(a * 2)', 'ENDP', 'PROC q(b)', 'CALL z(b + 0.5)', 'ENDP', 'PROC z(u)', 'PRINT 1 / 0', 'ENDP'];
  is('nested PROC: INT, FLOAT and never assigned parameters', ['a = 1 : b = 2.5', ...G(['CALL p(40)'], ['PRINT a; " "; b; " "; u']), ...PROCS], '5|1 2.5 0'); clean('nested PROC');
  is('wide parameters', [...WIDE, 'v258 = 1 : v259 = 2.5', ...G(['CALL p(40)'], ['PRINT v258; " "; v259']), 'END', 'PROC p(v258)', 'CALL q(3.5)', 'ENDP', 'PROC q(v259)', 'PRINT 1 / 0', 'ENDP'], '5|1 2.5'); clean('wide parameters');
  is('DEF FN', ['x = 5', ...G(['PRINT FN f(0)'], ['PRINT x']), 'END', 'DEF FN f(x) = 1 / x'], '5|5'); clean('DEF FN');
  is('recursion', ['n = 42', ...G(['CALL r(50)'], ['PRINT n']), 'END', 'PROC r(n)', 'IF n > 0 THEN', 'CALL r(n - 1)', 'ELSE', 'PRINT 1 / 0', 'ENDIF', 'ENDP'], '5|42'); clean('recursion');
  is('DEF FN in mid-expression', ['x = 2.5', ...G(['PRINT 10 + 20 * FN f(0)'], ['PRINT x; " "; 1 + 2']), 'END', 'DEF FN f(x) = 1 / x'], '5|2.5 3'); clean('mid-expression');
  is('a pending FLOAT reference across a nested call', ['x = 1.5', 'PRINT x + FN f(1)', 'PRINT x', 'END', 'DEF FN f(x) = x + FN g(2.25)', 'DEF FN g(x) = x * 2'], '7|1.5');
  // 10,000 trapped errors inside PROC calls
  s.exec(['t = 0 : p = 3', 'FOR i = 1 TO 2', 'NEXT i']);
  const free0 = s.byte('MGR_FREE_CNT');
  is('10,000 errors', ['t = 0 : p = 3', 'FOR i = 1 TO 10000', 'WHEN ERROR c', 'CALL q(i)', 'ELSE', 't = t + 1', 'END WHEN', 'NEXT i', 'PRINT t; " "; p', 'END', 'PROC q(p)', 'PRINT 1 / 0', 'ENDP'], '10000 3'); clean('10,000 errors');
  if (s.byte('MGR_FREE_CNT') !== free0) bad.push(`10,000 errors: ${s.byte('MGR_FREE_CNT')} banks free, were ${free0}`);
  is('a leaked FOR i, then FOR i in a block: the block still catches', ['FOR i = 1 TO 5', 'GOTO past', 'NEXT i', 'past: WHEN ERROR c', 'FOR i = 1 TO 2', 'NEXT i', 'PRINT 1 / 0', 'END WHEN', 'PRINT c'], '5'); clean('leaked FOR');
  is('a leaked wide FOR, then the same in a block', [...WIDE, 'FOR v259 = 1 TO 5', 'GOTO past', 'NEXT v259', 'past: WHEN ERROR c', 'FOR v259 = 1 TO 2', 'NEXT v259', 'PRINT 1 / 0', 'END WHEN', 'PRINT c'], '5'); clean('leaked wide FOR');
  is('FOR i outside and again inside a block', ['FOR i = 1 TO 1', 'WHEN ERROR c', 'FOR i = 1 TO 2', 'NEXT i', 'PRINT 1 / 0', 'ELSE', 'PRINT "caught "; c', 'END WHEN', 'NEXT i'], 'caught 5|RUNTIME ERROR 7 LINE 9');
  // 10,000 GOTO passes out of a block: the re-entry removes the old frame
  const RETRY = ['k = 0', 'again: WHEN ERROR c', 'k = k + 1', 'IF k < 10000 THEN GOTO again', 'END WHEN', 'PRINT k; " "; c'];
  const RETRYF = ['k = 0', 'again: FOR j = 1 TO 2', 'WHEN ERROR c', 'k = k + 1', 'IF k < 10000 THEN GOTO again', 'END WHEN', 'NEXT j', 'PRINT k; " "; c'];
  is('10,000 GOTO passes', RETRY, '10000 0'); clean('GOTO passes');
  is('10,000 GOTO passes with a FOR before the block', RETRYF, '10001 0'); clean('GOTO passes with a FOR');
  is('a retry loop round a block', ['t = 0', 'REPEAT r', 't = t + 1', 'WHEN ERROR c', 'x = 1 / (t - 100) * 0', 'x = 1 / (t - t)', 'END WHEN', 'IF t = 10000 THEN EXIT r', 'END REPEAT r', 'PRINT t; " "; c'], '10000 5'); clean('retry loop');
  // controls
  {
    const k = kit(ctx, { patch: (banks) => { const at = bankSym(ctx, 0, 'W_PREST') - 0x2000; [0x11, 8, 0, 0x19, 0xC9].forEach((b, i) => { banks[at + i] = b; }); } });   // ld de,8 / add hl,de / ret: the frame is skipped, nothing restored
    const r = k.exec(['a = 1', ...G(['CALL p(40)'], ['PRINT a']), 'END', 'PROC p(a)', 'PRINT 1 / 0', 'ENDP']);
    if (r.text === '5|1') bad.push(`control: without the restore the screen is still "${r.text}"`);
  }
  {
    const k = kit(ctx, { patch: (banks) => patchAt(banks, bankSym(ctx, 0, 'W_WHEN') - 0x2000, 40, [0xCD, null, null, 0x20, null], [null, null, null, 0x18, null]) });   // jr nz,.push -> jr .push
    const r = k.exec(RETRY);
    if (r.text === '10000 0') bad.push('control: WHEN_ON without the re-entry removal still passes the 10,000 GOTO passes');
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join(' | ') : 'unwind through FOR (narrow, wide), REPEAT, PROC, DEF FN, recursion and mid-expression; parameters restored; 10,000 errors and 10,000 GOTO passes leave the stack empty and the banks free; controls (no restore, no re-entry removal) are caught' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p123-unwind');
