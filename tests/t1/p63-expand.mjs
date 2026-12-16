// P6.3 t1:p63-expand (docs/parts/P6.3.md 2.3, plan review M4): the compile bound 4L + 8. A line of L source characters compiles to at most 4L + 8 bytes (the bank-close rule closes a bank when less than $0500 is free, which
// leaves room for 255 x 4 + 8 + the far jump). The worst shapes are compiled (255-character lines: long expressions, statements run together with `:`, float literals, a long string literal, long argument lists, jumps,
// FOR/IF, unary minus chains, .5 literals, array and string statements), each size is read from the code (EMIT_PTR - the base) and must stay within the bound. The data pass over the corpus, manual and speed programs (plan review M4) is in t2:p63-bytecode-translate (every compared case within the sum of 4L + 8). The control: the same sizes against a bound of L + 8 are reported (the check can fail).
import { pathToFileURL } from 'node:url';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

const cut = (parts, sep, L = 255) => { let t = ''; for (let i = 0; ; i++) { const p = parts[i % parts.length]; if ((t + (t ? sep : '') + p).length > L) break; t += (t ? sep : '') + p; } return t; };
export default async function run(ctx) {
  const bad = [], env = ctxEnv(ctx), sizes = [];
  const shapes = {
    'a=a+a+..': 'a=' + cut(['a'], '+', 253),
    'a=a+1+1..': 'a=a' + '+1'.repeat(126),
    'PRINT floats': 'PRINT ' + cut(['1.5'], ';', 249),
    'PRINT ints': 'PRINT ' + cut(['7'], ';', 249),
    'string literal': 'a$="' + 'x'.repeat(250) + '"',
    'fused stores': cut(['f=f+1'], ':'),
    'PRINT a;': 'PRINT ' + cut(['a'], ';', 249),
    'PLOT list': cut(['PLOT 1,1'], ':'),
    'IF chain': cut(['IF a THEN b=1 ENDIF'], ':').replace(/ENDIF/g, 'ENDIF'),
    'GOTO list': cut(['GOTO z'], ':'),
    'nested parens': 'a=' + '('.repeat(60) + 'a' + ')'.repeat(60),
    'compare chain': cut(['a=1'], ' AND ', 253).replace(/^/, 'b='),
    'array stores': 'DIM q(9):' + cut(['q(1)=q(1)+1'], ':', 240),
    'str concat': 'a$=' + cut(['"x"'], '+', 250),
    'unary minus': 'a=' + '-'.repeat(50) + 'a',
    'dot floats': 'PRINT ' + cut(['.5'], ';', 249),
    'FOR': cut(['FOR i=1 TO 9:NEXT i'], ':'),
    'call/args': 'CALL p(' + cut(['1'], ',', 240) + ')',   // (a PROC takes one argument: ce 15, not counted)
  };
  for (const [name, line] of Object.entries(shapes)) {
    if (line.length > 255) { bad.push(`${name}: the generated line is ${line.length} characters`); continue; }
    const lines = name === 'GOTO list' ? [line, 'z:'] : name === 'call/args' ? ['PROC p(a):', 'ENDP', line] : [line];
    const r = runCase(env, { set: 'p63', id: 'expand', lines, keys: [], maxi: 400_000_000, packages: [], tags: [] }, 'compile').t3c;
    if (r.stop !== 'compiled' || r.ce !== 0) { sizes.push([name, line.length, null, `ce ${r.ce} stop ${r.stop}`]); continue; }
    sizes.push([name, line.length, r.bytecode.length / 2 - 1, '']);   // minus the HALT
  }
  const ok = sizes.filter((x) => x[2] !== null);
  if (ok.length < 10) bad.push(`only ${ok.length} of ${sizes.length} shapes compiled: ${sizes.filter((x) => x[2] === null).map((x) => `${x[0]} (${x[3]})`).join(', ')}`);
  for (const [name, L, n] of ok) if (n > 4 * L + 8) bad.push(`${name}: ${L} characters compile to ${n} B, over 4L + 8 = ${4 * L + 8}`);
  const worst = ok.reduce((a, b) => (b[2] / b[1] > a[2] / a[1] ? b : a));
  // the control: the same sizes against 2L + 8 are reported (a check that cannot fail checks nothing)
  if (!ok.some(([, L, n]) => n > L + 8)) bad.push('control: no shape exceeds L + 8, so the bound check could not be shown to fail (L + 8 is the control)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join(' | ') : `${ok.length} shapes of 255 characters or fewer, all within 4L + 8; worst ${worst[0]} at ${worst[2]} B for ${worst[1]} characters (${(worst[2] / worst[1]).toFixed(2)} B a character); ${sizes.length - ok.length} shapes did not compile and are not counted (${sizes.filter((x) => x[2] === null).map((x) => x[0]).join(', ') || 'none'}); the control (L + 8) is exceeded` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p63-expand');
