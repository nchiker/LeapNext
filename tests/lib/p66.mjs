// P6.6 (step 11a, warm start): the shared Reset helpers of its units (docs/parts/P6.6.md 6). Reset is the machine's own (CPU and devices; added RAM and stock RAM are kept), so the stock RAM is filled with noise first:
// only the source blocks in added RAM may bring anything back.
import { runUntil, pressKeys, ticks, peek } from '../../tools/machine.mjs';
import { lcg } from './p61.mjs';

export const TICKS_PER_FRAME = 469504;       // as tests/t5/core.mjs [HW core/clock.js:11]
export const N_KEY = [[7, 3]];               // port $7FFE bit 3

export function noiseStock(m, seed = 66) { const rnd = lcg(seed); for (let a = 0x4000; a < 0x10000; a++) m.memory.ram[a] = rnd(256); }

// Reset and boot to the first key wait; returns the ticks it took. n: N held from the Reset and released at frame n after it (true: frame N_RELEASE). The boot waits for N to come up (code review M1), so the key wait is not
// a point at which the harness can release it.
export const N_RELEASE = 150;
export function reset(m, S, { n = false, seed = 66, noise = true } = {}) {
  if (noise) noiseStock(m, seed);
  m.reset();
  if (n) pressKeys(m, N_KEY, true);
  const t0 = ticks(m);
  if (n) {
    const up = t0 + (n === true ? N_RELEASE : n) * TICKS_PER_FRAME;
    while (ticks(m) < up) m.stepInstruction();
    pressKeys(m, N_KEY, false);
  }
  if (runUntil(m, [S('IO_READ_KEY')], { maxInstr: 80_000_000 }).status !== 'HIT') throw new Error('Reset did not reach the key wait');
  return ticks(m) - t0;
}

export const cells = (m, S) => { const b = (name) => peek(m, S(name))[0]; return { nblk: b('SRC_NBLK'), lines: b('SRC_LINES') | (peek(m, S('SRC_LINES') + 1)[0] << 8), free: b('MGR_FREE_CNT'), floor: b('MGR_FLOOR') }; };

// the banks of an added-RAM copy that carry a good signature
export function signed(copy) {
  const out = [];
  for (let b = 0; b * 8192 < copy.length; b++) if (copy[b * 8192 + 6] === 0x4C && copy[b * 8192 + 7] === (b ^ 0xA5)) out.push(b);
  return out;
}
// write one source block into an added-RAM copy (a planted or damaged chain)
export function plant(copy, bank, { next = 0xFF, prev = 0xFF, records = [], lines = records.length, used = null } = {}) {
  const o = bank * 8192, body = Buffer.concat(records), u = used ?? body.length;
  copy.set([next, prev, lines & 255, lines >> 8, u & 255, u >> 8, 0x4C, bank ^ 0xA5], o);
  copy.set(body, o + 8);
}
