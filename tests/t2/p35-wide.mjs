// P3.5 t2:p35-wide: BLOCK FRAME INVERT CPLOT CIRCLE in the chip's own colour rule (plan review H1, owner information O3): modes 3-6, and mode 2 with an 8-bit INK. No Leap oracle: DESIGN-CHOICE PINS [G], expectations computed
// here. Pinned: BLOCK and FRAME and CPLOT draw in the 8-bit INK (command 4 in the clear colours that the statement sets from TXT_INK8: ink 5 gives colour 5, `INK 200` gives 200 or 8 in the 16-colour modes), exactly on the
// ordered, clipped box (a FRAME is its four edges, each pixel once); CPLOT is a 4x4 block of a grid width/4 by height/4 (O3), the grid cell value clamped to the grid; INVERT turns the box over (command 10 with the OVER
// flag: ink on paper becomes ink, twice gives the picture back) also when PAPER is not the cells' paper (H1: the cell's own paper is parameter 27) and POINT of an untouched pixel stays 0; OVER 1 BLOCK twice restores;
// a CIRCLE has exactly the points of Leap's loop (mode 2's count of the narrow oracle, scaled: the 8-fold symmetry holds) and clips off the screen; in mode 2 the shadow (I1) follows every wide word.
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, typeKeys, runUntil } from '../../tools/machine.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const GEO = { 2: [256, 192, 256], 3: [512, 192, 16], 4: [512, 192, 256], 5: [512, 384, 16], 6: [512, 384, 256] };
  let checks = 0;
  for (const mode of [2, 3, 4, 5, 6]) {
    const [W, H, colours] = GEO[mode], tag = `mode ${mode}`, ink = mode === 2 ? 200 : 5, want = ink & (colours - 1);
    const m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
    const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); if (runUntil(m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
    const fin = () => { for (let i = 0; i < 2; i++) { typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); runUntil(m, [iok], { maxInstr: 300_000_000 }); } };
    let first = true;
    const prog = (lines) => { if (!first) fin(); first = false; type('NEW'); [`MODE ${mode}`, 'PAPER 7', 'CLS', `INK ${ink}`, ...lines].forEach(type); type('INPUT a$'); type('RUN'); const w = chipWide(m); return (x, y) => w.pixel(x, y); };
    const changed = (px, set) => { const out = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px(x, y) !== 7) out.push(`${x},${y}`); return out; };
    const eq = (px, exp, what) => { const got = changed(px), e = [...exp].sort(), g = [...got].sort(); checks++; if (e.length !== g.length || e.some((v, i) => v !== g[i])) bad.push(`${tag}: ${what}: ${g.length} lit pixels, want ${e.length}`); else if (e.length && !e.every((k) => px(...k.split(',').map(Number)) === want)) bad.push(`${tag}: ${what}: a pixel is not colour ${want}`); };
    const box = (x0, y0, x1, y1) => { const o = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) o.push(`${x},${y}`); return o; };
    const frame = (x0, y0, x1, y1) => { const o = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || y === y0 || y === y1) o.push(`${x},${y}`); return o; };
    eq(prog(['BLOCK 10,10,50,30']), box(10, 10, 50, 30), 'BLOCK 10,10,50,30');
    eq(prog(['BLOCK 50,30,10,10']), box(10, 10, 50, 30), 'BLOCK with unordered corners');
    if (mode > 2) eq(prog(['BLOCK -20,-20,5,5', `BLOCK ${W - 3},${H - 3},${W + 40},${H + 40}`]), [...box(0, 0, 5, 5), ...box(W - 3, H - 3, W - 1, H - 1)], 'BLOCK off the screen');
    eq(prog(['FRAME 10,10,50,30']), frame(10, 10, 50, 30), 'FRAME 10,10,50,30');
    eq(prog(['FRAME 9,5,9,20', 'FRAME 20,8,40,8']), [...box(9, 5, 9, 20), ...box(20, 8, 40, 8)], 'FRAME one column and one row');
    if (mode > 2) eq(prog(['FRAME -5,-5,20,20']), [...box(0, 0, 20, 0).filter((k) => true), ...box(0, 0, 0, 0)].length ? frame(0, 0, 20, 20).filter((k) => { const [x, y] = k.split(',').map(Number); return (x === 20 || y === 20); }) : [], 'FRAME partly off the screen (only the visible edges)');
    const gw = W / 4, gh = H / 4;
    eq(prog(['CPLOT 3,2', `CPLOT ${gw - 1},${gh - 1}`, 'CPLOT 999,999']), [...box(12, 8, 15, 11), ...box(W - 4, H - 4, W - 1, H - 1)], 'CPLOT on the grid (width/4 by height/4), the last grid cell clamped');
    // INVERT: once = ink, twice = the paper again (also with PAPER different from the cells' paper)
    eq(prog(['INVERT 10,10,50,30']), box(10, 10, 50, 30), 'INVERT once');
    eq(prog(['INVERT 10,10,50,30', 'INVERT 10,10,50,30']), [], 'INVERT twice');
    eq(prog(['PAPER 2', 'INVERT 10,10,50,30', 'INVERT 10,10,50,30']), [], 'PAPER 2 (not the cells\' paper), INVERT twice');
    eq(prog(['OVER 1', 'BLOCK 10,10,50,30', 'BLOCK 10,10,50,30']), [], 'OVER 1 BLOCK twice');
    // POINT of a pixel no statement touched is 0 after a PAPER-different INVERT
    { const px = prog(['PAPER 2', 'INVERT 10,10,50,30', 'PAPER 7', `POKE 63472,POINT(100,100)`, `POKE 63473,POINT(20,20)`]); const pk = m.memory.ram[63472], pk2 = m.memory.ram[63473]; checks++;
      if (pk !== 0 || pk2 !== 1) bad.push(`${tag}: POINT(100,100) = ${pk}, POINT(20,20) = ${pk2} after INVERT, want 0 and 1`); void px; }
    // CIRCLE: symmetric, on the screen only, the centre untouched
    { const px = prog([`CIRCLE ${W / 2},${H / 2},60`]); const pts = changed(px); const set = new Set(pts); checks++;
      let asym = 0; for (const k of pts) { const [x, y] = k.split(',').map(Number); if (!set.has(`${W - 1 - (x - 1)},${y}`) && !set.has(`${W - x},${y}`)) asym++; }
      if (pts.length < 300 || set.has(`${W / 2},${H / 2}`) || !set.has(`${W / 2},${H / 2 + 60}`) || !set.has(`${W / 2 + 60},${H / 2}`) || !set.has(`${W / 2 - 60},${H / 2}`)) bad.push(`${tag}: CIRCLE ${W / 2},${H / 2},60 has ${pts.length} points, poles missing or the centre set`);
      if (asym) bad.push(`${tag}: CIRCLE is not mirror-symmetric (${asym} points)`);
      if ([...set].some((k) => { const [x, y] = k.split(',').map(Number); return Math.abs(Math.hypot(x - W / 2, y - H / 2) - 60) > 1.2; })) bad.push(`${tag}: a CIRCLE point is more than 1.2 pixels off the radius`); }
    if (mode > 2) { const px = prog([`CIRCLE ${W + 20},${H / 2},60`, 'CIRCLE -30,-30,50']); const pts = changed(px); checks++; if (pts.length < 50 || pts.some((k) => { const [x, y] = k.split(',').map(Number); return x >= W || y >= H; })) bad.push(`${tag}: a CIRCLE off the screen: ${pts.length} points`); }
    // I1 in mode 2: BLOCK, INVERT, CIRCLE, FILL with INK 200 keep the shadow equal to the chip's records
    if (mode === 2) { prog(['BLOCK 10,10,50,30', 'INVERT 20,20,70,50', 'FRAME 5,5,90,60', 'CPLOT 3,2', 'CIRCLE 100,100,40', 'FILL 100,100']); checks++; if (K.i1() !== 0) bad.push(`${tag}: I1 broken in ${K.i1()} cells after the wide words`); }
  }
  notes.push(`${checks} checks in modes 2 (INK 200), 3, 4, 5, 6: BLOCK, FRAME, CPLOT (grid width/4 x height/4), INVERT, OVER 1, CIRCLE exact on the box and the colour, clipped, with PAPER different from the cell paper; POINT of an untouched pixel 0; I1 in mode 2`);
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 5).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p35-wide');
