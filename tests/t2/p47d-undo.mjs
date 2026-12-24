// P4.7d t2:p47d-undo (docs/parts/P4.7d.md 3, 7): Shift+EDIT puts the last deleted line back; one level; gone after a command.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, editorText, peek, poke, watchFetches, doorCounts } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [];
  const UP = 3, DOWN = 2, ENTER = 13, DEL = 8;
  let m, F;
  const key = (...c) => { typeKeys(m, SY, c, { maxInstr: 300_000_000 }); F.wait(); };
  const text = (s) => key(...Buffer.from(s, 'latin1'));
  // a fresh machine per case; PGUP loads the first line into the editor
  const fresh = (program) => { m = ctx.machine('full', { images: 'build' }); F = fileKit(m, SY); F.boot(); F.setProgram(program); key(S('KEY_PAGE_UP')); };
  const last = () => { key(S('KEY_PAGE_DOWN')); key(UP); };
  const lines = () => { const p = F.prog(), out = []; for (let i = 0; i < p.length;) { const n = p[i] | (p[i + 1] << 8); out.push(Buffer.from(p.slice(i + 2, i + 1 + n)).toString('latin1')); i += 2 + n; } return out; };
  const want = (what, exp) => { const got = lines(); if (JSON.stringify(got) !== JSON.stringify(exp)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(exp)}`); };
  const long = `p = 1 : ${'w'.repeat(75)}`, base = ['a = 1', long, 'c = 3'];
  const undo = () => key(S('KEY_UNDO')), del = () => key(S('KEY_DELETE_LINE'));
  fresh(base);
  undo(); want('nothing held', base);
  del(); want('delete the first line', [long, 'c = 3']);
  undo(); want('undo at the first line', base);
  if (!/^a = 1/.test(editorText(m)[0])) bad.push(`row 0 after undo: ${JSON.stringify(editorText(m)[0])}`);
  undo(); want('a second undo does nothing', base);
  last(); del(); want('delete the last line', ['a = 1', long]);
  undo(); want('undo at the end of the program', base);
  del(); key(S('KEY_PAGE_UP')); text('z'); undo(); want('an uncommitted edit is kept', ['za = 1', long, 'c = 3']);
  // Backspace to empty, then DELETE: the stored record comes back
  fresh(['q = 9', 'r = 8']); key(S('KEY_END')); for (let i = 0; i < 5; i++) key(DEL); want('the buffer emptied', ['q = 9', 'r = 8']);
  key(DEL); want('then DELETE', ['r = 8']); undo(); want('its record is back', ['q = 9', 'r = 8']);
  // a line in the middle, after a FILL
  const filled = ['a = 1', 'FILL 10,10', 'b = 2', 'c = 3'];
  fresh(filled);
  // P13.D: FILL has no use of these bytes any more, and leaves them as they are
  const at = S('UNDO_INDEX'), len = S('F5_TCH') + 384 - at, B5 = ctx.syms('file:out/build/banks/5/bank.sym');
  let fills = 0; watchFetches(m, [B5.get('B5_FILL')], () => { if (doorCounts(m).command === 5) fills++; });
  poke(m, at, new Array(len).fill(0x5A));
  key(S('KEY_PAGE_DOWN')); key(S('KEY_F1')); key(32);
  if (!peek(m, at, len).every((v) => v === 0x5A)) bad.push('FILL wrote the bytes it used to share with the undo copy');
  if (!fills) bad.push('FILL was not reached');
  key(S('KEY_PAGE_UP')); key(DOWN); key(DOWN); del(); want('delete in the middle', ['a = 1', 'FILL 10,10', 'c = 3']);
  undo(); want('undo in the middle', filled);
  // a command in between: the copy is gone
  fresh(['r = 8', 's = 7']); del(); want('delete again', ['s = 7']); key(S('KEY_PAGE_DOWN')); key(S('KEY_F2')); key(32); undo(); want('after LIST nothing is held', ['s = 7']);
  // the only line, then undo into an empty program
  fresh(['r = 8']); del(); want('empty program', []); undo(); want('undo into an empty program', ['r = 8']);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : 'first, last and only line, an uncommitted edit, DELETE on an emptied line, one level, gone after a command' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p47d-undo');
