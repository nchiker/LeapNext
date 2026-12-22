// P12.5 t2:p125-unwind (docs/parts/P12.5.md 4, 7, 10.1): 16 values: a trapped error restores them all; a WHEN block inside left by GOTO then ENDP; error 6 between binds, caught; an uncaught error, BREAK and END leave the
// values bound; GOTO out; CLEAR; spill and refill; the recursion cap for 2 and 16 values against floor(H/L) + 16 x floor(floor(H/2)/L) - 1 (L = 4 + 9k); a runaway zero-value PROC ends in error 6; the banks come back.
import { pathToFileURL } from 'node:url';
import { kit, peek } from '../lib/p123.mjs';
import { fill } from '../lib/p62b.mjs';
import { standalone } from '../lib/standalone.mjs';

const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');

import { runFrames, pressKeys, w16, watchFetches } from '../../tools/machine.mjs';
const P = Array.from({ length: 8 }, (_, i) => 'p' + (i + 1)), L = Array.from({ length: 8 }, (_, i) => 'l' + (i + 1));
const HEAD = `PROC p(${P.join(', ')}; ${L.join(', ')}):`;
const set = [`p1 = 1.5 : p2 = 2 : p3 = 3 : p4 = 4 : p5 = 5 : p6 = 6 : p7 = 7 : p8 = 8.5`, `l1 = 11 : l2 = 12 : l3 = 13 : l4 = 14 : l5 = 15 : l6 = 16 : l7 = 17 : l8 = 18.5`];
const show = [`PRINT ${P.join('; " "; ')}`, `PRINT ${L.join('; " "; ')}`];
const SHOWN = '1.5 2 3 4 5 6 7 8.5|11 12 13 14 15 16 17 18.5';
const inside = (...body) => [HEAD, ...body, 'ENDP'];
const CALL = 'CALL p(91, 92, 93, 94, 95, 96, 97, 98)';

export default async function run(ctx) {
  const bad = [], notes = [];
  const fresh = () => kit(ctx);
  const is = (name, lines, want, k = fresh()) => { const r = k.exec(lines), got = printed(r.text); if (got !== want) bad.push(`${name}: "${got.slice(-90)}" (ce ${r.ce} ve ${r.ve}), want "${want}"`); return k; };
  const clean = (name, k) => { if (k.word('VM_CSP') !== k.word('RT_BOT')) bad.push(`${name}: the control stack holds ${k.word('RT_BOT') - k.word('VM_CSP')} B after the run`); if (k.byte('SPILL_NB') !== 0) bad.push(`${name}: SPILL_NB ${k.byte('SPILL_NB')}`); };
  clean('trap', is('a trapped error restores 16', [...set, 'WHEN ERROR c', CALL, 'END WHEN', 'PRINT c', ...show, 'END', ...inside('l1 = 1 : l8 = 2', 'PRINT 1 / 0')], `5|${SHOWN}`));
  clean('goto', is('a WHEN block inside left by GOTO, then ENDP', [...set, CALL, ...show, 'END', ...inside('WHEN ERROR c', 'GOTO done', 'END WHEN', 'done: l1 = 0', 'ENDP')].slice(0, -1), SHOWN));
  // narrow and wide ids mixed in a trapped head (values 258+ follow one another on the control stack)
  clean('wide trap', is('a trapped error restores narrow and wide ids', [...fill(260), 'v1 = 1.5 : v2 = 2 : v258 = 3.5 : v259 = 4', 'WHEN ERROR c', 'CALL p(11.5, 22, 33)', 'END WHEN', 'PRINT c; " "; v1; " "; v2; " "; v258; " "; v259', 'END', 'PROC p(v1, v258, v2; v259):', 'PRINT 1 / 0', 'ENDP'], '5 1.5 2 3.5 4'));
  // the arguments left waiting by a trapped error are dropped: 300 errors with four floats waiting, then eight waiting floats still fit
  clean('waiting floats', is('300 trapped errors with arguments waiting', ['z = 0 : n = 0', 'FOR i = 1 TO 300', 'WHEN ERROR c', 'CALL p(1.5, 2.5, 3.5, 4.5, 1 / z)', 'END WHEN', 'n = n + c', 'NEXT i', 'PRINT n', 'PRINT 1.5 + (1.5 + (1.5 + (1.5 + (1.5 + (1.5 + (1.5 + 0.5))))))', 'END', 'PROC p(a, b, c, d, e):', 'ENDP'], '1500|11'));
  // error 6 between two binds: recursion with no end, caught; the depth differs by a frame so some level fails between binds
  for (const extra of [[], ['q = 1'], ['q = 1 : r = 2'], ['q = 1 : r = 2 : s = 3']]) {
    clean('error 6', is(`error 6 caught, ${extra.length ? extra[0].split(':').length : 0} more names`, [...extra, ...set, 'WHEN ERROR c', CALL, 'END WHEN', 'PRINT c', ...show, 'END', ...inside(CALL)], `6|${SHOWN}`));
  }
  // left bound: error, END, BREAK (and RUN clears)
  for (const [name, body] of [['error', 'PRINT 1 / 0'], ['END', 'END']]) {
    const k = fresh();
    k.exec(['x = 1 : y = 2.5', 'CALL p(7)', 'END', 'PROC p(x; y):', body, 'ENDP']);
    const r = printed(k.out(':PRINT x; " "; y').join('|'));
    if (r !== '7 0') bad.push(`${name} inside a PROC leaves "${r}", want the inner values "7 0"`);
  }
  {
    const k = fresh();
    k.prog(['x = 1 : y = 2.5', 'CALL p(7)', 'END', 'PROC p(x; y):', 'FOR i = 1 TO 100000', 'NEXT i', 'ENDP']);
    typeRun(k);
    runFrames(k.m, 30); pressKeys(k.m, [[0, 0], [7, 0]], true); runFrames(k.m, 30); k.F.wait(); pressKeys(k.m, [[0, 0], [7, 0]], false);
    if (k.ve() !== 66) bad.push(`BREAK: ve ${k.ve()}`);
    k.F.dismiss(); k.end();
    const r = printed(k.out(':PRINT x; " "; y').join('|'));
    if (r !== '7 0') bad.push(`BREAK inside a PROC leaves "${r}", want "7 0"`);
  }
  is('GOTO out of a PROC, 100 times', ['n = 0', 'again: n = n + 1', 'IF n <= 100 THEN CALL p(n, 2)', 'PRINT n', 'END', 'PROC p(a, b; c):', 'c = a', 'GOTO again', 'ENDP'], '101');
  clean('CLEAR', is('CLEAR inside: the saved values come back', ['x = 5 : y = 6', 'CALL p(1, 2)', 'PRINT x; " "; y', 'END', 'PROC p(x, y):', 'CLEAR', 'ENDP'], '5 6'));
  // spill and refill: 600 levels of 16 values (148 B each) are far more than RAM holds; the sum is exact
  {
    const args = (n) => [n, ...Array(7).fill(1)].join(', ');
    const k = is('600 levels of 16 values', ['s = 0 : p2 = 77 : l8 = 3.5', `CALL p(${args(600)})`, 'PRINT s; " "; p2; " "; l8', 'END', ...inside('l1 = p1', 'IF p1 > 0 THEN', `CALL p(${['p1 - 1', ...Array(7).fill(1)].join(', ')})`, 'ENDIF', 's = s + l1')], '180300 77 3.5');
    clean('spill', k);
  }
  // the cap against section 7's formula, for 2 and 16 values
  for (const [k_, head, call] of [[2, 'PROC r(n, t):', (n) => `CALL r(${n}, 0)`], [16, `PROC r(n, ${P.slice(1).join(', ')}; ${L.join(', ')}):`, (n) => `CALL r(${[n, ...Array(7).fill(1)].join(', ')})`]]) {
    const prog = (n) => [call(n), 'PRINT "ok"', 'END', head, 'IF n > 0 THEN', call('n - 1'), 'ENDIF', 'ENDP'];
    let H = 0;
    const run1 = (n) => {
      const k = fresh(); H = 0;
      watchFetches(k.m, [k.S('VM_CALL3')], () => { if (!H && peek(k.m, k.S('GATE_SHOWN'))[0] === 0xFF) H = w16(k.m, k.S('RT_BOT')) - w16(k.m, k.S('RT_LIMIT')); });
      const r = k.exec(prog(n));
      return { r, k };
    };
    const free0 = run1(1).k.byte('MGR_FREE_CNT');   // the same program's code and tables, no spill
    const len = 4 + 9 * k_, cap = Math.floor(H / len) + 16 * Math.floor(Math.floor(H / 2) / len) - 1;
    const at = run1(cap), above = run1(cap + 1);
    if (at.r.ve !== 0 || !/ok/.test(at.r.text)) bad.push(`${k_} values: n=${cap} (H ${H}) ve ${at.r.ve}`);
    if (above.r.ve !== 6) bad.push(`${k_} values: n=${cap + 1} (H ${H}) ve ${above.r.ve}, want 6`);
    for (const o of [at, above]) if (o.k.byte('SPILL_NB') !== 0 || o.k.byte('MGR_FREE_CNT') !== free0) bad.push(`${k_} values: SPILL_NB ${o.k.byte('SPILL_NB')}, free ${o.k.byte('MGR_FREE_CNT')} (was ${free0})`);
    notes.push(`${k_} values: H ${H}, ${cap + 1} levels`);
  }
  { const k = fresh(), r = k.exec(['CALL r()', 'END', 'PROC r():', 'CALL r()', 'ENDP']); if (r.ve !== 6 || k.byte('SPILL_NB') !== 0) bad.push(`a runaway PROC with no values: ve ${r.ve} "${r.text}", SPILL_NB ${k.byte('SPILL_NB')}`); }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : `16 values restored by a trap, GOTO, error 6; left bound by error, END, BREAK; CLEAR, spill, a runaway; ${notes.join('; ')}` };
}
import { typeKeys } from '../../tools/machine.mjs';
function typeRun(k) { typeKeys(k.m, k.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 600_000_000 }); }
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125-unwind');
