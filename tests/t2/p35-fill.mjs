// P3.5 t2:p35-fill: FILL on the chip's picture, in every mode, against a JS model of Leap's 4-connected fill (tools: the flood of v2_fill_check.py) on the picture the program drew before the FILL (the fixture is drawn by
// the program itself, then the same program is run again with the FILL line). The model works on the pattern bits (set = not the cell's paper, what question $81 gives): T = the seed pixel's bit, the region = the 4-connected
// pixels with the same bit; T = 0 sets them, T = 1 leaves the bits (only the attribute changes). Checked: the final bits equal the model's, every touched cell takes the print attribute, an untouched cell keeps its record,
// the scratch (slot 2 and slot 3 registers $12, $13, and the hold $45) is back to normal after every exit, I1 holds in modes 1-2. Cases: one pixel, a full empty screen, the screen with a 1-pixel outline, circles (nested,
// T = 0 and T = 1), a comb of 62 walls (many seeds) filled normally and again with the seed limit lowered to 3 through F5_CAP (the overflow and D7 sweep paths), a seed outside the screen (low-byte rule in modes 1-2, nearest
// edge in 3-6), modes 1-6 (the band switch of the 512x384 modes), 512K (the 128K case moved to 512K: P4.3 halts below 64 banks) and 1,792K machines, and BREAK in the middle of a fill (a partial result that is a subset of the region, slots and hold restored).
import { pathToFileURL } from 'node:url';
import { LINK_NORMAL, textKit, chipWide, chipState, peek, typeKeys, runUntil, slotState, watchFetches, doorCounts } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';
// P13.D (FILL by the chip's command 12; docs/parts/P13.D_drawing.md 3, review change 3, owner Q4 yes): removed with their subject, the seed limit (F5_CAP at $F5B6), the hooks on F5_POP and F5_SWEEP.nr and the BREAK
// inside the overflow sweep (the ROM keeps no seed stack and makes no sweep; the chip spreads). The BREAK case now sets VM_HALTED at a status poll. Modes 3-6 now spread over the seed's colour number (owner's rule B).

// P4.4: HOME chunk 1 has code at bank 5's addresses, so a watch counts only while bank 5 is shown.
const watch5 = (m, addrs, fn) => watchFetches(m, addrs, () => { if (doorCounts(m).command === 5) fn(); });

export default async function run(ctx) {
  const bad = [], notes = [];
  const img = (n) => ctx.machine('full', { images: 'build', ...(n ? { memory: n } : {}) });
  const sl0 = (m) => slotState(m).slots;
  const kit = (m) => {
    const SY = ctx.syms('build-exrom', 'build-home'), S = (x) => SY.get(x), K = textKit(m, S); K.boot();
    const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 600_000_000 }); if (runUntil(m, [iok], { maxInstr: 900_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    const program = (lines) => { type('NEW'); lines.forEach((l) => type(l)); type('INPUT a$'); type('RUN'); };
    return { m, S, SY, K, type, program, iok };
  };
  // the pattern bits and cell records of the whole picture
  const grab = (m) => { const w = chipWide(m), { cols, rows, width, height } = w.shape, bits = new Uint8Array(width * height), recs = [];
    const colour = new Uint8Array(width * height); if (w.mode >= 3) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) colour[y * width + x] = w.pixel(x, y);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const cl = w.cell(r, c); recs.push(`${cl.ink},${cl.paper},${cl.flags}`); for (let k = 0; k < 8; k++) for (let x = 0; x < 8; x++) bits[(r * 8 + k) * width + c * 8 + x] = (cl.bytes[k] >> (7 - x)) & 1; }
    return { bits, colour, recs, width, height, cols, rows, mode: w.mode }; };
  const flood = (g, sx, sy) => { const { bits, width, height } = g, out = Uint8Array.from(bits), seen = new Uint8Array(width * height), T = bits[sy * width + sx], by = g.mode >= 3 ? g.colour : bits, S = by[sy * width + sx], st = [[sx, sy]], region = [];
    while (st.length) { const [x, y] = st.pop(); if (x < 0 || y < 0 || x >= width || y >= height) continue; const i = y * width + x; if (seen[i] || by[i] !== S) continue; seen[i] = 1; region.push(i); st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    if (T === 0) for (const i of region) out[i] = 1;
    return { out, region, T, seen }; };
  const fixtures = {
    onepix: ['PLOT 100,100'],
    empty: [],
    outline: ['LINE 0,0 TO 255,0', 'LINE 255,0 TO 255,190', 'LINE 255,190 TO 0,190', 'LINE 0,190 TO 0,0'],
    circles: ['CIRCLE 120,90,60', 'CIRCLE 120,90,40', 'CIRCLE 120,90,20'],
    comb: ['FOR x = 4 TO 250 STEP 4', 'LINE x,0 TO x,170', 'NEXT x'],
    ccomb: ['FOR x = 4 TO 250 STEP 4', 'LINE x,0 TO x,191', 'NEXT x'],   // closed gaps: a sweep that seeds the neighbours of WALLS (visited from W only) would fill the next gap

    dots: ['FOR y = 0 TO 60 STEP 2', 'FOR x = 0 TO 254 STEP 2', 'PLOT x,y', 'NEXT x', 'NEXT y'],
  };
  const sets = [  // [mode, memory, fixture, seed x, seed y]
    [1, null, 'onepix', 100, 100], [1, null, 'onepix', 101, 100], [2, null, 'empty', 5, 5], [1, null, 'outline', 100, 100], [2, null, 'outline', 300, 250],
    [1, null, 'circles', 120, 90], [2, null, 'circles', 120, 40], [1, null, 'circles', 5, 5], [2, null, 'comb', 2, 100], [2, null, 'ccomb', 2, 100], [2, null, 'ccomb', 6, 100], [2, null, 'comb', 2, 100], [1, null, 'comb', 253, 100], [2, null, 'dots', 1, 1], [1, null, 'dots', 2, 2],
    [3, null, 'empty', 100, 100], [4, null, 'circles', 120, 90], [3, null, 'comb', 2, 100], [5, null, 'circles', 120, 90], [6, null, 'empty', 300, 300], [5, 'plus-1792k', 'circles', 120, 90],
  ];
  const wideFix = { circles: ['CIRCLE 300,200,100', 'CIRCLE 300,200,60', 'CIRCLE 300,200,20'], comb: ['FOR x = 8 TO 500 STEP 8', 'LINE x,0 TO x,150', 'NEXT x'], empty: [], onepix: ['PLOT 100,100'], outline: [], dots: [] };
  let n = 0, touchedAll = 0, setAll = 0;
  const slots = (m) => slotState(m).slots, attrOf = (c) => { const [ink, paper, flags] = c.split(',').map(Number); return { ink, paper, flags }; };
  for (const [mode, mem, fx, sx, sy] of sets) {
    const lines = mode >= 3 ? wideFix[fx] : fixtures[fx], tag = `mode ${mode} ${fx} seed ${sx},${sy}${mem ? ' ' + mem : ''}`;
    const pre = ['MODE ' + mode, 'INK 0', 'PAPER 7', 'CLS', ...lines];
    const fill = ['INK 5', `FILL ${sx},${sy}`];
    const A = kit(img(mem)); A.program(pre); const g0 = grab(A.m);
    const B = kit(img(mem)); B.program([...pre, ...fill]); const g1 = grab(B.m);
    n++;
    // the seed as the statement takes it: modes 1-2 the low byte (x) and the low byte clamped to 191 (y); modes 3-6 the nearest edge
    const W = g0.width, H = g0.height;
    let x = mode < 3 ? sx & 255 : Math.min(Math.max(sx, 0), W - 1), y = mode < 3 ? Math.min(sy & 255, 191) : Math.min(Math.max(sy, 0), H - 1);
    const mod = flood(g0, x, y);
    let diff = 0; for (let i = 0; i < g1.bits.length; i++) if (g1.bits[i] !== mod.out[i]) diff++;
    if (diff) bad.push(`${tag}: ${diff} pixel bits differ from the model (region ${mod.region.length}, T ${mod.T})`);
    // cells: every cell holding a region pixel takes the print attribute (ink 5 on paper 7 in modes 1-2: record ink 5); a cell with none keeps its record
    const touched = new Set(mod.region.map((i) => { const px = i % W, py = (i / W) | 0; return (py >> 3) * g0.cols + (px >> 3); }));
    let wrongAttr = 0, wrongKeep = 0;
    const wB = chipWide(B.m);
    if (mode >= 3 && mod.T === 0) { const want = 5 & (mode % 2 ? 15 : 255); let off = 0; for (const i of mod.region) if (wB.pixel(i % W, (i / W) | 0) !== want) off++; if (off) bad.push(`${tag}: ${off} painted pixels are not colour ${want} (the chip rule: INK 5, no recolour of the cell)`); }
    for (let c = 0; c < g0.recs.length; c++) {
      if (mode >= 3) { if (g1.recs[c] !== g0.recs[c] && !touched.has(c)) wrongKeep++; continue; }
      if (touched.has(c)) { const r = attrOf(g1.recs[c]); if ((mode < 3 ? r.ink & 7 : r.ink) !== (mode < 3 ? 5 : (5 & (mode % 2 ? 15 : 255)))) wrongAttr++; }
      else if (g1.recs[c] !== g0.recs[c]) wrongKeep++;
    }
    if (wrongAttr) bad.push(`${tag}: ${wrongAttr} touched cells did not take INK 5`);
    if (wrongKeep) bad.push(`${tag}: ${wrongKeep} untouched cells changed their record`);
    touchedAll += touched.size; setAll += mod.region.length;
    // the scratch is gone: slots 2 and 3 are the stock RAM again, the hold is off, I1 in modes 1-2
    const sl = slots(B.m), st = chipState(B.m);
    if (sl.join() !== sl0(A.m).join()) bad.push(`${tag}: slots after the fill ${sl.join(',')} (were ${sl0(A.m).join(',')})`);
    if (st.link !== LINK_NORMAL) bad.push(`${tag}: $45 is ${st.link} after the fill`);
    if (mode < 3 && B.K.i1() !== 0) bad.push(`${tag}: I1 broken: ${B.K.i1()} cells`);
  }
  notes.push(`${n} fills (modes 1-6; 512K (the 128K case moved to 512K: P4.3 halts below 64 banks) and 1,792K machines; one pixel, empty screens, an outline, nested circles, a comb and a dotted screen, seeds outside the screen) equal the model's bits, touched cells take the print attribute (${touchedAll} cells, ${setAll} region pixels), the others keep their record, slots 2-3 and $45 restored, I1`);
  // ---- BREAK in the middle of a fill: a partial result, a subset of the region, everything restored ----
  for (const mode of [2, 5]) {
    const lines = mode < 3 ? ['CIRCLE 120,90,70', 'CIRCLE 120,90,50'] : ['CIRCLE 300,150,120'], seed = mode < 3 ? [120, 90] : [300, 150];
    const pre = ['MODE ' + mode, 'INK 0', 'PAPER 7', 'CLS', ...lines];
    const A = kit(img(null)); A.program(pre); const g0 = grab(A.m), full = flood(g0, ...seed);
    const B = kit(img(null)); B.type('NEW'); [...pre, 'INK 5', `FILL ${seed[0]},${seed[1]}`].forEach((l) => B.type(l)); B.type('INPUT a$');
    // hook: at the status poll nine tenths through the fill (the chip spreads first and paints last), BREAK (VM_HALTED = 1, as the ISR does)
    const BUSY = ctx.syms('file:out/build/banks/5/bank.sym').get('B5_FILL.busy'); let hits = 0, fired = false, total = 0;
    const C = kit(img(null)); C.type('NEW'); [...pre, 'INK 5', `FILL ${seed[0]},${seed[1]}`].forEach((l) => C.type(l)); C.type('INPUT a$');
    watch5(C.m, [BUSY], () => { total++; }); typeKeys(C.m, C.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 900_000_000 }); runUntil(C.m, [C.iok], { maxInstr: 900_000_000 });
    watch5(B.m, [BUSY], () => { if (++hits === Math.floor(total * 9 / 10) && !fired) { fired = true; B.m.memory.ram[B.S('VM_HALTED')] = 1; } });
    typeKeys(B.m, B.SY, [...Buffer.from('RUN', 'latin1'), 13], { maxInstr: 900_000_000 }); runUntil(B.m, [B.iok], { maxInstr: 900_000_000 });
    const g1 = grab(B.m); let outside = 0, inside = 0; for (let i = 0; i < g1.bits.length; i++) { if (g1.bits[i] !== g0.bits[i]) { if (full.seen[i]) inside++; else outside++; } }
    const sl = slots(B.m), st = chipState(B.m);
    if (!fired) bad.push(`BREAK mode ${mode}: the fill made only ${hits} polls`);
    if (outside) bad.push(`BREAK mode ${mode}: ${outside} pixels outside the region changed`);
    if (inside === 0 || inside >= full.region.length) bad.push(`BREAK mode ${mode}: ${inside} of ${full.region.length} region pixels set (want a partial fill)`);
    if (sl.join() !== sl0(A.m).join() || st.link !== LINK_NORMAL) bad.push(`BREAK mode ${mode}: slots ${sl.join(',')} (were ${sl0(A.m).join(',')}) $45 ${st.link}`);
    notes.push(`BREAK nine tenths through the fill in mode ${mode}: ${inside} of ${full.region.length} region pixels set, none outside, slots and $45 restored`);
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p35-fill');
