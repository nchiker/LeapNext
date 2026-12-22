// P12.5 t2:p125-alias (docs/parts/P12.5.md 10.1): values that alias a parameter's own float slot. A DEF FN result and a PROC argument are copied: f(x) = x and f(x) = ABS(x) return the argument, two calls in one expression do not
// share a value. Control: a ROM with the copy removed from DEF FN (PUSH_I8 0 / ADD replaced by nothing) is reported.
import { pathToFileURL } from 'node:url';
import { kit, bankSym } from '../lib/p123.mjs';
import { standalone } from '../lib/standalone.mjs';

const CASES = [
  ['f(x) = x', ['x = 1.5', 'DEF FN f(x) = x', 'PRINT FN f(2.5)', 'PRINT x'], '2.5|1.5'],
  ['f(x) = x, two calls', ['DEF FN f(x) = x', 'PRINT FN f(2.5) + FN f(3.5)'], '6'],
  ['f(x) = ABS(x)', ['DEF FN f(x) = ABS(x)', 'PRINT FN f(2.5) + FN f(3.5)'], '6'],
  ['f(x) = ABS(x), x set', ['x = 1.5', 'DEF FN f(x) = ABS(x)', 'PRINT FN f(2.5) + FN f(3.5)', 'PRINT x'], '6|1.5'],
  ['an integer stays an integer', ['DEF FN f(x) = x', 'PRINT FN f(7) / 2', 'PRINT FN f(32767) + 0'], '3.5|32767'],
  ['small and large floats', ['DEF FN f(x) = x', 'PRINT FN f(65535); " "; FN f(-65536); " "; FN f(0.5)'], '65535 -65536 0.5'],
];
const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');

export default async function run(ctx) {
  const bad = [];
  for (const [name, lines, want] of CASES) {
    const k = kit(ctx), r = k.exec(lines), got = printed(r.text);
    if (r.ce !== 0 || r.ve !== 0 || got !== want) bad.push(`${name}: ce ${r.ce} ve ${r.ve} "${got}", want "${want}"`);
  }
  // control: a ROM whose compiler emits no result copy
  {
    const k = kit(ctx, { patch: (banks) => {
      const at = 3 * 8192 + bankSym(ctx, 3, 'EMIT_FLOAT_COPY') - 0x2000;
      banks[at] = 0xC9;   // EMIT_FLOAT_COPY returns at once
    } });
    const r = k.exec(CASES[1][1]);
    if (printed(r.text) === CASES[1][2]) bad.push('control: without the result copy FN f(2.5) + FN f(3.5) still prints 6');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `${CASES.length} programs: a DEF FN returns the argument's value, not the saved one; the control without the copy is reported` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125-alias');
