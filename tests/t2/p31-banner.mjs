// P3.1 t2:p31-banner: the banner drawn through the status entry: row 23 text by chipText, bar and swatch attributes by the records and the shadow.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil, runFrames, pressKeys, selDisturb } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  return { S, SY, m, K, iok, type }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { m, S } = SETUP(ctx);
  const t = chipText(m);
  if (t[23] !== '2068 LEAP V2.1.2') bad.push(`row 23 reads "${t[23]}"`);
  if (t.slice(0, 23).some((r) => r.trim() !== '')) bad.push('rows 0-22 are not blank at the first key wait');
  const want = [...Array(29).fill([7, 0]), [0, 2], [0, 4], [0, 1]];
  want.forEach(([ink, paper], c) => { const r = chipRecord(m, 23, c); if ((r.ink & 7) !== ink && c < 29) bad.push(`row 23 col ${c}: ink ${r.ink}`); if (c >= 29 && (r.paper & 7) !== paper) bad.push(`swatch col ${c}: paper ${r.paper}, want ${paper}`); });
  const img = chipPicture(m); const sh = peek(m, S('ATTR_ADDR') + 23 * 32, 32);
  if (Array.from(sh.slice(0, 29)).some((b) => b !== 7) || sh[29] !== 0x10 || sh[30] !== 0x20 || sh[31] !== 0x08) bad.push('the stock attribute shadow of row 23 is not 07 x 29, 10 20 08');
  notes.push('after boot row 23 reads "2068 LEAP V2.1.2" in the bar colours ($07) with the three swatches ($10 $20 $08) in records and stock shadow; rows 0-22 blank');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p31-banner');
