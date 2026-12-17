// P7.1 t2:p71-attr-two: modes 1-2 with two pictures: drawing, PRINT, INPUT and a run-time error message give the same records and pixels as one picture; the mutant without MOT_WIDE fails.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, PIC, noMotWide } from '../lib/p71.mjs';

const DRAW = ['PLOT 3, 3', 'LINE 0, 0 TO 60, 40', 'BLOCK 10, 10, 30, 30', 'AT 5, 5 : PRINT "TWO"', 'INK 2', 'CIRCLE 100, 100, 30', 'AT 6, 5 : PRINT "PICS"'];
const JUNK = ['INK 1 : PAPER 6', 'CLS', 'AT 5, 5 : PRINT "XXXX"', 'AT 0, 0 : PRINT "YYYYYYYY"', 'INK 0 : PAPER 7'];
// the records and pixels of rows lo..hi of picture p
function image(k, p, lo, hi) {
  const out = [], bytes = k.v.mode === 1 ? 128 : 256;
  for (let c = lo * 32; c < (hi + 1) * 32; c++) { const r = k.v.record(c, p); out.push(`${r.ink},${r.paper},${r.flags}`); }
  return { rec: out, px: Buffer.from(k.v.ram.subarray(p * PIC + lo * 8 * bytes, p * PIC + (hi + 1) * 8 * bytes)) };
}
const diff = (a, b) => a.rec.filter((x, i) => x !== b.rec[i]).length + (a.px.equals(b.px) ? 0 : 1);

// The chip's colour rule (D5) on the second picture: a part-cell BLOCK in PAPER 5 keeps the cell's paper 7. -> [drawn on picture 1, a cell took paper 5].
function rule(ctx, mode, patch) {
  const k = kit(ctx, { patch });
  k.program([`MODE ${mode}`, 'FLIP', 'INK 2 : PAPER 5', 'BLOCK 10, 10, 12, 12', 'INPUT a$']);
  k.run();
  let drawn = 0, papers5 = 0;
  for (let y = 0; y < 192; y++) for (let x = 0; x < 256; x++) { const c = mode === 1 ? (k.v.ram[PIC + y * 128 + (x >> 1)] >> (x & 1 ? 0 : 4)) & 15 : k.v.ram[PIC + y * 256 + x]; if (c === 2) drawn++; }
  for (let c = 0; c < 768; c++) if (k.v.record(c, 1).paper === 5) papers5++;
  return [drawn > 0, papers5 > 0].join();
}

// -> the image at the INPUT wait (rows 0-23 of the drawn picture) and at the error message (row 23, the status line, of the shown one)
function play(ctx, mode, two, patch) {
  const k = kit(ctx, { patch });
  // PAPER stays 7 while drawing, so the chip's colour rule (D5) and the narrow one give the same result on the one-picture reference. FLIP twice: a real latch, then drawing on picture 0 while picture 1 is shown, with the attribute copy last written for picture 1's junk
  k.program([`MODE ${mode}`, ...(two ? ['FLIP', ...JUNK, 'FLIP'] : Array(JUNK.length + 2).fill('REM')), ...DRAW, 'INPUT a$', 'a = 1 / 0']);
  k.run();
  const input = image(k, k.v.drawn, 0, 23), where = [k.v.drawn, k.v.shown];
  k.enter();
  return { input, where, message: image(k, k.v.shown, 23, 23), err: k.cell('VM_ERROR_CODE')[0], same: k.v.drawn === k.v.shown };
}

export default async function run(ctx) {
  const bad = [];
  for (const mode of [1, 2]) {
    const one = play(ctx, mode, false), two = play(ctx, mode, true);
    if (two.where[0] === two.where[1]) bad.push(`mode ${mode}: the drawn picture is the shown one during the program`);
    if (diff(one.input, two.input)) bad.push(`mode ${mode} at INPUT: ${diff(one.input, two.input)} differences`);
    if (diff(one.message, two.message) || one.err !== 5 || two.err !== 5 || !two.same) bad.push(`mode ${mode} at the error message: ${diff(one.message, two.message)} differences, error ${two.err}, drawn = shown ${two.same}`);
  }
  for (const mode of [1, 2]) if (rule(ctx, mode) !== 'true,false') bad.push(`mode ${mode}: BLOCK on picture 1: ${rule(ctx, mode)}`);
  // the exit changes the drawn picture while MOT_WIDE is not set (PICTURE 0,1 draws on 0 and shows 1): the message is as on one picture
  const exit = (lines) => { const k = kit(ctx); k.program(['MODE 2', ...lines, 'a = 1 / 0']); k.run(); return { row: image(k, k.v.shown, 23, 23), state: [k.v.drawn, k.v.shown, k.cell('MOT_WIDE')[0], k.cell('VM_ERROR_CODE')[0]].join() }; };
  const plain = exit(['REM']), shown1 = exit(['PICTURE 0, 1']);
  if (shown1.state !== '1,1,0,5' || diff(plain.row, shown1.row)) bad.push(`error with PICTURE 0,1: drawn,shown,MOT_WIDE,error ${shown1.state}, ${diff(plain.row, shown1.row)} differences`);
  if (rule(ctx, 2, noMotWide) !== 'true,true') bad.push('the mutant without MOT_WIDE passes');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `modes 1 and 2: records and pixels after FLIP equal the one-picture reference, at INPUT and at the error message; a part cell on picture 1 follows the chip's colour rule, without MOT_WIDE it takes the narrow one` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p71-attr-two');
