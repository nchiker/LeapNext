// P13.D stage 3 t2:p13d-boxes (docs/parts/P13.D_drawing.md 5): BLOCK, FRAME, INVERT and CPLOT are one command 4 each. Parameter 15 by the design table (rule on: modes 1-2 with INK and PAPER 0-7, also on the
// second picture and with a window open; off: 8-bit colours, modes 3-6, after LOAD ... PICTURE); FRAME sends the uncut box, so a side off the screen draws no false edge; 1 x n and n x 1 frames; a BLOCK after an
// unaligned COPY gives the touched cells the print colours whole. Mutant: the colour rule's bit dropped from the box words.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, checker, patchBank, diskHost } from '../lib/p127.mjs';
import { portTrace, chipWide } from '../../tools/machine.mjs';

// -> the parameter 15 written for each command 4 whose box (parameters 0-7) is `box`; 'stale' if 15 was not written for it
function values(ev, box) {
  let idx = 0, fresh = false; const p = new Array(32).fill(0), out = [];
  for (const e of ev) {
    if (!e.w) continue;
    if (e.sel === 0x50) idx = e.v;
    else if (e.sel === 0x51) { if (idx === 15) fresh = true; p[idx & 31] = e.v; idx = (idx + 1) & 255; }
    else if (e.sel === 0x52) {
      if (e.v === 4 && box.every((v, i) => (p[2 * i] | (p[2 * i + 1] << 8)) === (v & 0xFFFF))) out.push(fresh ? p[15] : 'stale');
      fresh = false;
    }
  }
  return out.join();
}

export default async function run(ctx) {
  const { bad, is, result } = checker();
  // the box each word sends: x, y, w, h
  const WORDS = [['BLOCK 10, 12, 50, 30', [10, 12, 41, 19]], ['FRAME 11, 13, 51, 31', [11, 13, 41, 19]], ['INVERT 9, 14, 49, 32', [9, 14, 41, 19]], ['CPLOT 3, 2', [12, 8, 4, 4]]];
  const ON = [[2, 6], [18, 22], [6, 6], [2, 6]], OFF = [[0, 4], [16, 20], [8, 8], [0, 4]];
  const cases = [['mode 1', ['MODE 1'], ON], ['mode 2', ['MODE 2'], ON], ['mode 2 INK 200', ['INK 200'], OFF], ['mode 2 PAPER 9', ['PAPER 9'], OFF], ['mode 3', ['MODE 3'], OFF], ['mode 4', ['MODE 4'], OFF],
    ['mode 5', ['MODE 5'], OFF], ['mode 6', ['MODE 6'], OFF], ['the second picture', ['PICTURE 1, 0'], ON], ['a window open', ['WINDOW 1, 20, 18, 8, 4'], ON], ['after LOAD PICTURE', ['SAVE "L" PICTURE', 'LOAD "L" PICTURE'], OFF]];
  let sent = 0;
  for (const [tag, setup, table] of cases) for (const over of [0, 1]) {
    const k = kit(ctx, { disk: diskHost() }), t = portTrace(k.m);
    const r = k.run([...setup, `OVER ${over}`, ...WORDS.map((w) => w[0])]); t.stop(); k.done();
    is(`${tag}, OVER ${over}: run`, [r.ce, r.ve], [0, 0]);
    WORDS.forEach(([w, box], i) => { sent++; is(`${tag}, OVER ${over}: parameter 15 of ${w}`, values(t.ev, box), String(table[i][over])); });
  }
  // FRAME with sides off the screen (mode 4, 512 x 192): the on-screen dots of the whole frame, no dot at a cut side
  const FRAMES = [['left off', [-5, 10, 20, 30]], ['right off', [500, 10, 600, 30]], ['top off', [10, -5, 30, 20]], ['bottom off', [10, 180, 30, 300]], ['left and top off', [-9, -9, 25, 25]], ['right and bottom off', [490, 170, 999, 999]],
    ['left and right off', [-3, 40, 700, 50]], ['all four off', [-5, -5, 600, 300]], ['one column', [39, 40, 39, 60]], ['one row', [44, 72, 60, 72]], ['one dot', [70, 70, 70, 70]]];
  const lit = (m, W, H) => { const w = chipWide(m), out = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (w.pixel(x, y) !== 7) out.push(`${x},${y}`); return out; };
  for (const [tag, [x0, y0, x1, y1]] of FRAMES) {
    const k = kit(ctx); k.run(['MODE 4', 'PAPER 7 : CLS', 'INK 2', `FRAME ${x0}, ${y0}, ${x1}, ${y1}`, 'INK 7']);
    const want = []; for (let y = Math.max(0, y0); y <= Math.min(191, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(511, x1); x++) if (x === x0 || x === x1 || y === y0 || y === y1) want.push(`${x},${y}`);
    const got = lit(k.m, 512, 192); k.done();
    is(`FRAME, ${tag}: dots`, [got.length, got.filter((d) => !want.includes(d)).slice(0, 3)], [want.length, []]);
  }
  // COPY unaligned leaves dots of a third colour; a BLOCK then gives every cell it touches the print colours, the dots outside the box by "recorded paper or not"
  const SET = ['MODE 2 : PAPER 7 : INK 0 : CLS', 'INK 2 : PAPER 5 : BLOCK 0, 0, 7, 7', 'INK 1 : PAPER 6 : BLOCK 8, 0, 11, 7', 'COPY 0, 0, 15, 7 TO 43, 43', 'INK 3 : PAPER 4'];
  const BOX = [46, 45, 50, 49];
  const snap = (lines, patch) => {
    const k = kit(ctx, { patch }); k.run([...SET, ...lines, 'AT 20, 0']);
    const w = chipWide(k.m), px = [], rec = [];
    for (let y = 32; y < 64; y++) for (let x = 32; x < 72; x++) px.push(w.pixel(x, y));
    for (let r = 4; r < 8; r++) for (let c = 4; c < 9; c++) { const cl = w.cell(r, c); rec.push([cl.ink, cl.paper]); }
    k.done(); return { px, rec };
  };
  const a = snap([]), b = snap([`BLOCK ${BOX.join(', ')}`]);
  const want = a.px.map((v, i) => {
    const x = 32 + (i % 40), y = 32 + Math.floor(i / 40), c = (y >> 3) - 4, col = (x >> 3) - 4, old = a.rec[c * 5 + col];
    const touched = (x | 7) >= BOX[0] && (x & ~7) <= BOX[2] && (y | 7) >= BOX[1] && (y & ~7) <= BOX[3];
    if (x >= BOX[0] && x <= BOX[2] && y >= BOX[1] && y <= BOX[3]) return 3;
    if (!touched || (old[0] === 3 && old[1] === 4)) return v;
    return v === old[1] ? 4 : 3;
  });
  is('the copy left a dot that is neither colour of its cell', a.px.some((v, i) => { const x = 32 + (i % 40), y = 32 + Math.floor(i / 40), r = a.rec[((y >> 3) - 4) * 5 + (x >> 3) - 4]; return v !== r[0] && v !== r[1]; }), true);
  is('COPY then BLOCK: dots unlike the model', b.px.filter((v, i) => v !== want[i]).length, 0);
  is('COPY then BLOCK: the touched cells\' records', [[5, 5], [5, 6], [6, 5], [6, 6]].map(([r, c]) => b.rec[(r - 4) * 5 + c - 4].join()), ['3,4', '3,4', '3,4', '3,4']);
  const m = snap([`BLOCK ${BOX.join(', ')}`], patchBank(5, 'B5_DRAW', 140, [0xF6, 2], [null, 0]));
  if (m.rec.every((r, i) => r.join() === b.rec[i].join())) bad.push('the mutant without the colour rule in the box words passes');
  return result(`${cases.length} set-ups x OVER 0/1: ${sent} command 4s with the table's parameter 15; ${FRAMES.length} frames (sides off the screen, one column, row, dot) exact; BLOCK after an unaligned COPY; mutant seen`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p13d-boxes');
