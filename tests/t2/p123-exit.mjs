// P12.3 t2:p123-exit (docs/parts/P12.3.md, acceptance tests): EXIT FOR and EXIT name out of one and two blocks; GOTO out of and into blocks; CLEAR in a block; NEXT for a loop opened outside the block.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';
import { kit } from '../lib/p123.mjs';

export default async function run(ctx) {
  const bad = [], s = kit(ctx);
  // run the lines; the screen's rows joined by '|' must be exactly 'want'
  const is = (name, lines, want) => { const r = s.exec(lines); if (r.text !== want) bad.push(`${name}: "${r.text}" (ce ${r.ce} ve ${r.ve}), wanted "${want}"`); return r; };
  const clean = (name) => { const csp = s.word('VM_CSP'), bot = s.word('RT_BOT'); if (csp !== bot) bad.push(`${name}: the control stack holds ${bot - csp} B after the run`); };
  const UNCAUGHT = (n) => new RegExp(`^RUNTIME ERROR 5 LINE ${n}$`);
  const uncaught = (name, lines, line, before = '') => {
    const r = s.exec(lines), parts = r.text.split('|'), last = parts.pop();
    if (!UNCAUGHT(line).test(last) || parts.join('|') !== before) bad.push(`${name}: "${r.text}", wanted "${before}" then the error 5 at line ${line} uncaught`);
  };
  uncaught('EXIT FOR through a block', ['FOR i = 1 TO 3', 'WHEN ERROR c', 'EXIT FOR', 'END WHEN', 'NEXT i', 'PRINT i; c', 'PRINT 1 / 0'], 7, '10'); clean('EXIT FOR');
  uncaught('EXIT FOR through two blocks and an inner loop', ['FOR i = 1 TO 3', 'WHEN ERROR c', 'WHEN ERROR d', 'FOR j = 1 TO 2', 'EXIT FOR', 'NEXT j', 'EXIT FOR', 'END WHEN', 'END WHEN', 'NEXT i', 'PRINT i', 'PRINT 1 / 0'], 12, '1'); clean('EXIT FOR two');
  uncaught('EXIT name through one block', ['REPEAT r', 'WHEN ERROR c', 'EXIT r', 'END WHEN', 'END REPEAT r', 'PRINT 1 / 0'], 6); clean('EXIT name');
  uncaught('EXIT name through two blocks and a FOR', ['REPEAT r', 'WHEN ERROR c', 'FOR i = 1 TO 3', 'WHEN ERROR d', 'EXIT r', 'END WHEN', 'NEXT i', 'END WHEN', 'END REPEAT r', 'PRINT 1 / 0'], 10); clean('EXIT name two');
  uncaught('EXIT out of the inner block only', ['REPEAT r', 'WHEN ERROR c', 'REPEAT q', 'WHEN ERROR d', 'EXIT q', 'END WHEN', 'END REPEAT q', 'PRINT 1 / 0', 'ELSE', 'PRINT "caught "; c', 'END WHEN', 'EXIT r', 'END REPEAT r', 'PRINT 1 / 0'], 14, 'caught 5'); clean('EXIT inner');
  is('EXIT in the handler leaves the loop', ['REPEAT r', 'WHEN ERROR c', 'PRINT 1 / 0', 'ELSE', 'EXIT r', 'END WHEN', 'END REPEAT r', 'PRINT c'], '5'); clean('EXIT in the handler');
  is('GOTO out: the left block still catches', ['WHEN ERROR c', 'GOTO away', 'ELSE', 'PRINT "caught "; c', 'END', 'END WHEN', 'away: PRINT 1 / 0'], 'caught 5');
  uncaught('GOTO from an inner block to the outer one, then past the outer END WHEN', ['WHEN ERROR c', 'WHEN ERROR d', 'GOTO lab', 'END WHEN', 'lab: PRINT "o"', 'END WHEN', 'PRINT 1 / 0'], 7, 'o'); clean('GOTO inner to outer');
  uncaught('GOTO into a block', ['GOTO inside', 'WHEN ERROR c', 'inside: PRINT 1 / 0', 'END WHEN'], 3);
  is('GOTO into a block inside another: the outer one catches', ['WHEN ERROR d', 'GOTO inside', 'WHEN ERROR c', 'inside: PRINT 1 / 0', 'ELSE', 'PRINT "inner"', 'END WHEN', 'ELSE', 'PRINT "outer "; d', 'END WHEN'], 'outer 5');
  uncaught('the END WHEN of a block entered by GOTO does nothing', ['GOTO inside', 'WHEN ERROR c', 'inside: PRINT "a"', 'END WHEN', 'PRINT 1 / 0'], 5, 'a'); clean('GOTO into');
  is('CLEAR in a block', ['WHEN ERROR c', 'CLEAR', 'PRINT 1 / 0', 'END WHEN', 'PRINT c'], '5'); clean('CLEAR');
  is('CLEAR in a block inside a FOR ends in error 7', ['FOR i = 1 TO 3', 'WHEN ERROR c', 'CLEAR', 'END WHEN', 'NEXT i'], 'RUNTIME ERROR 7 LINE 5');
  is('CLEAR in a block round a FOR is caught', ['WHEN ERROR c', 'FOR i = 1 TO 3', 'CLEAR', 'NEXT i', 'END WHEN', 'PRINT c'], '7'); clean('CLEAR round a FOR');
  // EXIT FOR with no FOR frame under the block (GOTO into the body): error 7, caught, and the first variables (the first one a decimal: its tag reads as a FOR frame's) stay (code review M1)
  for (const z of ['1.5', '1']) {
    is(`EXIT FOR after GOTO into a FOR body, z = ${z}`, [`z = ${z}`, 'c = 0 : d = 11 : e = 12 : f = 13 : g = 14', 'WHEN ERROR c', 'GOTO inside', 'FOR i = 1 TO 3', 'inside: EXIT FOR', 'NEXT i', 'END WHEN', 'PRINT c; " "; d; " "; e; " "; f; " "; g'], '7 11 12 13 14'); clean(`GOTO into a FOR body, z = ${z}`);
  }
  const n = s.exec(['FOR i = 1 TO 3', 'WHEN ERROR c', 'NEXT i', 'END WHEN']);
  if (n.ce !== 56) bad.push(`NEXT of an outer loop inside a block: ce ${n.ce} "${n.text}", wanted 56`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join(' | ') : 'EXIT FOR and EXIT name remove the blocks crossed; GOTO out keeps the block, GOTO into does not guard; CLEAR keeps the block and drops the FOR frames; NEXT of an outer loop is 56' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p123-exit');
