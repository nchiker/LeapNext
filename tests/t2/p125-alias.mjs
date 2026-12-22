// P12.5 t2:p125-alias (docs/parts/P12.5.md 10.1): values that alias a parameter's own float slot. A DEF FN result and a PROC argument are copied: f(x) = x and f(x) = ABS(x) return the argument, two calls in one expression do not
// share a value. Control: a ROM with the copy removed from DEF FN (PUSH_I8 0 / ADD replaced by nothing) is reported.
import { pathToFileURL } from 'node:url';
import { kit, bankSym, patchAt } from '../lib/p123.mjs';
import { standalone } from '../lib/standalone.mjs';

const CASES = [
  ['f(x) = x', ['x = 1.5', 'DEF FN f(x) = x', 'PRINT FN f(2.5)', 'PRINT x'], '2.5|1.5'],
  ['f(x) = x, two calls', ['DEF FN f(x) = x', 'PRINT FN f(2.5) + FN f(3.5)'], '6'],
  ['f(x) = ABS(x)', ['DEF FN f(x) = ABS(x)', 'PRINT FN f(2.5) + FN f(3.5)'], '6'],
  ['f(x) = ABS(x), x set', ['x = 1.5', 'DEF FN f(x) = ABS(x)', 'PRINT FN f(2.5) + FN f(3.5)', 'PRINT x'], '6|1.5'],
  ['an integer stays an integer', ['DEF FN f(x) = x', 'PRINT FN f(7) / 2', 'PRINT FN f(32767) + 0'], '3.5|32767'],
  ['swap: all arguments are evaluated first', ['a = 1.5 : b = 2.5', 'CALL sw(b, a)', 'PRINT a; " "; b', 'END', 'PROC sw(a, b):', 'PRINT a; " "; b', 'ENDP'], '2.5 1.5|1.5 2.5'],
  ['rotate', ['x = 1.5 : y = 2.5 : z = 3.5', 'CALL r(y, z, x)', 'END', 'PROC r(x, y, z):', 'PRINT x; " "; y; " "; z', 'ENDP'], '2.5 3.5 1.5'],
  ['arguments naming the parameters, DEF FN', ['a = 1.5 : b = 2.5', 'DEF FN d(a, b) = a * 100 + b', 'PRINT FN d(b, a)', 'PRINT a; " "; b'], '251.5|1.5 2.5'],
  ['one float argument naming a later parameter', ['a = 1.5 : b = 2.5 : c = 3.5', 'CALL p(c, c, a)', 'END', 'PROC p(a, b, c):', 'PRINT a; " "; b; " "; c', 'ENDP'], '3.5 3.5 1.5'],
  ['ABS and variables as arguments', ['a = 1.5 : b = 2.5', 'CALL p(ABS(b), a, b)', 'END', 'PROC p(a, b, c):', 'PRINT a; " "; b; " "; c', 'ENDP'], '2.5 1.5 2.5'],
  ['small and large floats', ['DEF FN f(x) = x', 'PRINT FN f(65535); " "; FN f(-65536); " "; FN f(0.5)'], '65535 -65536 0.5'],
];
const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');

export default async function run(ctx) {
  const bad = [];
  for (const [name, lines, want] of CASES) {
    const k = kit(ctx), r = k.exec(lines), got = printed(r.text);
    if (r.ce !== 0 || r.ve !== 0 || got !== want) bad.push(`${name}: ce ${r.ce} ve ${r.ve} "${got}", want "${want}"`);
  }
  // controls: a ROM without the copy at the call, and one without it in DEF FN, are reported
  const nop = (label, from, to, lines, want) => {
    const k = kit(ctx, { patch: (banks) => {
      const lo = bankSym(ctx, 3, from) - 0x2000, hi = bankSym(ctx, 3, to) - 0x2000, copy = bankSym(ctx, 3, 'EMIT_FLOAT_COPY');
      patchAt(banks, 3 * 8192 + lo, hi - lo, [0xCD, copy & 255, copy >> 8], [0, 0, 0]);
    } });
    const r = k.exec(lines);
    if (printed(r.text) === want) bad.push(`control (${label}): still prints "${want}"`);
  };
  nop('no copy at the call', 'CALL_COMMON', 'COMPILE_DEF_FN', CASES.find((c) => c[0] === 'rotate')[1], '2.5 3.5 1.5');
  nop('no copy in DEF FN', 'DEF_BODY', 'COMPILE_RAISE_ERROR', CASES[1][1], CASES[1][2]);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${CASES.length} programs: a DEF FN returns the argument's value, and arguments are copied before a later bind; both controls are reported` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125-alias');
