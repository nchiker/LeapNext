// P12.5 t2:p125-temps (docs/parts/P12.5.md 5, 10.1): eight float temporaries: eight floats may wait, a ninth is error 2 (also inside an argument list); 249 and 251 numeric names leave fewer (no index past 255), 252 and more
// leave four. Control: a ROM without the wrap test lets a sixth float wait at 251 names (and is reported).
import { pathToFileURL } from 'node:url';
import { kit, bankSym, patchAt } from '../lib/p123.mjs';
import { fill } from '../lib/p62b.mjs';
import { standalone } from '../lib/standalone.mjs';

const printed = (text) => text.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|');

const nest = (k) => `PRINT ${Array.from({ length: k - 1 }, (_, i) => `${i + 1}.5 + (`).join('')}${k}.5${')'.repeat(k - 1)}`;
const sum = (k) => (k * (k + 1)) / 2 + k * 0.5 - 0;
const P = (n) => [`PROC p(${Array.from({ length: n }, (_, i) => 'q' + i).join(', ')}):`, `PRINT ${Array.from({ length: n }, (_, i) => 'q' + i).join(' + ')}`, 'ENDP'];
const lit = (n) => Array.from({ length: n }, (_, i) => `${i + 1}.5`);

export default async function run(ctx) {
  const bad = [];
  const go = (name, lines, want, ve = 0) => {
    const k = kit(ctx), r = k.exec(lines), got = printed(r.text);
    if (r.ce !== 0 || r.ve !== ve || (ve === 0 && got !== want)) bad.push(`${name}: ce ${r.ce} ve ${r.ve} "${got.slice(-60)}", want "${want}" ve ${ve}`);
    return r;
  };
  // no names at all (the constant folding is not the VM's: each literal is a temporary)
  go('eight waiting', [nest(8)], String(sum(8)));
  go('a ninth', [nest(9)], '', 2);
  // p takes its own names: q0..qn-1 count towards the numeric names, so the filler is n - (the names the program uses)
  for (const [names, slots] of [[249, 7], [251, 5], [252, 4], [260, 4]]) {
    const pre = fill(names);
    go(`${names} names, ${slots} waiting`, [...pre, nest(slots)], String(sum(slots)));
    go(`${names} names, ${slots + 1} waiting`, [...pre, nest(slots + 1)], '', 2);
  }
  // the same limit in an argument list: seven copies wait while the eighth is worked out
  const eight = (last) => ['a = 1.5 : b = 2.5', `CALL p(${[...lit(7), last].join(', ')})`, 'END', ...P(8)];
  go('eight float arguments', eight('8.5'), String(sum(8)));
  go('a computed eighth argument', eight('a * 1.5 + b * 2.5'), '', 2);
  go('a variable as eighth argument', eight('a'), String(sum(7) + 1.5));
  // wide names: from five arguments when the last is computed
  const wide = (n, last) => [...fill(260), 'v1 = 1.5', `CALL p(${[...lit(n - 1), last].join(', ')})`, 'END', ...P(n)];
  go('wide, four float arguments', wide(4, '4.5'), String(sum(4)));
  go('wide, a fifth', wide(5, '5.5'), '', 2);
  go('wide, a variable fifth', wide(5, 'v1'), String(sum(4) + 1.5));
  // control: no wrap test
  {
    const k = kit(ctx, { patch: (banks, home, c, S) => { const at = S('VM_TEMP_PICK.full') - 4; if (home[at] !== 0x28) throw new Error('not the jr z of the wrap test'); home[at] = 0; home[at + 1] = 0; } });
    const r = k.exec([...fill(251), nest(6)]);
    if (r.ve === 2) bad.push('control: without the wrap test a sixth float at 251 names is still error 2');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : 'eight waiting floats (a ninth error 2), 7 / 5 / 4 with 249 / 251 / 252+ names, the computed eighth argument and the wide fifth are error 2; the no-wrap control is reported' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125-temps');
