// P12.5 t2:p125-locals (docs/parts/P12.5.md 1, 10.1): locals after ';': start at 0, the old value comes back, recursion, dynamic scope (a called PROC sees the caller's locals). Control: a ROM whose locals are not zeroed is reported.
import { pathToFileURL } from 'node:url';
import { kit, bankSym, patchAt } from '../lib/p123.mjs';
import { fill } from '../lib/p62b.mjs';
import { standalone } from '../lib/standalone.mjs';

const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');

const CASES = [
  ['start at 0 and come back', ['a = 7 : b = 2.5 : c = 100', 'CALL p()', 'PRINT a; " "; b; " "; c', 'END', 'PROC p(; a, b):', 'PRINT a; " "; b; " "; c', 'a = 1 : b = 1.5', 'PRINT a + b', 'ENDP'], '0 0 100|2.5|7 2.5 100'],
  ['parameters and locals together', ['x = 4 : y = 5 : z = 6', 'CALL p(10, 20)', 'PRINT x; " "; y; " "; z', 'END', 'PROC p(x, y; z):', 'PRINT x; " "; y; " "; z', 'z = x + y', 'PRINT z', 'ENDP'], '10 20 0|30|4 5 6'],
  ['a float local and a float parameter', ['t = 0.25 : u = 9', 'CALL p(1.5)', 'PRINT t; " "; u', 'END', 'PROC p(u; t):', 't = u * 2.5', 'PRINT t + u', 'ENDP'], '5.25|0.25 9'],
  ['dynamic scope', ['v = 1', 'CALL p()', 'PRINT v', 'END', 'PROC p(; v):', 'v = 42', 'CALL q()', 'PRINT v', 'ENDP', 'PROC q():', 'PRINT v', 'v = v + 1', 'ENDP'], '42|43|1'],
  ['recursion: the local survives the deeper calls', ['s = 3', 'CALL r(10)', 'PRINT s; " "; t', 'END', 'PROC r(n; s):', 'IF n > 0 THEN', 's = n', 'CALL r(n - 1)', 't = t + s', 'ENDIF', 'ENDP'], '3 55'],
  ['eight locals and eight parameters', ['l1 = 1 : l8 = 8', 'CALL p(1, 2, 3, 4, 5, 6, 7, 8)', 'PRINT l1; " "; l8; " "; p1', 'END', 'PROC p(p1, p2, p3, p4, p5, p6, p7, p8; l1, l2, l3, l4, l5, l6, l7, l8):', 'l1 = p1 + p8 : l8 = p2 + p7', 'PRINT l1; " "; l8; " "; l2 + l3 + l4 + l5 + l6 + l7', 'ENDP'], '9 9 0|1 8 0'],
  ['wide locals', [...fill(260), 'v258 = 5 : v1 = 6', 'CALL p()', 'PRINT v258; " "; v1', 'END', 'PROC p(; v1, v258):', 'PRINT v1; " "; v258', 'v1 = 1 : v258 = 2', 'ENDP'], '0 0|5 6'],
];

export default async function run(ctx) {
  const bad = [];
  for (const [name, lines, want] of CASES) {
    const r = kit(ctx).exec(lines), got = printed(r.text);
    if (r.ce !== 0 || r.ve !== 0 || got !== want) bad.push(`${name}: ce ${r.ce} ve ${r.ve} "${got}", want "${want}"`);
  }
  // control: a local is not zeroed (the value of its PUSH_I8: xor a -> inc a, so it starts at 2)
  {
    const k = kit(ctx, { patch: (banks) => {
      const lo = bankSym(ctx, 3, 'EMIT_BINDS') - 0x2000, hi = bankSym(ctx, 3, 'EMIT_UNBINDS') - 0x2000;
      patchAt(banks, 3 * 8192 + lo, hi - lo, [0x3E, 0x01, 0xE7, 0xAF, 0xE7], [null, null, null, 0x3C, null]);
    } });
    const r = k.exec(CASES[0][1]);
    if (printed(r.text) === CASES[0][2]) bad.push('control: with a local starting at 2 the output is unchanged');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${CASES.length} programs; the control is reported` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125-locals');
