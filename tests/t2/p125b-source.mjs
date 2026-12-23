// P12.5b t2:p125b-source (docs/parts/P12.5b.md 9.1): string and array parameters, locals and a string function typed, LISTed, saved, loaded and run; an immediate :CALL with a string and an array.
import { pathToFileURL } from 'node:url';
import { kit } from '../lib/p123.mjs';
import { standalone } from '../lib/standalone.mjs';

const LINES = ['DIM n(2)', 'DIM w$(2, 4)', 'n(1) = 7', 'w$(1) = "ab"', 'CALL p("x", n(), w$())', 'END', 'DEF FN d$(s$) = s$ + s$', 'PROC p(a$, v(), t$(); r$, l()):', 'DIM l(3)', 'r$ = FN d$(a$) : l(2) = v(1)', 'PRINT r$; l(2); t$(1)', 'ENDP'];

export default async function run(ctx) {
  const bad = [], k = kit(ctx);
  // the store is [length word][text CR] records, the text indented by the block depth
  const store = () => { const b = Buffer.from(k.F.prog()), out = []; for (let i = 0; i + 2 <= b.length; i += 2 + b.readUInt16LE(i)) out.push(b.toString('latin1', i + 2, i + 1 + b.readUInt16LE(i)).trim()); return out.join('\n'); };
  const printed = (rows) => rows.filter((r) => !/^(OK|READY)\b/.test(r)).join('|');
  const ran = () => printed(k.run().split('|'));
  for (const l of LINES) k.out(l);
  const typed = store();
  if (typed !== LINES.join('\n')) bad.push(`typed: the store is "${typed.slice(0, 200)}"`);
  const list = k.out('LIST').join('|');
  for (const want of ['CALL p("x", n(), w$())', 'DEF FN d$(s$) = s$ + s$', 'PROC p(a$, v(), t$();', 'PRINT r$; l(2); t$(1)']) if (!list.includes(want)) bad.push(`LIST does not show "${want}": ${list.slice(0, 300)}`);
  k.end();
  const want = 'xx7ab';
  let t = ran();
  if (t !== want) bad.push(`the typed program prints "${t}", want ${want} (ce ${k.ce()} ve ${k.ve()})`);
  const sv = k.F.cmd('SAVE "P125B.BAS"'); k.F.dismiss();
  if (sv !== 'SAVED') bad.push(`SAVE: "${sv}"`);
  k.out('NEW');
  if (store() !== '') bad.push(`after NEW the store is "${store().slice(0, 60)}"`);
  const ld = k.F.cmd('LOAD "P125B.BAS"'); k.F.dismiss();
  if (ld !== 'LOADED' || store() !== typed) bad.push(`LOAD: "${ld}", the store ${store() === typed ? 'equals' : 'differs'}`);
  t = ran();
  if (t !== want) bad.push(`the loaded program prints "${t}", want ${want}`);
  const imm = printed(k.out(':CALL p("y" + "z", n(), w$())'));
  if (imm !== 'yzyz7ab') bad.push(`immediate :CALL prints "${imm}", want yzyz7ab (ce ${k.ce()} ve ${k.ve()})`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join(' | ') : 'string and array parameters, locals and a string function: typed, LISTed, saved, loaded, run; an immediate :CALL' };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p125b-source');
