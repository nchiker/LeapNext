// P7.1 (docs/parts/P7.1.md 7): the shared kit of the p71 units: a full machine, typed programs, frame-by-frame samples of the chip, and the two ROM mutants (bank 5 patched).
import { textKit, typeKeys, runUntil, runFrames, peek, chipReg, chipText, watchOuts } from '../../tools/machine.mjs';

export const PIC = 196608;   // bytes of picture memory per picture
export function kit(ctx, { patch = null } = {}) {
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  let opts = { images: 'build' };
  if (patch) { const img = ctx.images('build'), banks = Uint8Array.from(img.banks), home = Uint8Array.from(img.home); patch(banks, home); opts = { home, ex: img.ex, banks }; }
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
// Take the next typed key delay T later (the CPU is parked in the key wait): only the raster phase of what follows moves. A helper here, not in the unit: units may not touch .bus (lint).
export const later = (k, delay) => { if (delay) k.m.bus.ticks += delay * k.m.bus.clockDiv; };
export const blocks = (k, p, max = 12) => { const out = []; for (let i = 1; i <= max; i++) { for (let y = 0; y < 192; y++) if (k.px(p, i * 8, y) !== 7) { out.push(i); break; } } return out; };

// The $46 writes of a run: the raster line at which each was made.
export function shownWrites(k) {
  const lines = []; let sel = 0;
  watchOuts(k.m, (port, value) => { if ((port & 255) === 0x27) sel = value; else if ((port & 255) === 0x2F && sel === 0x46) lines.push(k.reg(0x66) | (k.reg(0x67) << 8)); });
  return lines;
}
// P7.1 (faster FLIP wait): every $46 write and the $47 write that follows it (FLIP's .draw), in frames and lines of the chip. A $46 write is latched at line 39 of its
// frame when made before that line, else of the next frame. {line, frames: frames from the write to the $47, back: the line of the $47, early: the $47 came before the latch}.
// onShown(write) is called at each $46 write (the BREAK test sets VM_HALTED there). A PICTURE writes $47 first, so only FLIP programs are read.
const LINE = 1792, FRAME = 262 * LINE;   // vendor/hw-core core/scld2.js:89
export function flipLog(k, onShown = null) {
  const out = []; let sel = 0, w = null;
  const tick = () => k.m.bus.ticks - k.m.bus.frameStart;
  watchOuts(k.m, (port, value) => {
    if ((port & 255) === 0x27) sel = value;
    else if ((port & 255) === 0x2F && sel === 0x46) { w = { frame: k.reg(0x65), t: tick(), value }; onShown?.({ line: Math.floor(w.t / LINE) % 262, value }); }
    else if ((port & 255) === 0x2F && sel === 0x47 && w) {
      const frames = (k.reg(0x65) - w.frame) & 255, t = tick(), latch = (w.t < 39 * LINE ? 0 : FRAME) + 39 * LINE;
      out.push({ line: Math.floor(w.t / LINE) % 262, frames, back: Math.floor(t / LINE) % 262, early: frames * FRAME + t < latch, value: w.value, drawn: value }); w = null;
    }
  });
  return out;
}
export const band = (line) => (line < 39 ? '0-38' : line === 39 ? '39' : line < 256 ? '40-255' : '256-261');
export const bands = (log) => log.reduce((h, x) => { h[band(x.line)] = (h[band(x.line)] ?? 0) + 1; return h; }, {});
// A FLIP loop whose pass length sweeps over more than a frame, so the $46 write lands in every band; each pass draws block b (1-12) and runs `verb` (b is in it) right after the FLIP.
export const sweep = (verb = '', n = 300, base = 30) => ['FLIP', `FOR i = 0 TO ${n - 1}`, 'b = i - INT(i / 12) * 12 + 1', 'CLS', 'BLOCK b * 8, 0, b * 8 + 3, 3',
  'FOR q = 0 TO i - INT(i / 7) * 7 : NEXT q', `FOR j = 1 TO ${base} + i / 2 : NEXT j`, verb ? `FLIP : ${verb}` : 'FLIP', 'NEXT i', 'INPUT a$'];
// Samples every frame until the loop's n flips are logged (at most 6,000 frames).
export function untilFlips(k, log, n, sample) { const out = []; for (let i = 0; i < 6000 && log.length < n; i++) { runFrames(k.m, 1); out.push(sample()); } return out; }
// Runs a sweep and samples every frame until the loop ends: a frame showing block b must have the motion value of the pass before (value(k) = b - 1, or 12 when b is 1; 0 on the first).
export function playSweep(k, verb, value, speed = 1, base = 30, delay = 0) {
  k.program(sweep(verb, 300, base));
  if (speed !== 1) k.m.setSpeed(speed);
  const log = flipLog(k);
  later(k, delay);   // start phase (docs/parts/P9.1_stop_ruling.md): the RUN key is taken `delay` T later; only the raster phase of the sweep moves
  k.go();
  const seen = untilFlips(k, log, 300, () => [k.v.mode === 2 ? blocks(k, k.v.shown) : [], value(k)]).filter(([b]) => b.length === 1);
  const wrong = seen.filter(([[b], x]) => (b === 1 ? x !== 12 && x !== 0 : x !== b - 1)).map(([[b], x]) => `picture ${b} with ${x}`);
  return { flips: log.length, pictures: new Set(seen.map(([b]) => b[0])).size, wrong, log };
}
// Start phases (T of delay before RUN): 36 steps of 4 T, 0-140 T, two periods of the clusters measured for p71-flip-rate (docs/parts/P9.1_stop_ruling.md).
export const PHASES = Array.from({ length: 36 }, (_, i) => i * 4);
// Pass lengths (the base of sweep()'s FOR j loop). FLIP's wait locks every pass to the raster again, so a start phase moves a $46 write by the wait's own poll step only, and 36 phases are nearly one sample; where the writes land
// follows from the length of the pass, which any change in the VM's loop code moves (night fix C: FOR_POP + 78 T; docs/parts/NIGHT_FIXES_code_review.md). Another base is a new set of lines.
export const BASES = Array.from({ length: 40 }, (_, i) => 21 + i);
const BANDS = ['0-38', '39', '40-255', '256-261'];
// The phase scan of the sweep units. run(patch, delay, base) is a playSweep; base is the unit's own pass length. The real ROM must be right at phase 0 (flips, 12 pictures, nothing wrong); a band that run misses is looked for at the other pass lengths, then at the other phases (the real ROM must be right at each,
// first hit wins); each mutant must be caught (a frame wrong) at some start, and where that is not the first one the real ROM is run at that start as a control. No assertion about the real ROM is weakened.
export function sweepScan(run, mutants, base = 30) {
  const STARTS = [[0, base], ...BASES.filter((b) => b !== base).map((b) => [0, b]), ...PHASES.slice(1).map((d) => [d, base])];
  const at = ([d, b]) => `phase ${d} T${b === base ? '' : `, base ${b}`}`, all = `any of the ${BASES.length} pass lengths or ${PHASES.length} start phases`;
  const bad = [], notes = [], good = (r) => r.flips >= 290 && r.pictures === 12 && !r.wrong.length;
  const s = run(null, 0, base), h = bands(s.log);
  if (!good(s)) bad.push(`sweep: ${s.flips} flips, ${s.pictures} pictures, ${s.wrong.slice(0, 2).join(', ')}`);
  for (const b of BANDS) {
    if (h[b]) continue;
    let found = null;
    for (const st of STARTS.slice(1)) {
      const r = run(null, ...st);
      if (!good(r)) { bad.push(`sweep at ${at(st)}: ${r.flips} flips, ${r.pictures} pictures, ${r.wrong.slice(0, 2).join(', ')}`); found = -1; break; }
      if (bands(r.log)[b]) { found = st; break; }
    }
    if (found === null) bad.push(`no write in band ${b} at ${all}`);
    else if (found !== -1) notes.push(`band ${b} reached at ${at(found)}`);
  }
  for (const [name, patch] of mutants) {
    let caught = null;
    for (const st of STARTS) { const r = run(patch, ...st); if (r.wrong.length) { caught = { st, n: r.wrong.length }; break; } }
    if (!caught) { bad.push(`the mutant ${name} is not caught at ${all}`); continue; }
    if (caught.st !== STARTS[0] && !good(run(null, ...caught.st))) bad.push(`the real ROM is wrong at ${at(caught.st)} (the mutant ${name} was caught there)`);
    notes.push(`${name}: ${caught.n} frames wrong at ${at(caught.st)}`);
  }
  return { bad, notes, s };
}
// Mutants of the fast test (cp 39 / jr c, the only one in bank 5): always fast; no test of $67; 40 for 39.
const fastAt = (banks) => find(banks, [0x20, null, 0xFE, 39, 0x38, null]);
export const fastAlways = (banks) => { banks[fastAt(banks) + 4] = 0x18; };
export const noHighCheck = (banks) => { const at = fastAt(banks); banks[at] = 0; banks[at + 1] = 0; };
export const fastAt40 = (banks) => { banks[fastAt(banks) + 3] = 40; };
// Mutants. The wait for line 40 removed: in bank 5 the only `cp 40 / jr c` is that loop.
function find(banks, pat) { const hits = []; const lo = 5 * 8192, hi = lo + 8192; for (let i = lo; i < hi - pat.length; i++) if (pat.every((b, j) => b === null || banks[i + j] === b)) hits.push(i); if (hits.length !== 1) throw new Error(`mutant pattern found ${hits.length} times`); return hits[0]; }
export const noLineWait = (banks) => { const at = find(banks, [0xFE, 40, 0x38, null]); banks[at + 2] = 0; banks[at + 3] = 0; };
// CAMERA's guard removed: the `$64 := v OR 4` write before the four offset writes (in e,a / or 4 / ld d,a is only in .camera).
export const noCameraGuard = (banks) => { const at = find(banks, [0x5F, 0xF6, 4, 0x57, 0x3E, 0x64, 0xD3, 0x27, 0x7A, 0xD3, 0x2F]); banks[at + 9] = 0; banks[at + 10] = 0; };
// P7.2 mutants. "go" never taken off before a record is written (.gooff's $64 write removed).
export const noGoOff = (banks) => { const at = find(banks, [0x57, 0xE6, 5, 0x4F, 0x3E, 0x64, 0xD3, 0x27, 0x79, 0xD3, 0x2F]); banks[at + 9] = 0; banks[at + 10] = 0; };
// .gooff's guard removed (it does not start in lines 36-38): a jr over all 13 bytes of it, so the timing is as before the guard (the call .ln left in would move .gooff out of line 39).
export const noGoGuard = (banks) => { const at = find(banks, [0xCD, null, null, 0x20, null, 0xFE, 39, 0x30, null, 0xFE, 36, 0x30, null]); banks[at] = 0x18; banks[at + 1] = 11; };
// MOVE and HIDE drop the sprite layer's bit (.keepgo's and 5 -> and 4).
export const hideLayer = (banks) => { const at = find(banks, [0x7A, 0xE6, 5, 0xF6, 2]); banks[at + 2] = 4; };
// P7.2: the shapes in video memory; the palette-independent screen pixel of mode-2 picture point (x, y), sprites painted.
export const SHAPES = 48 * 8192;
export const shape = (k, s) => k.v.ram.slice(SHAPES + s * 256, SHAPES + (s + 1) * 256);
// MOT_WIDE never set: ld a,1 / ld (MOT_WIDE),a in .draw.
export const noMotWide = (banks) => { const at = find(banks, [0x3E, 1, 0x32, 0xD1, 0xEB]); banks.fill(0, at + 2, at + 5); };
