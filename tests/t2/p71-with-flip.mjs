// P7.1 t2:p71-with-flip: CAMERA right after FLIP shows only with the next FLIP's picture (at 1x and top speed); the mutant without the line-40 wait fails; drawn = shown leaves "with flip" alone; PICTURE ends it.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, later, blocks, noLineWait, playSweep, sweepScan, PHASES, fastAlways, noHighCheck, fastAt40 } from '../lib/p71.mjs';

const PROG = ['FLIP', 'FOR i = 1 TO 12', 'CLS', 'BLOCK i * 8, 0, i * 8 + 3, 3', 'FOR j = 1 TO 150 : NEXT j', 'FLIP : CAMERA i, 0', 'NEXT i', 'INPUT a$'];
// frames that show block k must have the camera of iteration k-1
function play(k, speed, delay = 0) {
  k.program(PROG);
  if (speed !== 1) k.m.setSpeed(speed);
  later(k, delay);   // start phase: the RUN key is taken `delay` T later (only the raster phase moves)
  k.go();
  const seen = k.frames(200, () => [k.v.mode === 2 ? blocks(k, k.v.shown) : [], k.v.offset.x]).filter(([b]) => b.length === 1);
  const wrong = seen.filter(([b, x]) => x !== b[0] - 1).map(([b, x]) => `picture ${b[0]} with camera ${x}`);
  return { n: new Set(seen.map(([b]) => b[0])).size, wrong };
}

export default async function run(ctx) {
  const bad = [];
  for (const speed of [1, 8]) {
    const r = play(kit(ctx), speed);
    if (r.n !== 12) bad.push(`${speed}x: ${r.n} of 12 pictures shown`);
    if (r.wrong.length) bad.push(`${speed}x: ${r.wrong.slice(0, 2).join(', ')}`);
  }
  // the mutant is caught only if a write lands early enough in line 39: scan the start phases (docs/parts/P9.1_stop_ruling.md); where it is caught at a phase other than 0 the real ROM is a control there
  let mutant = null, mphase = -1;
  for (const d of PHASES) { const r = play(kit(ctx, { patch: noLineWait }), 1, d); if (r.wrong.length) { mutant = r; mphase = d; break; } }
  if (!mutant) bad.push(`the mutant without the line wait passes at all ${PHASES.length} start phases`);
  else if (mphase > 0) { const c = play(kit(ctx), 1, mphase); if (c.n !== 12 || c.wrong.length) bad.push(`the real ROM is wrong at phase ${mphase} T: ${c.n} pictures, ${c.wrong.slice(0, 2).join(', ')}`); }
  // the same with the write placed in each band (faster FLIP wait)
  const cam = (patch, d, base) => playSweep(kit(ctx, { patch }), 'CAMERA b, 0', (k) => k.v.offset.x, 1, base, d);
  const sc = sweepScan(cam, [['fastAlways', fastAlways], ['noHighCheck', noHighCheck], ['fastAt40', fastAt40]]);   // fastAt40 is wrong in line 39 only: its catch, with the real ROM right at the same start, is what proves the line-39 case
  bad.push(...sc.bad);
  // the equal case and PICTURE
  const k = kit(ctx), ctl = () => k.reg(0x64) & 4;
  k.program(['FLIP', 'INPUT a$']); k.run();
  if (ctl() !== 0 || k.v.drawn !== 1 || k.v.shown !== 0) bad.push(`drawn = shown FLIP: with flip ${ctl()}, drawn ${k.v.drawn}, shown ${k.v.shown}`);
  const redo = (lines) => { k.enter(); k.enter(); k.program(lines); k.run(); };
  redo(['FLIP : FLIP', 'INPUT a$']);
  if (ctl() !== 4 || k.v.shown !== 1 || k.v.drawn !== 0) bad.push(`after a real FLIP: with flip ${ctl()}, drawn ${k.v.drawn}, shown ${k.v.shown}`);
  redo(['FLIP : FLIP : PICTURE 0, 1', 'INPUT a$']);
  if (ctl() !== 0) bad.push('PICTURE did not end "with flip"');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `FLIP : CAMERA shows with the next FLIP at 1x and 8x; the mutant without the line wait fails (${mutant?.wrong.length} frames wrong at phase ${mphase} T); sweep over every band right (${sc.notes.join('; ')}); drawn = shown and PICTURE as specified` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p71-with-flip');
