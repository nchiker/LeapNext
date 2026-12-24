// P12.7 t2:p127-clip: the screen's text and graphics keep out of open windows; after main-screen scrolls (from a PRINT's line end and from inside one string) no old text is left above a window (two overlapping windows); FILL stops at a window (P13.D: the chip's command 12 takes covered cells as walls); a sprite program with no window scrolls without the box call (N2). Mutants: no boxes after a main scroll; no box call after a scroll inside a string.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { watchOuts } from '../../tools/machine.mjs';
import { kit, checker, patchBank, patchHome, runFrames, bankSym, diskHost } from '../lib/p127.mjs';

export default async function run(ctx) {
  const { bad, is, result } = checker();

  // 30 lines, each made of one letter of its own, so a kept old row shows
  const fill = 'FOR i = 0 TO 29 : c$ = CHR$(65 + i) : FOR j = 1 TO 31 : PRINT c$; : NEXT j : PRINT : NEXT i';
  const long = `PRINT "${'z'.repeat(32 * 5)}"`;
  const check = (lines, patch) => {
    const k = kit(ctx, { patch }); const r = k.run(['WINDOW 1, 2, 10, 8, 4 : WINDOW 2, 6, 12, 10, 5', 'WINDOW 1 : PRINT "one" : WINDOW 2 : PRINT "two" : WINDOW 0', ...lines]);
    const rows = k.screen(); k.done(); return { rows, ve: r.ve };
  };
  // every row outside the windows' rows holds only the program's last lines; on the windows' columns and rows above them, no row repeats
  const expectRows = (lines) => { const k = kit(ctx); const r = k.run(lines); const rows = k.screen(); k.done(); return rows; };
  const inside = (row, col) => (row >= 10 && row < 14 && col >= 2 && col < 10) || (row >= 12 && row < 17 && col >= 6 && col < 16);
  const outside = (rows) => rows.map((t, r) => [...t.padEnd(32)].map((c, col) => (inside(r, col) ? '#' : c)).join(''));
  for (const [what, lines] of [['newline scrolls', [fill]], ['scrolls inside one string', [fill, long, long]]]) {
    const plain = expectRows(lines), w = check(lines);
    // where the plain screen has text under or moved past a window it is lost: a cell is the plain screen's or blank, never another row's
    const got = outside(w.rows), want = outside(plain);
    const wrong = [];
    for (let r = 0; r < 24; r++) for (let c = 0; c < 32; c++) if (got[r][c] !== want[r][c] && got[r][c] !== ' ') wrong.push(`${r},${c} '${got[r][c]}' for '${want[r][c]}'`);
    is(`${what}: no old text`, [w.ve, wrong.slice(0, 3)], [0, []]);
    is(`${what}: the windows kept`, [w.rows[10].slice(2, 5), w.rows[12].slice(6, 9)], ['one', 'two']);
    is(`${what}: the last rows as on the plain screen`, got.slice(19), want.slice(19));
  }
  {
    const m = check([fill], patchBank(5, 'UW_BOXES', 8, [0xB7, 0xC8], [null, 0xC9])), plain = outside(expectRows([fill]));
    const got = outside(m.rows);
    if (got.every((t, r) => [...t].every((c, i) => c === ' ' || c === plain[r][i]))) bad.push('the mutant without boxes passes');
  }
  {
    // scrolls inside one string alone: 23 rows filled (no scroll yet), so the cells that a missing box would keep still hold letters
    const lines = ['FOR i = 0 TO 22 : c$ = CHR$(65 + i) : FOR j = 1 TO 31 : PRINT c$; : NEXT j : PRINT : NEXT i', long];
    const want = outside(expectRows(lines));
    const stale = (w) => { const got = outside(w.rows), out = []; for (let r = 0; r < 24; r++) for (let c = 0; c < 32; c++) if (got[r][c] !== want[r][c] && got[r][c] !== ' ') out.push(`${r},${c} '${got[r][c]}' for '${want[r][c]}'`); return out.slice(0, 3); };
    const w = check(lines);
    is('scrolls inside one string from an unscrolled screen: no old text', [w.ve, stale(w)], [0, []]);
    const m = check(lines, patchBank(5, 'B5_PRINT.scroll', 16, [0x11, 0xFF, 0x00, 0xCD, null, null], [null, null, null, 0, 0, 0]));
    if (!stale(m).length) bad.push('the mutant without the box call in B5_PRINT.scroll passes');
  }
  {
    // graphics are cut out of an open window; PLOT beside it draws
    const k = kit(ctx); const r = k.run(['WINDOW 1, 4, 4, 4, 4', 'BLOCK 0, 0, 255, 191 : CIRCLE 48, 48, 20']);
    is('BLOCK', [r.ve, k.pix(8, 8) !== k.pix(40, 40), k.pix(8, 8) === k.pix(70, 70), k.cell(5, 5).bytes.join()], [0, true, true, '0,0,0,0,0,0,0,0']);
    k.done();
  }
  {
    // FILL takes a window for a wall (P13.D, chip command 12; until then it ran through): the cells beyond the window stay empty, nothing is painted inside
    const k = kit(ctx); const r = k.run(['WINDOW 1, 8, 0, 4, 24', 'INK 2 : FILL 8, 100']);
    is('FILL stops at a window', [r.ve, k.cell(12, 2).bytes[0], k.cell(12, 20).bytes[0], k.cell(12, 9).bytes[0]], [0, 255, 0, 0]);
    k.done();
  }
  {
    const count = (lines) => { const k = kit(ctx); let sel = 0, n = 0; watchOuts(k.m, (port, v) => { if ((port & 255) === 0x27) sel = v; else if ((port & 255) === 0x2F && sel === 0x53 && v !== 0) n++; }); const r = k.run(lines); k.done(); return [r.ve, n]; };
    is('a sprite program without a window: no $53 write', count(['SPRITE 0, 1, 1, 0 : CAMERA 1, 1', fill]), [0, 0]);
    if (!count(['WINDOW 1, 0, 0, 2, 2', fill])[1]) bad.push('control: a program with a window writes no $53');
  }
  return result("screen text and graphics kept out, no old text after main scrolls, FILL stops at a window, no box call without a window; both mutants seen");
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p127-clip');
