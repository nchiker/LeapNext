// P12.7 t2:p127-open: WINDOW n, l, t, w, h in modes 2, 4 and 6 (rectangle, paper, cursor home), limits (error 14), width or height 0 closes, open again and close the current window, overlap, two pictures with FLIP.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, patchBank, patchHome, runFrames, bankSym, diskHost } from '../lib/p127.mjs';

export default async function run(ctx) {
  const { bad, is, result } = checker();

  const k = kit(ctx);
  for (const [mode, cols, rows] of [[2, 32, 24], [4, 64, 24], [6, 64, 48]]) {
    const r = k.run([`MODE ${mode}`, `PAPER 6 : WINDOW 3, ${cols - 5}, ${rows - 4}, 5, 4`]);
    is(`mode ${mode}: errors`, [r.ce, r.ve], [0, 0]);
    is(`mode ${mode}: record, open, current`, [k.rect(3), k.state().open, k.state().cur, k.sel()], [[cols - 5, rows - 4, 5, 4], 4, 0, 0]);
    const c = (row, col) => k.cell(row, col).paper;
    is(`mode ${mode}: paper inside and outside`, [c(rows - 4, cols - 5), c(rows - 1, cols - 1), c(rows - 5, cols - 5), c(rows - 4, cols - 6)], [6, 6, 7, 7]);
    k.done();
  }
  // the paper is the one in force when the window is opened: outside keeps the screen's
  {
    const r = k.run(['PAPER 7 : CLS', 'PAPER 2 : WINDOW 1, 4, 5, 3, 2 : PAPER 7']);
    is('paper 2 inside only', [k.cell(5, 4).paper, k.cell(6, 6).paper, k.cell(5, 7).paper, k.cell(7, 4).paper, r.ve], [2, 2, 7, 7, 0]);
    k.done();
  }
  for (const [l, ve] of [['WINDOW 0, 0, 0, 1, 1', 14], ['WINDOW 7, 0, 0, 1, 1', 14], ['WINDOW 1, 32, 0, 1, 1', 14], ['WINDOW 1, 0, 24, 1, 1', 14], ['WINDOW 1, 30, 0, 3, 1', 14], ['WINDOW 1, 0, 20, 1, 5', 14], ['WINDOW 1, -1, 0, 1, 1', 14], ['WINDOW 1, 0, 0, -1, 1', 14], ['WINDOW 1, 0, 0, 300, 1', 14], ['WINDOW 7', 14], ['WINDOW -1', 14], ['WINDOW 1', 14], ['WINDOW 257', 14], ['WINDOW 1, 31, 23, 1, 1', 0], ['WINDOW 6, 0, 0, 32, 24 : WINDOW 6', 0], ['WINDOW 1, 40, 0, 0, 0', 0], ['WINDOW 1, 1, 1, 2, 2 : WINDOW 1, 1, 1, 0, 2 : WINDOW 1', 14]]) {
    const r = k.exec([l]);
    is(l, [r.ce, r.ve, k.sel()], [0, ve, 0]);
  }
  {
    // open again the current window: moved, cleared, home, still current; close it: the screen, its position kept
    const r = k.run(['PRINT "s"', 'WINDOW 2, 0, 5, 8, 3 : WINDOW 2 : PRINT "one"; ', 'WINDOW 2, 10, 5, 8, 3']);
    is('reopen the current window', [r.ve, k.state().cur, k.state().pr, k.state().pos, k.rect(2)], [0, 2, [8, 3], [0, 0], [10, 5, 8, 3]]);
    k.done();
    k.run(['PRINT "s"', 'WINDOW 2, 0, 5, 8, 3 : WINDOW 2 : PRINT "one"', 'WINDOW 2, 0, 0, 0, 0', 'PRINT "t"']);
    is('close the current window', [k.state().cur, k.state().open, k.state().pr, k.screen()[1], k.screen()[5]], [0, 0, [32, 24], 't', 'one']);
    k.done();
  }
  {
    // the current window opened again with another size: the print size follows
    const prog = ['WINDOW 2, 0, 5, 8, 3 : WINDOW 2', 'WINDOW 2, 0, 5, 12, 5'];
    const size = (patch) => { const kk = kit(ctx, { patch }); kk.run(prog); const pr = kk.state().pr; kk.done(); return pr; };
    is('reopened with another size', size(null), [12, 5]);
    const m = size((banks, home, c, S) => patchBank(5, 'UW_OPENW', 200, [0x32, S('PR_ROWS') & 255, S('PR_ROWS') >> 8], [0, 0, 0])(banks, home, c));
    if (JSON.stringify(m) === JSON.stringify([12, 5])) bad.push('the mutant that keeps the old row count passes');
  }
  {
    // overlap: the latest writing wins
    k.run(['WINDOW 1, 0, 2, 6, 2 : WINDOW 2, 3, 2, 6, 2', 'WINDOW 1 : PRINT "aaaaaa";', 'WINDOW 2 : PRINT "bbb";']);
    is('overlap', k.screen()[2], 'aaabbb');
    k.done();
  }
  {
    // two pictures: WINDOW clears on the drawn picture only
    k.run(['PRINT "p0"', 'PICTURE 1, 0 : PRINT "p1"', 'WINDOW 1, 0, 0, 10, 4']);
    const on1 = k.screen()[0];
    k.done();
    const k2 = kit(ctx);
    k2.run(['PRINT "p0"', 'PICTURE 1, 0 : PRINT "p1"', 'WINDOW 1, 0, 0, 10, 4', 'PICTURE 0, 0']);
    is('drawn picture cleared, the other kept', [on1, k2.screen()[0]], ['', 'p0']);
    k2.done();
  }

  return result("rectangles and paper in modes 2, 4, 6, limits, closing, reopening, overlap, the drawn picture only; mutant seen");
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p127-open');
