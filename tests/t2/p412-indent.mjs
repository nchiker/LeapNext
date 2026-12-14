// P4.12 t2:p412-indent: a new line starts with the indent of its neighbour (the line above at the end, the line below for an inserted one); an untouched indent stores nothing;
// commands typed after an indent still run; a stored line is not changed by visiting it.
import { pathToFileURL } from 'node:url';
import { editorText, peek, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), IOK = S('IO_READ_KEY');
  let m;
  const go = () => { if (runUntil(m, [IOK], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  const key = (...c) => { typeKeys(m, SY, c, { maxInstr: 400_000_000 }); go(); };
  const type = (s) => key(...Buffer.from(s, 'latin1'), 13);
  const fresh = (lines) => { m = ctx.machine('full', { images: 'build' }); go(); for (const l of lines) type(l); };
  const word = (n) => { const b = peek(m, S(n), 2); return b[0] | (b[1] << 8); };
  const buf = () => { const b = Buffer.from(peek(m, S('EDIT_LINE_BUF'), 128)); return b.subarray(0, b.indexOf(0)).toString('latin1'); };
  const store = () => { const out = []; let at = S('PROG_AREA_START'); while (at < word('PROG_END')) { const h = peek(m, at, 2), n = h[0] | (h[1] << 8); out.push(Buffer.from(peek(m, at + 2, n - 1)).toString('latin1')); at += n + 2; } return out; };
  const is = (name, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${name}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); else notes.push(name); };
  const end = () => { key(32); key(S('KEY_PAGE_DOWN')); };
  const UP = 3, DOWN = 2, DEL = 8, INS = 0x0B;
  const P = ['for i = 1 to 3', '  a = i'];

  fresh(P);
  is('the new line at the end copies the line above', [buf(), word('EDIT_BUF_OFFSET')], ['  ', 2]);
  key(13); is('Enter on an untouched indent stores nothing', store(), P);
  key(S('KEY_PAGE_UP')); is('paging from an untouched indent stores nothing', store(), P);
  key(S('KEY_PAGE_DOWN')); key(UP); key(DOWN); is('up and down from it store nothing', store(), P);
  type('b = i'); is('a typed line keeps the indent', store(), [...P, '  b = i']);
  key(DEL); key(DEL); type('next i'); is('DELETE removes the indent', store(), [...P, '  b = i', 'next i']);
  is('after an unindented line there is no indent', buf(), '');

  fresh(P);
  type('run'); is('run after an indent is RUN, not stored', store(), P);
  end(); is('at the end again, indented', buf(), '  '); key(S('KEY_F1')); is('F1 works on an indented empty line', [store(), /LINE \d$/.test(editorText(m)[23].trimEnd())], [P, true]);   // the unfinished FOR: it ran
  end(); type(':print 7'); is('an immediate statement after an indent', store(), P);

  fresh(P); key(S('KEY_DEF')); key(S('KEY_UNDO')); is('go to definition and undo from an untouched indent store nothing', store(), P);
  type('list'); is('list after an indent', store(), P);
  key(32); type('new'); is('new after an indent', [store(), buf()], [[], '']);

  fresh(P); key(DEL); key(DEL); type('next i');
  key(UP); key(UP); is('a stored line is loaded as it is', [buf(), word('EDIT_BUF_OFFSET')], ['  a = i', 0]);
  key(13); is('Enter on it changes nothing', store(), ['for i = 1 to 3', '  a = i', 'next i']);
  key(UP); key(INS); is('an inserted line takes the indent of the line below', [buf(), word('EDIT_BUF_OFFSET')], ['  ', 2]);
  key(UP); is('leaving it untouched leaves it blank', store(), ['for i = 1 to 3', '', '  a = i', 'next i']);
  key(DOWN); type('c = 1'); is('typed on the inserted line', store(), ['for i = 1 to 3', '  c = 1', '  a = i', 'next i']);
  if (!editorText(m).some((r) => r.trimEnd() === '  c = 1')) bad.push('the indented line is not on screen');

  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : `${notes.length} checks` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p412-indent');
