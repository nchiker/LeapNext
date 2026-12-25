// P12.3 t2:p123-continue (docs/parts/P12.3.md, acceptance tests): after a caught error the same array, string and float work: a failed DIM, a bad subscript, an error in a string expression, the string heap's out of memory (64), a DIM refused a bank with 64, an error in a sprite word.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';
import { kit, poke, peek } from '../lib/p123.mjs';

export default async function run(ctx) {
  const bad = [], s = kit(ctx);
  // run the lines; the screen's rows joined by '|' must be exactly 'want'
  const is = (name, lines, want) => { const r = s.exec(lines); if (r.text !== want) bad.push(`${name}: "${r.text}" (ce ${r.ce} ve ${r.ve}), wanted "${want}"`); return r; };
  is('a failed DIM, then the array and another DIM', ['DIM a(6) : a(2) = 3', 'WHEN ERROR c', 'DIM z(60000, 9)', 'END WHEN', 'DIM b(5) : b(4) = 2.5', 'a(5) = 1.5', 'PRINT c; " "; a(2) + a(5); " "; b(4)'], '64 4.5 2.5');
  is('a bad subscript, store and load', ['DIM a(6) : x = 1.5', 'WHEN ERROR c', 'a(9) = x * 2', 'END WHEN', 'WHEN ERROR d', 'x = x + a(9) * 2.5', 'END WHEN', 'a(5) = x * 3', 'PRINT c; " "; d; " "; a(5); " "; x'], '10 10 4.5 1.5');
  is('an error inside a string expression', ['a$ = "abc" : f = 2.5', 'WHEN ERROR c', 'FOR i = 1 TO 3', 'a$ = a$ + "z" + STR$(1 / (3 - i))', 'NEXT i', 'END WHEN', 'b$ = "ok" + "!"', 'PRINT c > 0; " "; LEN(a$); " "; b$; " "; f * f'], '1 9 ok! 6.25');
  is('string array errors', ['DIM a$(4, 4) : a$(1) = "one"', 'WHEN ERROR c', 'a$(7) = "x"', 'END WHEN', 'a$(3) = "th" + "ree"', 'PRINT c; " "; a$(1); a$(3)'], '10 onethr');
  is('errors in mid-expression, 200 times', ['DIM a(2) : s$ = ""', 't = 0', 'FOR i = 1 TO 200', 'WHEN ERROR c', 's$ = "p" + "q" : t = t + 1.5 * (2 + a(i))', 'END WHEN', 'NEXT i', 'PRINT t; " "; s$; " "; 1.5 * 3'], '3 pq 4.5');
  is('a sprite word', ['WHEN ERROR c', 'SPRITE 64, 0, 0, 0', 'END WHEN', 'SPRITE 0, 10, 10, 5', 'MOVE 0, 20, 20', 'PRINT c > 0'], '1');
  // the string heap's out of memory, t2:p54-heap-oom's setup (one bank left above the floor, one array leaving a single page): the growth is refused with 64, the old values stay, the program goes on
  {
    const h = kit(ctx), st = h.m.cpu.state, saved = { ...st }, stack = Array.from(peek(h.m, 0xFEC0, 0x40));
    h.k.csp(h.byte('MGR_FREE_CNT') - h.byte('MGR_FLOOR') - 3);
    poke(h.m, 0xFEC0, stack); Object.assign(st, saved);
    const r = h.exec(['DIM a(1380)', 'k$ = "keep"', 'p$ = ""', 'FOR i = 1 TO 200', 'p$ = p$ + "q"', 'NEXT i', 'b1$ = p$', 'c = 0', 'WHEN ERROR c', 'b2$ = p$', 'b3$ = p$', 'END WHEN', 'PRINT c; " "; k$; " "; LEN(p$); " "; LEN(b1$)', 'k$ = "k2" : PRINT k$']);
    if (r.text !== '64 keep 200 200|k2') bad.push(`string heap out of memory: "${r.text}" (ce ${r.ce} ve ${r.ve}), wanted "64 keep 200 200|k2"`);
  }
  // P13.D (review change 3): FILL claims no banks now, so the refused statement is a DIM. No bank left: every free bank is claimed (the floor set to 0 first), so the DIM's claim is refused with 64: caught the first time, uncaught the second
  s.prog(['CLS', 'CIRCLE 120, 90, 40', 'WHEN ERROR c', 'DIM y(3000)', 'END WHEN', 'PRINT c', 'DIM y(3000)', 'PRINT "no"']);
  const floor = s.byte('MGR_FLOOR');
  poke(s.m, s.S('MGR_FLOOR'), [0]);
  const st = s.m.cpu.state, saved = { ...st }, stack = Array.from(peek(s.m, 0xFEC0, 0x40)), n = s.byte('MGR_FREE_CNT');
  s.k.csp(n);
  poke(s.m, 0xFEC0, stack); Object.assign(st, saved);
  const t = s.run(), rows = t.split('|');   // '?' rows of the drawn picture sit between the caught 64 and the message
  if (rows[0] !== '64' || rows.at(-1) !== 'OUT OF MEMORY LINE 7' || s.byte('MGR_FREE_CNT') !== 0 || s.k.rebuild().length || s.byte('MGR_CSP_N') !== n) bad.push(`DIM with no bank free: first row "${rows[0]}", last "${rows.at(-1)}", free ${s.byte('MGR_FREE_CNT')}, rebuild ${s.k.rebuild()[0] ?? 'clean'}, compile claims ${s.byte('MGR_CSP_N')} (claimed ${n}), wanted 64 caught once, then uncaught at line 7`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.join(' | ') : 'after a failed DIM, a bad subscript, an error in a string expression, a string array, 200 errors in mid-expression, a sprite word, a refused string growth and a DIM refused a bank the same variables work' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p123-continue');
