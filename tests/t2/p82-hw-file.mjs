// P8.2 t2:p82-hw-file (docs/parts/P8.1.md 0 H1/L7, code review M2): the file layout of HW's "*save ... screen" (rom-ext/commands/bank-f1.asm, read only; docs/parts/P8.1.md 3) is written here by a separate
// writer (hwFile below, built from that layout and not from LeapNext's source). (1) Load: a mode-2 file named "Pic.tap" (lower case and a dot in the header name) loaded from mode 4, and a mode-6 file with another
// header name loaded into the second picture from mode 2; the chip's palette, cell records and picture bytes must equal what the writer put in (the bottom two cell rows carry the run's finished message and
// are left out). (2) Save: a file LeapNext saved in mode 3 under "My.Pic" is compared byte by byte with hwFile built from the chip's own state: every byte (framing, lengths, flags, header, palette, records,
// picture, parity) must be equal except the don't-care rows (marked by the writer; a block's parity is don't-care only when the block holds one).
// The HW commands ROM itself is not run here: its *save and *load were not run on LeapNext's file (recorded in the note's As built).
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost } from '../lib/p81.mjs';
import { chipSettled } from '../../tools/machine.mjs';

const BLOCKS = [0, 3, 6, 6, 12, 12, 24], HEIGHT = [0, 192, 192, 192, 192, 384, 384], PIC = 196608;
const cellsOf = (mode) => (mode >= 3 ? 64 : 32) * (mode >= 5 ? 48 : 24);

// hwFile: { name (10 chars), mode, pal (768), recs (cells x 3), pic (blocks x 8192), skipCells, skipPic } -> { bytes, care }
function hwFile({ name, mode, pal, recs, pic, skipCells = 0, skipPic = 0 }) {
  const out = [], care = [];
  const put = (v, c = 1) => { out.push(v & 255); care.push(c); };
  const block = (flag, data, dcare) => {   // [n lo, n hi][flag, data..., XOR of flag and data]
    const n = data.length + 2; put(n, 1); put(n >> 8, 1); put(flag, 1);
    let x = flag, all = 1;
    data.forEach((v, i) => { put(v, dcare ? dcare[i] : 1); x ^= v; if (dcare && !dcare[i]) all = 0; });
    put(x, all);
  };
  const len = mode >= 3 ? 8192 : BLOCKS[mode] * 8192 + 3073;
  const nameBytes = [...Buffer.from(name.padEnd(10).slice(0, 10), 'latin1')];
  block(0, [4, ...nameBytes, len & 255, len >> 8, mode, 0, BLOCKS[mode], 0]);
  const cells = cellsOf(mode), recCare = Array.from({ length: cells * 3 }, (_, i) => (Math.floor(i / 3) < cells - skipCells ? 1 : 0));
  if (mode <= 2) block(0xFF, [mode, ...pal, ...recs], [1, ...Array(768).fill(1), ...recCare]);
  else {
    block(0xFF, [mode, ...pal]);
    for (let b = 0; b < (mode >= 5 ? 2 : 1); b++) block(0xFF, [...recs.slice(b * 4608, b * 4608 + 4608)], recCare.slice(b * 4608, b * 4608 + 4608));
  }
  const total = BLOCKS[mode] * 8192;
  for (let b = 0; b < BLOCKS[mode]; b++) block(0xFF, [...pic.slice(b * 8192, b * 8192 + 8192)], Array.from({ length: 8192 }, (_, i) => (b * 8192 + i < total - skipPic ? 1 : 0)));
  return { bytes: Uint8Array.from(out), care: Uint8Array.from(care) };
}
const rnd = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s >>> 24; }; };

export default async function run(ctx) {
  const bad = [], notes = [];
  // (1) files from the separate writer
  const cases = [
    { file: 'PIC.TAP', typed: 'Pic.tap', header: 'Pic.tap', mode: 2, from: ['MODE 4'], pict: 0, seed: 7 },
    { file: 'H6.TAP', typed: 'H6', header: 'hw-save.x', mode: 6, from: ['MODE 2', 'PICTURE 1,0'], pict: 1, seed: 11 },
  ];
  const files = {}, made = {};
  for (const c of cases) {
    const r = rnd(c.seed), cells = cellsOf(c.mode), total = BLOCKS[c.mode] * 8192;
    const pal = Array.from({ length: 768 }, r), recs = Array.from({ length: cells * 3 }, (_, i) => (i % 3 === 2 ? r() & 12 : r() & (c.mode % 2 === 1 ? 15 : 255)));
    const pic = Array.from({ length: total }, () => r());
    made[c.file] = { pal, recs, pic }; files[c.file] = hwFile({ name: c.header, mode: c.mode, pal, recs, pic }).bytes;
  }
  const d = diskHost({ files }); const k = kit(ctx, { disk: d });
  for (const c of cases) {
    const { pal, recs, pic } = made[c.file];
    k.program([...c.from, `LOAD "${c.typed}" PICTURE`]); k.run();
    if (k.err() !== 0 || k.own() !== 0) { bad.push(`${c.file}: LOAD error ${k.err()} own ${k.own()}`); continue; }
    const vv = chipSettled(k.m), mode = c.mode, keep = BLOCKS[mode] * 8192 - 16 * (BLOCKS[mode] * 8192 / HEIGHT[mode]);
    if (vv.mode !== mode) bad.push(`${c.file}: the chip is in mode ${vv.mode}, want ${mode}`);
    let pb = 0; for (let n = 0; n < 256; n++) { const col = vv.colour(n); if (col[0] !== pal[n * 3] || col[1] !== pal[n * 3 + 1] || col[2] !== pal[n * 3 + 2]) pb++; }
    let rb = 0; for (let i = 0; i < cellsOf(mode) - (mode >= 3 ? 128 : 64); i++) { const r = vv.record(i); if (r.ink !== recs[i * 3] || r.paper !== recs[i * 3 + 1] || r.flags !== recs[i * 3 + 2]) { rb++; } }
    const got = Buffer.from(vv.ram.subarray(c.pict * PIC, c.pict * PIC + keep)), want = Buffer.from(pic.slice(0, keep));
    let ib = 0; for (let i = 0; i < keep; i++) if (got[i] !== want[i]) ib++;
    if (pb || rb || ib) bad.push(`${c.file}: ${pb} palette entries, ${rb} cell records (flags bits 2-3 only: the chip keeps no others), ${ib} picture bytes differ`);
    if (c.pict === 1 && Buffer.from(vv.ram.subarray(0, keep)).equals(want)) bad.push(`${c.file}: picture 0 holds the data too`);
    notes.push(`${c.file} (mode ${mode}, header "${c.header}") loaded from another mode: palette, ${cellsOf(mode) - (mode >= 3 ? 128 : 64)} records, ${keep} picture bytes equal`);
  }
  // (2) a LeapNext file against the layout
  k.program(['MODE 3', 'PALETTE 9,100,50,20', 'INK 9', 'CIRCLE 60,60,40', 'BLOCK 100,20,140,50', 'INK 3', 'PRINT "HELLO"', 'SAVE "My.Pic" PICTURE']); k.run();
  const f = d.get('MY.PIC');
  if (k.err() !== 0 || !f) bad.push(`SAVE "My.Pic": error ${k.err()}, files ${d.names().join()}`);
  else {
    const vv = chipSettled(k.m), mode = 3, total = BLOCKS[mode] * 8192, cells = cellsOf(mode);
    const pal = []; for (let n = 0; n < 256; n++) pal.push(...vv.colour(n));
    const recs = []; for (let i = 0; i < cells; i++) { const r = vv.record(i); recs.push(r.ink, r.paper, r.flags); }
    const exp = hwFile({ name: 'My.Pic', mode, pal, recs, pic: [...vv.ram.subarray(0, total)], skipCells: 128, skipPic: 16 * (total / HEIGHT[mode]) });
    let first = -1, diff = 0;
    if (f.length !== exp.bytes.length) bad.push(`My.Pic: ${f.length} B, the layout gives ${exp.bytes.length}`);
    else { for (let i = 0; i < f.length; i++) if (exp.care[i] && f[i] !== exp.bytes[i]) { diff++; if (first < 0) first = i; } if (diff) bad.push(`My.Pic: ${diff} bytes differ from the layout, the first at ${first}`); }
    notes.push(`My.Pic (mode 3, ${f.length} B) equals the layout byte by byte (${exp.care.reduce((a, c) => a + c, 0)} bytes compared, header "My.Pic    ")`);
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p82-hw-file');
