// Night fixes A, t2:fix-redim: a second DIM of one dimension count is allowed (DIM a(3), CLEAR, DIM a(3) was compile error 38), in a program and typed; another count, and a parameter of the PROC, are still 38.
import { pathToFileURL } from 'node:url';
import { kit } from '../lib/p123.mjs';
import { standalone } from '../lib/standalone.mjs';

const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');

export default async function run(ctx) {
  const bad = [];
  const is = (name, lines, want) => { const r = kit(ctx).exec(lines), got = printed(r.text); if (got !== want) bad.push(`${name}: "${got.slice(-90)}" (ce ${r.ce} ve ${r.ve}), want "${want}"`); };
  const refused = (name, lines) => { const r = kit(ctx).exec(lines); if (r.ce !== 38) bad.push(`${name}: compile error ${r.ce}, want 38`); };
  is('DIM, CLEAR, DIM: a new, empty array', ['DIM a(3)', 'a(1) = 5', 'CLEAR', 'DIM a(3)', 'PRINT a(1); " "; DIMN(a)'], '0 3');
  is('a string array', ['DIM w$(3, 8)', 'w$(1) = "x"', 'CLEAR', 'DIM w$(3, 8)', 'PRINT "["; w$(1); "]"'], '[]');
  is('two dimensions, another size', ['DIM a(2, 2)', 'CLEAR', 'DIM a(4, 5)', 'a(3, 4) = 7', 'PRINT a(3, 4)'], '7');
  is('no CLEAR: the second DIM sizes it again', ['DIM a(3)', 'a(1) = 5', 'DIM a(9)', 'PRINT a(1); " "; DIMN(a)'], '0 9');
  refused('another dimension count', ['DIM a(3)', 'CLEAR', 'DIM a(3, 3)']);
  refused('DIM of a parameter of its PROC', ['DIM s(3)', 'CALL p(s())', 'END', 'PROC p(a()):', 'DIM a(3)', 'ENDP']);
  {
    const k = kit(ctx);
    k.prog(['PRINT "p"']); k.run();
    const got = [':DIM a(3)', ':a(1) = 5', ':CLEAR', ':DIM a(3)', ':PRINT a(1) + DIMN(a)'].map((l) => printed(k.out(l).join('|'))).at(-1);
    if (got !== '3') bad.push(`typed: "${got}" (ce ${k.ce()} ve ${k.ve()}), want "3"`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'DIM again after CLEAR (numeric, string, 2-D, typed) and without CLEAR; another count and a parameter are 38' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:fix-redim');
