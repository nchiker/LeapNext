// P4.4b T2 t2:p44b-stack (docs/parts/P4.4b.md 7): compiled expressions that need more than one page (85 entries) of the operand stack. "1=1+1*(" leaves three operands pending a level, so 30 levels hold over 90
// entries (the compiler's own nesting guard, error 66, stops long before 340: the whole 340 are t1:p44b-stack-paths). A float temporary held at the bottom of the stack (page $DF) must survive a float
// temporary made while the top is in page $DE (VM_TEMP_PICK across the page edge). Each program's lowest VM_SP is watched. A string temporary at the bottom of a deep stack must survive too, but the
// compiler's guard does not let a string expression reach a second page: that edge for strings is t1:p44b-stack-paths's (the same VM_TEMP_PICK, another tag).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx), SY = ctx.syms('build-exrom', 'build-home'), VMSP = SY.get('VM_SP'), notes = [];
  const nest = (n, inner) => '1=1+1*('.repeat(n) + inner + ')'.repeat(n);
  // the value of n levels around x: 1 = 1 + 1 * x is true (1) when x is 0
  const value = (n, x) => { for (let i = 0; i < n; i++) x = 1 === 1 + x ? 1 : 0; return x; };
  const go = (id, lines, want, deep = true) => {
    let low = 0xFFFF;
    const onRunMachine = (m) => { const step = m.stepInstruction.bind(m), ram = m.memory.ram; m.stepInstruction = () => { step(); const v = ram[VMSP] | (ram[VMSP + 1] << 8); if (v >= 0xDC00 && v < low) low = v; }; };
    const r = runCase(env, { set: 'p44b', id, lines, keys: [], maxi: 400_000_000, packages: [], tags: [] }, 'run', { onRunMachine }).t3r;
    const got = (r.rows?.[0] ?? '').trim();
    if (r.ce !== 0 || r.ve !== 0 || got !== want) bad.push(`${id}: ce ${r.ce} ve ${r.ve} "${got}", want "${want}"`);
    if (deep && low >= 0xDF00) bad.push(`${id}: the stack stayed in one page (lowest VM_SP $${low.toString(16)})`);
    notes.push(`${id} lowest SP $${low.toString(16).toUpperCase()}`);
  };
  go('ints', ['PRINT ' + nest(30, '1')], String(value(30, 1)));
  // P6.1 (a line holds 255 characters): 28 levels (the lines were 257 and 263 characters with 29 and 32 levels; ints 30); still over the 85 entries of one page, which the unit asserts
  go('floats', ['PRINT (1.5*2.5)+(' + nest(28, '2.5*3.5') + ')'], String(+(3.75 + value(28, 8.75)).toFixed(4)));   // P6.5 c: the display drops trailing zeros (4.75)
  go('strings', ['a$="a"', 'b$="b"', 'PRINT a$+"x"+CHR$(64+(' + nest(20, 'LEN(b$+"yz")') + '))'], 'ax' + String.fromCharCode(64 + value(20, 3)), false);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `deeper than one page: ${notes.join('; ')}; the float temporary at the bottom survives; the string one at a shallower depth` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p44b-stack');
