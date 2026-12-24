// P7.2 t2:p72-latch (mirrors HW tests/motion-flip.mjs): no latch takes a half-written record (mutant without "go off" and the guard fails); a loop of MOVE n paced by PAUSE 1 keeps its updates (mutant without the guard fails); MOVE right after FLIP shows with the next FLIP's picture, at 1x and 8x.
import { pathToFileURL } from 'node:url';
import { standalone } from '../lib/standalone.mjs';
import { kit, blocks, noGoOff, noGoGuard, playSweep, sweepScan, fastAlways } from '../lib/p71.mjs';

export default async function run(ctx) {
  const bad = [];
  // x = y in every statement: a live record with x != y is half of one statement and half of another
  const torn = (patch) => {
    const k = kit(ctx, { patch });
    k.program(['SPRITE 0, 0, 0, 1', 'FOR i = 1 TO 4000', 'MOVE 0, i, i : SPRITE 1, i, i, 1', 'NEXT i', 'INPUT a$']); k.go();
    const seen = k.frames(300, () => [0, 1].map((n) => { const r = k.v.sprite(n, true); return [r[0] | (r[1] << 8), r[2] | (r[3] << 8)]; }));
    k.m.setSpeed(8); k.wait();   // to the INPUT: a unit may not end inside a far call (the end-of-unit invariant), and about 1 frame end in 5 of this loop is in bank 5
    return { values: new Set(seen.map((s) => s[0][0])).size, torn: seen.flat().filter(([x, y]) => x !== y).length };
  };
  // the guard alone keeps writes away from line 39, so the mutant without "go off" takes the guard out too; without the guard alone "go off" must still protect every record
  const real = torn(null), mutant = torn((b) => { noGoOff(b); noGoGuard(b); }), unguarded = torn(noGoGuard);
  if (unguarded.torn) bad.push(`without the guard ${unguarded.torn} half records`);
  if (real.torn || real.values < 100) bad.push(`${real.torn} half records in ${real.values} positions`);
  if (!mutant.torn) bad.push('the mutant without "go off" passes');
  // a loop paced to the frames must not lose its updates (code review M2): x = ABS(y) puts its MOVEs across line 39
  const paced = (patch) => {
    const k = kit(ctx, { patch });
    k.program(['y = 1 : FOR n = 0 TO 3 : SPRITE n, 0, n * 10, 1 : NEXT n : i = 0', 'again: PAUSE 1 : x = 1 : x = 1 : x = 1 : x = ABS(y)', 'i = i + 1 : MOVE 0, i, 5 : MOVE 1, i, 5 : MOVE 2, i, 5 : MOVE 3, i, 5', 'IF i < 400 THEN GOTO again', 'INPUT a$']); k.go();
    const places = new Set(k.frames(300, () => k.v.sprite(0, true).slice(0, 2).join())).size;
    k.m.setSpeed(8); k.wait();
    return places;
  };
  const shown = paced(null), lost = paced(noGoGuard);
  if (shown < 250) bad.push(`PAUSE 1 loop of MOVE n: ${shown} places shown in 300 frames`);
  if (lost >= 250) bad.push(`the mutant without the guard passes (${lost} places)`);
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
  const move = (patch, d, base) => { const k = kit(ctx, { patch }); return playSweep(k, 'MOVE 0, b, 0', () => k.v.sprite(0, true)[0], 1, base, d); };
  const sc = sweepScan(move, [['fastAlways', fastAlways]], 29);
  bad.push(...sc.bad);
  return { pass: bad.length === 0, detail: bad.length ? bad.slice(0, 3).join('; ') : `no half record in 300 frames (${real.values} positions; the mutant has ${mutant.torn}); a PAUSE 1 loop of MOVE n shows ${shown} places in 300 frames (without the guard ${lost}); FLIP : MOVE shows with the next FLIP at 1x and 8x; a sweep over every band right (${sc.notes.join('; ')})` };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await standalone(run, 't2:p72-latch');
