// P12.5 t2:p125-params (docs/parts/P12.5.md 10.1): several parameters of PROC and DEF FN: 0, 2 and 8; integers and floats; forward calls; nested FN in arguments; narrow and wide ids in one head; a PROC in another code
// bank than its CALL; a definition nested in a PROC with more and with fewer values; the old values back afterwards. Control: a ROM that unbinds in the order it binds is reported.
import { pathToFileURL } from 'node:url';
import { kit, bankSym } from '../lib/p123.mjs';
import { fill } from '../lib/p62b.mjs';
import { standalone } from '../lib/standalone.mjs';

const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');

const EIGHT = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const CASES = [
  ['0, 2 and 8 parameters', ['CALL z()', 'CALL two(1, 2.5)', 'CALL eight(1, 2, 3, 4, 5, 6, 7, 8)', 'PRINT a; " "; b; " "; h', 'END', 'PROC z():', 'PRINT "z"', 'ENDP', 'PROC two(a, b):', 'PRINT a; " "; b', 'ENDP',
    'PROC eight(a, b, c, d, e, f, g, h):', 'PRINT a; b; c; d; e; f; g; h', 'ENDP'], 'z|1 2.5|12345678|0 0 0'],
  ['old values back, backward calls', ['a = 7 : b = 2.5 : c = 100', 'GOTO go', 'PROC p(a, b, c):', 'PRINT a + b + c', 'ENDP', 'go: CALL p(1.5, 2, 3)', 'PRINT a; " "; b; " "; c'], '6.5|7 2.5 100'],
  ['DEF FN with 0, 2 and 8', ['a = 9', 'DEF FN z() = 4.5', 'DEF FN g(a, b) = a * 10 + b', 'DEF FN s(a, b, c, d, e, f, g, h) = a + b * 2 + c * 3 + d * 4 + e * 5 + f * 6 + g * 7 + h * 8', 'PRINT FN z(); " "; FN g(1, 2)',
    'PRINT FN s(1, 1, 1, 1, 1, 1, 1, 1); " "; FN s(0.5, 0, 0, 0, 0, 0, 0, 2.5)', 'PRINT a'], '4.5 12|36 20.5|9'],
  ['nested FN in arguments, FN in an IF comparison', ['DEF FN g(a, b) = a * 10 + b', 'DEF FN h(a, b) = a - b', 'PRINT FN g(FN g(1, 2), FN h(9, 4))', 'IF FN g(1, 2) > FN g(1, 1) THEN PRINT "gt"', 'IF FN h(FN g(0, 3), 1) = 2 THEN PRINT "eq"'], '125|gt|eq'],
  ['definitions nested in a PROC with locals', ['x = 1 : y = 2 : z = 3 : w = 4', 'CALL oo(10)', 'PRINT x; y; z; w', 'END', 'PROC oo(x; y, z):', 'y = 20', 'DEF FN d(z, w) = z * 10 + w', 'PROC more(x, y, w; z):', 'PRINT x; y; z; w', 'ENDP',
    'PROC less():', 'PRINT w', 'ENDP', 'PRINT FN d(x, y)', 'CALL more(5, 6, 7)', 'CALL less()', 'PRINT x; " "; y; " "; z; " "; w', 'ENDP'], '120|5607|4|10 20 0 4|1234'],
  ['narrow and wide ids in one head', [...fill(260), 'v1 = 3 : v258 = 4', 'CALL p(11, 22)', 'PRINT v1; " "; v258', 'END', 'PROC p(v1, v258):', 'PRINT v1; " "; v258', 'ENDP'], '11 22|3 4'],
  ['forward recursion with two parameters', ['CALL r(100, 0)', 'END', 'PROC r(n, t):', 'IF n = 0 THEN', 'PRINT t', 'ELSE', 'CALL r(n - 1, t + n)', 'ENDIF', 'ENDP'], '5050'],
];
const K = 1800;   // lines that cross a code bank edge (t2:p63-banks)
const far = ['f = 0', 'a = 1 : b = 2', 'CALL p(3, 4.5, 5)', 'PRINT a; " "; b; " "; FN s(1.5, 2)', 'END', ...Array.from({ length: K }, () => 'f = f + 1'), 'PROC p(a, b, c):', 'PRINT a; " "; b; " "; c', 'ENDP', 'DEF FN s(a, b) = a + b'];

export default async function run(ctx) {
  const bad = [];
  const check = (k, name, lines, want) => { const r = k.exec(lines), got = printed(r.text); if (r.ce !== 0 || r.ve !== 0 || got !== want) bad.push(`${name}: ce ${r.ce} ve ${r.ve} "${got}", want "${want}"`); };
  for (const [name, lines, want] of CASES) check(kit(ctx), name, lines, want);
  { const k = kit(ctx); check(k, 'a PROC and a DEF FN in another code bank', far, '3 4.5 5|1 2 3.5'); if (k.byte('CODE_NB') < 1) bad.push(`the program crossed no code bank (CODE_NB ${k.byte('CODE_NB')})`); }
  // control: EMIT_UNBINDS walks the list forward, as EMIT_BINDS does (the wrong order)
  {
    const sym = (n) => bankSym(ctx, 3, n);
    const k = kit(ctx, { patch: (banks) => {
      const at = 3 * 8192 + sym('EMIT_UNBINDS') - 0x2000, w = (a) => [a & 255, a >> 8];
      [0x1E, 0, 0xCD, ...w(sym('HEAD_ID')), 0xD8, 0x3E, 57, 0xCD, ...w(sym('EMIT_PARAM_OP')), 0x1C, 0x18, 0xF3].forEach((b, i) => { banks[at + i] = b; });
    } });
    const r = k.exec(CASES[1][1]);
    if (printed(r.text) === CASES[1][2]) bad.push('control: with UNBIND in bind order the old values are still back');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${CASES.length + 1} programs; the reversed-UNBIND control is reported` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125-params');
