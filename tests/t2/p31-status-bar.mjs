// P3.1 t2:p31-status-bar: GFX_STATUS_BAR: row 23 text by chipText and its attributes by the records; a message of 31 characters keeps its letters in the swatch cells.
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
  const msg = (s) => { poke(m, K.STR, [...Buffer.from(s, 'latin1'), 0]); K.call('GFX_STATUS_BAR', { h: K.STR >> 8, l: K.STR & 255 }); };
  msg('HELLO'); let t = chipText(m)[23];
  if (t !== 'HELLO') bad.push(`row 23 reads "${t}"`);
  const long = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ01234'; msg(long); t = chipText(m)[23];
  if (t !== long) bad.push(`a 31-character message reads "${t}"`);
  const r = [29, 30, 31].map((c) => chipRecord(m, 23, c).paper & 7); if (r.join() !== '2,4,1') bad.push(`swatch papers ${r}`);
  { const off = K.attrsOff((i) => (i < 736 ? 0x38 : [0x10, 0x20, 0x08][i - 736 - 29] ?? 0x07)); if (off) bad.push(`records ${off}`); }   // the bar $07, the swatches red, green, blue, the rows above untouched
  msg('SHORT'); if (chipText(m)[23] !== 'SHORT') bad.push('a shorter message leaves old letters');
  notes.push('GFX_STATUS_BAR: a short and a 31-character message read back on row 23 (the letters keep the swatch cells), bar $07 and swatches red, green, blue, all 768 records as expected');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p31-status-bar');
