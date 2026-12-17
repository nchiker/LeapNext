// P7.2 t2:p72-latch (mirrors HW tests/motion-flip.mjs): no latch takes a half-written record (mutant without "go off" fails); MOVE right after FLIP shows with the next FLIP's picture, at 1x and 8x.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, blocks, noGoOff, playSweep, bands, fastAlways } from '../lib/p71.mjs';

export default async function run(ctx) {
  const bad = [];
  // x = y in every statement: a live record with x != y is half of one statement and half of another
  const torn = (patch) => {
    const k = kit(ctx, { patch });
    k.program(['SPRITE 0, 0, 0, 1', 'FOR i = 1 TO 4000', 'MOVE 0, i, i : SPRITE 1, i, i, 1', 'NEXT i', 'INPUT a$']); k.go();
    const seen = k.frames(300, () => [0, 1].map((n) => { const r = k.v.sprite(n, true); return [r[0] | (r[1] << 8), r[2] | (r[3] << 8)]; }));
    return { values: new Set(seen.map((s) => s[0][0])).size, torn: seen.flat().filter(([x, y]) => x !== y).length };
  };
  const real = torn(null), mutant = torn(noGoOff);
  if (real.torn || real.values < 100) bad.push(`${real.torn} half records in ${real.values} positions`);
  if (!mutant.torn) bad.push('the mutant without "go off" passes');
  for (const speed of [1, 8]) {
    const k = kit(ctx);
    k.program(['SPRITE 0, 0, 0, 1', 'FLIP', 'FOR i = 1 TO 12', 'CLS', 'BLOCK i * 8, 0, i * 8 + 3, 3', 'FOR j = 1 TO 150 : NEXT j', 'FLIP : MOVE 0, i, 0', 'NEXT i', 'INPUT a$']);
    if (speed !== 1) k.m.setSpeed(speed);
    k.go();
    const seen = k.frames(200, () => [k.v.mode === 2 ? blocks(k, k.v.shown) : [], k.v.sprite(0, true)[0]]).filter(([b]) => b.length === 1);
    const wrong = seen.filter(([b, x]) => x !== b[0] - 1);
    if (new Set(seen.map(([b]) => b[0])).size !== 12 || wrong.length) bad.push(`${speed}x: ${wrong.length} frames with the wrong place (${wrong.slice(0, 2).map(([b, x]) => `picture ${b[0]} x ${x}`).join()})`);
  }
  // FLIP : MOVE with the write placed in each band (faster FLIP wait)
  const move = (patch) => { const k = kit(ctx, { patch }); return playSweep(k, 'MOVE 0, b, 0', () => k.v.sprite(0, true)[0], 1, 29); };   // base 29: this verb's passes then also land at line 39
  const sweepProg = move(null), h = bands(sweepProg.log);
  if (sweepProg.flips < 290 || sweepProg.pictures !== 12 || sweepProg.wrong.length || ['0-38', '39', '40-255', '256-261'].some((b) => !h[b])) bad.push(`sweep: ${sweepProg.flips} flips, ${sweepProg.pictures} pictures, bands ${JSON.stringify(h)}, ${sweepProg.wrong.slice(0, 2).join(', ')}`);
  const fast = move(fastAlways);
  if (!fast.wrong.length) bad.push('sweep: the mutant fastAlways passes');
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `no half record in 300 frames (${real.values} positions; the mutant has ${mutant.torn}); FLIP : MOVE shows with the next FLIP at 1x and 8x; a sweep over every band right (mutant fastAlways ${fast.wrong.length} frames wrong)` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p72-latch');
