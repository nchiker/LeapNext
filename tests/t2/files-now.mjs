// files-now (docs/parts/files-now.md) t2:files-now: ENTER on the append line runs a line whose first word is FILES at once, as :FILES; on an existing or inserted line, or ended with Up, it is stored.
import { pathToFileURL } from 'node:url';
import { watchFetches, poke, peek } from '../../tools/machine.mjs';
import { readLines } from '../../tools/srcstore.mjs';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost, rowsOf } from '../lib/p81.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const session = (opt = {}) => {
    const disk = diskHost({ files: { 'A.TXT': Uint8Array.from([1, 2, 3]) }, ...opt });
    const k = kit(ctx, { disk }), { m, S, key, wait } = k;
    const lines = () => readLines(m, S);
    const buf = () => { const b = Buffer.from(peek(m, S('EDIT_LINE_BUF'), 257)); return b.subarray(0, b.indexOf(0)).toString('latin1'); };
    const listed = () => rowsOf(k).some((r) => / BYTES FREE$/.test(r));
    const press = (...names) => { for (const n of names) { key([S(n)]); wait(); } };
    const dismiss = () => { key([32]); wait(); };
    const toAppend = () => { for (let i = 0; i < 20 && peek(m, S('CUR_EDIT_INDEX'), 2).join() !== peek(m, S('SRC_LINES'), 2).join(); i++) press('KEY_PAGE_DOWN'); };
    const want = (what, got, exp) => { if (JSON.stringify(got) !== JSON.stringify(exp)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(exp)}`); };
    // a line typed where the cursor is: it must run at once (a listing, or the error), and the program must not change
    const now = (line, err = 0) => {
      const before = lines(), tag = line.length > 30 ? `${line.slice(0, 12)}... (${line.length})` : line;
      poke(m, S('VM_ERROR_CODE'), [0]); k.type(line);
      want(`${tag}: error`, k.err(), err);
      if (!err) want(`${tag}: listed`, listed(), true);
      want(`${tag}: program unchanged`, lines(), before); want(`${tag}: FS_OWN`, k.own(), 0);
      dismiss();
    };
    // the same line stored: the program is `after`, and nothing is listed
    const stored = (what, line, after) => { k.type(line); want(`${what}: program`, lines(), after); want(`${what}: not run`, listed(), false); };
    return { k, m, S, disk, lines, buf, listed, press, dismiss, toAppend, want, now, stored };
  };
  const forms = ['files', '  FILES', 'FiLeS', 'FILES "m:"', 'FILES"c:"', '  files "C:"'];

  // an empty program, and one with indented lines (the append line carries the indent)
  let e = session();
  e.k.ram(64);
  for (const f of forms) e.now(f);
  e.want('empty program stays empty', e.lines(), []);
  e.k.type('FILES'); e.dismiss(); e.press('KEY_EDIT'); e.want('EDIT recalls :FILES', e.buf(), ':FILES'); e.press('KEY_F5');
  e.k.type('for i = 1 to 2'); e.k.type('  print i');
  const prog = e.lines();
  e.want('program typed', prog.length, 2); e.want('the second line is indented', prog[1].startsWith('  '), true);
  e.want('the append line starts indented', e.buf(), '  ');
  e.now('FILES'); e.want('after FILES the append line is indented again', e.buf(), '  ');
  for (const f of forms) e.now(f);
  e.want('still indented after all forms', e.buf(), '  ');
  // a space before the ':' of a second statement runs; with none the line is stored (below)
  e.k.type('FILES : PRINT 1'); e.want('FILES : PRINT 1: listed', e.listed(), true); e.want('FILES : PRINT 1: printed', rowsOf(e.k).includes('1'), true);
  e.want('FILES : PRINT 1: program', e.lines(), prog); e.dismiss();
  // ENTER with the cursor inside the line
  poke(e.m, e.S('VM_ERROR_CODE'), [0]);
  e.k.key([...Buffer.from('files', 'latin1')]); e.k.wait(); e.press('KEY_CURSOR_LEFT', 'KEY_CURSOR_LEFT'); e.k.key([13]); e.k.wait();
  e.want('cursor inside the line: listed', e.listed(), true); e.want('cursor inside the line: program', e.lines(), prog); e.dismiss();
  notes.push('runs at once (any case, indent, "m:", no space) in an empty and a non-empty program; EDIT recalls :FILES');

  // stored: not the first word, or not followed by end, space or quote
  e = session();
  e.stored('FILESX = 1', 'FILESX = 1', ['FILESX = 1']);
  e.stored('FILE = 2', 'FILE = 2', ['FILESX = 1', 'FILE = 2']);
  e.stored('FILES:', 'FILES:PRINT 1', ['FILESX = 1', 'FILE = 2', 'FILES:PRINT 1']);
  e.stored('DELETE', 'DELETE "A.TXT"', ['FILESX = 1', 'FILE = 2', 'FILES:PRINT 1', 'DELETE "A.TXT"']);
  e.want('DELETE: the file is still there', !!e.disk.get('A.TXT'), true);

  // stored: Up at the end of the append line (a program with a line in it); RUN lists
  e = session();
  e.k.type('CLS');
  e.k.key([...Buffer.from('FILES', 'latin1'), e.S('KEY_CURSOR_UP')]); e.k.wait();
  e.want('Up: stored', e.lines(), ['CLS', 'FILES']); e.want('Up: not run', e.listed(), false);
  const at = () => peek(e.m, e.S('CUR_EDIT_INDEX'), 2)[0];
  e.want('Up: the cursor is on the stored line', [at(), e.buf()], [1, 'FILES']);
  e.press('KEY_CURSOR_DOWN'); e.want('one Down: the append line', [at(), e.buf()], [2, '']); e.k.run(); e.want('RUN: listed', e.listed(), true); e.want('RUN: error', e.k.err(), 0); e.dismiss();
  // stored: ENTER on the existing line
  e.toAppend(); e.press('KEY_CURSOR_UP'); e.want('cursor on the FILES line', e.buf(), 'FILES');
  e.k.key([13]); e.k.wait(); e.want('ENTER on an existing line: program', e.lines(), ['CLS', 'FILES']); e.want('ENTER on an existing line: not run', e.listed(), false);
  // in an empty program Up does nothing (V2_NAV, unchanged): the line stays typed, not stored and not run
  e = session();
  e.k.key([...Buffer.from('FILES', 'latin1'), e.S('KEY_CURSOR_UP')]); e.k.wait();
  e.want('Up in an empty program: program', e.lines(), []); e.want('Up in an empty program: line kept', e.buf(), 'FILES'); e.want('Up in an empty program: not run', e.listed(), false);
  // the kits' way to a first line FILES
  e = session();
  e.k.program(['FILES', 'PRINT 2']);
  e.want('kit: a first line FILES', e.lines(), ['FILES', 'PRINT 2']);
  e = session();
  e.k.program(['CLS', 'FILES', 'PRINT 2']);
  e.want('kit: a later line FILES', e.lines(), ['CLS', 'FILES', 'PRINT 2']);
  // stored: an inserted blank line
  e = session();
  e.k.type('PRINT 1'); e.press('KEY_CURSOR_UP', 'KEY_INSERT_LINE');
  e.want('a blank line was inserted', e.lines(), ['', 'PRINT 1']);
  e.stored('inserted line', 'FILES', ['FILES', 'PRINT 1']);
  notes.push('stored: FILESX, FILE, FILES:, DELETE (file kept), Up then RUN lists (Up does nothing in an empty program), an existing line, an inserted line');

  // the variables of the last RUN stay
  e = session();
  e.k.type('x = 7'); e.k.type('print x'); e.k.run(); e.want('RUN prints x', rowsOf(e.k)[0], '7'); e.dismiss();
  e.now('FILES');
  e.k.type(':PRINT x'); e.want(':PRINT x after FILES', rowsOf(e.k)[0], '7'); e.dismiss();
  notes.push('a variable of the last RUN still prints after FILES');

  // no card
  e = session({ mediaOn: false });
  e.now('FILES', 21); e.want('no card: program empty', e.lines(), []);
  notes.push('no card: error 21, nothing stored');

  // BREAK between lines
  e = session({ files: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`F${i}.TXT`, new Uint8Array(1)])) });
  let hits = 0;
  watchFetches(e.m, [e.S('OP_FILES.line')], () => { if (++hits === 6) poke(e.m, e.S('VM_HALTED'), [1]); });
  e.k.type('FILES');
  e.want('BREAK: cut short', hits >= 6 && !e.listed(), true); e.want('BREAK: FS_OWN', e.k.own(), 0); e.want('BREAK: program', e.lines(), []);
  e.dismiss();
  notes.push('BREAK mid-list leaves FS_OWN 0');

  // the longest lines: 254 characters take the ':' and run; 255 have no room for it and are stored whole
  e = session();
  e.now('FILES'.padEnd(254, ' '));
  const long = 'FILES ' + 'x'.repeat(249);
  e.stored('255 characters', long, [long]);
  notes.push('a 254-character line runs, a 255-character one is stored intact');

  // CAT: the typed shortcut. It becomes :FILES on the append line; EDIT recalls :FILES
  e = session();
  e.k.ram(64);
  const cats = ['cat', '  CAT', 'CaT "m:"', 'CAT"c:"', '  cat    "C:"', 'cat ', 'CAT    '];
  for (const f of cats) e.now(f);
  e.want('CAT: program stays empty', e.lines(), []);
  e.k.type('cat'); e.dismiss(); e.press('KEY_EDIT'); e.want('EDIT after CAT recalls :FILES', e.buf(), ':FILES'); e.press('KEY_F5');
  e.k.type('for i = 1 to 2'); e.k.type('  print i');
  const catProg = e.lines();
  e.now('CAT'); e.want('after CAT the append line is indented again', e.buf(), '  ');
  // stored as typed: cat as a variable or a longer word, a second statement
  e = session();
  const kept = [];
  for (const l of ['cat = 1', 'CATX = 2', 'cat : print 1', 'cat(3) = 4']) { kept.push(l); e.stored(l, l, [...kept]); }
  e.k.type('DELETE "A.TXT"'); e.want('not run by the shortcut: the file is there', !!e.disk.get('A.TXT'), true);
  // a variable called cat still works
  e = session();
  e.k.type('cat = 7'); e.k.type('print cat'); e.k.run(); e.want('a variable cat prints', rowsOf(e.k)[0], '7'); e.want('variable cat: error', e.k.err(), 0); e.dismiss();
  e.k.type(':PRINT cat'); e.want(':PRINT cat', rowsOf(e.k)[0], '7'); e.dismiss();
  // not inside a program: CAT on an existing or inserted line is stored
  e = session();
  e.k.type('PRINT 1'); e.press('KEY_CURSOR_UP', 'KEY_INSERT_LINE');
  e.stored('CAT on an inserted line', 'CAT', ['CAT', 'PRINT 1']);
  // three characters longer: a 252-character CAT line runs, a 253-character one is stored intact
  e = session();
  e.now(`CAT${' '.repeat(245)}"c:"`);
  const longCat = `CAT${' '.repeat(246)}"c:"`;
  e.stored('a 253-character CAT line', longCat, [longCat]);
  notes.push('CAT runs as :FILES (any case, indent, "m:", trailing spaces); cat = 1, CATX, cat(3), cat : print 1 and an inserted line are stored; a variable cat works; 252 characters run, 253 stored');

  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 6).join('; ') + (bad.length > 6 ? ` (+${bad.length - 6})` : '') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:files-now');
