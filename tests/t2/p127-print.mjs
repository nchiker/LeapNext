// P12.7 t2:p127-print: command 3 in a window: wrap, delayed scroll, a string longer than the window, blank PRINTs when full (also N1: the first line stays until the next letter), 1 x 1 and the full 64 x 48, INVERSE and OVER as on the screen, the position read back. Mutants: VM_SCROLL_NL scrolls on the Z case; a window's line end scrolls the screen; the position not read back; $53 left set.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, patchBank, patchHome, runFrames, bankSym, diskHost } from '../lib/p127.mjs';

export default async function run(ctx) {
  const { bad, is, result } = checker();

  const run = (lines, patch) => { const k = kit(ctx, { patch }); const r = k.run(lines); return { k, r }; };
  const W = 'WINDOW 1, 2, 2, 6, 3 : PRINT "top" : WINDOW 1';
  const view = (lines, patch) => { const { k, r } = run(['PRINT "top"', 'WINDOW 1, 2, 2, 6, 3', 'WINDOW 1', ...lines], patch); const o = { e: [r.ce, r.ve], w: k.box(2, 2, 6, 3), top: k.screen()[0], sel: k.sel(), pos: k.state().pos, out: [k.screen()[1], k.screen()[5]] }; k.done(); return o; };
  let o = view(['PRINT "abcdefgh"']);
  is('wrap', [o.e, o.w, o.top, o.sel, o.pos, o.out], [[0, 0], ['abcdef', 'gh', ''], 'top', 0, [2, 0], ['', '']]);
  o = view(['PRINT "a" : PRINT "b" : PRINT "c"']);
  is('three lines fill the window: no scroll yet (N1)', [o.w, o.pos], [['a', 'b', 'c'], [3, 0]]);
  o = view(['PRINT "a" : PRINT "b" : PRINT "c" : PRINT "d"']);
  is('the next letter scrolls', [o.w, o.top], [['b', 'c', 'd'], 'top']);
  o = view(['PRINT "abcdefghijklmnopqr";']);
  is('exactly the window: full, no scroll', [o.w, o.pos], [['abcdef', 'ghijkl', 'mnopqr'], [3, 0]]);
  o = view(['PRINT "abcdefghijklmnopqrstuvwxyz0123456789";']);
  is('longer than the window: scrolls three times inside one string', [o.w, o.top, o.pos], [['stuvwx', 'yz0123', '456789'], 'top', [3, 0]]);
  o = view(['PRINT "a" : PRINT "b" : PRINT "c" : PRINT : PRINT', 'PRINT "z";']);
  is('blank PRINTs when full are not lost', [o.w, o.pos], [['', '', 'z'], [2, 1]]);
  o = view(['PRINT "a" : PRINT "" : PRINT "b";']);
  is('an empty string', o.w, ['a', '', 'b']);
  {
    const { k, r } = run(['WINDOW 1, 5, 5, 1, 1 : WINDOW 1', 'PRINT "abc";']);
    is('1 x 1', [r.ve, k.box(4, 4, 3, 3), k.state().pos], [0, ['', ' c', ''], [1, 0]]);
    k.done();
    const t = run(['MODE 6', 'WINDOW 1, 0, 0, 64, 48 : WINDOW 1', 'FOR i = 1 TO 48 : PRINT i : NEXT i', 'PRINT "x";']);
    is('64 x 48', [t.r.ve, t.k.state().pos, t.k.rect(1), t.k.sel()], [0, [47, 1], [0, 0, 64, 48], 0]);
    t.k.done();
  }
  {
    // INVERSE and OVER: the same pixels and records as on the screen
    for (const attrs of ['INK 2 : PAPER 5', 'INVERSE 1 : INK 2 : PAPER 5', 'OVER 1 : INK 1 : PAPER 6', 'BRIGHT 1 : FLASH 1 : INK 3']) {
      const lines = [`${attrs}`, 'CLS', 'PRINT "Ag1"', 'WINDOW 1, 0, 2, 5, 2 : WINDOW 1 : CLS : PRINT "Ag1"'];
      const { k, r } = run(lines);
      const cell = (row, col) => { const c = k.cell(row, col); return [c.bytes, c.ink, c.paper, c.flags]; };
      for (let i = 0; i < 3; i++) is(`${attrs}: cell ${i}`, cell(2, i), cell(0, i));
      is(`${attrs}: errors`, [r.ce, r.ve], [0, 0]);
      k.done();
    }
  }
  {
    // AT and TAB count from the window's corner: the column wraps at the width, the row stops at the last row
    o = view(['AT 1, 2 : PRINT "x";']);
    is('AT', [o.w, o.pos], [['', '  x', ''], [1, 3]]);
    o = view(['AT 9, 9 : PRINT "x";']);
    is('AT past the window', [o.w, o.pos], [['', '', '   x'], [2, 4]]);
    o = view(['TAB 8 : PRINT "t";']);
    is('TAB', o.w, ['  t', '', '']);
    o = view(['PRINT "a" : PRINT "b" : PRINT "c"', 'AT 0, 0 : PRINT "q";']);
    is('AT ends full', [o.w, o.pos], [['q', 'b', 'c'], [0, 1]]);
    o = view(['PRINT "a" : PRINT "b" : PRINT "c"', 'TAB 2 : PRINT "q";']);
    is('TAB keeps full', [o.w, o.pos], [['b', 'c', '  q'], [2, 3]]);
    o = view(['PRINT "a", "b"']);
    is('a comma zone past the width is the next line', o.w, ['a', 'b', '']);
    const c = run(['WINDOW 1, 2, 2, 20, 3 : WINDOW 1', 'PRINT "a", "b"']);
    is('a comma zone inside the window', c.k.box(2, 2, 20, 1), ['a               b']);
    c.k.done();
    o = view(['PRINT "abc"', 'CLS', 'PRINT "z";']);
    is('CLS', [o.w, o.top, o.pos], [['z', '', ''], 'top', [0, 1]]);
    is('without the window AT wraps at 32 as before', (() => { const t = run(['AT 3, 33 : PRINT "s";']); const s = t.k.screen()[3]; t.k.done(); return s; })(), ' s');
  }
  const nothing = (k) => k;
  {
    const m = view(['PRINT "a" : PRINT "b" : PRINT "c"'], patchHome('VM_SCROLL_NL', 48, [0xF1, 0x28, null], [null, 0, 0]));
    if (JSON.stringify(m.w) === JSON.stringify(['a', 'b', 'c'])) bad.push('the mutant that scrolls on the Z case passes');
    const n = view(['PRINT "a" : PRINT "b" : PRINT "c"'], (banks, home, c, S) => patchHome('VM_SCROLL_NL', 48, [0x3A, S('UW_CUR') & 255, S('UW_CUR') >> 8, 0xB7, 0x20, null], [null, null, null, null, 0, 0])(banks, home, c, S));
    if (JSON.stringify(n.w) === JSON.stringify(['a', 'b', 'c']) && n.top === 'top') bad.push('the mutant that sends a window line end to the screen scroll passes');
    const p = view(['PRINT "abcd"; : PRINT "ef";'], patchBank(5, 'UW_PRINT', 90, [0xDB, 0x2F, 0x4F, 0xDB, 0x2F, 0x47], [null, null, 0, null, null, 0]));
    if (JSON.stringify(p.w) === JSON.stringify(['abcdef', '', ''])) bad.push('the mutant that does not read the position back passes');
    const s = view(['PRINT "a";'], patchBank(5, 'UW_PRINT.pos', 8, [0xAF, 0xC3], [0x00, null]));
    if (s.sel === 0) bad.push('the mutant that leaves $53 set passes');
  }

  return result("wrap, delayed scroll, long strings, blank lines, 1 x 1, 64 x 48, INVERSE and OVER, four mutants seen");
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p127-print');
