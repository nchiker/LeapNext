// P13.D (docs/parts/P13.D_drawing.md): the shared kit of the p13d FILL units: a stored program on the full machine (the p127 kit), watches on bank 5's B5_FILL and B5_FILL.done, the chip's picture and cell records.
import { kit, runFrames, bankSym, patchBank } from './p127.mjs';
import { watchFetches, doorCounts, chipWide, ticks } from '../../tools/machine.mjs';

export { kit, runFrames, bankSym, patchBank, ticks };
// P4.4: HOME chunk 1 has code at bank 5's addresses, so a watch counts only while bank 5 is shown.
export const watch5 = (m, addrs, fn) => watchFetches(m, addrs, () => { if (doorCounts(m).command === 5) fn(); });
// the drawn picture: every pixel's colour and every cell record
export function grab(m) {
  const w = chipWide(m), { cols, rows, width, height, colours } = w.shape, v = m.added.video, px = new Uint8Array(width * height), recs = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) px[y * width + x] = w.pixel(x, y);
  for (let c = 0; c < cols * rows; c++) { const r = v.record(c); recs.push({ ink: r.ink, paper: r.paper, flags: r.flags & 12 }); }
  return { px, recs, cols, rows, width, height, colours, mode: w.mode };
}
export const cellOf = (g, i) => ((i / g.width | 0) >> 3) * g.cols + ((i % g.width) >> 3);
// run a program (its last line is added by the kit) and grab the picture at the FILL's entry and at its exit
export function runFill(ctx, lines, { patch, onStart } = {}) {
  const k = kit(ctx, { patch }), B5 = bankSym, out = { k };
  watch5(k.m, [B5(ctx, 5, 'B5_FILL')], () => { out.pre = grab(k.m); onStart?.(k, out); });
  watch5(k.m, [B5(ctx, 5, 'B5_FILL.done')], () => { out.post = grab(k.m); out.doneAt = ticks(k.m); });
  const r = k.run(lines); out.ve = r.ve;
  if (!out.pre || !out.post) throw new Error(`FILL was not reached and left: ${lines.join(' / ')} (error ${r.ve})`);
  return out;
}
