// P3.1 t1:p31-params: PRINT_STRING_ATTR at rows != columns: the column and row parameters land in the right cell, the transposed cell is untouched.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen(); return { S, m, K }; };   // P4.7a: the narrow driver runs on the program's screen (mode 2), not the editor's
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  K.call('GFX_CLS');
  for (const [row, col] of [[3, 17], [20, 2], [11, 30], [0, 31], [22, 0]]) {
    K.put('Q', row, col, 0x16);
    const r = chipRecord(m, row, col), sw = row < 32 && col < 23 ? chipRecord(m, col, row) : null, t = chipText(m);
    if (r.ink !== 6 || r.paper !== 2) bad.push(`(${row},${col}): record ${JSON.stringify(r)}`);
    if (t[row][col] !== 'Q') bad.push(`(${row},${col}): the letter is at the wrong cell`);
    if (sw && (sw.ink !== 0 || sw.paper !== 7) && !(row === col)) bad.push(`(${row},${col}): the transposed cell (${col},${row}) changed`);
  }
  notes.push('row and column parameters (24, 25) read back: five positions with row != column, the transposed cell untouched');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-params');
