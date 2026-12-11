// P3.4 t2:p34-modes: PLOT, LINE, POINT, PIXEL() and ATTR() in every mode and with 8-bit colours. Modes 3-6 have no Leap oracle and the 8-bit colours of PLAN 3.2 none either, so these are DESIGN-CHOICE PINS [G]
// (expectations computed here from the mode's geometry, not recorded from the build): coordinates count from the top; a value outside goes to the nearest edge (x 0-255 or 0-511, y 0-191 or 0-383, plan review M3);
// when TXT_X is set (INK or PAPER above 7 in mode 1-2, and every pixel of modes 3-6) the chip's own point rule draws in TXT_INK8 with no recolour (plan review H1): `INK 200: PLOT` is colour 200 (the low 4 bits, 8, in
// the 16-colour modes 1, 3, 5), INVERSE draws in PAPER, OVER twice restores the paper, and in mode 2 the shadow cell takes the ink bits (I1); ATTR bounds are TXT_ROWS x TXT_COLS; POINT/PIXEL clamp. The checks read the
// chip's picture (chipWide) and bytes the program POKEs into the spare run $F7F0.. (PIXEL, POINT and ATTR results), one program per mode.
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, peek, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

const GEO = { 1: [256, 192, 32, 24, 16], 2: [256, 192, 32, 24, 256], 3: [512, 192, 64, 24, 16], 4: [512, 192, 64, 24, 256], 5: [512, 384, 64, 48, 16], 6: [512, 384, 64, 48, 256] };
const POKE0 = 63472;

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n), m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
  const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); if (runUntil(m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
  const fin = () => { for (let i = 0; i < 2; i++) { typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); runUntil(m, [iok], { maxInstr: 300_000_000 }); } };
  // the editor stores a typed line as the next program line (no line numbers in Leap V2); NEW and RUN are commands
  const program = (lines) => { type('NEW'); lines.forEach((l) => type(l)); type('INPUT a$'); type('RUN'); };
  const out = (n) => Array.from(peek(m, POKE0, n));
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const [W, H, cols, rows, colours] = GEO[n], mask = colours - 1, wideInk = 200 & mask, tag = `mode ${n}`;
    // ---- plain colour 5: corners, clamps, the fractional value, a line ----
    program([`MODE ${n}`, 'INK 5', 'PLOT 7,9', 'PLOT 9999,9999', 'PLOT -5,-5', 'PLOT 20.9,30.9', 'LINE 100,50 TO 140,50']);
    let w = chipWide(m);
    for (const [x, y, why] of [[7, 9, 'PLOT 7,9'], [W - 1, H - 1, 'PLOT 9999,9999 (nearest edge)'], [0, 0, 'PLOT -5,-5 (nearest edge)'], [20, 30, 'PLOT 20.9,30.9 (fractions cut off)'], [100, 50, 'LINE start'], [140, 50, 'LINE end'], [120, 50, 'LINE middle']])
      if (w.pixel(x, y) !== 5) bad.push(`${tag}: ${why}: pixel (${x},${y}) is ${w.pixel(x, y)}, want 5`);
    if (w.pixel(8, 9) === 5 || w.pixel(7, 10) === 5) bad.push(`${tag}: PLOT 7,9 lit a neighbour`);
    fin();
    // ---- the long line: both ends clamped separately, W points (dmaj + 1) ----
    program([`MODE ${n}`, 'INK 5', 'LINE 0,0 TO 9999,9999']);
    w = chipWide(m); let cnt = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (w.pixel(x, y) === 5) cnt++;
    if (cnt !== W) bad.push(`${tag}: LINE 0,0 TO 9999,9999 drew ${cnt} pixels, want ${W} (to (${W - 1},${H - 1}))`);
    if (w.pixel(0, 0) !== 5 || w.pixel(W - 1, H - 1) !== 5) bad.push(`${tag}: the long line misses a corner`);
    fin();
    // ---- reads: PIXEL, POINT, the clamps, ATTR and its bounds ----
    program([`MODE ${n}`, 'INK 5', 'PLOT 40,40', `POKE ${POKE0},PIXEL(40,40)`, `POKE ${POKE0 + 1},POINT(40,40)`, `POKE ${POKE0 + 2},PIXEL(41,40)`, `POKE ${POKE0 + 3},POINT(41,40)`,
      `POKE ${POKE0 + 4},ATTR(5,5)`, `POKE ${POKE0 + 5},ATTR(${rows - 1},${cols - 1})`, `POKE ${POKE0 + 6},ATTR(${rows},0)`, `POKE ${POKE0 + 7},ATTR(0,${cols})`,
      `POKE ${POKE0 + 8},ATTR(-1,0)`, `POKE ${POKE0 + 9},PIXEL(-9,-9)`, 'PLOT 9999,9999', `POKE ${POKE0 + 10},PIXEL(9999,9999)`, `POKE ${POKE0 + 11},POINT(9999,9999)`]);
    const r = out(12);
    // PLOT 9999,9999 sets (W-1,H-1); every cell was cleared by MODE n in ink 0 on paper 7 -> attribute $38 (the 16-colour modes too); PIXEL of a paper pixel is the paper colour 7; the plotted cell (5,5) has INK 5 on PAPER 7 = $3D (the record ink; the narrow path recolours, the chip rule keeps the paper)
    const want = [5, 1, 7, 0, 0x3D, 0x38, 0, 0, 0, 7, 5, 1];
    for (let i = 0; i < 12; i++) if (r[i] !== want[i]) bad.push(`${tag}: read ${i} is ${r[i]}, want ${want[i]} (all: ${r.join(',')})`);
    fin();
    // ---- 8-bit colours: the chip's own rule ----
    program([`MODE ${n}`, 'INK 200', 'PLOT 50,50', 'LINE 60,60 TO 90,60', 'INVERSE 1', 'PAPER 100', 'PLOT 70,70', 'INVERSE 0', 'PAPER 7', 'OVER 1', 'PLOT 80,80', 'PLOT 80,80', 'OVER 0', 'PLOT 90,90', 'PLOT 90,90',
      `POKE ${POKE0},PIXEL(50,50)`, `POKE ${POKE0 + 1},PIXEL(75,60)`, `POKE ${POKE0 + 2},PIXEL(80,80)`]);
    w = chipWide(m); const o = out(3);
    if (w.pixel(50, 50) !== wideInk) bad.push(`${tag}: INK 200: PLOT 50,50 is colour ${w.pixel(50, 50)}, want ${wideInk}`);
    if (w.pixel(60, 60) !== wideInk || w.pixel(90, 60) !== wideInk || w.pixel(75, 60) !== wideInk) bad.push(`${tag}: INK 200 LINE is not colour ${wideInk}`);
    if (o[0] !== wideInk || o[1] !== wideInk) bad.push(`${tag}: PIXEL reads ${o[0]},${o[1]}, want ${wideInk}`);
    // INVERSE with INK 200, PAPER 100: the pair swapped, the pixel is PAPER's colour (100 & mask)
    if (w.pixel(70, 70) !== (100 & mask)) bad.push(`${tag}: INVERSE 1 plot is colour ${w.pixel(70, 70)}, want ${100 & mask} (the swapped pair)`);
    // OVER twice restores: the pixel is the cell's paper again (the clear colour 7)
    if (w.pixel(80, 80) !== 7 || o[2] !== 7) bad.push(`${tag}: OVER 1 plotted twice leaves colour ${w.pixel(80, 80)} (PIXEL ${o[2]}), want the paper 7`);
    if (w.pixel(90, 90) !== wideInk) bad.push(`${tag}: a plain plot twice (OVER 0) is colour ${w.pixel(90, 90)}, want ${wideInk}`);
    fin();
    if (n === 1) notes.push('per mode 1-6: colour 5 plots at the edges (nearest-edge clamp, fractions cut), the 9999 line draws W points, PIXEL/POINT/ATTR values and bounds (24 or 48 rows, 32 or 64 columns), INK 200 / INVERSE / OVER in the chip\'s own rule');
  }
  // ---- mode 2 with an 8-bit ink: the shadow (I1) and the 3-bit path again afterwards ----
  program(['MODE 2', 'INK 201', 'PAPER 100', 'PLOT 40,40', 'LINE 100,100 TO 120,100', `POKE ${POKE0},ATTR(5,5)`, `POKE ${POKE0 + 1},ATTR(12,14)`, 'PAPER 7', 'INK 3', 'PLOT 41,40', `POKE ${POKE0 + 2},ATTR(5,5)`, `POKE ${POKE0 + 3},PIXEL(40,40)`]);
  const w = chipWide(m), o = out(4), sh = peek(m, S('ATTR_ADDR'), 768);
  if (w.pixel(110, 100) !== 201) bad.push(`mode 2 INK 201: the line is colour ${w.pixel(110, 100)}, want 201`);
  if (sh[12 * 32 + 14] !== 0x39) bad.push(`mode 2 shadow: the line cell (12,14) is $${sh[12 * 32 + 14].toString(16)}, want $39 (ink bits from 201, paper 7: I1)`);
  if (o[1] !== 0x39) bad.push(`mode 2: ATTR(12,14) after an INK 201 line is $${o[1].toString(16)}, want $39`);
  if (o[0] !== 0x39) bad.push(`mode 2: ATTR(5,5) after an INK 201 plot is $${o[0].toString(16)}, want $39`);
  if (o[2] !== 0x3B) bad.push(`mode 2: ATTR(5,5) after INK 3 PLOT 41,40 is $${o[2].toString(16)}, want $3B (the narrow path recolours the cell to the print attribute)`);
  fin();
  notes.push('mode 2 with INK 201: the plot and the line are colour 201, the shadow cells take the ink bits ($39, I1), ATTR reads them, and a later INK 3 plot in the cell recolours it ($3B)');
  // ---- review M1: an 8-bit INK with OVER 1 (modes 1-2): a set pixel turned off leaves the record's old ink, so the shadow must be re-read from the chip (I1) ----
  program(['CLS', 'INK 3', 'PLOT 10,10', 'INK 200', 'OVER 1', 'PLOT 10,10', `POKE ${POKE0},ATTR(1,1)`]);
  if (K.i1() !== 0) bad.push(`M1: INK 3 PLOT, then INK 200 OVER 1 PLOT on the same pixel leaves ${K.i1()} cell(s) with shadow != chip record (I1)`);
  if ((out(1)[0] & 7) !== 3) bad.push(`M1: ATTR(1,1) ink is ${out(1)[0] & 7}, want 3 (the record keeps the old ink when the pixel goes off)`);
  fin();
  program(['CLS', 'INK 3', 'LINE 0,10 TO 30,10', 'INK 200', 'OVER 1', 'LINE 0,10 TO 30,10']);
  if (K.i1() !== 0) bad.push(`M1: an INK 200 OVER 1 LINE over an INK 3 LINE leaves ${K.i1()} cell(s) with shadow != chip record (I1)`);
  fin();
  program(['CLS', 'INK 3', 'LINE 0,10 TO 30,10', 'INK 200', 'OVER 1', 'PLOT 0,10', 'OVER 0', 'INK 0', 'PLOT 0,12']);
  { const w2 = chipWide(m); let off = 0; for (let x = 1; x <= 7; x++) if (w2.pixel(x, 10) !== 0) off++;
    if (off) bad.push(`M1: after the OVER step, INK 0 PLOT 0,12 left ${off} of row 10 pixels 1-7 not recoloured to 0 (PX_SYNC skipped the recolour)`); }
  fin();
  notes.push('M1: INK 3 then INK 200 OVER 1 (PLOT and LINE): shadow = chip record (I1), ATTR keeps ink 3, and a later INK 0 plot recolours the cell');
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p34-modes');
