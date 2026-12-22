// P12.3 t2:p123-spill (docs/parts/P12.3.md, acceptance tests): an error past a spill and runaway recursion (error 6) are caught; a block entered above spilled levels; no spill block and no bank left behind.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';
import { kit } from '../lib/p123.mjs';

export default async function run(ctx) {
  const bad = [], s = kit(ctx);
  // run the lines; the screen's rows joined by '|' must be exactly 'want'
  const is = (name, lines, want) => { const r = s.exec(lines); if (r.text !== want) bad.push(`${name}: "${r.text}" (ce ${r.ce} ve ${r.ve}), wanted "${want}"`); return r; };
  const free = () => s.byte('MGR_FREE_CNT');
  const after = (name, f0) => { if (s.byte('SPILL_NB') !== 0 || free() !== f0) bad.push(`${name}: SPILL_NB ${s.byte('SPILL_NB')}, ${free()} banks free (were ${f0})`); if (s.word('VM_CSP') !== s.word('RT_BOT')) bad.push(`${name}: the control stack is not empty`); };
  const DEEP = (n) => ['END', 'PROC r(k)', `IF k < ${n} THEN`, 'CALL r(k + 1)', 'ELSE', 'INPUT a$', 'PRINT 1 / 0', 'ENDIF', 'ENDP'];
  // the error at depth, behind INPUT: the spill blocks exist when the error is raised
  const lines = ['k = 7', 'WHEN ERROR c', 'CALL r(0)', 'END WHEN', 'PRINT c; " "; k', ...DEEP(3000)];
  s.prog(lines);
  s.go();
  const nb = s.byte('SPILL_NB'), f0 = free() + nb;
  if (nb < 2) bad.push(`depth 3000: only ${nb} spill blocks at the bottom (the case tests nothing)`);
  s.key(13);
  let t = s.rows().join('|');
  if (!t.endsWith('5 7')) bad.push(`depth 3000: "${t.slice(-60)}", wanted 5 7`);
  after('depth 3000', f0); s.F.dismiss(); s.end();
  // a block entered in mid-recursion, then more levels past further spills
  is('a block at level 1500', ['CALL r(0)', 'PRINT "back"', 'END', 'PROC r(k)', 'IF k = 1500 THEN', 'WHEN ERROR c', 'CALL q(0)', 'END WHEN', 'PRINT c; " "; k', 'ELSE', 'CALL r(k + 1)', 'ENDIF', 'ENDP', 'PROC q(j)', 'IF j < 1500 THEN', 'CALL q(j + 1)', 'ELSE', 'PRINT 1 / 0', 'ENDIF', 'ENDP'], '5 1500|back');
  after('a block at level 1500', f0);
  is('runaway recursion', ['k = 7', 'WHEN ERROR c', 'CALL r(0)', 'END WHEN', 'PRINT c; " "; k', 'END', 'PROC r(k)', 'CALL r(k + 1)', 'ENDP'], '6 7');
  after('runaway', f0);
  is('a runaway DEF FN in a FOR, then again', ['FOR i = 1 TO 2', 'WHEN ERROR c', 'PRINT FN f(1)', 'END WHEN', 'PRINT c; " "; i', 'NEXT i', 'END', 'DEF FN f(x) = FN f(x + 1)'], '6 1|6 2');
  after('runaway DEF FN', f0);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join(' | ') : `caught at depth 3000 (${nb} spill blocks), from a block at level 1500 and from runaway recursion (error 6); parameters restored; SPILL_NB 0 and all banks free` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p123-spill');
