// P3.5 t2:p35-copy: COPY x0,y0,x1,y1 TO tx,ty (chip command 5) in modes 2, 3 and 5. COPY has no Leap oracle (PLAN 3.2: HW's copy), so the expectation is computed here [G design choice]: the source box is ordered and each
// corner moved to the nearest edge; every source pixel colour lands at (tx + i, ty + j) from the ORIGINAL picture (overlap-safe), whatever falls outside the screen is dropped. Cases: an unaligned box, a whole-cell
// (multiple of 8) box, an overlapping copy, a destination partly off the right/bottom and partly off the left/top, unordered corners, a source corner off the screen. Modes 1-2: I1 holds after each (the shadow cells follow the
// chip's records, also after the whole-cell copy that moves records). Compile: a 7th value is the source picture (night fix H, t2:fix-copypic), an 8th is ce 64; a string first argument is the file COPY (P8.1), a missing TO is ce 24, a wrong count ce 28.
import { pathToFileURL } from 'node:url';
import { textKit, chipWide, peek, typeKeys, runUntil } from '../../tools/machine.mjs';
import { ctxEnv, runCase } from '../lib/t3.mjs';
import { standalone } from '../lib/standalone.mjs';

export default async function run(ctx) {
  const bad = [], notes = [];
  const SY = ctx.syms('build-exrom', 'build-home'), S = (n) => SY.get(n);
  const cases = [['unaligned', [20, 20, 90, 90, 150, 100]], ['whole cells', [0, 0, 63, 63, 128, 64]], ['overlap', [20, 20, 90, 90, 40, 30]], ['off right-bottom', [0, 0, 50, 50, 230, 170]], ['off left-top', [0, 0, 50, 50, -20, -10]],
    ['unordered corners', [90, 90, 20, 20, 150, 100]], ['source off screen', [-10, -10, 50, 50, 100, 100]], ['one pixel', [30, 30, 30, 30, 200, 20]]];
  let n = 0;
  for (const mode of [2, 3, 5]) {
    for (const [name, v] of cases) {
      const m = ctx.machine('full', { images: 'build' }), K = textKit(m, S); K.boot();
      const iok = S('IO_READ_KEY'), type = (s) => { typeKeys(m, SY, [...Buffer.from(s, 'latin1'), 13], { maxInstr: 300_000_000 }); if (runUntil(m, [iok], { maxInstr: 300_000_000 }).status !== 'HIT') throw new Error(`no key wait after ${s}`); };
      const pre = [`MODE ${mode}`, 'INK 0', 'PAPER 7', 'CLS', 'CIRCLE 60,60,40', 'LINE 0,0 TO 100,100', 'INK 2', 'BLOCK 10,60,40,70'];
      const fin = () => { for (let i = 0; i < 2; i++) { typeKeys(m, SY, [13], { maxInstr: 300_000_000 }); runUntil(m, [iok], { maxInstr: 300_000_000 }); } };
      type('NEW'); pre.forEach(type); type('INPUT a$'); type('RUN');
      const w0 = chipWide(m), { width, height } = w0.shape, before = new Uint8Array(width * height); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) before[y * width + x] = w0.pixel(x, y);
      // P13.D (owner Q4: the attribute copy is gone, the records are checked): the records before, modes 1-2
      const records = (w) => { const r = []; if (mode < 3) for (let row = 0; row < height / 8; row++) for (let c = 0; c < width / 8; c++) { const q = w.cell(row, c); r.push(`${q.ink},${q.paper},${q.flags}`); } return r; };
      const rec0 = records(w0);
      fin(); type('NEW'); [...pre, `COPY ${v[0]},${v[1]},${v[2]},${v[3]} TO ${v[4]},${v[5]}`].forEach(type); type('INPUT a$'); type('RUN');
      const w1 = chipWide(m), exp = Uint8Array.from(before);
      const cl = (a, hi) => Math.min(Math.max(a, 0), hi), ax = [cl(Math.min(v[0], v[2]), width - 1), cl(Math.max(v[0], v[2]), width - 1)], ay = [cl(Math.min(v[1], v[3]), height - 1), cl(Math.max(v[1], v[3]), height - 1)];
      for (let j = 0; j <= ay[1] - ay[0]; j++) for (let i = 0; i <= ax[1] - ax[0]; i++) { const dx = v[4] + i, dy = v[5] + j; if (dx >= 0 && dy >= 0 && dx < width && dy < height) exp[dy * width + dx] = before[(ay[0] + j) * width + ax[0] + i]; }
      let off = 0; for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (w1.pixel(x, y) !== exp[y * width + x]) off++;
      n++;
      if (off) bad.push(`mode ${mode} ${name}: ${off} pixels differ from the model`);
      // a whole-cell copy (source corner, size and destination all multiples of 8) moves the records with the dots; any other leaves them
      const want = rec0.slice(), whole = [ax[0], ay[0], ax[1] - ax[0] + 1, ay[1] - ay[0] + 1, v[4], v[5]].every((a) => (a & 7) === 0), cols = width / 8, rows = height / 8;
      if (mode < 3 && whole) for (let j = 0; j < (ay[1] - ay[0] + 1) / 8; j++) for (let i = 0; i < (ax[1] - ax[0] + 1) / 8; i++) { const c = v[4] / 8 + i, r = v[5] / 8 + j; if (c >= 0 && r >= 0 && c < cols && r < rows) want[r * cols + c] = rec0[(ay[0] / 8 + j) * cols + ax[0] / 8 + i]; }
      const moved = records(w1).filter((q, i) => q !== want[i]).length;
      if (moved) bad.push(`mode ${mode} ${name}: ${moved} cell records differ from the model`);
    }
  }
  notes.push(`${n} copies (8 cases in modes 2, 3 and 5: unaligned, whole-cell, overlapping, clipped at both ends, unordered and off-screen corners, one pixel) equal the model pixel for pixel; the cell records in mode 2 too`);
  const env = ctxEnv(ctx);
  for (const [lines, ce, why] of [[['COPY 1,2,3,4 TO 5,6,7,8'], 64, 'an eighth value'], [['COPY 1,2,3,4 5,6'], 24, 'no TO'], [['COPY 1,2,3 TO 5,6'], 28, 'three values before TO'], [['COPY 1,2,3,4 TO 5'], 28, 'one destination value']]) {
    const got = runCase(env, { id: 'cp', set: 'p35', lines, keys: [], maxi: 60_000_000, packages: [], post_lost: false, tags: [] }, 'compile').t3c.ce;
    if (got !== ce) bad.push(`${why}: compile error ${got}, want ${ce}`);
  }
  notes.push('compile: a 7th value is the picture (t2:fix-copypic), an 8th gives 64, no TO 24, a wrong count 28');
  return { pass: bad.length === 0, detail: bad.length ? `${bad.length} problem(s): ` + bad.slice(0, 4).join('; ') : notes.join('; ') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p35-copy');
