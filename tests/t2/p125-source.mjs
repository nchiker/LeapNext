// P12.5 t2:p125-source (docs/parts/P12.5.md 10.1): a 16-name head and an 8-argument call typed, LISTed, edited, saved and loaded.
import { pathToFileURL } from 'node:url';
import { kit } from '../lib/p123.mjs';
import { standalone } from '../lib/standalone.mjs';

const LINES = ['CALL p(1, 2, 3, 4, 5, 6, 7, 8)', 'END', 'PROC p(a, b, c, d, e, f, g, h; i, j, k, l, m, n, o, q):', 'PRINT a; b; c; d; e; f; g; h; i + q', 'ENDP'];

export default async function run(ctx) {
  const bad = [], k = kit(ctx);
  // the store is [length word][text CR] records, the text indented by the block depth
  const store = () => { const b = Buffer.from(k.F.prog()), out = []; for (let i = 0; i + 2 <= b.length; i += 2 + b.readUInt16LE(i)) out.push(b.toString('latin1', i + 2, i + 1 + b.readUInt16LE(i)).trim()); return out.join('\n'); };
  const listed = () => k.out('LIST').join('|');
  const ran = () => { const t = k.run(); return t.split('|').filter((r) => !/^(OK|READY)\b/.test(r)).join('|'); };
  for (const l of LINES) k.out(l);
  const typed = store();
  if (typed !== LINES.join('\n')) bad.push(`typed: the store is "${typed.slice(0, 120)}"`);
  const list = listed();
  for (const want of ['CALL p(1, 2, 3, 4, 5, 6, 7, 8)', 'PROC p(a, b, c, d, e, f, g, h; i,', 'j, k, l, m, n, o, q):']) if (!list.includes(want)) bad.push(`LIST does not show "${want}": ${list.slice(0, 200)}`);
  k.end();
  if (ran() !== '123456780') bad.push('the typed program does not print 123456780');
  // edit: up to the CALL line, delete "8)", type "9)"
  for (let i = 0; i < LINES.length; i++) k.key(k.S('KEY_CURSOR_UP'));
  k.key(k.S('KEY_END')); k.key(k.S('KEY_DELETE')); k.key(k.S('KEY_DELETE')); k.key(57); k.key(41); k.key(13); k.end();
  const edited = store();
  if (!edited.startsWith('CALL p(1, 2, 3, 4, 5, 6, 7, 9)\n')) bad.push(`edited: the store starts "${edited.slice(0, 60)}"`);
  if (ran() !== '123456790') bad.push('the edited program does not print 123456790');
  // save, new, load
  const sv = k.F.cmd('SAVE "P125.BAS"'); k.F.dismiss();
  if (sv !== 'SAVED') bad.push(`SAVE: "${sv}"`);
  k.out('NEW');
  if (store() !== '') bad.push(`after NEW the store is "${store().slice(0, 60)}"`);
  const ld = k.F.cmd('LOAD "P125.BAS"'); k.F.dismiss();
  if (ld !== 'LOADED' || store() !== edited) bad.push(`LOAD: "${ld}", the store ${store() === edited ? 'equals' : 'differs'}`);
  if (ran() !== '123456790') bad.push('the loaded program does not print 123456790');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : 'a 16-name head and an 8-argument call: typed, LISTed, edited, saved, loaded, run' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125-source');
