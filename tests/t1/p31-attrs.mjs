// P3.1 t1:p31-attrs: INK, PAPER, BRIGHT and FLASH one bit at a time and combined, read back from the chip records ($81), BRIGHT and FLASH separately; INVERT.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };   // P4.7a: the narrow driver runs on the program's screen (mode 2), not the editor's
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  K.call('GFX_CLS');
  const cases = [0x38, 0x01, 0x0A, 0x10, 0x28, 0x46, 0x80 | 0x38, 0x40 | 0x07, 0xC0 | 0x16, 0x42, 0x81];   // INK, PAPER, BRIGHT (bit 6), FLASH (bit 7), combined
  cases.forEach((a, i) => {
    const row = 2 + i, r0 = K.put('X', row, 4, a);
    const rc = chipRecord(m, row, 4), rec = { ink: rc.ink & 7, paper: rc.paper & 7, flags: rc.flags }, want = { ink: a & 7, paper: (a >> 3) & 7, flags: ((a & 0x40) ? 4 : 0) | ((a & 0x80) ? 8 : 0) };
    if (JSON.stringify(rec) !== JSON.stringify(want)) bad.push(`attribute $${a.toString(16)}: record ${JSON.stringify(rec)}, want ${JSON.stringify(want)}`);
    if (((a & 7) !== ((a >> 3) & 7)) && chipText(m)[row][4] !== 'X') bad.push(`attribute $${a.toString(16)}: the letter is not read back`);
  });
  { const off = K.attrsOff((i) => ((i & 31) === 4 && cases[(i >> 5) - 2] !== undefined ? cases[(i >> 5) - 2] : 0x38)); if (off) bad.push(`records: ${off}`); }   // column 4 of rows 2.. holds its case, every other cell the CLS attribute
  // INVERT of a cell: ink and paper swapped, FLASH on (the editor's cursor)
  K.put('A', 20, 9, 0x38); K.call('GFX_INVERT_ATTR', { b: 20, c: 9 });
  const inv = chipRecord(m, 20, 9); if ((inv.ink & 7) !== 7 || (inv.paper & 7) !== 0 || !(inv.flags & 8)) bad.push(`INVERT: ${JSON.stringify(inv)}`);
  // INVERT keeps BRIGHT and FLASH (code review M4c: the BRIGHT bit was lost and no test saw it): a BRIGHT cell, a FLASH cell and both, ink and paper both swapped, flash forced on
  [[0x78, 4], [0xB8, 0], [0xFA, 4], [0x6B, 4]].forEach(([a, br], i) => {
    const row = 14 + i; K.put('A', row, 9, a); K.call('GFX_INVERT_ATTR', { b: row, c: 9 });
    const r = chipRecord(m, row, 9), want = { ink: (a >> 3) & 7, paper: a & 7, flags: br | 8 };
    if ((r.ink & 7) !== want.ink || (r.paper & 7) !== want.paper || r.flags !== want.flags) bad.push(`INVERT of $${a.toString(16)}: record ${JSON.stringify(r)}, want ${JSON.stringify(want)}`);
  });
  notes.push(`${cases.length} attribute bytes (INK, PAPER, BRIGHT and FLASH one at a time and together) read back from the records; BRIGHT is flags 4 and FLASH 8; INVERT swaps and flashes; before INVERT all 768 records are as printed`);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-attrs');
