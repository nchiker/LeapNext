// P12.7 t2:p127-colour: each window and the screen keep INK, PAPER, BRIGHT, FLASH, INVERSE, OVER and the position across switches, after CLS too; mode 2: open, print, close, then PLOT, BLOCK and INVERT on those cells; PLOT beside a window after a scroll; PRINT in a window and a scrolling long string beside it (P13.D 2b). Mutants: OVER not saved, VM_SETX without the UW_OPEN test.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, patchBank, patchHome, runFrames, bankSym, diskHost } from '../lib/p127.mjs';

export default async function run(ctx) {
  const { bad, is, result } = checker();

  const k = kit(ctx);
  const cur = () => ['CURRENT_INK', 'CURRENT_PAPER', 'CURRENT_BRIGHT', 'CURRENT_FLASH', 'CURRENT_INVERSE', 'CURRENT_OVER', 'TXT_INK8', 'TXT_PAPER8'].map((n) => k.byte(n));
  const look = (row, col) => { const c = k.cell(row, col); return [c.ink, c.paper, c.flags]; };
  {
    const r = k.run(['INK 1 : PAPER 6', 'PRINT "s1";', 'WINDOW 1, 0, 5, 8, 3 : WINDOW 2, 10, 5, 8, 3',
      'WINDOW 1 : INK 2 : PAPER 5 : BRIGHT 1 : CLS : PRINT "w1";', 'WINDOW 2 : INK 3 : PAPER 4 : FLASH 1 : INVERSE 1 : CLS : PRINT "w2";', 'WINDOW 0 : PRINT "s2";',
      'WINDOW 1 : PRINT "a";', 'WINDOW 2 : PRINT "b";', 'WINDOW 1']);
    is('errors', [r.ce, r.ve], [0, 0]);
    is('the screen keeps its place', k.screen()[0], 's1s2');
    is('the windows keep their places', [k.screen()[5].slice(0, 3), k.screen()[5].slice(10, 13)], ['w1a', 'w2b']);
    is('window 1 current: its colours', cur(), [2, 5, 1, 0, 0, 0, 2, 5]);
    is('cells', [look(0, 0), look(5, 0), look(5, 2), look(5, 10), look(5, 12)], [[1, 6, 0], [10, 13, 4], [10, 13, 4], [4, 3, 8], [4, 3, 8]]);   // BRIGHT is shaded into the record, as on the screen
    k.done();
    k.run(['INK 1 : PAPER 6', 'WINDOW 1, 0, 5, 8, 3', 'WINDOW 1 : INK 2 : PAPER 5 : OVER 1', 'WINDOW 0', 'CLS', 'PRINT "s";']);
    is('the screen again', [cur(), look(0, 0), look(5, 0)], [[1, 6, 0, 0, 0, 0, 1, 6], [1, 6, 0], [1, 6, 0]]);
    k.done();
  }
  {
    // a new window takes the colours in force; the current paper is what CLS uses
    k.run(['INK 3 : PAPER 1', 'WINDOW 1, 0, 0, 4, 2 : INK 0 : PAPER 7', 'WINDOW 1']);
    is('a new window keeps the colours of its opening', [cur().slice(6), look(1, 1)], [[3, 1], [3, 1, 0]]);
    k.done();
    k.run(['WINDOW 1, 0, 0, 4, 2 : WINDOW 1 : PAPER 2 : CLS', 'WINDOW 0 : PRINT "s";']);
    is('CLS uses the window current paper', [look(1, 1)[1], look(5, 5)[1]], [2, 7]);
    k.done();
  }
  {
    // OVER is kept per window and for the screen
    const prog = ['WINDOW 1, 0, 5, 8, 3 : WINDOW 1 : OVER 1', 'WINDOW 0', 'WINDOW 1'];
    const over = (patch) => { const kk = kit(ctx, { patch }); kk.run(prog.slice(0, 2)); const screen = kk.byte('CURRENT_OVER'); kk.done(); kk.run(prog); const win = kk.byte('CURRENT_OVER'); kk.done(); return [screen, win]; };
    is('OVER for the screen and the window', over(null), [0, 1]);
    if (JSON.stringify(over(patchBank(5, 'UW_KEEP', 16, [0x06, 0x06], [null, 0x05]))) === JSON.stringify([0, 1])) bad.push('the mutant that does not save OVER passes');
  }
  {
    // P13.D 2b (owner Q2): the colour rule stays on with windows. PRINT in a window goes to the window (bank 5's print while a window is open), and a long string that scrolls the screen beside an open window
    // leaves the window and no old text. Mutant: VM_SETX without its UW_OPEN test.
    const long = 'A'.repeat(32) + 'B'.repeat(32) + 'CCCCCC';
    const prog = ['WINDOW 1, 20, 10, 6, 4 : WINDOW 1 : PRINT "win"; : WINDOW 0', `AT 23, 0 : PRINT "${long}";`];
    const look4 = (kk) => { const s = kk.screen().map((t) => t.padEnd(32)); return [kk.byte('TXT_X'), kk.box(20, 10, 6, 4), s[8].slice(20, 26), s[9].slice(20, 26), s[21], s[22], s[23].trimEnd()]; };
    const want = [0, ['win', '', '', ''], ' '.repeat(6), ' '.repeat(6), 'A'.repeat(32), 'B'.repeat(32), 'CCCCCC'];
    const r = k.run(prog);
    is('PRINT in a window and a scroll beside it', [r.ve, look4(k)], [0, want]);
    k.done();
    const m = kit(ctx, { patch: (banks, home, c, S) => patchHome('VM_SETX', 48, [0x21, S('UW_OPEN') & 255, S('UW_OPEN') >> 8, 0xB6], [null, null, null, 0])(banks, home, c, S) });
    m.run(prog);
    if (JSON.stringify(look4(m)) === JSON.stringify(want)) bad.push('the mutant without the UW_OPEN test in VM_SETX passes');
    m.done();
  }
  {
    // modes 1 and 2: after the window is closed its cells behave as cells the screen printed: PLOT, BLOCK and INVERT follow the colour rule
    const draw = 'PLOT 17, 17 : BLOCK 32, 16, 39, 23 : INVERT 48, 16, 55, 23';
    const prog = ['PAPER 2 : WINDOW 1, 2, 2, 6, 3 : PAPER 7', 'WINDOW 1 : PRINT "hello " : WINDOW 0', 'WINDOW', draw];
    const look3 = (kk) => [2, 4, 6].map((col) => { const c = kk.cell(2, col); return [c.ink, c.paper, c.bytes.join(' ')]; });
    k.run(['WINDOW 1, 20, 20, 2, 2 : WINDOW', 'PAPER 2 : AT 2, 2 : PRINT "hello " : PAPER 7', draw]);
    const want = look3(k);
    k.done();
    const r = k.run(prog);
    is('PLOT, BLOCK, INVERT on closed cells', [r.ve, look3(k)], [0, want]);
    k.done();
  }
  {
    // PLOT beside a window after the screen scrolled
    const r = k.run(['WINDOW 1, 20, 0, 6, 24', 'FOR i = 1 TO 30 : PRINT i : NEXT i', 'PLOT 17, 100']);
    is('PLOT beside a window after a scroll', [r.ve, k.pix(17, 100) !== k.pix(30, 100), k.cell(12, 2).ink], [0, true, 0]);
    k.done();
  }

  return result("colours and position kept per window and for the screen, mode 2 graphics after close, PLOT after a scroll; OVER kept; window PRINT and scroll; mutants seen");
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p127-colour');
