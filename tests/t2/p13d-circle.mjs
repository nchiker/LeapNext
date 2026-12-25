// P13.D stage 4 t2:p13d-circle (docs/parts/P13.D_drawing.md 6): CIRCLE is one command 14 with the ROM's argument steps (modes 1-2 the low bytes; modes 3-6 centre and radius clamped, so a negative radius draws the
// centre dot), parameter 15 by the colour rule. The dots equal Leap's midpoint loop, written here, for radius 0, 1, 383, 2047 and -5 in modes 2 and 5 and for centres off the screen; OVER twice restores.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker } from '../lib/p127.mjs';
import { portTrace, chipWide } from '../../tools/machine.mjs';

// Leap's loop (ext_v2_shapes_module.asm): d = 1 - r, the four poles, then x up, d < 0: d += 2x + 1, else y down, d += 2(x - y) + 1; stop when y < x; eight points (four when x = y)
function dots(cx, cy, r, W, H) {
  const out = new Set(), dot = (x, y) => { if (cx + x >= 0 && cy + y >= 0 && cx + x < W && cy + y < H) out.add(`${cx + x},${cy + y}`); };
  if (r === 0) { dot(0, 0); return out; }
  dot(0, r); dot(0, -r); dot(r, 0); dot(-r, 0);
  for (let x = 1, y = r, d = 1 - r; ; x++) {
    if (d < 0) d += 2 * x + 1; else { y--; d += 2 * (x - y) + 1; }
    if (y < x) break;
    dot(x, y); dot(-x, y); dot(x, -y); dot(-x, -y);
    if (x !== y) { dot(y, x); dot(-y, x); dot(y, -x); dot(-y, -x); }
  }
  return out;
}
// -> [the commands 14 seen, each as cx,cy,r,p15 ('stale' when 15 was not written for it)]
function commands(ev) {
  let idx = 0, fresh = false; const p = new Array(32).fill(0), out = [], s = (i) => ((p[i] | (p[i + 1] << 8)) << 16) >> 16;
  for (const e of ev) {
    if (!e.w) continue;
    if (e.sel === 0x50) idx = e.v;
    else if (e.sel === 0x51) { if (idx === 15) fresh = true; p[idx & 31] = e.v; idx = (idx + 1) & 255; }
    else if (e.sel === 0x52) { if (e.v === 14) out.push([s(0), s(2), s(4), fresh ? p[15] : 'stale'].join()); fresh = false; }
  }
  return out;
}

export default async function run(ctx) {
  const { bad, is, result } = checker();
  const go = (mode, lines) => {
    const k = kit(ctx), t = portTrace(k.m), r = k.run([`MODE ${mode}`, 'PAPER 7 : CLS', 'INK 2', ...lines, 'INK 7']); t.stop();
    const w = chipWide(k.m), { width, height } = w.shape, lit = new Set(); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (w.pixel(x, y) !== 7) lit.add(`${x},${y}`);
    k.done(); return { ran: [r.ce, r.ve], lit, sent: commands(t.ev), W: width, H: height };
  };
  // [mode, arguments, the centre and radius the chip is to get]
  const CASES = [[2, '100, 90, 0', [100, 90, 0]], [2, '100, 90, 1', [100, 90, 1]], [2, '100, 90, 383', [100, 90, 127]], [2, '100, 90, 2047', [100, 90, 255]], [2, '100, 90, -5', [100, 90, 251]], [2, '356, -1, 30', [100, 191, 30]],
    [5, '200, 190, 0', [200, 190, 0]], [5, '200, 190, 1', [200, 190, 1]], [5, '200, 190, 383', [200, 190, 383]], [5, '200, 190, 2047', [200, 190, 2047]], [5, '200, 190, -5', [200, 190, 0]], [5, '-30, -30, 50', [-30, -30, 50]],
    [5, '-30000, 30000, 30000', [-2048, 2431, 2047]], [5, '600, 100, 120', [600, 100, 120]]];
  for (const [mode, args, [cx, cy, r]] of CASES) {
    const a = go(mode, [`CIRCLE ${args}`]), tag = `mode ${mode} CIRCLE ${args}`, want = dots(cx, cy, r, a.W, a.H);
    is(`${tag}: run`, a.ran, [0, 0]);
    is(`${tag}: command 14`, a.sent, [[cx, cy, r, mode < 3 ? 2 : 0].join()]);
    is(`${tag}: dots missing and extra`, [[...want].filter((d) => !a.lit.has(d)).length, [...a.lit].filter((d) => !want.has(d)).length], [0, 0]);
  }
  for (const mode of [2, 5]) {
    const a = go(mode, ['OVER 1', 'CIRCLE 100, 100, 40', 'CIRCLE 100, 100, 40', 'CIRCLE 60, 60, 1', 'CIRCLE 60, 60, 1', 'OVER 0']);
    is(`mode ${mode}: OVER 1, each circle twice`, [a.ran, a.lit.size], [[0, 0], 0]);
  }
  return result(`${CASES.length} circles in modes 2 and 5 (radius 0, 1, 383, 2047, -5; centres off the screen; clamps): one command 14 each with the ROM's argument steps and parameter 15, dots equal to Leap's loop; OVER twice restores`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p13d-circle');
