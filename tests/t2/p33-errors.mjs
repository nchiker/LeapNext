// P3.3 t2:p33-errors: a run-time error or the end of a program in a wide mode shows its message on the LAST row of that mode (plan review finding 8): row TXT_ROWS-1 (23 in modes 3-4, 47 in modes 5-6, 23 in mode 1),
// TXT_COLS cells wide in the bar colours (ink 7 on 0), the last three cells in the swatch colours (paper 2, 4, 1); in mode 5 the middle of the screen (row 23) stays blank. The mode-2 bar is P3.2's (t2:p31-status-bar).
// Also: a BREAK at the wait and the error codes (MODE 7 = 12, PALETTE 256 = 14 are in t2:p33-modes and t2:p33-palette-bas); INK 300 is no error.
import { pathToFileURL } from 'node:url';
import { chipWide, chipState, peek, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' });
  const iok = S('IO_READ_KEY'), go = () => { if (runUntil(m, [iok], { maxInstr: 600_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  go();
  const type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); go(); };
  const fin = () => { for (let i = 0; i < 2; i++) { typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); go(); } };
  for (const md of [1, 3, 4, 5, 6]) {
    type(`:MODE ${md}: x = 1 / 0`);   // run-time error: the message waits for a key in the program's mode
    const s = chipState(m), w = chipWide(m), { cols, rows } = w.shape, last = rows - 1;
    if (s.mode !== md) bad.push(`MODE ${md}: the error wait is in mode ${s.mode}`);
    const cellsLit = (r) => { let n = 0; for (let c = 0; c < cols; c++) if (w.cell(r, c).bytes.some((b) => b)) n++; return n; };
    const msg = cellsLit(last);
    if (msg < 5) bad.push(`MODE ${md}: only ${msg} letters on the last row ${last}`);
    if (md === 5 && cellsLit(23) !== 0) bad.push('MODE 5: row 23 (the middle of the screen) has letters: the bar was drawn at row 23');
    const a = w.cell(last, 0), r = [cols - 3, cols - 2, cols - 1].map((c) => w.cell(last, c).paper);
    if (a.ink !== 7 || a.paper !== 0) bad.push(`MODE ${md}: the bar's first cell ink ${a.ink} paper ${a.paper}, want 7 and 0`);
    if (r.join() !== '2,4,1') bad.push(`MODE ${md}: swatch papers ${r}, want 2,4,1`);
    if (w.cell(last, cols - 5).paper !== 0) bad.push(`MODE ${md}: the cell before the swatches is not the bar`);
    if (md === 1 && cols !== 32) bad.push('MODE 1 is not 32 columns');
    fin();
  }
  // the end of a program waits for a key in the program's mode with its output on screen (no bar: `.finished` is a bare IO_READ_KEY)
  type(':MODE 6: PRINT "done": INPUT a$'); typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); go();
  if (chipState(m).mode !== 6) bad.push(`the end-of-program wait is in mode ${chipState(m).mode}, want 6`);
  fin();
  notes.push('MODE 1,3,4,5,6 then x = 1/0: the message is on the last row of the mode (23, 23, 23, 47, 47), ink 7 on 0 with the swatches 2, 4, 1 in the last three cells, nothing on row 23 in mode 5; the end of a program in mode 6 waits in mode 6');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p33-errors');
