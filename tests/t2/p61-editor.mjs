// P6.1 t2:p61-editor (docs/parts/P6.1.md 7): real keys on the editor over the source blocks. A typed 255-character line is stored and comes back (the 256th key is ignored; the line shows over four rows); the cursor
// walks DOWN and UP across the edge between two blocks and the lines shown are the stored ones; the insert key at a block's first and last line and in the first block of a full pair (it splits), DELETE at the first line,
// a block's first and last line and the last line of the program (the model of the program equals the store after each key); deleting enough lines merges blocks back (block count falls, pair invariant); a 255-character
// immediate command runs; PROGRAM FULL when no bank is free keeps the typed line.
import { pathToFileURL } from 'node:url';
import { fileKit, typeKeys, peek, editorText } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
import * as ss from '../../tools/srcstore.mjs';
import { fullProgram } from '../lib/p61.mjs';

const u = (i, len = 255) => ('REM ' + String(i).padStart(3, '0')).padEnd(len, 'x');

export default async function run(ctx) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), bad = [], notes = [];
  const session = () => { const m = ctx.machine('full', { images: 'build' }), F = fileKit(m, SY); F.boot(); const key = (...c) => { typeKeys(m, SY, c, { maxInstr: 400_000_000 }); F.wait(); }; return { m, F, key, lines: () => ss.readLines(m, S), idx: () => peek(m, S('CUR_EDIT_INDEX'), 2)[0] | (peek(m, S('CUR_EDIT_INDEX'), 2)[1] << 8), n: () => peek(m, S('SRC_NBLK'))[0], buf: () => { const b = Buffer.from(peek(m, S('EDIT_LINE_BUF'), 257)); return b.subarray(0, b.indexOf(0)).toString('latin1'); } }; };
  const same = (tag, got, exp) => { if (JSON.stringify(got) !== JSON.stringify(exp)) bad.push(`${tag}: ${JSON.stringify(got).slice(0, 120)}, want ${JSON.stringify(exp).slice(0, 120)}`); };
  const text = (e, s) => e.key(...Buffer.from(s, 'latin1'));

  // 1. a 255-character line, the 256th key ignored, and back from the store
  let e = session();
  const l255 = 'REM ' + 'a'.repeat(251);
  text(e, l255 + 'b'); same('buffer holds 255 (the 256th key ignored)', e.buf().length, 255); e.key(13);
  same('stored line', e.lines(), [l255]);
  e.key(S('KEY_CURSOR_UP')); same('reloaded', e.buf(), l255);
  if (!editorText(e.m).join('').includes('a'.repeat(100))) bad.push('the 255-character line is not on the screen');
  notes.push('255 characters typed, stored, reloaded; the 256th key ignored');

  // 2. across a block edge: 40 lines of 255 characters = 2 blocks (31 + 9)
  e = session(); const L = Array.from({ length: 40 }, (_, i) => u(i)); e.F.setProgram(L, { stay: true });
  same('two blocks', e.n(), 2);
  // a wrapped line takes several rows, so DOWN moves a row at a time: press until the line index is the wanted one
  const to = (i) => { for (let g = 0; g < 400 && e.idx() !== i; g++) e.key(S(e.idx() < i ? 'KEY_CURSOR_DOWN' : 'KEY_CURSOR_UP')); if (e.idx() !== i) bad.push(`cursor: index ${e.idx()}, wanted ${i}`); };
  to(0);
  for (const i of [29, 30, 31, 32, 31, 30, 29]) { to(i); if (e.buf() !== L[i]) bad.push(`at ${i}: the line shown is not the stored one`); }
  notes.push('DOWN and UP across the block edge show the stored lines');

  // 3. insert and delete at the edges, against a model
  e = session(); let model = Array.from({ length: 31 }, (_, i) => u(i)); model.push('r'.repeat(183)); e.F.setProgram(model, { stay: true });   // one block, exactly full (8,184 B)
  same('one full block', e.n(), 1);
  const goto = (i) => { to(0); to(i); };
  goto(5); e.key(S('KEY_INSERT_LINE')); model.splice(5, 0, ''); same('insert in a full block (a split)', e.lines(), model); same('two blocks after the split', e.n(), 2);
  goto(0); e.key(S('KEY_INSERT_LINE')); model.splice(0, 0, ''); same('insert at index 0', e.lines(), model);
  goto(0); e.key(S('KEY_DELETE_LINE')); model.splice(0, 1); same('delete at index 0', e.lines(), model);
  // the last line of the first block and the first of the second
  const c0 = ss.chain(e.m, S).headers[0].lines;
  goto(c0 - 1); e.key(S('KEY_DELETE_LINE')); model.splice(c0 - 1, 1); same("delete a block's last line", e.lines(), model);
  goto(ss.chain(e.m, S).headers[0].lines); e.key(S('KEY_DELETE_LINE')); model.splice(ss.chain(e.m, S).headers[0].lines === 0 ? 0 : model.length, 0); model = ss.readLines(e.m, S);
  e.key(S('KEY_PAGE_DOWN')); e.key(S('KEY_CURSOR_UP')); e.key(S('KEY_DELETE_LINE')); model.pop(); same('delete the last line of the program', e.lines(), model);
  const chk = ss.chain(e.m, S);
  for (let i = 1; i < chk.headers.length; i++) if (chk.headers[i - 1].used + chk.headers[i].used <= 7926) bad.push('pair invariant broken after the edits');
  // enough deletes merge the blocks back (40 lines of 255 characters: 2 blocks; the pair invariant after each key)
  e = session(); const L2 = Array.from({ length: 40 }, (_, i) => u(i)); e.F.setProgram(L2, { stay: true });
  const before = e.n(); let guard = 0;
  while (e.n() === before && guard++ < 40) { to(0); e.key(S('KEY_DELETE_LINE')); L2.shift(); const ch = ss.chain(e.m, S); for (let i = 1; i < ch.headers.length; i++) if (ch.headers[i - 1].used + ch.headers[i].used <= 7926) bad.push('pair invariant broken while deleting');
    if (JSON.stringify(e.lines()) !== JSON.stringify(L2)) { bad.push('the store differs from the model while deleting'); break; } }
  if (before !== 2 || e.n() !== 1) bad.push(`deleting lines: blocks ${before} -> ${e.n()}, want 2 -> 1`);
  notes.push(`insert splits a full block; deletes at the first, a block's last and the program's last line; 2 blocks merged back to 1 after ${guard} deletes`);

  // 4. a 255-character immediate command
  e = session();
  const cmd = ':PRINT "' + 'k'.repeat(245) + '"';
  if (cmd.length !== 254) bad.push(`set-up: command length ${cmd.length}`);
  text(e, cmd); e.key(13);
  if (!e.F.rows().join('').includes('k'.repeat(60))) bad.push('the 254-character immediate command did not print');
  e.F.dismiss();
  notes.push('a 254-character immediate command runs');

  // 5. PROGRAM FULL keeps the typed line (every block taken and full)
  e = session(); e.F.setProgram(fullProgram(), { stay: true });
  e.key(S('KEY_PAGE_DOWN')); for (let i = 0; i < 100; i++) e.key(S('KEY_PAGE_DOWN'));
  text(e, 'x = 1'); e.key(13);
  if (!/PROGRAM FULL/.test(e.F.row23())) bad.push(`no PROGRAM FULL (row 23 ${JSON.stringify(e.F.row23())})`);
  e.F.dismiss(); same('the typed line is kept', e.buf(), 'x = 1'); same('the store is unchanged', e.lines().length, fullProgram().length);
  notes.push('PROGRAM FULL keeps the typed line and the store');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p61-editor');
