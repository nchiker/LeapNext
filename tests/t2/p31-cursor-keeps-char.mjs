// P3.1 t2:p31-cursor-keeps-char: the editor cursor over a character: the clear (GFX_CELL_DEFAULT) redraws the cell in its default attribute and the character stays.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil, runFrames, pressKeys, selDisturb } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot(); K.progScreen();   /* P4.7a: the narrow driver runs on the program's screen (mode 2) */
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  return { S, SY, m, K, iok, type }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, K } = SETUP(ctx);
  K.call('GFX_CLS'); K.put('Z', 9, 4, 0x38);
  const before = cellOf(chipPicture(m), 9, 4);
  K.call('GFX_INVERT_ATTR', { b: 9, c: 4 });
  const inv = chipRecord(m, 9, 4); if (!(inv.flags & 8)) bad.push('the cursor cell does not flash');
  if (cellOf(chipPicture(m), 9, 4).join() !== before.join()) bad.push('INVERT changed the pattern');
  K.call('GFX_CELL_DEFAULT', { b: 9, c: 4 });
  const r = chipRecord(m, 9, 4); if ((r.ink & 7) !== 0 || (r.paper & 7) !== 7 || r.flags !== 0) bad.push(`after the cursor clear the cell reads ${JSON.stringify(r)}`);
  if (cellOf(chipPicture(m), 9, 4).join() !== before.join() || chipText(m)[9][4] !== 'Z') bad.push('the character was lost when the cursor was cleared');
  { const off = K.attrsOff(0x38); if (off) bad.push(`records ${off}`); }
  notes.push('a cursor over a character (row 9, column 4: row and column differ, so the $81 question x/y order is tested): INVERT flashes and swaps, CELL_DEFAULT restores ink 0 paper 7 and keeps the letter (the old stock attribute write erased it under the watch)');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p31-cursor-keeps-char');
