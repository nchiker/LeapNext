// Night fixes A, t2:fix-redim: a second DIM of one dimension count is allowed (DIM a(3), CLEAR, DIM a(3) was compile error 38), in a program and typed; another count, and a parameter of the PROC, are still 38.
// Night fixes code review M1: a second DIM of a stored string array with another width must not change the symbol's width, or every later typed statement is refused. L2: a PROC head's name, then two DIMs, runs.
import { pathToFileURL } from 'node:url';
import { kit } from '../lib/p123.mjs';
import { session, str, lna } from '../lib/p53.mjs';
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
  is('a PROC head, then two DIMs (numeric)', ['PROC p(a()):', 'ENDP', 'DIM a(3)', 'DIM a(3)', 'PRINT DIMN(a)'], '3');
  is('a PROC head, then two DIMs (string)', ['PROC p(w$()):', 'ENDP', 'DIM w$(3)', 'DIM w$(3)', 'PRINT "["; w$(1); "]"'], '[]');
  // M1: a stored string array of width 8
  const stored = (lines) => {
    const s = session(ctx, { files: { 'S.ARR': lna(3, [2], 8, [str('kept', 8), str('b', 8)]) }, memory: 'plus-512k' });
    if (s.F.cmd('LOAD "S" ARRAY w$') !== 'LOADED') bad.push('stored: the LOAD failed');
    s.F.setProgram(lines);
    return { s, first: s.run().join('|') };
  };
  const typed = (name, line, want) => {
    const { s, first } = stored(['DIM w$(2, 8)', 'PRINT w$(0)']);
    if (!first.includes('kept')) bad.push(`${name}: the program: ${first}`);
    const refused = s.out(line).join('|');
    if (!refused.includes(want)) bad.push(`${name}, ${line}: "${refused.slice(-60)}", want ${want}`);
    for (const [next, exp] of [[':PRINT 2', '2'], [':x = 5 : PRINT x', '5']]) {
      const got = s.out(next).map((r) => r.trim());
      if (!got.includes(exp) || got.join('|').includes('MISMATCH')) bad.push(`${name}, then ${next}: "${got.join('|').slice(-60)}", want ${exp}`);
    }
  };
  typed('typed DIM of another width', ':DIM w$(2, 12)', 'ARRAY SIZE MISMATCH');
  typed('the same in a line that does not compile', ':DIM w$(2, 12) : PRINT (', 'SYNTAX ERROR');
  {
    const { first } = stored(['PRINT "p"', 'DIM w$(2, 8)', 'PRINT w$(0)', 'DIM w$(2, 12)']);
    if (!(first.includes('kept') && first.includes('ARRAY SIZE MISMATCH LINE 4'))) bad.push(`a program with two widths: "${first.slice(-90)}", want its first lines, then ARRAY SIZE MISMATCH LINE 4`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : 'DIM again after CLEAR (numeric, string, 2-D, typed) and without CLEAR; another count and a parameter are 38; a stored string array keeps its width' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:fix-redim');
