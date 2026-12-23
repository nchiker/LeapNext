// P12.4 (docs/parts/P12.4.md 8): the shared kit of the p124 units: the p123 kit (a full machine, typed keys, programs as the ROM stores them) plus the second AY: its registers and a log of every write with the frame it was made in.
import { kit as kit123, peek, poke, w16, chipReg, runFrames, pressKeys } from './p123.mjs';
import { chipPort } from '../../tools/machine.mjs';

export { peek, poke, w16, chipReg, chipPort, runFrames, pressKeys };
export function kit(ctx, opts) {
  const k = kit123(ctx, opts), m = k.m, log = [];
  if (!m.added.sound2) throw new Error('p124 kit: the machine has no second AY');
  const frames = () => w16(m, k.S('FRAMES')), write = m.added.sound2.write.bind(m.added.sound2);
  m.added.sound2.write = (r, v, tick) => { log.push({ f: frames(), r: r - 0x80, v }); return write(r, v, tick); };
  const ay = () => Array.from({ length: 16 }, (_, r) => chipReg(m, 0x80 + r));
  return Object.assign(k, {
    log, ay, frames,
    period: (v) => { const a = ay(); return a[2 * v] + 256 * a[2 * v + 1]; },
    on: () => k.byte('PL_ON'),
    // the copied string v (0-2) at PL_BUF
    str: (v) => { const at = k.S('PL_BUF') + 256 * v, n = peek(m, at)[0]; return Buffer.from(peek(m, at + 1, n || 1).slice(0, n)).toString('latin1'); },
  });
}
// The period of note n (60 = middle C, "c" in octave 5): 110,250 / f, as docs/parts/P12.4.md 4.1.
export const period = (n) => Math.round(110250 / (440 * 2 ** ((n - 69) / 12)));
