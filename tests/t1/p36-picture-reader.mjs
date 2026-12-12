// t1:p36-picture-reader (P4.1 renamed it from t1:p31-reader, which P3.1 made and P3.6 repurposed; the history is in docs/parts/P3.1.md and P3.6.md) (the watch is off, so the reader no longer draws pending marks): a stock-screen write by user code is never drawn (the picture does not change), two picture reads agree, the picture carries a purity count, and the oracle's plain machine reads its stock memory unchanged.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil, stockAccess } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const S = (n) => ctx.sym('build-home', n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); return { S, m, K }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  // P3.6: a stock attribute write by user code (PC $FA10, not the ROM) is the user's RAM: the chip's picture does not move (B1: POKE/PEEK there changes nothing that is seen)
  const before = chipPicture(m), sa = stockAccess(m);
  poke(m, 0xFA10, [0x3E, 0x07, 0x32, 0x00, 0x58, 0xC9]);   // ld a,7 / ld ($5800),a / ret
  K.call(0xFA10);
  sa.stop();
  const a = chipPicture(m), b = chipPicture(m);
  if (sa.user.w !== 0 || sa.rom.w !== 0) bad.push(`the write to $5800 reached the stock screen RAM: user ${sa.user.w}, ROM ${sa.rom.w} times (want 0 and 0: since P4.3 $4000-$7FFF is the window pair, so the write lands in the pool bank)`);   // P4.3: was 1 and 0
  if (JSON.stringify(Array.from(a)) !== JSON.stringify(Array.from(b))) bad.push('two reads in a row differ');
  if (JSON.stringify(Array.from(a)) !== JSON.stringify(Array.from(before))) bad.push('a stock-screen write by user code changed the chip picture (the watch is off: it must not)');
  if (peek(m, 0x5800, 1)[0] !== 7) bad.push('the user\'s byte is not in the CPU view of $5800 (the window)');   // P4.3: peek routes through the window
  if (typeof a.purity !== 'number') bad.push('no purity count on the picture');
  // the oracle path: a plain machine gives its stock memory unchanged
  const o = ctx.machine('plain', { images: 'leap' }), SO = (n) => ctx.sym('home', n); runUntil(o, [SO('IO_READ_KEY')], { maxInstr: 80_000_000 });
  const p = chipPicture(o), s = peek(o, 0x4000, 6912);
  if (JSON.stringify(Array.from(p)) !== JSON.stringify(Array.from(s))) bad.push('the plain machine picture is not its stock memory');
  notes.push('a user write to $5800 is not drawn (the picture is unchanged) and lands in the window bank (P4.3), not the stock screen RAM; two reads agree; the picture carries a purity count; the oracle machine reads its stock memory unchanged');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't1:p36-picture-reader');
