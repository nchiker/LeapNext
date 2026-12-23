// P12.4 (docs/parts/P12.4.md 8): the shared kit of the p124 units: the p123 kit (a full machine, typed keys, programs as the ROM stores them) plus the second AY: its registers and a log of every write with the frame it was made in.
import { kit as kit123, peek, poke, w16, chipReg, runFrames, pressKeys } from './p123.mjs';
import { chipPort } from '../../tools/machine.mjs';

export { peek, poke, w16, chipReg, chipPort, runFrames, pressKeys };
export function kit(ctx, opts) {
  const k = kit123(ctx, opts), m = k.m, log = [];
  if (!m.added.sound2) throw new Error('p124 kit: the machine has no second AY');
  const frames = () => w16(m, k.S('FRAMES')), write = m.added.sound2.write.bind(m.added.sound2);
  m.added.sound2.write = (r, v, tick) => { log.push({ f: frames(), t: m.bus.ticks, r: r - 0x80, v }); return write(r, v, tick); };
  const ay = () => Array.from({ length: 16 }, (_, r) => chipReg(m, 0x80 + r));
  // The longest frame interrupt (T at 1x, key scan included; 8 ticks a T, HW core clock.js) of `n` injected at a key wait, one a tune tick; the first two may be the tune's own start.
  // isr.stack = the deepest machine stack (B below SP at the interrupt) of the last isrCost.
  const isr = { stack: 0 };
  const isrCost = (n) => {
    const st = m.cpu.state; let max = 0; isr.stack = 0;
    for (let i = -2; i < n; i++) {
      for (let g = 0; !st.iff1 || st.halted; g++) { m.stepInstruction(); if (g > 100000) throw new Error('interrupts stay off'); }
      const sp0 = st.sp, from = m.bus.ticks;
      if (!m.cpu.irq()) throw new Error('irq refused');
      let steps = 0; do { m.stepInstruction(); isr.stack = Math.max(isr.stack, (sp0 - st.sp) & 0xFFFF & (st.sp <= sp0 ? 0xFFFF : 0)); if (++steps > 100000) throw new Error('the interrupt did not return'); } while (st.sp < sp0);
      if (i >= 0) max = Math.max(max, (m.bus.ticks - from) / 8);
    }
    return Math.round(max);
  };
  return Object.assign(k, {
    log, ay, frames, isrCost, isr,
    period: (v) => { const a = ay(); return a[2 * v] + 256 * a[2 * v + 1]; },
    on: () => k.byte('PL_ON'),
    // voice v's (0-2) page at PL_BUF, read back as note letters: PLAY turns a string where it lies into events (docs/parts/P12.4_plan_review.md, the ruling), and a plain note's event is its number.
    // Length byte 0 = unused, unless all 255 places hold notes (the end code of a 255-note string wraps to offset 0).
    str: (v) => {
      const p = peek(m, k.S('PL_BUF') + 256 * v, 256), name = (n) => ({ 60: 'c', 62: 'd', 64: 'e', 65: 'f', 67: 'g', 69: 'a', 71: 'b' })[n] ?? `<${n}>`;
      if (p[0] === 0 && !p.slice(1).every((b) => b >= 21 && b < 120)) return '';
      const at = p.indexOf(0, 1);
      return Array.from(p.slice(1, at < 0 ? 256 : at), name).join('');
    },
  });
}
// The period of note n (60 = middle C, "c" in octave 5): 110,250 / f, as docs/parts/P12.4.md 4.1.
export const period = (n) => Math.round(110250 / (440 * 2 ** ((n - 69) / 12)));
// The notes voice v (0-2) started, from the write log: the frame and tick of the period writes, the period, and the volume writes after it as [frames later, value].
export function notes(log, v) {
  const out = []; let lo = null, cur = null;
  for (const w of log) {
    if (w.r === 2 * v) lo = w.v;
    else if (w.r === 2 * v + 1 && lo !== null) { cur = { f: w.f, t: w.t, p: lo + 256 * w.v, vols: [] }; out.push(cur); lo = null; }
    else if (w.r === 8 + v && cur) cur.vols.push([w.f - cur.f, w.v]);
  }
  return out;
}
// Note starts against the units before each (a unit is 150/T frames): within one frame.
export const onTime = (ev, units, T) => units.length <= ev.length && units.every((u, k) => Math.abs(ev[k].f - ev[0].f - (u * 150) / T) <= 1);
