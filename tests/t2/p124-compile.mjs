// P12.4 t2:p124-compile (docs/parts/P12.4.md 2, 3, 8): PLAY with one, two and three string expressions, PLAY "", PLAY() in expressions, the strings copied as given, and the compile errors (the codes DELETE gives for the same faults).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit } from '../lib/p124.mjs';

export default async function run(ctx) {
  const bad = [], s = kit(ctx);
  const is = (name, lines, want, strs) => {
    const r = s.exec(lines);
    if (r.text !== want || r.ce || r.ve) bad.push(`${name}: "${r.text}" (ce ${r.ce} ve ${r.ve}), wanted "${want}"`);
    if (strs) { const got = [0, 1, 2].map((v) => s.str(v)); if (got.join('/') !== strs.join('/')) bad.push(`${name}: copies ${got.join('/')}, wanted ${strs.join('/')}`); }
  };
  is('one literal', ['PLAY "cde"', 'PRINT PLAY()'], '1', ['cde', '', '']);
  is('stop', ['PLAY "cde"', 'PLAY ""', 'PRINT PLAY()'], '0', ['', '', '']);
  is('three expressions', ['a$ = "c"', 'PLAY a$ + "d", "e" + "f", LEFT$("gab", 2)', 'PRINT PLAY()'], '1', ['cd', 'ef', 'ga']);
  is('three literals, a join in the third', ['PLAY "c", "d", "e" + "f"'], '', ['c', 'd', 'ef']);
  is('a later change and CLEAR leave the copies', ['a$ = "cde"', 'PLAY a$', 'a$ = "zzz"', 'CLEAR'], '', ['cde', '', '']);
  is('two voices after three', ['PLAY "c", "d", "e"', 'PLAY "f", "g"'], '', ['f', 'g', '']);
  is('one-line IF, a colon', ['IF 1 = 1 THEN PLAY "c" : PRINT 2', 'PRINT 3'], '2|3', ['c', '', '']);
  is('PLAY() in expressions', ['PLAY ""', 'x = PLAY() + 1', 'PLAY "c"', 'IF PLAY() = 1 THEN PRINT x; " "; PLAY() * 5'], '1 5');
  is('spaces and no voice with a note', ['PLAY "T200 V3", " "', 'PRINT PLAY()'], '0');
  is('255 characters', ['a$ = "c"', 'FOR i = 1 TO 8 : a$ = a$ + a$ : NEXT i', 'b$ = LEFT$(a$, 255)', 'PLAY b$', 'PRINT PLAY()'], '1', ['c'.repeat(255), '', '']);
  const typed = s.out(':PLAY "c" : PRINT PLAY()').join('|');
  if (typed !== '1') bad.push(`typed line: "${typed}"`);
  // compile errors: the code DELETE (or COPY) gives for the same fault
  const code = (line) => s.exec([line]).ce;
  for (const [name, play, like] of [['no argument', 'PLAY', 'DELETE'], ['a number', 'PLAY 1', 'DELETE 1'], ['a number variable', 'PLAY a', 'DELETE a'], ['a trailing comma', 'PLAY "c",', 'DELETE'], ['a number second', 'PLAY "c", 2', 'DELETE 2'], ['a fourth string', 'PLAY "a", "b", "c", "d"', 'DELETE "a", "d"']]) {
    const a = code(play), b = code(like);
    if (!a || a !== b) bad.push(`${name}: ${play} gives ${a}, ${like} gives ${b}`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : 'the three forms, expressions, copies, PLAY() in expressions and on a typed line; six compile errors with the codes DELETE gives' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p124-compile');
