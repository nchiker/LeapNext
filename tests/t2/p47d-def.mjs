// P4.7d t2:p47d-def (docs/parts/P4.7d.md 4, 7): Shift+F1 goes to the line that starts "PROC name" or "name:".
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, editorText, peek } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [];
  const UP = 3, DOWN = 2;
  let m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot();
  const key = (...c) => { typeKeys(m, SY, c, { maxInstr: 300_000_000 }); F.wait(); };
  const index = () => { const b = peek(m, S('CUR_EDIT_INDEX'), 2); return b[0] | (b[1] << 8); };
  const lines = ['print 1', '  Proc  Draw2(x)', 'endp', 'Again : print 2', 'proc drawer', 'endp', 'draw2(1) : goto again', 'x = 2draw2', 'nothing = 1'];
  const filler = Array.from({ length: 30 }, (_, i) => `v${i} = ${i}`);
  const all = [...lines, ...filler];
  F.setProgram(all);
  const goto_ = (i) => { while (index() > i) key(UP); while (index() < i) key(DOWN); key(S('KEY_HOME')); };
  const at = (what, from, right, exp) => { goto_(from); for (let k = 0; k < right; k++) key(4); key(S('KEY_DEF')); if (index() !== exp) bad.push(`${what}: line ${index()}, want ${exp}`); };
  at('PROC, spaces, other case', 6, 2, 1);
  at('the cursor just after the word', 6, 5, 1);
  at('a label', 6, 17, 3);
  at('leading digits are not part of the name', 7, 6, 1);
  at('not found: stays', 8, 2, 8);
  const fresh = (program) => { m = ctx.machine('full', { images: 'build' }); F = fileKit(m, SY); F.boot(); F.setProgram(program); key(S('KEY_PAGE_UP')); };
  fresh(['proc drawer', 'endp', 'draw()', ...filler]);
  at('a prefix of a longer name does not match', 2, 1, 2);
  fresh(all);
  at('no word at the cursor: stays', 6, 6 + 2, 6);
  goto_(all.length - 1); key(DOWN, ...Buffer.from('again', 'latin1'));
  const before = F.prog().length;
  key(S('KEY_DEF'));
  if (index() !== 3) bad.push(`from the append line: line ${index()}`);
  if (F.prog().length !== before + 8) bad.push(`the typed line was not stored once: ${F.prog().length - before} bytes more`);
  if (!editorText(m).some((r) => /^Again : print 2/.test(r))) bad.push('the definition is not on screen');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : 'PROC and label, case, spaces, digits, not found, an uncommitted line kept once' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47d-def');
