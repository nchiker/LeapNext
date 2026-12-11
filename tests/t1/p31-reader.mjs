// P3.1 t1:p31-reader: the chip-picture reader draws pending watch marks first, is idempotent, and leaves the oracle (plain machine) path as stock memory.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); return { S, m, K }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  // a stock attribute write outside a hold marks the cell; the reader draws pending marks first (freeAt), so the picture is what the chip shows next
  poke(m, 0xFA10, [0x3E, 0x07, 0x32, 0x00, 0x58, 0xC9]);   // ld a,7 / ld ($5800),a / ret
  K.call(0xFA10);
  const a = chipPicture(m), b = chipPicture(m);
  if (JSON.stringify(Array.from(a)) !== JSON.stringify(Array.from(b))) bad.push('two reads in a row differ');
  if (a[6144] !== 7) bad.push(`cell 0,0 attribute reads $${a[6144].toString(16)} after a stock write of $07`);
  if (cellOf(a, 0, 0).some((x) => x)) bad.push('the redrawn cell has pixels');
  if (typeof a.purity !== 'number') bad.push('no purity count on the picture');
  // the oracle path: a plain machine gives its stock memory unchanged
  const o = ctx.machine('plain', { images: 'leap' }), SO = (n) => ctx.sym('home', n); runUntil(o, [SO('IO_READ_KEY')], { maxInstr: 80_000_000 });
  const p = chipPicture(o), s = peek(o, 0x4000, 6912);
  if (JSON.stringify(Array.from(p)) !== JSON.stringify(Array.from(s))) bad.push('the plain machine picture is not its stock memory');
  notes.push('a stock write outside a hold is drawn before the read (attribute $07, blank cell); two reads agree; the picture carries a purity count; the oracle machine reads its stock memory unchanged');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p31-reader');
