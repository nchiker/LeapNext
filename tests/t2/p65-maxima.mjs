// P6.5 t2:p65-maxima (docs/parts/P6.5.md section 2, RUNBOOK 12.5): the three nesting maxima, pinned together. Each is a program that compiles at the maximum and stops at one level more:
//  - block IF: 317 levels compile, the 318th stops at compile error 60 (the Z80 stack floor, COMPILE_STACK_CHECK; 4 B a level since P6.5, was 8 B and 159 levels in P6.3, Leap 212); at least 212 asserted.
//    The figure moves in steps of a page of stack (the check tests the high byte of SP), so a change of a few levels is a re-pin, not a fault;
//  - FOR: 819 frames of 10 B on the compile stack (CSTK_FRAME_LEN); the 820th stops at compile error 62;
//  - brackets: 105 nested parentheses compile (`x = ((...1...))`), the 106th stops at compile error 60 (the same stack check). IMPROVEMENTS' "error 66 at 64 levels" is not what the build does with plain brackets
//    (66 is a missing ')'): the 105 is measured at P6.5. Deeper brackets are step 7.
// This unit re-pins what the P6.3 note called interim (159 levels). A control: a changed pin (one level fewer or more) must be reported by the same comparison.
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export const PIN = { IF: 317, FOR: 819, BR: 105 };
const ifs = (n) => [...Array(n).fill('IF 1 THEN'), 'PRINT 7', ...Array(n).fill('ENDIF')];
const fors = (n) => [...Array.from({ length: n }, (_, i) => `FOR v${i % 200}${Math.floor(i / 200)} = 1 TO 1`), 'PRINT 5', ...Array.from({ length: n }, (_, i) => `NEXT v${(n - 1 - i) % 200}${Math.floor((n - 1 - i) / 200)}`)];
const brs = (n) => ['x = ' + '('.repeat(n) + '1' + ')'.repeat(n), 'PRINT x'];
const KINDS = [['IF', ifs, 60], ['FOR', fors, 62], ['BR', brs, 60]];

export default async function run(ctx) {
  const env = ctxEnv(ctx), bad = [], notes = [], compile = (lines) => runCase(env, { set: 'p65', id: 'x', lines, keys: [], maxi: 100_000_000, packages: [], tags: [] }, 'compile').t3c;
  // the comparison under test: a level count n passes when n compiles and n + 1 stops at `ce`
  const holds = (f, ce, n) => { const a = compile(f(n)), b = compile(f(n + 1)); return a.ce === 0 && b.ce === ce; };
  for (const [name, f, ce] of KINDS) {
    if (!holds(f, ce, PIN[name])) bad.push(`${name}: the maximum is not ${PIN[name]} (it compiles: ${compile(f(PIN[name])).ce === 0}; one more stops at ce ${compile(f(PIN[name] + 1)).ce}, wanted ${ce})`);
    else notes.push(`${name} ${PIN[name]}`);
  }
  if (PIN.IF < 212) bad.push(`block IF maximum ${PIN.IF} is below Leap's 212`);
  if (compile(ifs(212)).ce !== 0) bad.push('212 nested block IFs do not compile');
  // the control: a pin one level off is reported
  for (const [name, f, ce] of KINDS) for (const d of [-1, 1]) if (holds(f, ce, PIN[name] + d)) bad.push(`control: ${name} with the pin moved by ${d} still holds (the comparison is vacuous)`);
  // the stop at one level more reports the line of the level (IF: 0-based line 317)
  const over = compile(ifs(PIN.IF + 1));
  if (over.line !== PIN.IF) bad.push(`IF: the stop at ${PIN.IF + 1} levels is at line ${over.line}, wanted ${PIN.IF}`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `maxima pinned (the level that compiles, one more stops): ${notes.join(', ')}; block IF is above Leap's 212 (was 159 in P6.3); a pin moved by one level is reported` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p65-maxima');
