// P12.3 t1:p123-param (docs/parts/P12.3.md, acceptance tests): the parameter frame: a saved record that is not FLOAT carries the variable's id (lo, h) in its float bytes, a FLOAT record is saved as it is, narrow and wide; nested calls with a float parameter give the values as before.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { fill } from '../lib/p62b.mjs';
import { kit, peek } from '../lib/p123.mjs';

const LEN = { 1: 12, 2: 4, 3: 9, 4: 4 };
export default async function run(ctx) {
  const bad = [], s = kit(ctx), FLOAT = s.S('TAG_FLOAT'), F25 = '130,32,0,0,0';   // 2.5 as a 5-byte number
  const params = () => {
    const out = [];
    for (let at = s.word('VM_CSP'), end = s.word('RT_BOT'); at < end;) {
      const tag = peek(s.m, at)[0];
      if (!LEN[tag]) { bad.push(`unknown tag ${tag} on the control stack`); break; }
      if (tag === 3) out.push({ tag: peek(s.m, at + 1)[0], f: Array.from(peek(s.m, at + 4, 5)) });
      at += LEN[tag];
    }
    return out;
  };
  // at the INPUT inside q the frames are, newest first: b's (a FLOAT), a's (an INT)
  for (const [name, n] of [['narrow', 3], ['wide', 260]]) {
    s.prog([...fill(n), 'a = 1 : b = 2.5', 'CALL p(40)', 'PRINT a; " "; b', 'END', 'PROC p(a)', 'CALL q(7)', 'ENDP', 'PROC q(b)', 'INPUT k$', 'ENDP']);
    s.go();
    const fr = params();
    if (fr.length !== 2) bad.push(`${name}: ${fr.length} parameter frames, wanted 2 (ce ${s.ce()} ve ${s.ve()})`);
    else {
      const [b, a] = fr;
      if (b.tag !== FLOAT || b.f.join() !== F25) bad.push(`${name}: b's frame tag ${b.tag} bytes ${b.f}, wanted an untouched FLOAT record ${F25}`);
      if (a.tag === FLOAT || a.f[0] !== n % 252 || a.f[1] !== Math.floor(n / 252)) bad.push(`${name}: a's frame tag ${a.tag} bytes ${a.f}, wanted the id (${n % 252}, ${Math.floor(n / 252)}) in the first two`);   // P6.2b: the k-th name is lo = k mod 252, h = k div 252
    }
    s.key(13);
    const rows = s.rows().join('|');
    if (!rows.endsWith('1 2.5')) bad.push(`${name}: after the return "${rows.slice(-40)}", wanted 1 2.5`);
    s.F.dismiss(); s.end();
  }
  const r = s.exec(['x = 1.5 : y = 2', 'PRINT x + FN f(1)', 'PRINT y + FN f(2)', 'PRINT x; " "; y', 'y = y / 4 : PRINT y', 'END', 'DEF FN f(x) = x + FN g(2.25)', 'DEF FN g(y) = y * 2']);
  if (r.text !== '7|8.5|1.5 2|0.5') bad.push(`nested calls: "${r.text}" (ve ${r.ve}), wanted "7|8.5|1.5 2|0.5"`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join(' | ') : 'the saved record of a non-FLOAT parameter carries its id, a FLOAT record is untouched, narrow and wide; nested calls with float parameters unchanged' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p123-param');
