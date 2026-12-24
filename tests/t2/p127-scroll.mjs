// P12.7 t2:p127-scroll: WINDOW SCROLL and PAN both ways, by more than the size and by 0, in a window and on the screen (window 0: the open windows kept, no old text); the current paper fills in; the position stays. Mutant: no boxes after a screen scroll.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, patchBank, patchHome, runFrames, bankSym, diskHost } from '../lib/p127.mjs';

export default async function run(ctx) {
  const { bad, is, result } = checker();

  const FILL = ['WINDOW 1, 2, 2, 6, 4 : WINDOW 1', 'PRINT "abcdefghijklmnopqrstuvwx";'];
  const view = (lines) => { const k = kit(ctx); const r = k.run(['PRINT "top"', ...FILL, ...lines]); const o = { e: [r.ce, r.ve], w: k.box(2, 2, 6, 4), top: k.screen()[0], out: [k.screen()[1], k.screen()[6]], sel: k.sel(), pos: k.state().pos }; k.done(); return o; };
  for (const [l, want] of [['WINDOW SCROLL 1', ['', 'abcdef', 'ghijkl', 'mnopqr']], ['WINDOW SCROLL -1', ['ghijkl', 'mnopqr', 'stuvwx', '']], ['WINDOW SCROLL 2', ['', '', 'abcdef', 'ghijkl']], ['WINDOW PAN 2', ['  abcd', '  ghij', '  mnop', '  stuv']], ['WINDOW PAN -2', ['cdef', 'ijkl', 'opqr', 'uvwx']],
    ['WINDOW SCROLL 9', ['', '', '', '']], ['WINDOW SCROLL -4', ['', '', '', '']], ['WINDOW PAN -100', ['', '', '', '']], ['WINDOW PAN 300', ['', '', '', '']], ['WINDOW SCROLL -300', ['', '', '', '']], ['WINDOW PAN -256', ['', '', '', '']], ['WINDOW SCROLL 0', ['abcdef', 'ghijkl', 'mnopqr', 'stuvwx']], ['WINDOW SCROLL 0.4', ['abcdef', 'ghijkl', 'mnopqr', 'stuvwx']]]) {
    const o = view([l]);
    is(l, [o.e, o.w, o.top, o.out, o.sel, o.pos], [[0, 0], want, 'top', ['', ''], 0, [4, 0]]);
  }
  {
    const k = kit(ctx); const r = k.run(['PAPER 7', ...FILL, 'PAPER 5 : WINDOW SCROLL 1', 'PAPER 2 : WINDOW PAN -1']);
    is('the current paper fills in', [r.ve, k.cell(2, 2).paper, k.cell(3, 7).paper, k.cell(3, 2).paper, k.cell(1, 1).paper], [0, 5, 2, 7, 7]);
    k.done();
    k.run([...FILL, 'INK 1 : PAPER 6 : INVERSE 1 : WINDOW SCROLL 1']);
    is('INVERSE fills with the swapped paper', k.cell(2, 2).paper, 1);
    k.done();
  }
  {
    // the screen: the text moves, the windows stay, what came from under a window is blank paper
    const screen = 'FOR i = 0 TO 23 : c$ = CHR$(65 + i) : AT i, 0 : FOR j = 1 TO 31 : PRINT c$; : NEXT j : NEXT i';
    const wins = ['WINDOW 1, 2, 10, 8, 4 : WINDOW 2, 6, 12, 10, 5', 'WINDOW 1 : PRINT "one"; : WINDOW 2 : PRINT "two"; : WINDOW 0'];
    const inside = (r, c) => (r >= 10 && r < 14 && c >= 2 && c < 10) || (r >= 12 && r < 17 && c >= 6 && c < 16);
    for (const [word, n, patch] of [['SCROLL', 1, null], ['SCROLL', -3, null], ['SCROLL', 5, null], ['PAN', 4, null], ['PAN', -1, null], ['SCROLL', 1, patchBank(5, 'UW_BOXES', 8, [0xB7, 0xC8], [null, 0xC9])]]) {
      const k = kit(ctx, { patch });
      const r = k.run([screen, ...wins, `WINDOW ${word} ${n}`]);
      const rows = k.screen().map((t) => t.padEnd(32)); const wrong = [];
      for (let y = 0; y < 24; y++) for (let x = 0; x < 32; x++) {
        if (inside(y, x)) continue;
        const sy = word === 'SCROLL' ? y - n : y, sx = word === 'PAN' ? x - n : x;
        const want = sy < 0 || sy > 23 || sx < 0 || sx > 30 || inside(sy, sx) ? ' ' : String.fromCharCode(65 + sy);
        if (rows[y][x] !== want) wrong.push(`${y},${x} '${rows[y][x]}' for '${want}'`);
      }
      const kept = [rows[10].slice(2, 5), rows[12].slice(6, 9)];
      if (patch) { if (!wrong.length) bad.push('the mutant without boxes passes'); }
      else is(`screen ${word} ${n}`, [r.ve, wrong.slice(0, 3), kept, k.sel()], [0, [], ['one', 'two'], 0]);
      k.done();
    }
  }

  {
    // mode 2: after WINDOW SCROLL on the screen the attribute copy is stale, so graphics must take the chip's colours (MOT_WIDE)
    const prog = ['PAPER 2 : AT 5, 5 : PRINT "abc"; : PAPER 7', 'WINDOW SCROLL 3', 'INVERT 48, 64, 55, 71 : BLOCK 56, 64, 59, 67'];
    const look = (patch) => { const k = kit(ctx, { patch }); const r = k.run(prog); const o = [r.ve, k.cell(8, 6).paper, k.cell(8, 7).paper]; k.done(); return o; };
    is('graphics on moved cells keep their paper', look(null), [0, 2, 2]);
    const m = look((banks, home, c, S) => patchBank(5, 'UW_SCROLL', 256, [0x32, S('MOT_WIDE') & 255, S('MOT_WIDE') >> 8, 0xCD], [0, 0, 0, null])(banks, home, c));
    if (JSON.stringify(m) === JSON.stringify([0, 2, 2])) bad.push('the mutant without MOT_WIDE in WINDOW SCROLL passes');
  }
  return result("SCROLL and PAN both ways, past the size, by 0, the current paper, on the screen with windows kept; graphics after a screen scroll; mutants seen");
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p127-scroll');
