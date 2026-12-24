// P13.D stage 1 t2:p13d-fill (docs/parts/P13.D_drawing.md 3): FILL by the chip's command 12 against a plain flood model on the picture as it was at FILL's entry (pixel colours and cell records), compared with the picture at its exit.
// Rule A (modes 1-2: set or not set, the set-ness of the seed; with the colour rule a touched cell is recoloured); rule off (modes 1-2 with INK above 7 or after a window: only wholly painted cells take the colours); rule B
// (modes 3-6: the seed's colour number); open windows are walls; seeds off the screen; a region in the last cell row; INVERSE, BRIGHT. Modes 1-2: the attribute copy equals the records afterwards. Mutant: no resync.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { textKit } from '../../tools/machine.mjs';
import { runFill, cellOf, patchBank, bankSym } from '../lib/p13d.mjs';

const WALL = ['LINE 0,0 TO 255,0', 'LINE 255,0 TO 255,190', 'LINE 255,190 TO 0,190', 'LINE 0,190 TO 0,0'];
const CIRCLES = ['CIRCLE 120,90,60', 'CIRCLE 120,90,40', 'CIRCLE 120,90,20'];
const COMB = ['FOR x = 4 TO 250 STEP 4', 'LINE x,0 TO x,170', 'NEXT x'];
// ink, paper, bright: the colours FILL paints in (after INVERSE); wide: modes 1-2 without the colour rule; win: [col, row, cols, rows]
const CASES = [
  ['mode 1 outline', 1, WALL, [100, 100], {}],
  ['mode 2 empty screen', 2, [], [5, 5], {}],
  ['mode 2 one dot, the seed on it', 2, ['PLOT 100,100'], [100, 100], {}],
  ['mode 1 circles, between the rings', 1, CIRCLES, [120, 40], {}],
  ['mode 2 circles, outside', 2, CIRCLES, [5, 5], {}],
  ['mode 2 the seed on a line (set dots, other attribute)', 2, ['INK 2', ...CIRCLES, 'INK 5'], [180, 90], {}],
  ['mode 2 comb', 2, COMB, [2, 100], {}],
  ['mode 2 seed off the screen (low bytes, y held at 191)', 2, CIRCLES, [300, 250], {}],
  ['mode 2 the last cell row', 2, ['LINE 0,179 TO 255,179'], [100, 188], {}],
  ['mode 2 INVERSE', 2, ['CIRCLE 120,90,30', 'INVERSE 1'], [120, 90], { ink: 7, paper: 5 }],
  ['mode 2 BRIGHT', 2, ['CIRCLE 120,90,30', 'BRIGHT 1'], [120, 90], { bright: true }],
  ['mode 2 rule off, INK 200', 2, ['CIRCLE 120,90,45', 'INK 200'], [120, 90], { ink: 200, wide: true }],
  ['mode 2 an open window is a wall', 2, ['WINDOW 1, 8, 0, 4, 24'], [8, 100], { wide: true, win: [8, 0, 4, 24] }],
  ['mode 3 the ground among colours', 3, ['INK 2', 'BLOCK 100,100,200,150', 'INK 3', 'CIRCLE 150,120,90', 'INK 5'], [5, 5], {}],
  ['mode 3 one colour inside another', 3, ['INK 2', 'BLOCK 100,100,200,150', 'INK 3', 'CIRCLE 150,120,20', 'INK 5'], [105, 105], {}],
  ['mode 4 circles', 4, ['CIRCLE 300,100,90', 'CIRCLE 300,100,40', 'INK 5'], [300, 30], {}],
  ['mode 5 seed off the screen (nearest edge)', 5, ['CIRCLE 300,200,100', 'INK 5'], [600, -3], {}],
  ['mode 6 empty screen', 6, [], [300, 300], {}],
  ['mode 6 INVERSE', 6, ['CIRCLE 300,200,60', 'INVERSE 1'], [300, 200], { ink: 7, paper: 5 }],
];

function model(g, mode, [sx, sy], { ink = 5, paper = 7, bright = false, wide = false, win = null }) {
  const W = g.width, H = g.height, mask = g.colours - 1;
  const x = mode < 3 ? sx & 255 : Math.min(Math.max(sx, 0), W - 1), y = mode < 3 ? Math.min(sy & 255, 191) : Math.min(Math.max(sy, 0), H - 1);
  const shade = (c, br) => (br && c < 8 ? c | 8 : c) & mask, inkPx = shade(ink, bright), paperPx = shade(paper, bright);
  const paperOf = g.recs.map((r) => shade(r.paper, (r.flags & 4) !== 0));
  const covered = (i) => { if (!win) return false; const c = cellOf(g, i), col = c % g.cols, row = c / g.cols | 0; return col >= win[0] && col < win[0] + win[2] && row >= win[1] && row < win[1] + win[3]; };
  const byColour = mode >= 3, rule = mode < 3 && !wide, seed = y * W + x, set = (i) => g.px[i] !== paperOf[cellOf(g, i)];
  const may = byColour ? (i) => g.px[i] === g.px[seed] : (i) => set(i) === set(seed);
  const region = new Set(), st = [seed];
  while (st.length) {
    const i = st.pop(); if (region.has(i) || covered(i) || !may(i)) continue; region.add(i);
    const cx = i % W, cy = i / W | 0;
    if (cx > 0) st.push(i - 1); if (cx < W - 1) st.push(i + 1); if (cy > 0) st.push(i - W); if (cy < H - 1) st.push(i + W);
  }
  const px = Uint8Array.from(g.px), recs = g.recs.map((r) => ({ ...r })), count = new Map(), rec = { ink: inkPx, paper: paperPx, flags: bright ? 4 : 0 };   // the chip stores the BRIGHT-shaded numbers, as commands 7 and 8 do
  for (const i of region) count.set(cellOf(g, i), (count.get(cellOf(g, i)) ?? 0) + 1);
  for (const [c, n] of count) {
    const col = c % g.cols, row = c / g.cols | 0;
    for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) {
      const i = (row * 8 + dy) * W + col * 8 + dx;
      if (rule) px[i] = region.has(i) || set(i) ? inkPx : paperPx; else if (region.has(i)) px[i] = inkPx;
    }
    if (rule || n === 64) recs[c] = { ...rec };
  }
  return { px, recs, region: region.size, cells: count.size };
}

export default async function run(ctx) {
  const bad = [], notes = [];
  let total = 0, cells = 0;
  const fill = (lines, mode, seed, opts = {}) => runFill(ctx, [`MODE ${mode}`, 'INK 0', 'PAPER 7', 'CLS', 'INK 5', ...lines, `FILL ${seed[0]},${seed[1] < 0 ? `0 - ${-seed[1]}` : seed[1]}`], opts);
  for (const [tag, mode, lines, seed, opts] of CASES) {
    const r = fill(lines, mode, seed), m = model(r.pre, mode, seed, opts);
    let dp = 0, dr = 0; for (let i = 0; i < m.px.length; i++) if (m.px[i] !== r.post.px[i]) dp++;
    for (let c = 0; c < m.recs.length; c++) { const a = m.recs[c], b = r.post.recs[c]; if (a.ink !== b.ink || a.paper !== b.paper || a.flags !== b.flags) dr++; }
    if (r.ve !== 0 || dp || dr) bad.push(`${tag}: error ${r.ve}, ${dp} pixels and ${dr} records differ from the model (region ${m.region})`);
    if (!m.region) bad.push(`${tag}: the model's region is empty (the case tests nothing)`);
    if (mode < 3) { const i1 = textKit(r.k.m, r.k.S).i1(); if (i1) bad.push(`${tag}: the attribute copy differs from the records in ${i1} cells`); }
    total += m.region; cells += m.cells;
    ctx.release?.(r.k.m);
  }
  notes.push(`${CASES.length} fills equal the model in every pixel and cell record (${total} region pixels, ${cells} cells); modes 1-2: the copy equals the records`);
  // mutant: without the resync (the jump to B5_SYNCBOX made a ret) the copy is stale
  {
    const to = bankSym(ctx, 5, 'B5_SYNCBOX');
    const r = fill([], 2, [5, 5], { patch: patchBank(5, 'B5_FILL.done', 48, [0xC3, to & 255, to >> 8], [0xC9]) });
    if (!textKit(r.k.m, r.k.S).i1()) bad.push('the mutant without the resync passes');
  }
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 5).join('; ') : notes.join('; ') + '; the mutant without the resync is seen' };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p13d-fill');
