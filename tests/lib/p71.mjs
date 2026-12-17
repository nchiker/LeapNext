// P7.1 (docs/parts/P7.1.md 7): the shared kit of the p71 units: a full machine, typed programs, frame-by-frame samples of the chip, and the two ROM mutants (bank 5 patched).
import { textKit, typeKeys, runUntil, runFrames, peek, chipReg, chipText, watchOuts } from '../../tools/machine.mjs';

export const PIC = 196608;   // bytes of picture memory per picture
export function kit(ctx, { patch = null } = {}) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  let opts = { images: 'build' };
  if (patch) { const img = ctx.images('build'), banks = Uint8Array.from(img.banks); patch(banks); opts = { home: img.home, ex: img.ex, banks }; }
  const m = ctx.machine('full', opts), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY');
  const wait = () => { if (runUntil(m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error('no key wait'); };
  const key = (codes) => typeKeys(m, SY, codes, { maxInstr: 300_000_000 });
  const type = (s) => { key([...Buffer.from(s, 'latin1'), 13]); wait(); };
  const v = m.added.video;
  return {
    m, K, S, SY, v, type, key, wait,
    program: (lines) => { type('NEW'); lines.forEach(type); },
    run: () => { key([...Buffer.from('RUN', 'latin1'), 13]); wait(); runFrames(m, 2); },   // 2 frames: the simulator applies a latch lazily
    go: () => key([...Buffer.from('RUN', 'latin1'), 13]),             // started, not waited for
    enter: () => { key([13]); wait(); runFrames(m, 2); },
    reg: (r) => chipReg(m, r),
    cell: (name, n = 1) => peek(m, S(name), n),
    text: () => chipText(m),
    px: (p, x, y) => v.ram[p * PIC + y * (v.mode >= 3 ? 512 : 256) + x],   // 256-colour modes
    frames: (n, sample) => { const out = []; for (let i = 0; i < n; i++) { runFrames(m, 1); out.push(sample()); } return out; },
  };
}
// The blocks (8 pixels apart, numbered from 1) drawn in picture p: any pixel of column k*8 that is not the paper colour 7.
export const blocks = (k, p, max = 12) => { const out = []; for (let i = 1; i <= max; i++) { for (let y = 0; y < 192; y++) if (k.px(p, i * 8, y) !== 7) { out.push(i); break; } } return out; };

// The $46 writes of a run: the raster line at which each was made.
export function shownWrites(k) {
  const lines = []; let sel = 0;
  watchOuts(k.m, (port, value) => { if ((port & 255) === 0x27) sel = value; else if ((port & 255) === 0x2F && sel === 0x46) lines.push(k.reg(0x66) | (k.reg(0x67) << 8)); });
  return lines;
}
// Mutants. The wait for line 40 removed: in bank 5 the only `cp 40 / jr c` is that loop.
function find(banks, pat) { const hits = []; const lo = 5 * 8192, hi = lo + 8192; for (let i = lo; i < hi - pat.length; i++) if (pat.every((b, j) => b === null || banks[i + j] === b)) hits.push(i); if (hits.length !== 1) throw new Error(`mutant pattern found ${hits.length} times`); return hits[0]; }
export const noLineWait = (banks) => { const at = find(banks, [0xFE, 40, 0x38, null]); banks[at + 2] = 0; banks[at + 3] = 0; };
// CAMERA's guard removed: the `$64 := v OR 4` write before the four offset writes (in e,a / or 4 / ld d,a is only in .camera).
export const noCameraGuard = (banks) => { const at = find(banks, [0x5F, 0xF6, 4, 0x57, 0x3E, 0x64, 0xD3, 0x27, 0x7A, 0xD3, 0x2F]); banks[at + 9] = 0; banks[at + 10] = 0; };
// P7.2 mutants. "go" never taken off before a record is written (.gooff's $64 write removed).
export const noGoOff = (banks) => { const at = find(banks, [0x57, 0xE6, 5, 0x4F, 0x3E, 0x64, 0xD3, 0x27, 0x79, 0xD3, 0x2F]); banks[at + 9] = 0; banks[at + 10] = 0; };
// MOVE and HIDE drop the sprite layer's bit (.keepgo's and 5 -> and 4).
export const hideLayer = (banks) => { const at = find(banks, [0x7A, 0xE6, 5, 0xF6, 2]); banks[at + 2] = 4; };
// P7.2: the shapes in video memory; the palette-independent screen pixel of mode-2 picture point (x, y), sprites painted.
export const SHAPES = 48 * 8192;
export const shape = (k, s) => k.v.ram.slice(SHAPES + s * 256, SHAPES + (s + 1) * 256);
// MOT_WIDE never set: ld a,1 / ld (MOT_WIDE),a in .draw.
export const noMotWide = (banks) => { const at = find(banks, [0x3E, 1, 0x32, 0xD1, 0xEB]); banks.fill(0, at + 2, at + 5); };
