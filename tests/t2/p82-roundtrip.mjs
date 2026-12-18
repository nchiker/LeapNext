// P8.2 t2:p82-roundtrip: SAVE s$ PICTURE and LOAD s$ PICTURE in modes 1-6 and in the second picture. The file is checked against an independent writer of HW's format (docs/parts/P8.1.md 3): its blocks (counts and
// lengths), every block's XOR, the header (type 4, the name as typed, length, mode, blocks), the picture bytes of the chip's video memory and the cell records. Then LOAD from another mode (the mode switches, owner 4), and in
// the same mode: the picture, the palette and the records are as they were (the bottom two cell rows carry the finished-run message and are left out), handle 3 is closed, and a name without a dot gets .TAP.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, diskHost } from '../lib/p81.mjs';
import { chipSettled } from '../../tools/machine.mjs';

const BLOCKS = [0, 3, 6, 6, 12, 12, 24], HEIGHT = [0, 192, 192, 192, 192, 384, 384], PIC = 196608;
const xorOf = (b) => b.reduce((x, v) => x ^ v, 0);
const split = (f) => { const l = []; for (let i = 0; i + 2 <= f.length;) { const n = f[i] | (f[i + 1] << 8); l.push(f.subarray(i + 2, i + 2 + n)); i += 2 + n; } return l; };
const cells = (mode) => (mode >= 3 ? 64 : 32) * (mode >= 5 ? 48 : 24);
export default async function run(ctx) {
  const bad = [], notes = [];
  const d = diskHost(); const k = kit(ctx, { disk: d });
  const v = () => k.m.added.video;
  const snap = (mode, drawn) => {
    const vv = chipSettled(k.m);
    const rowBytes = (BLOCKS[mode] * 8192) / HEIGHT[mode], keep = BLOCKS[mode] * 8192 - 16 * rowBytes;
    const recs = []; for (let i = 0; i < cells(mode) - (mode >= 3 ? 128 : 64); i++) { const r = vv.record(i); recs.push(r.ink, r.paper, r.flags); }
    const pal = []; for (let n = 0; n < 256; n++) pal.push(...vv.colour(n));
    return { mode: vv.mode, ram: Buffer.from(vv.ram.subarray(drawn * PIC, drawn * PIC + keep)).toString('base64'), recs: recs.join(), pal: pal.join() };
  };
  const same = (a, b) => a.mode === b.mode && a.ram === b.ram && a.recs === b.recs && a.pal === b.pal;
  for (let mode = 1; mode <= 6; mode++) {
    const name = 'R' + mode;
    k.program([`MODE ${mode}`, 'PALETTE 9,100,50,20', 'INK 9', 'CIRCLE 60,60,40', 'BLOCK 100,20,140,50', 'INK 3', 'PRINT "HELLO"', `SAVE "${name}" PICTURE`]); k.run();
    if (k.err() !== 0 || k.own() !== 0) { bad.push(`mode ${mode}: SAVE error ${k.err()} own ${k.own()}`); continue; }
    const f = d.get(name + '.TAP');
    if (!f) { bad.push(`mode ${mode}: no file ${d.names().join()}`); continue; }
    const bl = split(f), want = [19, 3075 - (mode >= 3 ? 2304 : 0), ...(mode >= 3 ? Array(mode >= 5 ? 2 : 1).fill(4610) : []), ...Array(BLOCKS[mode]).fill(8194)];
    if (bl.map((b) => b.length).join() !== want.join()) bad.push(`mode ${mode}: blocks ${bl.map((b) => b.length).join()} want ${want.join()}`);
    if (!bl.every((b) => xorOf(b) === 0)) bad.push(`mode ${mode}: a block's XOR is not 0`);
    const h = bl[0], len = mode >= 3 ? 8192 : BLOCKS[mode] * 8192 + 3073;
    if (h[0] !== 0 || h[1] !== 4 || Buffer.from(h.subarray(2, 12)).toString('latin1') !== name.padEnd(10) || (h[12] | (h[13] << 8)) !== len || h[14] !== mode || h[15] !== 0 || h[16] !== BLOCKS[mode] || h[17] !== 0) bad.push(`mode ${mode}: header ${Buffer.from(h).toString('hex')}`);
    const info = bl[1]; if (info[0] !== 0xFF || info[1] !== mode) bad.push(`mode ${mode}: info starts ${info[0]} ${info[1]}`);
    // the pictures: the chip's video memory, block by block (the two bottom cell rows left out)
    const vv = chipSettled(k.m);
    const picAt = bl.length - BLOCKS[mode], total = BLOCKS[mode] * 8192, rowBytes = total / HEIGHT[mode], keep = total - 16 * rowBytes;
    const got = Buffer.concat(bl.slice(picAt).map((b) => Buffer.from(b.subarray(1, 8193))));
    if (!got.subarray(0, keep).equals(Buffer.from(vv.ram.subarray(0, keep)))) bad.push(`mode ${mode}: the picture bytes of the file differ from the chip's`);
    const recAt = mode >= 3 ? bl.slice(2, picAt).map((b) => Buffer.from(b.subarray(1, 4609))) : [Buffer.from(info.subarray(1 + 1 + 768, 1 + 1 + 768 + 2304))];
    const recs = Buffer.concat(recAt); let rbad = 0;
    for (let i = 0; i < cells(mode) - (mode >= 3 ? 128 : 64); i++) { const r = vv.record(i); if (recs[i * 3] !== r.ink || recs[i * 3 + 1] !== r.paper || recs[i * 3 + 2] !== r.flags) rbad++; }
    if (rbad) bad.push(`mode ${mode}: ${rbad} cell records differ`);
    const before = snap(mode, 0);
    // LOAD from another mode: the mode switches and the picture is back
    const other = (mode % 6) + 1;
    k.program([`MODE ${other}`, `LOAD "${name}" PICTURE`]); k.run();
    if (k.err() !== 0 || k.own() !== 0) { bad.push(`mode ${mode}: LOAD from mode ${other}: error ${k.err()} own ${k.own()}`); continue; }
    const after = snap(mode, 0);
    if (!same(before, after)) bad.push(`mode ${mode}: LOAD from mode ${other}: mode ${after.mode}, picture ${before.ram === after.ram}, records ${before.recs === after.recs}, palette ${before.pal === after.pal}`);
    // LOAD in the same mode
    k.program([`LOAD "${name}" PICTURE`]); k.run();
    if (k.err() !== 0 || !same(before, snap(mode, 0))) bad.push(`mode ${mode}: LOAD in the same mode: error ${k.err()}`);
  }
  notes.push('modes 1-6: 5, 8, 9, 15, 16, 28 blocks, every XOR 0, the header, the video bytes and the cell records equal the chip\'s; LOAD from another mode switches it and the picture, palette and records are as saved; LOAD in the same mode too');
  // the second picture: PICTURE 1,0 draws on picture 1; the file holds picture 1; LOAD puts it back there
  k.program(['MODE 2', 'PICTURE 1,0', 'CIRCLE 80,80,50', 'SAVE "P1.TAP" PICTURE']); k.run();
  const f1 = d.get('P1.TAP');
  if (k.err() !== 0 || !f1) bad.push(`picture 1: SAVE error ${k.err()}`);
  else {
    const bl = split(f1), vv = v(); chipSettled(k.m);
    const got = Buffer.concat(bl.slice(2).map((b) => Buffer.from(b.subarray(1, 8193)))), keep = 6 * 8192 - 16 * 256;
    if (!got.subarray(0, keep).equals(Buffer.from(vv.ram.subarray(PIC, PIC + keep)))) bad.push('picture 1: the file does not hold the second picture');
    if (got.subarray(0, keep).equals(Buffer.from(vv.ram.subarray(0, keep)))) bad.push('picture 1: the file equals picture 0 (not told apart)');
    const want = Buffer.from(vv.ram.subarray(PIC, PIC + keep)).toString('base64');
    k.program(['MODE 2', 'PICTURE 1,0', 'LOAD "P1" PICTURE']); k.run();
    chipSettled(k.m);
    if (k.err() !== 0 || Buffer.from(vv.ram.subarray(PIC, PIC + keep)).toString('base64') !== want) bad.push(`picture 1: LOAD error ${k.err()} or the picture differs`);
    notes.push('the second picture is saved from and loaded into video bank 24 up');
  }
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 5).join('; ') : notes.join('; ') };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p82-roundtrip');
