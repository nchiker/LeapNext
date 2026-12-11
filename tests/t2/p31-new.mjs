// P3.1 t2:p31-new: after NEW the chip is initialised again and the next CLS clears stock memory.
import { pathToFileURL } from 'node:url';
import { textKit, chipText, chipPicture, chipState, chipRecord, chipPort, peek, poke, ticks, typeKeys, runUntil, runFrames, pressKeys, selDisturb } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const SETUP = (ctx) => { const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 200_000_000 }); if (runUntil(m, [iok], { maxInstr: 200_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  return { S, SY, m, K, iok, type }; };
const cellOf = (img, row, col) => Array.from({ length: 8 }, (_, k) => { const y = row * 8 + k; return img[((y & 0xC0) << 5) | ((y & 7) << 8) | ((y & 0x38) << 2) | col]; });

export default async function run(ctx) {
  const bad = [], notes = [];
  const { S, m, type } = SETUP(ctx);
  type(':PLOT 3,3'); type('NEW');
  const s = chipState(m); if (s.mode !== 2 || s.regset !== 1 || s.link !== 1) bad.push(`after NEW: mode ${s.mode}, regset ${s.regset}, link ${s.link}`);
  type(':CLS'); if (peek(m, 0x4000, 0x1800).some((b) => b)) bad.push('the CLS after NEW left stock bitmap bytes');
  if (peek(m, S('TXT_GFX'), 1)[0] !== 0) bad.push('TXT_GFX is not 0 after the CLS');
  type('PRINT 5'); if (chipText(m).slice(0, 23).every((r) => r.trim() === '')) bad.push('no text after NEW');
  notes.push('after NEW the chip is in mode 2 / set 1 / link 1, the next CLS clears the stock bitmap and TXT_GFX, and text still prints');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p31-new');
